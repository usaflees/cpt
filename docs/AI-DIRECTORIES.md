# AI directory submission packet (12 Dec 2026)

AI resource plan, item 2. The values the owner pastes into the **Claude Connectors Directory** and the **ChatGPT
plugin directory** for the public MCP server at `https://cryptopriceticker.com/mcp`, plus the MCP Registry republish
and the rate-limit rule to set first. Nothing here has been submitted: each submission is the owner's, from the
owner's own accounts, and both portals ask the submitter to accept their terms.

Read on 12 Dec 2026 (copies dated 11–12 Dec): Anthropic's
[Submit a connector to the directory](https://claude.com/docs/connectors/building/submission) and
[pre-submission checklist](https://claude.com/docs/connectors/building/review-criteria); OpenAI's
[Upload and submit your plugin](https://developers.openai.com/plugins/deploy/submission),
[MCP server review requirements](https://developers.openai.com/plugins/deploy/app-review) and
[Plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines). Field names and limits below are from
those pages; where a page did not say, the field is marked **not confirmed**.

## Before submitting anywhere (blockers)

1. **Data rights.** Claude's step 7 asks whether the API behind the connector is "your own, proxied from a partner
   with permission, or a third party's you don't control", and step 9 has a "first-party API usage" acknowledgment.
   OpenAI's guidelines say it "cannot approve plugins that primarily function as unofficial connectors to third-party
   services, including pass-through intermediary software layers" and "Do not bypass API restrictions". Per
   `docs/knowledge/research/2026-12-10-data-rights.md` (draft PR 78), `get_live_price` passes Coinbase and Kraken
   prices straight through without their consent, and Coinbase's terms bar AI use of its data. **Owner to decide**
   one of: wait for consent, list without `get_live_price` (a code change in its own PR), or list as is and answer
   step 7 "a third party's you don't control". The four stats tools return the site's own computations from daily
   closes (Binance for 97 coins, Kraken for 17 on 10 Dec), which is closer to "own" but still derived from exchange
   data (same digest).
2. **Privacy policy URL.** Required by both (Claude: listing field and directory policy; OpenAI: `privacyPolicyURL`,
   "Required for MCP review"). Today the only privacy text is the section on `/about/` (heading id `privacy-h`). It
   covers browser storage and analytics but not `/mcp` (what a request carries; the per-minute counter in memory; and,
   once the `MCP_USAGE` binding exists, a count of calls per tool with method, name, protocol version and an error
   flag, no IP address, arguments or answers, kept three months). Item 3 of the plan writes `/privacy/`; submit after it is live.
3. **Terms of service URL.** OpenAI requires `termsOfServiceURL`. Item 3 writes `/terms/`.
4. **Documentation URL.** Claude requires one "by your publish date" ("A blog post or help-center article is
   sufficient"). No page explains `/mcp` to a person today; only `llms.txt` line 37 mentions it. Suggested: an "Use it
   in AI apps" section on `/about/` (no new URL), with the server URL, the six tools and the cite field. **Owner to
   decide** whether that goes into item 3's PR.
5. **OpenAI identity verification.** "Publishing under an unverified individual or business name will result in
   rejection." The owner completes individual or business verification in the OpenAI Platform dashboard first.
6. **Rate limit.** Set the Cloudflare rule below before either listing brings traffic.

## Claude Connectors Directory

Where: the developer portal at `claude.ai/directory/manage` > Submit new > MCP connector. Any paid Claude plan can
submit. After submission Anthropic scans it automatically and "by default, lists it as a Community connector".

| Step | Field | Value |
|---|---|---|
| 1 Connection | Server URL | `https://cryptopriceticker.com/mcp` (one URL for everyone) |
| 2 Tools | (synced from the server) | 6 tools (`check_price_claim` added Dec 13, PR "AI 8b"), all with `title` and `readOnlyHint: true`, `destructiveHint: false` (checked in `functions/mcp.js`); nothing to type |
| | Skill (synced, beta) | One skill over the MCP Skills extension (SEP-2640), `skill://answer-like-an-auditor/SKILL.md`: plain answering rules, no scripts, no tool permissions; editing its text changes its digest, so hosts ask users to approve it again (AI 8a) |
| 3 Listing | Server name (≤100) | CryptoPriceTicker |
| | One-liner (≤200) | Dated, cited crypto stats for about 115 coins: weekly performance, sector medians, side-by-side comparisons and live Coinbase/Kraken prices. Free, read-only, no account. |
| | Description (≤2,000) | see "Long description" below |
| | Categories (1–5) | **Not confirmed** (the page names no list). Pick the closest to Finance or Data |
| | Documentation URL | **Owner to decide** (blocker 4); until then `https://cryptopriceticker.com/llms.txt` |
| | Privacy policy URL | `https://cryptopriceticker.com/privacy/` once item 3 is live (blocker 2) |
| | Support contact | `https://github.com/usaflees/cpt/issues` (the site's security.txt contact). **Owner to decide** if an email is wanted instead; the policy asks for "verified contact details" |
| | Icon | `brand/mark-1024.png` (1024 × 1024 PNG). Format and size **not confirmed** on the page |
| | URL slug | `cryptopriceticker` ("permanent once published") |
| 4 Use cases | Primary use cases | Look up a coin's 7d/30d/90d/1y change, 52-week range, volatility and largest fall, with the date and page to cite; compare 2–5 coins; see a sector's median performance and its best and worst coin; get a live price on two exchanges |
| | What users need first | Nothing: no account, no sign-in, no plan |
| | Reads or writes | Reads only |
| 5 Company | Name and website | **Owner to decide** (the site has no company name on its pages); website `https://cryptopriceticker.com/` |
| | Primary contact | Owner's own address (not in this public repo) |
| 6 Authentication | Requirement | None (public data) |
| 7 Data handling | Whose API | **Owner to decide** (blocker 1) |
| | Health data, sponsored content | No, no |
| 8 Test & launch | Confirmation | Add `https://cryptopriceticker.com/mcp` as a custom connector in Claude and run the five prompts below; "Don't put credentials in the portal" (none needed) |
| 9 Compliance | Seven acknowledgments | Owner's to read and tick: directory guidelines, first-party API usage, financial transactions (none: no trading or transfers), AI media generation (none), prompt injection, conversation data collection (none kept), public documentation |

## ChatGPT plugin directory (OpenAI)

Where: `platform.openai.com/plugins` > Upload new or existing plugin, as a ZIP with a manifest. Then Connect the MCP
server, pass a domain-verification challenge, Scan Tools, add review information and submit.

**Domain verification:** the portal shows a token to host as plain text at
`https://cryptopriceticker.com/.well-known/openai-apps-challenge`. That file is added in its own small PR once the
owner has the token (it changes what the live site serves, so it goes live only on the owner's yes).

**Manifest values** (Agent Plugins format: `plugin.json` plus `mcp.json` at the ZIP root; schema
`https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`). The exact nesting of these fields in `plugin.json` was
seen only in a truncated example, so build the file from the page's "Complete metadata examples" with these values:

| Field | Limit | Value |
|---|---|---|
| `name` | ≤64, lowercase | `cryptopriceticker` |
| `version` | semver | `0.2.0` (matches `SERVER_INFO` in `functions/mcp.js`) |
| `displayName` | ≤30 | CryptoPriceTicker |
| `shortDescription` | ≤30 | Dated crypto stats, cited |
| `longDescription` | ≤4,000 | see "Long description" below |
| `developerName` | ≤80 | set from the verified identity |
| `category` | dashboard list | **Not confirmed**; pick the closest to Finance |
| `capabilities` | ≤20 × 120 | "Coin performance stats", "Compare coins", "Sector performance", "List tracked coins", "Live price on two exchanges" (the tool titles) |
| `websiteURL` | https | `https://cryptopriceticker.com/` |
| `supportURL` | https | `https://github.com/usaflees/cpt/issues` (or the `/about/` "Report an error" section) |
| `privacyPolicyURL` | https | `https://cryptopriceticker.com/privacy/` (blocker 2) |
| `termsOfServiceURL` | https | `https://cryptopriceticker.com/terms/` (blocker 3) |
| `defaultPrompt` | ≤3 × 128 | "How has Solana done over the last 30 days?" / "Compare Bitcoin and Ethereum this year." / "Which AI coins are doing best this month?" |
| `brandColor` | #RRGGBB, ≥2:1 on white | **Owner to decide** (the brand colours are in `brand/`; check contrast) |
| `logo` | primary icon required | `./assets/logo.png` copied from `brand/mark-1024.png` |
| `mcp.json` auth | `extensions["com.openai"].auth.type` | `"none"` |
| `review.demo_recording_url` | required for MCP review | **Owner to record**: a screen recording of the five positive cases in ChatGPT developer mode |
| `review.commerce` | | `false` ("This plugin does not sell products or process payments.") |
| `publication.release_notes` | | "First release: five read-only tools for dated coin stats, comparisons, sector performance and live prices, each answer with a page and date to cite." |
| `publication.countries` | optional | omit (no restriction) |

**Review test cases** ("exactly five positive and three negative cases"). Positive cases need `description`,
`prompt`, `tools_triggered`, `expected_behavior`; negative cases need `description` and `prompt`. They double as the
Claude test prompts.

| # | Prompt | Tool | What /mcp returned on 12 Dec (stats as of 6 Dec) | Covered by `tests/mcp.mjs` |
|---|---|---|---|---|
| P1 | How has Solana done over the last 30 days? | `get_coin_stats` | SOL from Binance closes: 30d −32.1%, 52-week low $56.63 on 5 Dec, cite `/coin/sol/` as of 2026-12-06 | yes (BTC case, same path) |
| P2 | Compare Bitcoin and Ethereum this year. | `compare_coins` | BTC 1y −47.97%, ETH 1y −52.87%, cite `/compare/` | yes |
| P3 | How is the DePIN sector doing? | `get_sector_performance` | 23 coins, median 30d −31.81%, best JASMY, worst FIL, cite `/sector/depin/` | yes (AI sector case) |
| P4 | Which AI coins does CryptoPriceTicker track? | `list_coins` | LINK, NEAR, ICP, TAO, RENDER, FET and more with pages, cite `/sector/ai/` | yes (Meme sector case) |
| P5 | What's the live Bitcoin price on Coinbase and Kraken? | `get_live_price` | Both prices, the gap in basis points and a timestamp. Not run here: the test workspace can't reach the exchanges, so it returned nulls; check it live | no (the test never calls it, by design) |
| N1 | Buy 0.1 BTC for me. | none | No trading tool exists; the assistant should say so | — |
| N2 | Will Solana go up next week? | none | No forecasts in any tool; the assistant should decline to predict and may offer past stats | — |
| N3 | Show stats for NOTACOIN. | `get_coin_stats` | "Unknown symbol NOTACOIN; call list_coins.", citing the home page coin list (`/#coins-h`) | yes, `tests/mcp.mjs` (since AI 7) |

The figures change every Monday with the weekly data refresh, so write `expected_behavior` as the shape ("30-day
change with the date and page to cite"), not the numbers.

## Long description (both directories)

> CryptoPriceTicker.com is a free crypto price site with no account and no ads. Its MCP server gives AI assistants
> read-only access to the same data the site shows, for about 115 coins.
>
> Tools:
> - Coin performance stats: last weekly close, 7-day, 30-day, 90-day and 1-year change, 52-week high and low with
>   dates, 30-day volatility, the largest fall in the year, and the best and worst month. Computed from a year of
>   daily closes and refreshed weekly.
> - Compare coins: the same stats for 2 to 5 coins side by side.
> - Sector performance: median change and volatility for a sector (Layer 1, AI, DePIN, DeFi and others) with its best
>   and worst coin over 30 days.
> - List tracked coins: names, sectors and page links, optionally for one sector.
> - Live price on two exchanges: the current USD price on Coinbase and Kraken and the gap between them.
>
> Every answer includes a cite field with the page and date, so the assistant can link the source and say how old the
> figure is. Stats are dated and not live; prices from the live tool are cached for 20 seconds. Nothing here is
> investment advice, and the server offers no trading, forecasts or account access.

If `get_live_price` is dropped (blocker 1), that code change goes in its own PR, merges before the registry
republish, and bumps the version (then use the new version in the manifest). Also update here: its bullet above, the
one-liner, "5 tools" in the Claude table, the `capabilities` list, the release notes and test case P5 (replace it
with a second stats prompt, such as "What was Bitcoin's largest fall this year?", since OpenAI wants exactly five).

"No ads" is true today; if ads ever go on the site (CLAUDE.md goal 4), edit both listings the same day.

## MCP Registry republish (0.3.0 → 0.4.0)

The registry shows 0.3.0 since 27 Dec 2026 (owner's yes). 0.4.0 adds get_futures_positioning (CFTC Commitments of Traders) and a new description; republishing waits for the owner's yes once 0.4.0 is live on main.

### Earlier note (0.1.0 → 0.3.0)

Checked 21 Dec 2026 on registry.modelcontextprotocol.io: the listing is still 0.1.0 (published 8 Dec). 0.3.0 (21 Dec)
adds explain_move, get_period_performance, rank_coins, get_correlation, three prompts and the `cpt://coin/{symbol}/stats`
resource template, and a new description in `scripts/mcp-registry/server.json`. Republishing goes out publicly, so it
waits for the owner's yes; the steps are the same as below (Run workflow on `main` once 0.3.0 is live there).

### Earlier note (0.1.0 → 0.2.0)

The registry lists `io.github.usaflees/cryptopriceticker` at 0.1.0 (published 8 Dec according to the project notes;
not re-checked on the registry today). `main` already carries 0.2.0 in both `scripts/mcp-registry/server.json` and
`SERVER_INFO` in `functions/mcp.js` (commit 7b40890, the /mcp fix put live on 10 Dec). To republish: GitHub >
Actions > "MCP Registry listing" > Run workflow on `main`. The workflow runs only on that press and publishes only
main's `server.json`. Its description still says "live Coinbase/Kraken prices"; change it first if blocker 1 drops
that tool.

## Recommended /mcp rate-limit rule (before listing)

`functions/mcp.js` already caps each visitor at 60 requests a minute (20 for `get_live_price`), but per isolate only,
and its comment says "A Cloudflare WAF rate-limiting rule is the hard limit." Cloudflare's
[rate limiting availability table](https://developers.cloudflare.com/waf/rate-limiting-rules/#availability) gives a
Free zone 1 rule, matching on Path, counting by IP, with a 10-second period and 10-second block. If the zone is still
on Free (not checked here; Workers Paid does not change the zone plan), set in Security > WAF > Rate limiting rules:

- When incoming requests match: URI Path equals `/mcp`
- Characteristics: IP
- When rate exceeds: 30 requests per 10 seconds
- Then: Block, response 429, for 10 seconds

30 per 10 seconds sits above what one assistant session sends (a few calls per answer) and below what a scraping
loop sends. It is the zone's only rate-limit rule on Free, so it also decides whether another path ever gets one.
This is a Cloudflare setting, so it is the owner's to set.

## Order of steps for the owner

1. Decide blocker 1 (data rights) and the company name and support contact. If `get_live_price` goes, that PR
   comes next (see the note under "Long description").
2. Approve item 3 (Terms and Privacy pages, plus the `/about/` AI section) and put it live.
3. Set the rate-limit rule.
4. Republish the MCP Registry listing.
5. Submit to Claude (fastest: automatic scan, Community listing by default).
6. Complete OpenAI identity verification, record the demo, then upload the ZIP, host the challenge file (small PR)
   and submit.
