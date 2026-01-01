# Jirex

**Slip through locked doors.** A headless browser MCP server that lets LLMs read Jira tickets when the API is off-limits.

[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)

---

## Why Jirex?

Your Jira API is locked down. SSO. 2FA. Firewall. No API tokens allowed.

**Jirex doesn't care.** It uses Playwright to render the actual Jira web UI in a headless browser, reusing your saved session cookies. If you can see it in your browser, Jirex can extract it for your LLM.

## Features

| Feature | Description |
|---------|-------------|
| 🕷️ **Headless Extraction** | Renders the full React DOM of Jira Cloud/Data Center |
| 🔐 **Session Hijacking** | Reuses your browser cookies to bypass SSO/2FA |
| 📝 **Markdown Output** | Returns clean, LLM-friendly Markdown |
| 🤖 **MCP Native** | Works with Claude Desktop, OpenCode, Gemini CLI |

## Quick Start

```bash
# Install
npm install
npx playwright install chromium
npm run build

# Authenticate (one-time)
npm run auth
# → Opens a browser. Log in. Press ENTER when done.

# Run
npm start
```

## MCP Configuration

### OpenCode / Claude Desktop

```json
{
  "mcpServers": {
    "jirex": {
      "command": "node",
      "args": ["/absolute/path/to/jirex/dist/server.js"]
    }
  }
}
```

### Gemini CLI

```bash
gemini --mcp "node /path/to/jirex/dist/server.js"
```

## Tools

### `read_ticket`

Read a Jira ticket by key. Returns title, status, assignee, reporter, description, and recent comments.

```
read_ticket({ ticket_key: "PROJ-123" })
```

## How It Works

1. **Auth Handshake:** You run `npm run auth`, which opens a real browser. You log in manually. Jirex saves your cookies to `auth.json`.
2. **Headless Scraping:** When an LLM calls `read_ticket`, Jirex launches a headless Chromium instance, injects your saved session, navigates to the ticket, and scrapes the DOM.
3. **Markdown Conversion:** The raw HTML is converted to clean Markdown and returned to the LLM.

## Troubleshooting

| Problem | Solution |
|---------|----------|
| "Session Expired" | Run `npm run auth` again |
| "Browser Failed to Initialize" | Run `npx playwright install chromium` |
| Selectors failing | Jira updated their DOM. Open an issue. |

## Security

- `auth.json` contains valid session cookies. **Treat it like a password.**
- Never commit `auth.json` or `config.json` to git.
- The `.gitignore` is pre-configured to exclude these files.

## License

ISC
