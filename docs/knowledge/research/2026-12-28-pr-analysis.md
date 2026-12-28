# Every pull request checked for errors and missed chances (28 Dec 2026)

Asked by the owner: go through all pull requests, look for errors, broken things and chances we haven't used. Three separate
readers covered the open and closed ones, the server and scheduled side, and what visitors see; the points marked **seen** were
then run again by the session that wrote this note, on `main` at `55ab1f4b2`. Process lessons and older defects are in
[2026-12-27-history-review.md](2026-12-27-history-review.md) and not repeated here. The owner then asked for all 20 to be fixed; they went out the same night (DECISIONS 2026-12-28), each with
a test. Rows 6 and 7 also need the Bell Brief Worker redeployed.

104 pull requests: 92 merged, 7 closed without merging, 5 still open from before today. Nothing useful was lost with the closed ones:
33, 55, 66, 90, 93 and 99 reached `main` another way, and 16 was replaced by later pages.

## Errors and broken things, worst first

| # | What a visitor gets | Where | From | Smallest fix |
|---|---|---|---|---|
| 1 | **Seen.** My bag's 24 h change in dollars is wrong: 1 BTC going from $50,000 to $40,000 shows -$8,000, not -$10,000. | `assets/app.js` `updateSummary` (`qty * price * change / 100`) | before PR 1 | gain = value × chg / (100 + chg); total % against yesterday's value |
| 2 | **Seen.** Two open tabs erase each other's holdings, alerts and watchlist: the older tab writes its whole copy back. | `state` is read once; no `storage` listener | before PR 1 | re-read the key before each write; reload on `storage` and on a restored `pageshow` |
| 3 | **Seen.** The card widget is cut off on other sites and can't scroll: 2 of 8 coins at 343 px, 4 of 8 at 700 px, credit line hidden. | fixed 225/180 px in the snippet, `overflow: hidden` on `#embedShell` | PRs 2, 44, 88 | `overflow-y: auto` for grid and single (repairs widgets already in use); builder computes the height |
| 4 | **Seen.** From 1 Jan until the first January refresh, Claim Check and `/mcp` read "last year" as 2025 and say 2027 "hasn't happened yet". The same gap opens at every month change. | `resolvePeriod` in `assets/claim.js` treats the newest close as today | PR 87 | pass today's date; answer "Can't check: closes run to <date>" when the period isn't covered |
| 5 | **Seen.** The next refresh lists the week to 27 Dec beside the week to 26 Dec on `/market/` and in its feed; the week to 20 Dec is missing. | `updateHistory` in `scripts/lib/market-report.mjs` replaces only the same date | PR 21 | drop a stored week that ends less than 7 days before the new one; rebuild 20 Dec from `daily-closes.json` |
| 6 | **Seen.** Bell Brief usually shows "BTC —": 11 of the 14 items in the stored editions have no figure since it moved to the Worker. | Coinbase candle calls in `scripts/lib/bell-core.mjs` fail on and off | PR 32 | keep each release's first price for later editions, one call per minute looked up, longer waits; Worker redeploy |
| 7 | BLS releases carry the feed's upload time (8:00 am ET for CPI), so their Bitcoin move starts before the 8:30 news. | `bell-core.mjs`, `published` | PR 18 | treat a BLS stamp before 8:30 ET as 8:30 ET |
| 8 | **Seen.** "Clear holdings" wipes amounts and buy prices in one tap, no question, no undo. | `reset-bag` in `app.js` | before PR 1 | one confirm |
| 9 | Star, amount or alert on a "+ Show ~100 more pairs" coin is gone after a reload. | pairs load on demand only | before PR 1 | load the pairs that saved data names |
| 10 | Enter in the price-alert box saves nothing; when storage is full or blocked the page still says "Saved". | `store.set` swallows the error | before PR 1 | save on Enter; report the failure |
| 11 | Widgets show the last build's prices undimmed as "Live" until a feed connects; the single card's cap, volume and range never update. | `buildWidgetMarkup`, `patchWidget` | before PR 1 | `is-stale` until live; patch the three fields |
| 12 | The widget builder's preview shows "—" in all 8 fiat currencies; `/widgets/` says only USD, BTC, ETH and SOL work. | `updateWidgetBuilder` never loads rates | PR 88 | load rates, fix the sentence |
| 13 | Home barely uses Kraken (14 pairs of 106), so the price-gap list and the "CB+BN+KR" volume leave it out for coins Binance has. Two lines say "each trade as it happens" and "tick-by-tick": Coinbase is read every 5 s, Binance every 1 s. | `connectKraken` filter; `index.html` | PRs 27, 48, 93 | correct the wording and label, or subscribe to all pairs |
| 14 | One delisting on one exchange stops the weekly data for all 114 coins. | `classify-change.mjs` allows only numbers to change | PR 17 | refresh keeps the old exchange list and warns |
| 15 | Converter line rounds tiny rates: "1 SHIB = 0.0000000001 BTC", 57% too high. | `fmtAmount` caps at 10 decimals | PR 27 | raise the cap |
| 16 | The coin chart never refetches on an open page; Coinbase's 6-hour candles are labelled "4-hour". | `assets/chart.js` | PRs 28, 29 | refetch after 5 min; step per exchange |
| 17 | The same sector median differs between the sector page and `/market/` (DeFi -14.3% and -14.97%). | two median functions, one with stablecoins | PRs 10, 21, 69 | one shared function |
| 18 | **Seen.** `/mcp` refuses old tickers (MATIC, TON); `rank_coins` with `ASC` silently sorts the other way; since PR 104 QNT is ranked in RWA (3 coins, no page). | `functions/mcp.js` | PRs 23, 97, 104 | look up `formerly`; reject unknown order; count RWA with DeFi as the site does |
| 19 | BEAM's page says 57.5 billion coins and shows 49.47 billion. | `content/supply-overrides.json` has no BEAM | PR 104 | add the checked figure |
| 20 | The deploy check can't see a change to pages only, so it can report "deployed" and ping Bing early. | `tests/wait-deploy.sh` skips HTML | PRs 89, 92 | compare one changed page's `<main>` text |

## Chances not used yet

- **Share images:** **seen**, `og/` still has the look from before the teal redesign, and since PR 104 some also show the wrong coins (`og/sector-ai.jpg`
  says 23 coins, the page lists 14) or an old name (`og/cake.jpg`). `scripts/build-og-images.cjs` redraws them all.
- **Coin Race:** **seen**, no page links to a ready race (`/race/?c=btc,eth`), and 95 of 114 coin pages have no comparison link. A "race it
  against Bitcoin" link fills that gap with no new address.
- **The AI server:** only `/trust/` mentions `/mcp`, in passing. A short "use it in your AI app" part on `/about/` is also what directories ask for.
- **Bell Brief archive:** the Worker has stored every edition since December and no page links to them (fix 6 and 7 first).
- **Menus:** About, Trust, Widgets, Race, Brand and Accessibility lack Weekly report and Compare.

## Open pull requests

- **59** can be closed: 67 contains every commit.
- **67** (phone alerts) needs four things before it can go live: the alert's direction must come from the price the visitor sees (an
  alert close to the price can be stored the wrong way round and never fire), six sentences on Home, Trust and SECURITY.md that say alerts
  stay in the browser, a sign-up step that proves the address is real, and the Worker redeployed before the merge. When merging `main`,
  keep the newer `applyTick` and add `c.evAt` back.
- **82** (Terms, Privacy): "nothing you enter leaves your browser" stopped being true with Claim Check (PR 87), and the supply source line with
  PR 104. It still holds up the AI directories that require a privacy address.
- **65** waits on the mirror's key and first run. **73** can be closed: three themes were decided, and its facts are in `main`.

## Checked and fine

The year change on `/market/`, the Bell calendar through 2027, `/mcp` protocol handling, redirects, IndexNow answers, the figures and
sources in PR 104 (about 50 coins read in full), no "NaN" or "undefined" in generated pages.

Not checked: the live site's exchange answers, coin pages in a browser, screen readers, Safari and Firefox, Cloudflare settings and logs.
