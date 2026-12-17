import type { IAuthenticateGeneric, ICredentialTestRequest, ICredentialType, INodeProperties } from 'n8n-workflow';

export class CitrelReaderApi implements ICredentialType {
	name = 'citrelReaderApi';

	displayName = 'Citrel Reader API';

	documentationUrl = 'https://reader.citrel.ai/docs';

	icon = { light: 'file:citrelReader.svg', dark: 'file:citrelReader.dark.svg' } as const;

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Your Citrel Reader key (starts with ar_live_). Get one with a free trial in one click: https://reader.citrel.ai/start',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://reader.citrel.ai',
			description: 'Leave as is unless you were told to use another server',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/v1/balance',
			method: 'GET',
		},
	};
}
