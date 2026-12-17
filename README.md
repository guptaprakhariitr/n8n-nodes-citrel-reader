# n8n-nodes-citrel-reader

An [n8n](https://n8n.io/) community node for [Citrel Reader](https://reader.citrel.ai/). Give it a URL and you get the page as clean markdown: web pages, JavaScript apps and PDFs, with tables kept. Made by the team behind Citrel Reader.

It works without a key for 20 page reads a day per network. If a page shows a bot check, a login, a paywall or a robots.txt rule, the node tells you the reason and a next step. It never gets around them.

## Get started with Claude Code

Paste this into Claude Code (or Cursor):

```text
Clone https://github.com/guptaprakhariitr/n8n-nodes-citrel-reader, read its README.md,
run npm install, npm run lint and npm run build, then start a local n8n with the node
loaded (npm run dev) and help me build a workflow that reads a list of URLs as markdown.
```

## Install

In n8n, open **Settings > Community Nodes > Install** and enter `n8n-nodes-citrel-reader`. More help: [n8n's guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## First workflow

1. Add a **Manual Trigger**.
2. Add **Citrel Reader**, operation **Read Page**, URL `https://example.com`.
3. Run it. The page text is in `{{ $json.markdown }}`.

To read a list, put one URL in each input item and set URL to `{{ $json.url }}`.

## Add a key (optional)

The free reads are shared by everyone on the same network, so on n8n Cloud they can run out early. To get your own key:

1. Open [reader.citrel.ai/start](https://reader.citrel.ai/start) and press the button. You get a key with a free trial. No email, no card.
2. In n8n, create a **Citrel Reader API** credential and paste the key.

## Operations

| Operation | What you get |
|---|---|
| Read Page | `ok`, `markdown`, `title`, `finalUrl`, `mode`, and more. Long pages are joined into one text. |
| Get Balance | Credits left and the link to your account page. Needs a key. |

**Options for Read Page**

| Option | Default | What it does |
|---|---|---|
| Read Full Page | On | Joins all parts of a long page. Turn it off to get only the first part and `next_offset`. |
| Render | Auto | `Auto` opens a browser only when the page needs JavaScript. `Always` and `Never` are there if you know better. |
| Pages at Once | 1 | Reads up to 5 input items in parallel. More than 1 needs a key with bought credits. |
| Max Characters | 100,000 | The size of one part (up to 500,000). |
| Offset | 0 | Where to start in the page text. |

**Check `ok`.** A blocked page is a normal result, not an error: `ok` is `false`, and `blocked` has the `reason` and the `next_step`. Add an **If** node on `{{ $json.ok }}`.

**Use it in an AI Agent.** The node works as a tool. On self-hosted n8n you may need `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true`.

## Example: feed a vector store

**Schedule Trigger** > **Google Sheets** (a column of URLs) > **Citrel Reader** (URL `{{ $json.url }}`) > **If** (`{{ $json.ok }}`) > your vector store, with `{{ $json.markdown }}` as the text.

## Prices

The free reads and the trial cost nothing. After that, a plain page or PDF costs 1 unit and a page that needs a browser costs 2. $10 buys 10,000 units. There is no subscription, and blocked pages are free (the first 100 a day). [Details](https://reader.citrel.ai/pricing).

## What is sent

The URLs you read go to `reader.citrel.ai`, which fetches the pages. Don't send private URLs or URLs that contain tokens.

## Help

[API docs](https://reader.citrel.ai/docs) · [Guide for n8n and other frameworks](https://reader.citrel.ai/guides/web-reading-in-n8n-langchain-llamaindex-crewai) · reachout@citrel.ai

## License

MIT
