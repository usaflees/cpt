# Work queue

Take the **first item under Ready** that has no open pull request and build only that, as a draft pull request (recipe:
`docs/knowledge/CLAUDE-CODE-WORKFLOW.md` §2). It goes live when the owner says so (`.claude/skills/go-live/SKILL.md`). To ask for something, add a line under Ready (or tell any chat
"queue: …"). The scheduled tasks that used to take items from here can't write to the repo (`docs/DAILY-TASKS.md`), so a thread
does it. Tick an item in the pull request that builds it.

Item format: `- [ ] Title. What: … Done when: … Needs: …` (keep each item small enough for one run).

## AI resource plan (one item at a time, draft pull request only)
Order set 10 Dec 2026 from the plan "CryptoPriceTicker as an AI resource" (task thread of 8 Dec). The daily routine meant
to build these is off (no repository access), so threads do, on `claude/ai-<YYYY-MM-DD>` branches, one **draft** pull request a day, titled "AI <n>: <item>":
- Take the first item that is unticked, has no open or merged pull request titled "AI <n>:", and whose "Needs" are met
  on `main`. Stop without building when 3 "AI" draft pull requests are already open (the owner hasn't caught up).
- Build only that item, touching only the files it names plus generated output, notes and this queue. Unlike the
  daily build, these items may change `scripts/`, `functions/`, `tests/` and `_headers` when the item names them,
  because nothing merges: the owner reviews every draft (CLAUDE.md's off-limits rule exists to stop unreviewed changes).
- Never merge, push to `main`, submit to a directory, join a program, send anything or change a Cloudflare, GitHub or
  account setting: each waits on the owner's yes. Tick the item here in its own pull request.

- [x] **1. Data-rights digest (gate for any paid tool or licensing).** Live 13 Dec (PR 78): `docs/knowledge/research/2026-12-10-data-rights.md`. Sending the requests is the owner's. What: start from what is already known
  (research/2026-11-08-competitor-gaps-and-news.md, fact `exchange-data-terms`: Coinbase's "Derived Works", OKX and
  Binance restrict even free public display; Kraken has no market-data licence). Re-read each source's current terms
  (Coinbase Exchange, Kraken, Binance, CoinLore, DefiLlama, CoinMarketCap, the federal release agencies) and record per
  source, with a dated quote and link: free display, server-side fetching (as `/mcp` get_live_price does), selling
  derived figures per call, and licensing pages to AI collectives. List the licensed alternatives with any published
  price (CoinMarketCap tiers, Coinbase's authorised redistributors) and draft, for the owner to send, a short consent
  request to Coinbase and Kraken. File: `docs/knowledge/research/<date>-data-rights.md`; update fact
  `exchange-data-terms`. Mark anything not confirmed on the source's own page. Done when: every source has a verdict
  per use, `kb.mjs --check` passes. Needs: nothing (reads only; sending the request is the owner's).
- [x] **2. Directory submission packet.** Live 13 Dec (PR 79): `docs/AI-DIRECTORIES.md`. What: `docs/AI-DIRECTORIES.md` with the exact values the owner pastes into the
  Claude Connectors Directory and the ChatGPT apps directory (name, short and long description, server URL, auth: none,
  tool list with hints, 5 test prompts with the answers /mcp gives today, privacy and terms URLs, logo file), the MCP
  Registry 0.2.0 republish step (workflow `mcp-registry.yml`), and the recommended /mcp rate-limit rule before listing.
  Read each directory's current submission page first; mark fields not confirmed. Done when: every field has a value or
  "owner to decide", test prompts are checked against `tests/mcp.mjs`. Needs: nothing.
- [ ] **3. Terms of use and Privacy pages (draft wording for the owner).** Built 13 Dec, waiting for the owner to read it (PR 82). What: `/terms/` (no warranty, not
  financial advice, data sources and their terms from item 1, acceptable use of /mcp, contact) and `/privacy/` (the
  About page's privacy section expanded: no accounts, what stays in the browser, Cloudflare and Google Tag Manager on
  consent), linked in every footer. Plain words, no legal boilerplate copied from other sites. The pull request says
  the wording, and adding these two URLs, are the owner's to approve. Done when: both pages pass seo-lint and QA. Needs: item 1.
- [ ] **4. Fix the 20 supply gaps.** What: for each coin the identity watch lists as more than 25% apart from
  CoinMarketCap (fact `coin-supply-coinlore-vs-cmc`), find the correct circulating supply on the project's own page or
  explorer, and correct it in a way the weekly data refresh keeps (read how the refresh writes supply in
  `assets/coins.js` first; an override with source and date per coin). Done when: the identity watch shows 0
  unexplained gaps, QA passes. Needs: nothing.
  Part done, live 14 Dec (PR 83): 21 gaps that day; 10 corrected from the project's
  own figures in `content/supply-overrides.json`, which the refresh applies and the watch counts as explained. 11 left
  listed (ARKM, ASTER, ENA, HYPE, METIS, MORPHO, ONDO, PYTH, SEI, STRK, ZK): no figure on a primary source we could read.
  28 Dec: 45 more supplies come from the projects' own sources, ENA, HYPE, ONDO, PYTH and STRK among them. Left unticked
  until ARKM, ASTER, METIS, MORPHO, SEI and ZK are corrected or explained. The weekly refresh notes now flag overrides whose figure is
  over 90 days old (by `asOf`) and ones past their own `recheck` date.
- [x] **5. Bell Brief edition archive.** Live 14 Dec with the Worker redeployed (PR 85). What: `scripts/bell-worker/index.mjs` also writes each edition under a dated
  KV key and `functions/bell.js` serves the last 60 as `/bell?history=1` (no new page). The site's own record of what it
  said and when, the base for a paid release-history tool. Done when: tests cover the key format and the cap, QA passes.
  Needs: the owner's yes to redeploy the Worker after merge.
- [ ] **6. Release reaction table (was "idea #5, data part").** What: BTC's change 5, 15 and 60 minutes after each CPI,
  jobs report and FOMC statement of the last 12 months, release times from the agencies' published calendars and moves
  from Coinbase 1-minute candles, committed as `content/release-reactions.json` and shown in the home Bell Brief
  section. Done when: every row recomputes from the candles in a test, QA passes. Needs: Coinbase's consent (item 1's verdict: its terms bar this without it).
- [x] **7. /mcp polish from the 8 Dec review.** Live 14 Dec (PR 84). What: error answers carry a cite to the page that lists valid input;
  notifications check `Mcp-Method` like requests; a short "Using the /mcp tools" section in `llms.txt` with three
  example calls. Done when: `tests/mcp.mjs` covers each, QA passes. Needs: nothing.
- [x] **8. Skill over MCP and Claim Check.** The two items of that name under Ready, in that order, as draft pull
  requests. Halves: [x] Skill over MCP (8a), live 14 Dec (#86). [x] Claim Check (8b), live 14 Dec (#87).

## Ready
**Design plan (owner, 28 Dec: "All seven, in order").** Seven batches, stacked in one draft pull request (#116, which lists each one's last commit), built by one thread; each goes live on its own yes.
- [x] 1. Numbers you can trust (28 Dec). Decisions: `docs/knowledge/DECISIONS.md`; test: `tests/numbers.cjs`. Going live also means
  redeploying the `cpt-bell` Worker from `main`: it bundles `scripts/lib/format.mjs` and `bell-html.mjs`, and would bring back "am ET" and hyphen minus signs.
  Open: right logos for BEAM, STRK and STX, and new share pictures for those three and the Gaming and Layer 2 pages (batch 6; until then they use the site-wide one).
- [x] 2. Buttons that look like buttons (28 Dec). Test: `tests/controls.cjs`.
- [x] 3. Calmer motion with a pause button (28 Dec). Test: `tests/motion.cjs`. Open: a pause button inside the scrolling widget.
- [x] 4. Shorter pages, answer first (28 Dec). Test: `tests/folds.cjs`. Going live also means redeploying the `cpt-bell` Worker from `main`: it stores ready-made
  HTML from `scripts/lib/bell-html.mjs`, so the next edition would bring back the old heading and the "BTC —" pills. The same holds for batch 5.
- [x] 5. Text you can scan (28 Dec). Test: `tests/textsize.cjs`.
- [x] 6. Graphics (28 Dec). Tests: `tests/heatmap.cjs`, `tests/chart.mjs`. Open: the owner picks the share picture (two samples); then `scripts/build-og-images.cjs` redraws all of them.
- [x] 7. Next steps on every page (28 Dec). Test: `tests/next-steps.cjs`. Open: a public contact email, which is the owner's choice.

Ranked 27 Dec 2026 after the history review (`docs/knowledge/research/2026-12-27-history-review.md`): wrong numbers and privacy first, then
checks that would have caught our past failures, then features people search for.

- [x] **1. One exchange decides a coin's 24 h change.** Live 28 Dec (PR 102). The busiest exchange heard from sets the change and range, the
  flashes and the alerts, until it has been quiet for 2 minutes or a busier one starts sending (`applyTick` in `assets/app.js`, `tests/one-exchange.cjs`); /about/ says so. PR 59 and 67
  touch alerts and must merge `main` first.
- [x] **2. Sync link: carry the portfolio after `#`.** Live 28 Dec (PR 102), in `assets/home-plus.js` with `tests/synclink.cjs`. Asks before replacing
  saved holdings; old `?w=&b=` links still work.
- [x] **3. Checks that notice stale data and jobs that did nothing.** Built 28 Dec. The Live check fails when the first coin page's data date is more than 9 days
  old (PR 107; the Bell Brief run skips it); the mirror and IndexNow jobs warn when they publish or confirm nothing (PR 108).
- [x] **4. Layout-shift and phone checks in the QA run.** Built 28 Dec. `tests/layout-shift.cjs` loads ten pages at 375 px with a slow phone's processor and network,
  scrolls to the end and fails above 0.05, naming what moved; `tests/axe.cjs` also scans every page type at 375 px.
- [ ] **6. Confirm the Bell Brief's figures.** The fixes for missing Bitcoin figures and BLS release times (28 Dec) are in `scripts/lib/bell-core.mjs`, which the
  `cpt-bell` Worker carries a copy of, so it has to be redeployed from `main` once they merge (header of `scripts/bell-worker/wrangler.toml`). Done when: editions
  from after that deploy show a Bitcoin figure beside each release.
- [x] **5. Make room in `app.min.js` and `app.min.css`.** Built 28 Dec. The heatmap is in `assets/heatmap.js` and `assets/heatmap.css`, which only `/heatmap/` loads: 6.4 KB off the script and
  2.6 KB off the styles of every other page, budgets lowered to 88 and 79 KB. Market TV's styles (1.7 KB) stay in `app.css`: the home page uses them.
- [x] **Alert receipts and a delivery self-test (owner, Dec 2).** Live 28 Dec with phone alerts (PR 67, which includes PR 59), on the owner's "Put all four live" (26 Dec). What: every alert that fires leaves a receipt
  (when the price crossed, when the alert was shown, which feed, the delay between them) in the alert history, and a
  "Send me a test alert" button checks sound, notification permission and, once PR #59 is live, push delivery, then
  says which step failed. Needs: build on PR #59 (alerts engine) after it merges; don't duplicate its push code.
  Done when: a test alert shows a receipt with a measured delay, a blocked permission names the fix, QA passes.

- [ ] **Widget-only bundle for /embed/.** Measured 1 Dec on the live grid widget: 66 KB transferred from our origin
  (app.js 40 KB, app.min.css 18 KB, coins.js 6 KB, document 3 KB, Brotli; app.js is about 10 KB smaller since PR 80, so measure again). What: widgets load the whole site bundle inside other people's pages, and caches are per site, so every embedding site's visitors pay that again.
  Build `assets/embed.js` + `assets/embed.css` with only the widget markup, the feeds for the shown coins and the
  formatting (move shared code into a small module both files load, or duplicate the ~3 KB of helpers). Done when:
  /embed/ transfers ≤ 15 KB of JS+CSS gzip, the three layouts and three themes look the same (screenshots before/after),
  widget tests and full QA pass, and the site's own pages are unchanged.

- [ ] **All-time high on coin pages (keyword research, 1 Dec).** What: the highest daily close in the stored exchange
  history, its date and how far today's close is below it, in the coin performance section and the key-facts sentence,
  labelled with its basis ("highest daily close on <exchange> since <first date>"), "—" where history is too short.
  "<coin> all time high" and "drawdown from ath" are the strongest phrases the pages lack; Coinbase, Binance and
  CoinDesk all show it. Done when: BTC, ETH and two small coins show a verified figure, seo-lint and full QA pass.
- [ ] **Did the new titles and descriptions take? (28 Dec wording pass).** What: after 25 Jan 2027, read in Search Console which pages are indexed
  and which title and description Google shows for them, against `docs/knowledge/research/2026-12-28-titles-readability.md`. Keep figures out of this
  repo. Done when: the research note says kept, changed or too early for each page type. Needs: the owner's Search Console view.
- [ ] **1-year overlay chart on compare pages (keyword research, 1 Dec).** What: an SVG drawn at build time from the
  stored daily closes, both coins rebased to 100, space reserved; then switch compare titles from "Differences & Performance"
  to "Differences & Chart" and the index title to "Coin vs Coin Charts & Performance". "<a> vs <b> chart" and "chart
  overlay" are the top modifiers after every pair. Done when: 20 pages show the chart in all three themes at 375 px, no
  layout shift, budgets hold, QA passes.
- [x] **Server-rendered "$1,000 a year ago" line in the Time Machine (keyword research, 1 Dec).** Built 21 Dec (SEO plan step 11). What: one sentence
  from the stored 1-year change ("$1,000 of <coin> bought on <date> was worth $X at the <date> close"), so the answer
  to "if i invested 1000 in <coin>" is in the HTML, not only after JavaScript. Done when: present on every coin with a
  year of data, "—" otherwise, QA passes.
- [ ] **Bitcoin vs Ethereum vs Solana vs XRP table on /compare/ (keyword research, 1 Dec).** What: one dated table of
  1-year performance, volatility and largest fall for the four, from stored closes, on the existing index page (no new
  URL). Done when: table renders on phones without sideways scroll, QA passes.
- [x] **Claim Check (research/2026-12-06-claude-ideas.md #1).** Built 13 Dec in draft pull request "AI 8b"; its
  stored daily closes (`content/daily-closes.json`) arrive with `node scripts/fetch-coin-stats.mjs --closes-only` or
  the first weekly data refresh after it merges. What: a box on coin pages (and the home page) where a
  visitor pastes a claim about past performance ("SOL is up 300% this year", "BTC never fell 50% after a halving"); a
  deterministic parser reads coin, change, period and direction, and the answer uses stored daily closes: True / False /
  Depends on the start date, with the exact closes, dates and exchange, plus the range of results for start dates within
  15 days either side (the cherry-pick check). Parse failures say what was understood. Add `check_price_claim` to
  `functions/mcp.js`. Test fixtures: a few hundred claim phrasings (may be generated once with Claude Haiku 5.5 in a
  session; commit the fixtures, never call a model from the page). No new URL. Done when: the fixtures pass, wrong or
  unsupported claims never return True, QA passes on the preview.
- [x] **Skill over MCP: "answer like an auditor" (idea #3).** Built 13 Dec as a draft pull request (AI 8a, spec SEP-2640
  read that day); the Claude Code check below needs the owner after deploy. What: first read the skills-over-MCP spec (beta, 24 Nov),
  then have `/mcp` deliver one skill: give closes with date and exchange, say which figures are live, separate the
  coin's move from the market's, never predict, cite the coin page. Done when: Claude Code 2.1.331+ lists the skill
  after adding the connector, and `check-live` still passes.
- [ ] **Release markers on the 1-year chart (idea #4).** What: `content/coin-repos.json` maps each coin to its main
  client repository (proposed with a source link per coin, reviewed in the PR; coins without a clear client are left
  out); the weekly refresh reads the GitHub Releases API (unauthenticated, cached) and the coin page draws ticks with
  tag, date and link; security releases marked from release labels or "security" in the title. Done when: markers show
  on at least 20 coin pages, dates match GitHub, no layout shift, QA passes.
- [ ] **"At this coin's market cap" line on compare pages.** What: one computed sentence each way ("If Solana had Ethereum's market cap, one SOL would be $X"), dated, labelled as
  arithmetic and not a forecast. A phrase people search for with every pair, on pages that exist. Done when: 20 pages show it, seo-lint and QA pass.
- [ ] **Brand page and share images in the current look.** What: `/brand/` lockups, badge and banners, the social preview, `og-image.jpg`, the coin share images and the sector ones
  (which also show the old heading) still use the neon look from before 17 Dec. Done when: every image a shared link shows matches the site.
- [ ] **Read checked supplies automatically.** What: about 30 of the sources in `content/supply-overrides.json` are JSON endpoints; let the weekly refresh read them
  (one small parser per coin, keep the old figure when a source fails or moves more than 10%) and update `supply` and `asOf`. Done when: a dry run updates at
  least 25 coins, a broken source leaves the old figure, `check-refresh` and QA pass.
- [ ] **Small clean-ups, one pull request.** Delete four unlinked images from the repo root that the site serves (`gaps.png`, `tm375.png`, `tv.png`, `tv375.png`, 385 KB), and have the
  crawl test ignore a dropped connection to Google's tag hosts, which failed one run.

## Ideas parked
Offered in earlier sessions and never picked. Kept so nobody re-invents or re-offers them; an idea moves to Ready when the owner picks it.

| Theme | Ideas |
| --- | --- |
| Coming back | "Since you were away" recap; market clock with a calendar file; weekly share card; spoken price updates; browser extension with alerts |
| Checkable numbers | "Where this number came from" on every figure; how-fresh page; exchange status page; holdings maths you can check; price from your own exchange |
| History nobody shows | Flash-wick record; depeg log; recovery calculator; moves-with map; Bell Brief reaction ledger; exchange-gap history and full price download (both need data rights) |
| Busy days | Storm mode (lighter page when markets run hot); crowd against market; a mood index for the empty Fear and Greed strip |
| Being found | Data badges; curated-list finder; monthly mention check; Bluesky account (owner) |
| Needs an owner decision | Which data sources to show; token-unlock dates checked by a person; anonymous "most watched" counts; ETF flows; email alerts |

## Waiting on the owner
- **Only if unattended builds are wanted again: give the scheduled tasks repository access.** Since mid-November the build and SEO tasks
  stop at their access test (git proxy 403) and ship nothing (fact `scheduled-tasks-no-repo`). claude.ai/code → Scheduled tasks → CPT daily build, then CPT daily SEO → Edit →
  Repository → add `usaflees/cpt`.
- **When GA4 (gtag.js) loads (plugin audit, 30 Nov).** Lighthouse mobile, live home: performance 87, TBT 470 ms, of
  which gtag.js is 313 ms even though it already waits for `load` plus idle. Options: (a) keep; (b) load it on the
  first scroll, tap or key press, or after 8 s (visits that leave sooner without touching the page aren't counted);
  (c) load it only after "Accept" (Consent Mode basic). Details: `docs/knowledge/research/2026-11-30-plugin-audit.md`.
- **Access lock-down settings (code live Nov 23, PR #17).** Needs from the owner: the settings in
  `docs/knowledge/ACCESS.md` §3 (ruleset on `main`, Actions limits, account 2FA and token review, fewer connectors
  on Claude sessions).
- **Redirect the 2022 site's remaining old addresses.** Done so far (Nov 2026): `/en/currencies/<coin>` → `/coin/<sym>/`,
  `/en`, `/ru`, `/rss`, and from the backlink audit `/en/crypto-news/*` and `/market-movers` → `/market/`, `/icos` → `/`
  (`docs/BACKLINKS.md`). Still needs from the owner: Search Console → Crawl stats → Not found (404) examples and
  Links → Top linked pages, to find any other old address shapes. Then add rules in the generator block "Old addresses
  that external sites still link to" in `scripts/build-coin-pages.mjs`, only where a matching page exists.
- **AdSense ads (after Google approves the site).** Verification is live (`ads.txt` and the home-page meta tag).
  When AdSense shows "Ready": build ad slots per `docs/NEWS-AND-MONETIZATION.md` §6 (never in the price table,
  heatmap, converter result or widgets; reserved space; loaded after the page), switch consent to Google's
  certified message for EEA/UK/CH, add the ad origins to the CSP and `seo-lint`, and rewrite every "no ads"
  statement (home, footers, FAQ, About, Trust, widgets page, `llms.txt`, brand kit, launch kit).
- **News headlines and AI "why it moved" lines.** Need a licensed headline source, a Cloudflare Worker and an owner
  decision (research/2026-11-08).
- **Exchange market-data terms.** Permission requests to Coinbase and Kraken are drafted in `docs/knowledge/research/2026-12-10-data-rights.md` for the owner to send.
  Decide before the first ad is shown (research/2026-11-08; ads weaken the
  "ad-free" argument under Binance's terms).

## Done
- [x] 2026-12-28 **Live check fails on stale data** (half of Ready item 3). `scripts/check-live.mjs` reads the first coin page's "As of" date and fails when it is more than 9 days old (`scripts/lib/data-age.mjs`, fixtures in `tests/data-age.mjs`, a step in `tests/run.sh`). Freshness matters more from the January 2027 core update on.
- [x] 2026-12-28 **`nofollow` on widget and badge credit links** (owner: "Yes, add the tag"). The builder's snippet, the two on /widgets/ and the links inside the widget; seo-lint checks them.
- [x] 2026-12-28 **Year-to-date section on /market/** (growth research, 28 Dec). The calendar year so far from the previous year's last daily close (the full year through January): Bitcoin and Ethereum, how many coins rose, the median coin, best and worst five, Bitcoin's highest and lowest close of the year, best and worst sector median. HTML budget for /market/ raised to 64 KB.
- [x] 2026-12-06 **Price at any moment, list mode** (PR #62, owner said merge all that pass). A closed panel in the Time Machine box: up to 50 pasted dates or date-times, each line's price or "—" with the reason, and a CSV made on the device (`assets/pricelist.js`, `tests/pricelist.cjs`). Left for later: a local-time option in the single-minute "Link to a moment" box (UTC only there).
- [x] 2026-12-06 **Spike check** (PR #61, owner said merge all that pass). Coin-page box comparing each exchange's minute prices over the last 12 hours: a jump on one exchange only is marked with the others' prices; a market-wide move is not (`assets/spikes.js`, `tests/spikes.cjs`).
- [x] 2026-12-06 **Link to a moment** (PR #60, owner said merge all that pass). Coin-page box: each exchange's one-minute candle for a UTC minute, the gap between closes, and a `#at=` link that opens the page on the same answer (`assets/moment.js`, `tests/moment.cjs`).
- [x] 2026-12-01 **Lost fix restored: GitHub links point to `usaflees/cpt` again (PR #54).** Commit ac3ab720 (Nov 30,
  DECISIONS 2026-11-30) was pushed after its PR (#30) had merged, so it never reached `main`, and the site's footer,
  Trust, About and Accessibility links pointed at `usaflees/CryptoPriceTicker`, which holds only a README while the
  mirror's deploy key isn't set (the workflow skips and passes). Found again in the Dec 1 pending-items pass.
- [x] 2026-12-01 **"Price data by" badge for exchanges and coin projects.** /widgets/ section "For exchanges, coin
  projects and blogs": a brand-only text link and an 88×31 SVG badge (`brand/badge-88x31.svg`), each previewed on dark
  and light backgrounds with a Copy button (existing `data-action="copy"`). Built in an owner session because the
  daily build task is blocked (no repository access since mid-November).
- [x] 2026-11-30 **Weekly market report with a feed** (was under "Waiting on the owner"). `/market/` and
  `/market/feed.xml` are live, rebuilt by the weekly data refresh, with feed autodiscovery on the home page and the
  report. Still open: re-add the Preferred Sources link once Google's tool lists the domain (fact
  `google-preferred-sources-ineligible`, re-check by 15 Jan).
- [x] 2026-11-24 **Eight features in one owner-chat release** (In progress Nov 23). Fiat display currencies (EUR, GBP, CAD, AUD, JPY, INR, BRL, KRW; picker beside $ ₿ Ξ ◎, also in the widget builder); holdings profit and loss (average buy price in My bag and quick view; CSV, sync link, backup); table column choice and the visitor's own watchlist order (▲▼); movers 24 h / 7 d (Binance rolling 7-day open, shared with the 7d column); exchange price gaps on the home page (quotes < 60 s, Binance USDT converted at Coinbase's USDT price); Market TV (`/?tv=1`, wake lock, Esc); Time Machine on coin pages (Binance, then Coinbase, then Kraken's last 720 days; BTC 2018-01-01 close $13,380.00 matches); stream overlay `/embed/?overlay=1`. New: `assets/home-plus.js`, `assets/timemachine.js`, `https://api.kraken.com` in connect-src. A review subagent's 8 findings were fixed before release.
- [x] 2026-11-19 **Backup and restore.** Home menu "Back up my data" / "Restore from a backup file" (`assets/flash.js`): one JSON file with watchlist, holdings, alerts, alert settings and history, theme, currency, density and pin; caches and the cookie choice excluded; foreign files refused; asks before replacing. `tests/backup.cjs` (in `tests/run.sh`) covers export → clear → import.
- [x] 2026-11-19 **PR #14 (wait-deploy false timeouts).** Already on main (4f72fc3 skips `assets/`); PR #14 closed as superseded.
- [x] 2026-11-19 **One icon sprite on the home page.** Logos come from `coin-icons/sprite.svg`: home image requests 33 → 3 (coin logos 31 → 1), LCP 840 → 216 ms in one Chromium run, CLS unchanged (0.0044); logos identical on Neon, Light and OLED; local and preview QA passed.
- [x] 2026-11-17 **More real text on the thinnest pages.** Sector hubs list every coin with its dated close, 30-day and
  1-year change, 1-year rank in that hub, range and largest fall (full sentence on the coin's main hub, a short line on
  others); /heatmap/ and /race/ show a dated "Biggest moves of the week" table. seo-audit: 0 findings (no page under 250
  words; sector hubs avg 984 words, 64% own phrases).
- [x] 2026-11-16 **QA crawl: stay under Kraken's connection limit.** `tests/crawl.cjs` opens the real Kraken socket only on 12 sampled pages; elsewhere a silent stand-in socket answers (Playwright `routeWebSocket`). A broken Kraken URL still fails 11 of the 12 sampled pages.
- [x] **Finish PR #15 (logos invisible on some themes)** (Nov 16). Merged with `main` (data refresh included); the
  `mono` marks were re-applied with `--tones`. `app.css` keeps main's removals plus 64 overridden declarations.
- 2026-11-12: AdSense site verification (`ads.txt`, meta tag), indexing plan, this queue and the two daily tasks.
