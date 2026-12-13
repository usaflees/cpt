# Discovery round 2: new ways to be found (7 Dec 2026)

Owner's ask (Dec 7): keep generating ideas and automations for outreach and getting discovered. Round 1 is
`2026-12-06-crawl-and-outreach.md` (crawler report, outreach scan, AI-answer watch) and
`2026-12-06-claude-ideas.md`. Nothing below repeats those. Rules from round 1 still hold: automation finds,
drafts and pings; a person posts anywhere people talk.

## Built in this round (one draft PR)
1. **WebSub push for the weekly report.** `market/feed.xml` names Google's hub; `scripts/indexnow.mjs` pings it
   after any deploy that changed the feed (both callers: the site-checks `indexnow` job and the data refresh's
   `publish` job). Feed readers that use the hub (Inoreader, Feedly) and Google's feed fetcher hear of a new report
   at once instead of polling. Speeds discovery only. Fact `websub-google-hub`.
2. **MCP Registry listing for /mcp.** `scripts/mcp-registry/server.json` + `.github/workflows/mcp-registry.yml`
   (manual "Run workflow" only; GitHub OIDC, no secret; mcp-publisher pinned by version and SHA-256).
   Glama syncs registry endpoints hourly and health-checks them, mcp.directory auto-discovers, PulseMCP says it will
   pick entries up when it reopens (fact `mcp-registry-downstream`, sources there; trade-press and directory pages,
   not all confirmed by each directory). Tested here: server.json fields, lint exception; not tested here:
   `mcp-publisher validate` (github.com release downloads are blocked in this sandbox; the workflow runs it first).

## New ideas, best first
1. **Exchange status log ("Is Coinbase down?").** The site already listens to Coinbase, Kraken and Binance
   public feeds. A one-minute cron Worker (about 43,200 requests a month, under 0.5% of the Workers Paid allowance)
   records when an exchange's public feed stops answering or its price leaves the other two by more than a set
   gap, and one `/status/` page shows the live state and a dated history. People search this during every outage,
   and reporters need timestamps. One page, not a new URL family (goal 1). Unconfirmed: search demand for
   "is <exchange> down" (not measured; Keyword research would settle it). Needs the owner's yes (new Worker).
2. **In-app MCP directories.** After the registry listing: Claude's Connectors Directory and ChatGPT's directory
   are where users connect with one click; both are reviewed submissions through each vendor's developer portal.
   /mcp already has tool titles and read-only annotations. A session can draft every answer; the owner submits.
3. **Awesome-list finder.** Extend `scripts/outreach-scan.mjs` with a GitHub repository search for curated lists
   (crypto widgets, crypto APIs, remote MCP servers) that name a competitor but not this site, and print the one
   line the owner would add in a pull request. GitHub's anonymous search already works from the weekly runner.
4. **"Cite this figure" on tables.** A small copy button beside dated figures (monthly closes, 52-week range,
   price at a moment) that copies the figure, its date, its source exchange and the permalink. Writers who quote
   a number paste the link with it: earned links without asking. Front-end only; check the app.js budget first.
5. **Bluesky account for the weekly report.** The owner opens an account with Bluesky's Automation label; the
   Bell Worker posts one line and the report link each Monday (app password as a Cloudflare secret, not GitHub,
   because workflows here hold no secrets). Bluesky asks bots to label themselves and to reply or like only when
   tagged; this posts to its own feed only.
6. **Lost and unlinked mentions, monthly.** A routine searches the web for the site's name and its old 2018-2022
   addresses, lists pages that mention it without a link or link to a dead old path, and drafts a short note for
   the owner. Read-only; the owner sends.

## Dropped
- Tool-annotation pass for /mcp: already done (titles, readOnlyHint, openWorldHint in `functions/mcp.js`).
- Smithery: stopped taking new servers on 31 Oct 2026 (directory pages, not Smithery's own).
- Paid directory slots (mcp.so $39, Glama boosted listings): paid placement, not earned discovery.
