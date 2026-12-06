# New Claude capabilities, and original features they make possible (2026-12-06)

Sources: claude.com/changelog (Nov 9 to Dec 2, 2026), Claude Platform release notes (to Dec 3), the Claude API
reference bundled with Claude Code (models, prices, server tools; cached Nov 3). Originality was checked with two web
searches on Dec 6 (results summarised per idea). "Not found" means two searches didn't turn it up, not proof that
nobody does it.

## What changed in Claude that this site can use

| Change | Date | Why it matters here |
| --- | --- | --- |
| **MCP servers can deliver skills** (beta; on by default on Pro/Max/Ultra, Claude Code 2.1.331+) | Nov 24 | Our `/mcp` server can ship instructions with its tools, so every Claude user who adds the connector gets them |
| **MCP tools can start background tasks**; Claude picks up the result when it's ready (GA) | Nov 24 | A tool call can outlive the chat turn: "tell me when ETH falls under $3,000" becomes possible inside Claude |
| **MCP elicitation** GA: a server can pause a call to ask the user through a form or a link | Nov 24 | Ambiguous requests (which "GRAM", which threshold) get a form instead of a guess |
| **Install a Claude artifact as a desktop app** (beta, Mac/Windows) | Nov 24 | A ticker built as an artifact can live in its own window |
| **Claude Haiku 5.5**: $0.10 / $0.50 per million tokens; Message Batches at 50% off | (current) | Classifying a few hundred short texts a week costs cents |
| **Web fetch with citations and `allowed_domains`**; structured outputs | (current) | Extract one number from an official page with a citation, in a fixed schema |
| **Managed Agents**: scheduled deployments, outcomes graded by a rubric, now also on Amazon Bedrock | Dec 1 | A weekly job that must meet a checklist, without hosting a loop |
| Claude Fable 5.2 (Nov 9), Opus 5.5 (default), Sonnet 5.5; fast mode for Fable 5.2 | Nov | Not needed for these ideas; Haiku/Sonnet are enough |

The site's rules still apply to everything below: no AI-written filler on pages, no predictions, no fake or invented
numbers, no new URL families until Google indexes more of the site, nothing paid or server-side without the owner.
So Claude is used where it **selects, extracts or checks**, and every number a visitor sees comes from code.

## Ranked ideas

| # | Idea | Claude used for | Originality check (Dec 6) | Needs the owner? |
| --- | --- | --- | --- | --- |
| 1 | **Claim Check** (coin pages and home): paste a claim such as "SOL is up 300% this year" or "BTC never fell 50% after a halving"; the page answers True / False / Depends-on-the-start-date with the exact closes, dates and exchange. Its distinctive part is the **cherry-pick detector**: "true from 12 Mar, but from any start in the 30 days around it the change ranges from +41% to +310%". | Offline only: Haiku 5.5 in a batch writes a few hundred real-sounding claim phrasings as **test fixtures** for the deterministic parser (the page itself runs no model). The `/mcp` server gets a `check_price_claim` tool so Claude can do the same in chat. | A hackathon bot (Chain Chatters) checks claims about ETH's *current* price; Ground MCP checks single prices for agents. Not found: checks of *performance over a period*, or cherry-pick ranges. | No (the box sits on existing pages; the fixture batch can be run in a session) |
| 2 | **Watch it in Claude**: an MCP tool `watch_price` starts a background task ("tell me when ETH falls under $3,000 or in 24 h, whichever is first"); when it fires, Claude shows the result in the user's chat. Elicitation asks for anything missing (coin, level, deadline) with a form. | MCP tasks + elicitation (both new, Nov 24) | Not found: price-watch tasks over MCP. CoinGecko, CoinPaprika, CoinStats and CoinMarketCap MCP servers are request/response only. | **Yes**: needs a Cloudflare Worker with a Durable Object alarm (or Cron + KV) to hold the watches |
| 3 | **"Answer like an auditor" skill over MCP**: a skill delivered by `/mcp` that tells Claude how to answer price questions: give the close with its date and exchange, say which figures are live and which are daily closes, separate the coin's own move from the market's, never predict, and link the coin page as the source. | Skills over MCP (beta, Nov 24) | CoinGecko and CoinPaprika ship Agent Skills, but theirs teach coding agents their API. Not found: a skill about *how to answer* and cite. | No, but read the skills-over-MCP spec first (not yet checked) |
| 4 | **Release markers on the coin chart**: small ticks on each coin's 1-year chart where its main client shipped a release (from the GitHub Releases API: tag, date, link), with security releases marked. A visitor sees whether a big move lined up with an upgrade. | Once, to propose each coin's official client repository with a citation (web fetch limited to the project's own domains); a person checks the list. Release type comes from semver and the "security" label, not from a model. | Not found: protocol releases overlaid on crypto price charts. | No (repo list reviewed in a PR) |
| 5 | **The release reaction table** for the Bell Brief: for each recurring U.S. release (CPI, jobs, FOMC statement), a dated table of what Bitcoin did in the 60 minutes after each one, and the headline figure itself (e.g. "CPI 2.9% year on year, prior 3.1%") with a link to the official release. U.S. federal publications are public domain, so this needs no news licence. | Structured outputs + web fetch restricted to `bls.gov`, `bea.gov`, `federalreserve.gov` to extract the one headline number, with citation; the reaction numbers are computed from Coinbase 1-minute candles. | NewsVsPrice measures coin reactions to *news stories*; not found: official U.S. releases with the released figure and BTC's reaction, from public-domain sources. | Extraction needs a Claude API key in a job (CI forbids secrets today) or a scheduled Claude task; the reaction table alone needs nothing |
| 6 | **Supply verification ledger**: each coin page says "Supply checked against the project's own explorer on 1 Dec: agrees" (or "differs by 3.4%", with both sources). The weekly check also fills today's gaps (LTC, POL, GRAM, SKY, JUP and TURBO aren't in CoinLore's top 1000). | A scheduled Claude task (no API key needed) fetches each project's official supply page with citations and records `content/supply-checks.json`; a script validates and publishes only numbers. | CapTicker reads supply from chains and marks estimates. Not found: a public, dated check per coin with both sources shown. | Blocked until the scheduled tasks have repository access (owner, open since Nov 12) |
| 7 | **New-listing onboarding agent** (behind the scenes): when Coinbase or Kraken lists a coin, a Managed Agents scheduled deployment drafts the registry entry (name, sector, supply source, logo and its licence) as a pull request, graded against a rubric (every field has a source link; no field guessed). | Managed Agents: scheduled deployment + outcome rubric | Internal tooling; originality not relevant. | **Yes**: Managed Agents bills session time; and new coin pages wait for the indexing hold |
| 8 | **Desk app via Claude**: a published Claude artifact that shows the visitor's watchlist from public exchange feeds and can be installed as a desktop app from Claude. | Artifacts installable as apps (beta) | Not checked whether an artifact may open exchange WebSockets; unverified. | Check feasibility first |

Not included because they already exist elsewhere (found Dec 6): a "why did it move" split into market, sector and
coin parts (CapTicker, Farlens, CycleLens Forensics, sigstar); fingerprinted, publicly graded AI briefs (CoinGraph);
crypto MCP servers with prices and history (CoinGecko, CoinPaprika, CoinStats, CoinMarketCap).

## A technique worth reusing: the model writes tests, not text

Ideas 1 and 5 use the same pattern: Claude never writes what visitors read. It writes **inputs for checks**
(claim phrasings for the parser's tests) or **extracts one figure with a citation** that a script then validates
against a schema and range before publishing. This keeps the "no AI filler" decision intact while still using what
Claude is good at.

## Owner decisions this raises
1. A Cloudflare Worker with a Durable Object (or Cron + KV) for "Watch it in Claude" (idea 2).
2. A Claude API key for build-time extraction (idea 5), which also needs an exception to the "no secrets in workflows"
   lint rule; or run the extraction from a scheduled Claude task instead.
3. Managed Agents spend for the onboarding agent (idea 7), and when coverage may grow past 114 coins.
4. Repository access for the scheduled tasks (unblocks idea 6 and the existing queue).
