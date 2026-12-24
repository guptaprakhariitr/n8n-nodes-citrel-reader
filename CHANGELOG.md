# Changelog

## 0.2.2

- Removed the `subcategories` field from the codex file: n8n does not support it for community nodes (n8n review). The "AI" category went with it, because n8n's linter requires `subcategories` for that category. The node still works as a tool for AI agents.

## 0.2.1

- When free reads without a key are paused, the node shows the service's own message (for example a daily limit, or high demand) and how to add a key.

## 0.2.0

- Works without a key: 20 free page reads a day per network.
- Long pages are joined into one text (option **Read Full Page**).
- New option **Pages at Once** for keys with bought credits.
- Short "too many requests" answers are waited for and tried again.
- Published from GitHub Actions with provenance.

## 0.1.0

- First version.
