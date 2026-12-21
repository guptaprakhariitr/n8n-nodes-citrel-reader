import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, sleep } from 'n8n-workflow';

const MAX_PARTS = 20; // Read Full Page: at most 20 parts of one page
const MAX_WAITS = 5; // waits after "too many requests", per page

interface Answer {
	status: number;
	body: IDataObject;
}

export class CitrelReader implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Citrel Reader',
		name: 'citrelReader',
		icon: { light: 'file:citrelReader.svg', dark: 'file:citrelReader.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] === "getBalance" ? "Get Balance" : "Read Page"}}',
		description:
			'Read public web pages, JavaScript apps and PDFs as clean markdown. Bot checks, logins and paywalls are reported, never bypassed.',
		defaults: { name: 'Citrel Reader' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		// Optional: without a key the node uses the free daily reads of this network.
		credentials: [{ name: 'citrelReaderApi', required: false }],
		properties: [
			{
				displayName:
					'Works without a credential: 20 free page reads a day per network. For more, add a Citrel Reader API key. A key with a free trial takes one click at <a href="https://reader.citrel.ai/start" target="_blank">reader.citrel.ai/start</a>.',
				name: 'keyNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Read Page',
						value: 'readPage',
						action: 'Read a page as markdown',
						description: 'Read one public URL (HTML, JavaScript app or PDF) as markdown',
					},
					{
						name: 'Get Balance',
						value: 'getBalance',
						action: 'Get the credit balance',
						description: 'Units left and the account page link (free)',
					},
				],
				default: 'readPage',
			},
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'https://example.com/article',
				description: 'The public page URL (http or https)',
				displayOptions: { show: { operation: ['readPage'] } },
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { operation: ['readPage'] } },
				options: [
					{
						displayName: 'Max Characters',
						name: 'maxChars',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 500000 },
						default: 100000,
						description: 'Most characters in one part of the page',
					},
					{
						displayName: 'Offset',
						name: 'offset',
						type: 'number',
						typeOptions: { minValue: 0 },
						default: 0,
						description: 'Start position in the page text. Use next_offset from the last answer.',
					},
					{
						displayName: 'Pages at Once',
						name: 'parallel',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 5 },
						default: 1,
						description: 'How many input items to read in parallel. More than 1 needs a key with bought credits.',
					},
					{
						displayName: 'Read Full Page',
						name: 'fullPage',
						type: 'boolean',
						default: true,
						description: 'Whether to join all parts of a long page into one text (the default). The other parts are free.',
					},
					{
						displayName: 'Render',
						name: 'render',
						type: 'options',
						options: [
							{ name: 'Always', value: 'always', description: 'Always use a browser (2 units)' },
							{ name: 'Auto', value: 'auto', description: 'Use a browser only when the page is a JavaScript shell (best)' },
							{ name: 'Never', value: 'never', description: 'No browser; cheapest (1 unit)' },
						],
						default: 'auto',
						description: 'When to open the page in a browser',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const hasKey = !!this.getNode().credentials?.citrelReaderApi;
		const creds = hasKey ? await this.getCredentials('citrelReaderApi') : {};
		const base = String(creds.baseUrl || 'https://reader.citrel.ai').replace(/\/$/, '');

		const send = async (options: IHttpRequestOptions): Promise<Answer> => {
			const full: IHttpRequestOptions = { ...options, json: true, returnFullResponse: true, ignoreHttpStatusErrors: true, timeout: 90000 };
			const res = (
				hasKey
					? await this.helpers.httpRequestWithAuthentication.call(this, 'citrelReaderApi', full)
					: await this.helpers.httpRequest(full)
			) as { statusCode: number; body: IDataObject };
			return { status: res.statusCode, body: res.body ?? {} };
		};

		// One call. Short "too many requests" answers are waited for; used-up reads or credits stop with a clear message.
		const call = async (options: IHttpRequestOptions, i: number): Promise<IDataObject> => {
			for (let tries = 0; ; tries++) {
				const { status, body } = await send(options);
				if (status === 200) return body;
				const err = (body.error ?? {}) as IDataObject;
				const wait = Number(body.retry_after ?? 0);
				if (status === 429 && err.code !== 'keyless_limit' && wait > 0 && wait <= 60 && tries < MAX_WAITS) {
					await sleep(wait * 1000);
					continue;
				}
				if (err.code === 'keyless_limit') {
					throw new NodeOperationError(this.getNode(), (err.message as string) || 'Free reads without a key are limited right now', {
						itemIndex: i,
						description: 'Add a Citrel Reader API credential. You get a key with a free trial at https://reader.citrel.ai/start (one click, no card).',
					});
				}
				throw new NodeOperationError(this.getNode(), String(err.message || `Citrel Reader answered HTTP ${status}`), {
					itemIndex: i,
					description: body.claim_url ? `Add credits on your account page: ${String(body.claim_url)}` : undefined,
				});
			}
		};

		const readPart = async (url: string, i: number, offset: number): Promise<IDataObject> => {
			const options = this.getNodeParameter('options', i, {}) as IDataObject;
			const query: IDataObject = { url, render: String(options.render || 'auto') };
			if (Number(options.maxChars) > 0) query.max_chars = Number(options.maxChars);
			if (offset > 0) query.offset = offset;
			return hasKey
				? await call({ method: 'POST', url: `${base}/v1/read`, body: query }, i)
				: await call({ method: 'GET', url: `${base}/r`, qs: { ...query, format: 'json', src: 'n8n' } }, i);
		};

		const run = async (i: number): Promise<INodeExecutionData> => {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				if (operation === 'getBalance') {
					if (!hasKey) {
						throw new NodeOperationError(this.getNode(), 'Get Balance needs a Citrel Reader API credential', { itemIndex: i });
					}
					return { json: await call({ method: 'GET', url: `${base}/v1/balance` }, i), pairedItem: { item: i } };
				}
				const url = (this.getNodeParameter('url', i) as string).trim();
				if (!/^https?:\/\//i.test(url)) {
					throw new NodeOperationError(this.getNode(), `The URL must start with http:// or https:// (got "${url}")`, { itemIndex: i });
				}
				const options = this.getNodeParameter('options', i, {}) as IDataObject;
				// A blocked page (ok: false, blocked: {reason, next_step}) is a normal result: route it with an If node on {{$json.ok}}.
				const page = await readPart(url, i, Number(options.offset) || 0);
				if (options.fullPage !== false) {
					const texts = [String(page.markdown ?? '')];
					for (let part = 1; page.ok && page.next_offset != null && part < MAX_PARTS; part++) {
						const next = await readPart(url, i, Number(page.next_offset));
						if (!next.ok) break;
						texts.push(String(next.markdown ?? ''));
						page.next_offset = next.next_offset ?? null;
						for (const k of ['free_left', 'balance_units']) if (next[k] !== undefined) page[k] = next[k];
					}
					if (texts.length > 1) {
						page.markdown = texts.join('');
						page.chars = String(page.markdown).length;
						page.truncated = page.next_offset != null;
					}
				}
				return { json: page, pairedItem: { item: i } };
			} catch (error) {
				if (this.continueOnFail()) return { json: { ok: false, error: (error as Error).message }, pairedItem: { item: i } };
				if (error instanceof NodeOperationError) throw new NodeOperationError(this.getNode(), error, { itemIndex: i, description: error.description ?? undefined });
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		};

		const first = this.getNodeParameter('options', 0, {}) as IDataObject;
		const parallel = hasKey ? Math.min(5, Math.max(1, Number(first.parallel) || 1)) : 1;
		const out: INodeExecutionData[] = [];
		for (let i = 0; i < items.length; i += parallel) {
			const batch = items.slice(i, i + parallel).map(async (_, k) => await run(i + k));
			out.push(...(await Promise.all(batch)));
		}
		return [out];
	}
}
