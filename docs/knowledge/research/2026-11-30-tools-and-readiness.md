# Tools, connectors and repos available to Claude sessions, plus readiness for the next big step (2026-11-30)

The owner added connectors, plugins and repositories and asked for a review before "improving the site to an
entirely new level". This note records what each session can now reach, what changed in the last week (the
Nov 23 and Nov 27 notes cover the month before), and the baseline and constraints the next step starts from.

## 1. Repositories
| Repository | Last push | Use for this site |
|---|---|---|
| `usaflees/cpt` | today | The site. 273 commits since 30 Oct. |
| `usaflees/CryptoPriceTicker` | 2020-12-30 | Empty placeholder (README and licence only). Nothing to reuse. |
| `usaflees/RecoveryCoin`, `RecoveryCoin/RecoveryCoin` | 2018–2020 | The owner's old coin project. Unrelated. |
| `cryptonote`, `cryptonote-universal-pool`, `coinmarketcap`, `Cryptracker`, `explorer` | 2017–2018 | Old forks. Nothing current. |

## 2. Connectors (claude.ai, checked with ListConnectors)
**Connected and useful for the site**
- **Cloudflare (API)**: signed in as the owner. Read access confirmed: Pages project `cryptopriceticker` (domains
  `cryptopriceticker.com`, `cryptopriceticker.pages.dev`), Worker `cpt-bell` with KV `cpt-bell`, zone on the Free
  plan, no D1 databases. R2 answered 403 (the connection lacks R2 permission). DNS now has proxied `www`, `app`,
  `mail` and `secure` records that 301 to the site (checked 30 Nov), so the old hosts' DNS errors in Search
  Console should fade. Changing DNS, rules or Workers through this connector is an account change: ask first.
- **Cloudflare Developer Platform**: older server, marked deprecated by Cloudflare; the API connector covers it.
- **CoinMarketCap, Crypto.com**: market data and analysis for research and checks. Showing their data on the site
  needs their display terms checked first (DECISIONS: exchange data only).
- **Parallel Search**: web search and fetch, used for research.
- **Google Drive, Docs, Sheets, Slides, Calendar, Gmail; Microsoft 365**: the owner's documents and mail (drafts
  only unless asked).

**Connected but not for the site**: Coinbase (the owner's trading account), Shopify, Indeed.

**Installed but not connected (owner can finish the sign-in in claude.ai connector settings)**
- **Windsor.ai**: Search Console and GA4 reporting. Connecting it would let sessions read indexing, queries and
  traffic directly instead of the owner exporting CSVs. Highest value for Goal 1.
- **Sentry**: front-end error reporting; would need a small script and a CSP origin (owner decision).
- **LunarCrush** (social data), **CoinDesk** (data and indices), **Meltwater** (news): data sources; licence terms
  decide whether anything can be shown on the site.
- **Slack, WordPress.com**: not needed now.

## 3. Plugins and skills (136 enabled)
Most useful for the next step: `superpowers` (brainstorming, writing-plans, subagent-driven development,
verification), `audit-suite` (ten audit lenses incl. accessibility, performance, UX, structure), `frontend-design`,
`ui-design-review` and `dashboard-design` (their UXKIN examples need a sign-in; they work without it), Cloudflare
skills (`web-perf`, `workers-best-practices`, `durable-objects`, `turnstile-spin`, `wrangler`), `design`,
`engineering` and `data`. The GitHub plugin server fails to register (403); the built-in GitHub tools work.

## 4. Releases in the last week (Nov 24–30)
- **Cloudflare:** Workers and Pages keep only the 100 most recent versions or deployments (from 18 Nov); Workers
  with compatibility date 2026-11-17 or later use the new module registry; image transformations work on
  workers.dev and locally (~25 Nov). ([changelog](https://developers.cloudflare.com/changelog/2/),
  [PR #35412](https://github.com/cloudflare/cloudflare-docs/pull/35412), [releases.sh](https://releases.sh/cloudflare/workers))
- **Claude Code:** Code Mode and agent teams (2.1.326, 16 Nov); background MCP tasks; latest around 2.1.331–2.1.332
  (24 Nov; trackers disagree). ([official changelog](https://code.claude.com/docs/en/changelog),
  [gradually.ai](https://www.gradually.ai/en/changelogs/claude-code/))
- **Google Search:** the November core update rolled out from ~10 Nov (completion unclear); Gemini 4 Hydrogen runs
  AI Mode since 12 Nov; the Generative AI report undercounted 9–11 Nov. Third-party coverage only.
  ([Marketing Miner](https://www.marketingminer.com/en/blog/seo-and-ai-news-november-2026),
  [DesignRush](https://news.designrush.com/seo-news-update-recap-november-core-update-ai-report-bug-hydrogen))
- **Chrome:** no December stable post found yet; `<install>` / Web Install API in 158 beta, `random()` in 156,
  Prompt API stable since I/O. ([web.dev October](https://web.dev/blog/web-platform-10-2026),
  [Chrome 155 notes](https://chromestatus.com/release-notes/155))

## 5. Baseline before the next step (30 Nov, `main` 42128eaf)
- Local QA PASSED: seo-lint 154 pages 0 errors; axe 0 violations on 19 page types × 2 themes; crawl 158 pages, 0
  problems. Live: 43/43 checks (24 Nov). Lighthouse mobile (24 Nov): home 93–95, Bitcoin 98, other categories 100.
- **The constraint:** seven assets sit within 5% of their size budgets (`app.js` 125.4/126 KB, `app.min.css`,
  `consent.js`, `flash.js`, `chart.js`, `screener.js`, `flow.js`). The hand-written, no-bundler approach is at
  its ceiling; every new home or coin feature now means raising a budget.

## 6. Decisions to settle before "a new level" (proposed, not decided)
1. **Build step:** a small bundler/minifier (one already minifies CSS) with per-page code splitting, so each page
   loads only its modules and budgets apply per page, not per file.
2. **Hosting shape:** stay on Pages, or move to Workers with static assets (Cloudflare's direction; enables
   server-side endpoints, caching rules and cron in one project; the `cpt-bell` Worker already runs).
3. **Design system:** one token set and component library for the 6 themes before a visual overhaul
   (`design:design-system`, `frontend-design`).
4. **Data layer:** D1 or R2 for history the site computes (exchange-gap history, daily snapshots), which unlocks
   the top unbuilt idea from the Nov 23 note. Needs R2 permission on the connector.
5. **Goal 1 still rules:** no new URL families until Google indexes more than the home page; the upgrade should
   deepen existing pages.
