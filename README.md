<p align="center"><img src="brand/lockup-1200x298.jpg" width="600" alt="CryptoPriceTicker"></p>

# CryptoPriceTicker.com

Live crypto prices streamed straight from Coinbase, Binance and Kraken into the browser.
Plain static files hosted on **Cloudflare Pages**, with no framework. Cloudflare runs no build: whatever is in this
repository is what gets deployed, so run `node scripts/build-coin-pages.mjs` and commit its output (pages, sitemaps and the
`*.min.js` / `*.min.css` copies that visitors load).

## Layout

| Path | What it is |
| --- | --- |
| `index.html` | Home page: price table, movers, private bag, widget builder |
| `coin/<sym>/index.html` | One page per coin (**generated**, don't edit by hand) |
| `embed/index.html` | The iframe widget other sites embed (`/embed/?layout=…&coins=…`) |
| `404.html` | Real "not found" page. Without it, Pages answers every unknown URL with the home page and a 200 status |
| `assets/coins.js` | **Coin list.** The single source of truth for the table, widgets and coin pages |
| `assets/app.js` | All site logic: feeds, table, coin pages, widgets, alerts, portfolio |
| `assets/app.css` | All styles: the 3 colour themes (Light, the brand theme, on light devices; Kali style on dark devices and in widgets; Parrot style) and the brand layer |
| `assets/theme-init.js` | Tiny script that applies the saved theme before first paint. `build-coin-pages.mjs` inlines it into every page and puts its hash in the CSP in `_headers`, so edit it here and rebuild |
| `assets/consent.js` | Google Tag Manager (`GTM-PD9TXJX`) and Google Analytics 4 (`G-DF18LSQFVW`, via gtag.js) with Consent Mode v2 and the cookie banner. Loads after page load; never in widgets; analytics cookies only after "Accept" |
| `about/index.html` | About & data methodology page |
| `accessibility/index.html` | Accessibility statement (WCAG 2.1 AA / EN 301 549 status, known limits, how to report a barrier) |
| `trust/index.html` | Trust and verification: public source code, hosted on Cloudflare Pages, what the site never does, how to check it, why old domain scores differ |
| `widgets/index.html` | Free widget landing page: live examples and how to embed |
| `sector/<slug>/index.html` | Sector hub pages (**generated** from `content/sectors.json`) |
| `compare/`, `market/`, `race/` | Coin comparison pages and the weekly market report (**generated**), and Coin Race |
| `heatmap/index.html` | Live market heatmap: treemap sized by market cap, coloured by 24h change (**generated**) |
| `convert/index.html` | Crypto converter: any coin ⇄ any coin or 20 fiat currencies (**generated**; fiat rates from Coinbase's public exchange-rates API) |
| `brand/` | Brand kit page (`/brand/`) and every logo asset: vector mark (`mark.svg`, `mark-glow.svg`), CPT badges, lockup, banners, poster. Masters and the colour rationale are on the page |
| `coin-icons/<sym>.svg` | Self-hosted coin logos (**generated** by `scripts/build-coin-icons.mjs` from MIT/CC0 icon packs; licences in `coin-icons/LICENSES.md`). Coins without one show their ticker |
| `speculation-rules.json` | Prerenders same-site links on hover (Chromium), sent via the `Speculation-Rules` header in `_headers` |
| `og/<sym>.jpg` | Per-coin social share images (`node scripts/build-og-images.cjs`, needs Playwright) |
| `sw.js` | Service worker: installable app + offline fallback (always network-first) |
| `llms.txt`, `.well-known/security.txt`, `<key>.txt` | AI-crawler summary, security contact, IndexNow key |
| `content/coin-about.json` | Short description of each coin, shown on its coin page |
| `content/coin-lines.json` | One line per coin (up to 90 characters) for its meta description and the top of its page |
| `content/coin-stats.json` | **Generated** performance figures (7d–1y change, 52-week range, monthly closes) |
| `content/seo-overrides.json` | Optional per-coin `title` / `description` / `h1` overrides (the self-improving loop's only content lever) |
| `content/experiments.json` | Log of every SEO change: hypothesis, pages, start and evaluation dates, result |
| `content/page-dates.json` | **Generated.** Content hash and last-changed date of each hand-written page, so its sitemap `lastmod` moves only when its content does |
| `_headers` | Security headers (incl. Content-Security-Policy), cache rules and `noindex` for the `pages.dev` copy |
| `_redirects` | Old tickers → new coin pages (**generated**) |
| `sitemap*.xml`, `updates.xml` | **Generated** list of all pages for search engines, and a feed of pages changed in the last 30 days |
| `robots.txt`, `site.webmanifest`, `favicon.*`, `icon-*.png`, `apple-touch-icon.png`, `og-image.jpg` | Search/social/app metadata |
| `scripts/` | Maintenance scripts (Node 18+, no dependencies) — see below |
| `scripts/telemetry/` | Google Apps Script that collects Search Console + Cloudflare data into a private Sheet |
| `.github/workflows/site-checks.yml` | Runs the generator and `seo-lint` on every pull request and push to `main`, everything else (links, unit tests, browser tests) on pull requests only, and tells search engines about changed pages after a push (actions pinned to commit SHAs) |
| `.github/workflows/live-check.yml`, `data-refresh.yml` | Daily check of the live site (can be run by hand) and the weekly data refresh |
| `functions/mcp.js`, `functions/bell.js` | The public `/mcp` server for AI apps, and `/bell`, the latest Bell Brief edition |
| `scripts/bell-worker/`, `scripts/spend-guard/` | Cloudflare Workers, deployed separately from the site: Bell Brief editions and the spending guard |
| `functions/_middleware.js`, `_routes.json` | Cloudflare Pages function that returns 404 for the repo's working files (`/scripts`, `/docs`, `/content`, `/tests`, `/.claude`, `/.github`, `CLAUDE.md`, `README.md`, `REVIEW.md`, `SECURITY.md`, `.gitignore`); `_routes.json` limits it to those paths so page requests never run it. `seo-lint` checks both lists match |
| `.github/dependabot.yml` | One grouped monthly PR to update those pinned actions |
| `SECURITY.md`, `.well-known/security.txt` | How to report a security problem |
| `docs/SELF-IMPROVING.md` | How the weekly self-improvement loop works and the rules it must follow |
| `docs/LAUNCH-KIT.md` | Launch & growth plan: indexing checklist, where to post (and the rules), post drafts |
| `docs/AUDIT.md` | The October 2026 audit: what was wrong, what changed, and the evidence |
| `docs/STRATEGY.md` | Strategy 2026–2027: measured baseline, research, prioritized backlog, roadmap, what we decided against, KPIs |
| `docs/NEWS-AND-MONETIZATION.md` | News block (original daily briefs + licensed headlines) and the phased, compliance-gated monetization plan |
| `docs/knowledge/` | Knowledge base: playbook, decision log, current state, the Claude guides and dated research snapshots |
| `tests/` | QA suite: `bash tests/run.sh` (local emulator, links, browser tests, accessibility) |
| `CLAUDE.md`, `.claude/rules/`, `.claude/skills/go-live/`, `REVIEW.md` | Instructions every Claude session loads, the go-live procedure, and what a code review here looks for |

## Common tasks

**Change text, layout or styles.** Edit `index.html` / `assets/app.css` / `assets/app.js`, run
`node scripts/build-coin-pages.mjs` (it stamps every page's `/assets/…?v=` links with the new content
hash, since those files are cached for a year), and commit. CI fails if you forget.
Cloudflare redeploys automatically.

**Add, remove or rename a coin.**
1. Edit `assets/coins.js`. To add a coin, append a line with `sym`, `name` and `sectors`, and set
   `supply: 0, price: 0, feeds: []`.
2. Add a one- or two-sentence description to `content/coin-about.json`, one line to `content/coin-lines.json` and a sourced background to
   `content/coin-profiles.json` (its `_note` says how). For a renamed coin, also add the old name to `OLD_NAMES` in
   `scripts/build-coin-pages.mjs`, so old addresses keep redirecting.
3. Run:
   ```sh
   node scripts/refresh-coins.mjs      # fills circulating supply, seed price, and which exchanges list it
   node scripts/build-coin-pages.mjs   # regenerates coin pages, sitemap.xml, _redirects, home-page links
   ```
4. Optional: give it a logo. Follow the steps at the top of `scripts/build-coin-icons.mjs`, then run
   `node scripts/build-coin-pages.mjs` again. Check the logo by eye: some tickers are shared by
   unrelated projects.
5. Commit everything.

If a coin is renamed (like Toncoin → Gram), change its `sym`/`name` and set `formerly: "OLD"`. Old
watchlists, portfolios and `/coin/old/` links then move over automatically. If an exchange still
uses the old ticker, add `tickers: { CB: "OLD" }` (or `BN`/`KR`).

**Refresh data** (the weekly scheduled task does this automatically). One command runs the whole chain with a short
summary and classifies the result: `bash scripts/weekly-refresh.sh`. The individual steps:
```sh
node scripts/refresh-coins.mjs      # supplies, seed prices, verified exchange feeds (warns on delistings)
node scripts/fetch-coin-stats.mjs   # performance figures from daily candles
node scripts/build-coin-pages.mjs   # regenerate pages, sitemap, redirects
node scripts/seo-lint.mjs           # must pass before anything ships
```

**Check the live site:** `node scripts/check-live.mjs` (or pass a preview URL).

**Change an SEO title or description:** edit `content/seo-overrides.json`, add an entry to
`content/experiments.json`, rebuild, and run `node scripts/seo-lint.mjs --base main`. Rules are in
`docs/SELF-IMPROVING.md`.

**Add a new data source or third-party script.** Add its host to the `Content-Security-Policy` line
in `_headers`, or browsers will block it.

## Cloudflare dashboard checklist

These settings live in the Cloudflare dashboard, not in this repository:

- [ ] **Google Tag Manager:** GA4 (`G-DF18LSQFVW`) is already loaded by `assets/consent.js`, so do **not** add a Google tag for that ID in GTM (it would double-count). Use GTM for other tags; Custom HTML tags won't run (the CSP has no 'unsafe-inline').
- [x] **Web Analytics:** already on. `assets/consent.js` loads the cookieless beacon, so leave the dashboard's automatic install off: it rewrites the pages and strips their ETags.
- [x] **www → apex redirect:** done (301), so `www.cryptopriceticker.com` doesn't serve a duplicate site.
- [ ] **Always Use HTTPS:** SSL/TLS → Edge Certificates → on.
- [ ] **Early Hints:** Speed → Settings → on (`preload`/`preconnect` tags are already in the HTML).
- [ ] **Rocket Loader:** leave **off**. It rewrites scripts, which conflicts with the CSP.
- [ ] **Google Search Console & Bing Webmaster Tools:** verify the domain (DNS TXT record) and submit `https://cryptopriceticker.com/sitemap.xml`.

## Local preview

`node tests/serve.mjs` serves the repo at http://localhost:8788 with `_headers` (including the CSP),
`_redirects` and the 404 page applied, like Cloudflare Pages does. `bash tests/run.sh` starts it and runs the full
QA suite (see `tests/README.md`). Every pushed branch also gets its own preview URL on Cloudflare Pages.
