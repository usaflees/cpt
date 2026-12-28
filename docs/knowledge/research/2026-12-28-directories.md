# Where to list CryptoPriceTicker next: AI, MCP and API directories (28 Dec 2026)

Owner's ask (27 Dec): deep passes on more ways to get indexed, especially AI-related directories. Pricing, sponsors and paid
tools live in the earning plan (Claude Doc "Earning from CryptoPriceTicker's MCP server and site"); this file is only about
being listed and read. Every listing is public, so each one waits for the owner's yes; most need the owner's own sign-in.

## Already listed (checked 28 Dec, web search)
- Official MCP Registry: `io.github.usaflees/cryptopriceticker` 0.3.0.
- Glama connector page: listed, Healthy, last tested 26 Dec, shows 6 tools (the live server has 10). Unclaimed. Claiming
  (owner's GitHub sign-in; `/.well-known/glama.json` already names the maintainer) unlocks edits, health checks,
  analytics and, per Glama's page, payment for tool calls.
- AI-Powered (ai-powered.com/mcp/cryptopriceticker) and AI Gate (aigate.me): copied from the registry; AI-Powered still
  shows 0.1.0 and offers a claim link.
- Not found: mcp.so, PulseMCP, mcpservers.org, mcp.directory, Docker MCP Catalog, awesome lists.

## Ranked by what it brings for the effort
| # | Where | What it brings | What it takes | Who |
| --- | --- | --- | --- | --- |
| 1 | Bing Webmaster Tools: import from Search Console | Bing's index feeds ChatGPT search, Copilot and DuckDuckGo | 10 min, owner's Microsoft sign-in | Owner |
| 2 | Glama: claim the listing | Biggest MCP directory (80k+ connectors); fixes the stale tool count; call analytics | Owner's GitHub sign-in | Owner, then Claude writes the text |
| 3 | GitHub repo About (website, description, topics) | A crawlable link from a site Google reads constantly (INDEXING-PLAN A7, still empty) | One API call | Claude, on owner's yes |
| 4 | awesome-remote-mcp-servers (jaw9c) | Curated list that directories and agents read; accepts "Open" (no-auth) servers; has a Crypto category | GitHub pull request, one table row | Owner's GitHub account |
| 5 | Docker MCP Catalog (docker/mcp-registry) | Shown inside Docker Desktop's MCP Toolkit; accepts remote servers without OAuth | Pull request with server.yaml, tools.json ([]), readme.md from `task remote-wizard`; their guide asks for a license that allows use (repo has none today: unconfirmed whether that applies to remote servers) | Owner's GitHub account |
| 6 | Claude Connectors Directory | Users find it inside Claude | Paid Claude plan (owner has one), privacy policy URL (PR 82 still draft), docs URL, support contact, icon; a data-handling question on third-party data (exchange terms, see data-rights digest) | Owner, after PR 82 |
| 7 | mcpservers.org free form | Mid-size directory | Name, category, short text, website, remote checkbox, contact email | Owner's yes and email; Claude can fill it |
| 8 | Cline MCP Marketplace | Inside the Cline coding agent | GitHub issue with repo URL, 400x400 PNG logo, reason | Owner's GitHub account |
| 9 | Microsoft MCP Center | Microsoft's catalog | Comment on their GitHub issue; 1-2 weeks onboarding (unconfirmed details) | Owner's GitHub account |
| 10 | AI tool directories, free: Future Tools, SaaSCity, AI Agents Directory (free tier lists MCP servers), Supertools (by email) | Small referral traffic; mostly nofollow | A form or email each | Owner's yes |

## Skip, and why
- Directories that list you only if you link back to them (ToolPilot, Dang.ai free tier): a link exchange, which
  `docs/BACKLINKS.md` rules out.
- Paid listings (There's An AI For That $49, Toolify $99, mcp.so $39, MCP Market $29 fast track): spending, and the free
  routes come first. Owner's call later.
- Smithery: its hosted proxy shut down on 31 Oct 2026; submission route unclear (Apideck, Dec 2026).
- PulseMCP: form closed; it ingests the official registry, so nothing to do.
- LobeHub: asks for read/write access to all of the owner's GitHub repositories.
- public-apis: lists REST APIs; the site has no documented JSON API apart from /mcp.

## Listing text (same facts everywhere; adjust only to each field's length)
- Name: CryptoPriceTicker
- Server URL: https://cryptopriceticker.com/mcp (Streamable HTTP, no sign-in, read-only, 60 requests a minute)
- Docs: https://cryptopriceticker.com/llms.txt · Website: https://cryptopriceticker.com/ · Category: Crypto / Finance
- Short (under 100 characters): Free crypto stats for 114 coins: dated closes, market-adjusted moves, rankings, live prices
- One line (under 200 characters): Free, read-only crypto market data for AI agents: market-adjusted moves, any-date returns,
  rankings and correlation for 114 coins, with the source page and date on every answer.
- Description: CryptoPriceTicker is a free, no-sign-in MCP server for crypto market questions. Ten read-only tools cover
  coin stats from exchange daily closes, how much of a move came from the market and how much from the coin itself,
  performance between any two dates (with largest fall and best and worst day), rankings by change, volatility or
  distance below the 52-week high, correlation between coins, sector tables and live prices on two exchanges. Every answer
  includes a cite with the page and the "as of" date, so an assistant can link its source. Prices and stats are data, not
  advice.
- awesome-remote-mcp-servers row: `| CryptoPriceTicker | Crypto | https://cryptopriceticker.com/mcp | Open | [usaflees](https://github.com/usaflees) |`
- GitHub About: website https://cryptopriceticker.com, description "Free live crypto prices, coin stats and a no-sign-in
  MCP server for AI agents", topics cryptocurrency, crypto-prices, bitcoin, mcp-server, model-context-protocol,
  cloudflare-pages.

## Sources (read 27-28 Dec 2026)
- glama.ai/mcp/connectors/io.github.usaflees/cryptopriceticker; ai-powered.com/mcp/cryptopriceticker; aigate.me
- apideck.com/blog/mcp-server-directories; linklyhq.com/blog/mcp-server-directories; brandlisted.com/mcp-server-directories
- claude.com/docs/connectors/building/submission (requirements, data-handling and compliance steps)
- github.com/jaw9c/awesome-remote-mcp-servers; raw.githubusercontent.com/docker/mcp-registry/main/CONTRIBUTING.md
- mcpservers.org/submit; mcp.directory/submit; saascity.io/blog/best-directories-ai-tools-2026 (prices and link types;
  several rows conflict there, verify before paying)
