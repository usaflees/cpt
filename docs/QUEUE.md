# Work queue for the daily build task

The "CPT daily build" scheduled task takes the **first item under Ready** each day, builds only that, and ships it
if every check passes (prompt: `docs/DAILY-TASKS.md`). To ask for something, add a line under Ready (or tell any
chat "queue: …") instead of opening a new long chat: that is the cheapest way to get work done.

Item format: `- [ ] Title. What: … Done when: … Needs: …` (keep each item small enough for one run).

## Ready
- [ ] **Alert receipts and a delivery self-test (owner, Dec 2).** What: every alert that fires leaves a receipt
  (when the price crossed, when the alert was shown, which feed, the delay between them) in the alert history, and a
  "Send me a test alert" button checks sound, notification permission and, once PR #59 is live, push delivery, then
  says which step failed. Needs: build on PR #59 (alerts engine) after it merges; don't duplicate its push code.
  Done when: a test alert shows a receipt with a measured delay, a blocked permission names the fix, QA passes.

- [ ] **Price at any moment (owner, Dec 2).** What: extend the Time Machine box (`assets/timemachine.js`), don't add
  a second one: a "list" mode where the visitor pastes dates or date-times (one per line, up to 50) and gets each
  one's price from the same exchanges, with a CSV made on the device. Minutes use one-minute candles (Kraken: last
  12 hours only), days use daily closes. Done when: 10 mixed lines return prices or "—" with a reason, the CSV opens
  in a spreadsheet, the single-date box works as before, QA passes.

- [ ] **Spike check (owner, Dec 2).** What: on coin pages, when one exchange's minute candle moves more than 3% from
  the others' (a wick on one venue only), mark it and show the other exchanges' prices for that minute, using the
  same minute-candle fetch as "Link to a moment" (build that first). Done when: a known single-venue wick is marked
  with every venue's price, a market-wide move is not marked, QA passes.

- [ ] **Widget-only bundle for /embed/.** Measured 1 Dec on the live grid widget: 66 KB transferred from our origin
  (app.js 40 KB, app.min.css 18 KB, coins.js 6 KB, document 3 KB, Brotli). What: widgets load the whole site bundle inside other people's pages, and caches are per site, so every embedding site's visitors pay that again.
  Build `assets/embed.js` + `assets/embed.css` with only the widget markup, the feeds for the shown coins and the
  formatting (move shared code into a small module both files load, or duplicate the ~3 KB of helpers). Done when:
  /embed/ transfers ≤ 15 KB of JS+CSS gzip, the three layouts and six themes look the same (screenshots before/after),
  widget tests and full QA pass, and the site's own pages are unchanged.

- [ ] **All-time high on coin pages (keyword research, 1 Dec).** What: the highest daily close in the stored exchange
  history, its date and how far today's close is below it, in the coin performance section and the key-facts sentence,
  labelled with its basis ("highest daily close on <exchange> since <first date>"), "—" where history is too short.
  "<coin> all time high" and "drawdown from ath" are the strongest phrases the pages lack; Coinbase, Binance and
  CoinDesk all show it. Done when: BTC, ETH and two small coins show a verified figure, seo-lint and full QA pass.
- [ ] **1-year overlay chart on compare pages (keyword research, 1 Dec).** What: an SVG drawn at build time from the
  stored daily closes, both coins rebased to 100, space reserved; then switch compare titles from "Price & Performance"
  to "Chart & Performance" and the index title to "Coin vs Coin Charts & Performance". "<a> vs <b> chart" and "chart
  overlay" are the top modifiers after every pair. Done when: 20 pages show the chart in both themes at 375 px, no
  layout shift, budgets hold, QA passes.
- [ ] **Server-rendered "$1,000 a year ago" line in the Time Machine (keyword research, 1 Dec).** What: one sentence
  from the stored 1-year change ("$1,000 of <coin> bought on <date> was worth $X at the <date> close"), so the answer
  to "if i invested 1000 in <coin>" is in the HTML, not only after JavaScript. Done when: present on every coin with a
  year of data, "—" otherwise, QA passes.
- [ ] **Bitcoin vs Ethereum vs Solana vs XRP table on /compare/ (keyword research, 1 Dec).** What: one dated table of
  1-year performance, volatility and largest fall for the four, from stored closes, on the existing index page (no new
  URL). Done when: table renders on phones without sideways scroll, QA passes.
- [ ] **Claim Check (research/2026-12-06-claude-ideas.md #1).** What: a box on coin pages (and the home page) where a
  visitor pastes a claim about past performance ("SOL is up 300% this year", "BTC never fell 50% after a halving"); a
  deterministic parser reads coin, change, period and direction, and the answer uses stored daily closes: True / False /
  Depends on the start date, with the exact closes, dates and exchange, plus the range of results for start dates within
  15 days either side (the cherry-pick check). Parse failures say what was understood. Add `check_price_claim` to
  `functions/mcp.js`. Test fixtures: a few hundred claim phrasings (may be generated once with Claude Haiku 5.5 in a
  session; commit the fixtures, never call a model from the page). No new URL. Done when: the fixtures pass, wrong or
  unsupported claims never return True, QA passes on the preview.
- [ ] **Skill over MCP: "answer like an auditor" (idea #3).** What: first read the skills-over-MCP spec (beta, 24 Nov),
  then have `/mcp` deliver one skill: give closes with date and exchange, say which figures are live, separate the
  coin's move from the market's, never predict, cite the coin page. Done when: Claude Code 2.1.331+ lists the skill
  after adding the connector, and `check-live` still passes.
- [ ] **Release markers on the 1-year chart (idea #4).** What: `content/coin-repos.json` maps each coin to its main
  client repository (proposed with a source link per coin, reviewed in the PR; coins without a clear client are left
  out); the weekly refresh reads the GitHub Releases API (unauthenticated, cached) and the coin page draws ticks with
  tag, date and link; security releases marked from release labels or "security" in the title. Done when: markers show
  on at least 20 coin pages, dates match GitHub, no layout shift, QA passes.
- [ ] **Release reaction table for the Bell Brief (idea #5, data part).** What: from `content/bell.json` history and
  Coinbase 1-minute candles, a dated table per recurring release (CPI, jobs report, FOMC statement) of BTC's change over
  the 5, 15 and 60 minutes after each release time, on the existing home Bell Brief section (no new page). The released
  figure itself (needs extraction) is a later step. Done when: every row's numbers recompute from the candles, QA passes.

## Waiting on the owner
- **Give the daily build and SEO tasks repository access (blocks this whole queue).** Since mid-November both stop at
  their access test (git proxy 403), so nothing in "Ready" ships unattended and the SEO log stopped on 19 Nov (fact
  `scheduled-tasks-no-repo`). claude.ai/code → Scheduled tasks → CPT daily build, then CPT daily SEO → Edit →
  Repository → add `usaflees/cpt`.
- **When GA4 (gtag.js) loads (plugin audit, 30 Nov).** Lighthouse mobile, live home: performance 87, TBT 470 ms, of
  which gtag.js is 313 ms even though it already waits for `load` plus idle. Options: (a) keep; (b) load it on the
  first scroll, tap or key press, or after 8 s (visits that leave sooner without touching the page aren't counted);
  (c) load it only after "Accept" (Consent Mode basic). Details: `docs/knowledge/research/2026-11-30-plugin-audit.md`.
- **Build step with JS minification (plugin audit, 30 Nov).** app.js ships unminified at 125.4 of its 126 KB budget;
  a minifier in `scripts/build-coin-pages.mjs` (like the CSS one) frees room in every at-budget file. Needs the
  owner's OK to add a build dependency (e.g. esbuild) or a hand-written minifier and its tests.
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
- **PR #16 (quant SEO engine, `dist/` build, comparison and category pages).** Needs four owner decisions listed in
  the PR, and `docs/INDEXING-PLAN.md` §E recommends holding new URL families until Google has indexed the current
  pages.
- **News headlines and AI "why it moved" lines.** Need a licensed headline source, a Cloudflare Worker and an owner
  decision (research/2026-11-08).
- **Exchange market-data terms.** Decide before the first ad is shown (research/2026-11-08; ads weaken the
  "ad-free" argument under Binance's terms).

## Done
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
