# QA suite

`bash tests/run.sh` runs everything against a local Cloudflare Pages emulator; `bash tests/run.sh <url>` runs the
browser and live checks against a deployed preview or production. It prints one line per check (plus the log of any
check that fails; `--verbose` prints everything) and ends with `QA PASSED`, `QA FAILED`, or `QA INCOMPLETE` when a check could not run (axe-core missing; only `QA PASSED` is a pass).
Needs Node 20+ and Playwright with Chromium (preinstalled in Claude Code cloud sessions).

| File | Checks |
| --- | --- |
| `serve.mjs` | Local emulator: applies `_headers` (including CSP), `_redirects`, directory indexes and `404.html` |
| `links.mjs` | Every internal link and `#anchor` in every HTML file resolves; no duplicate ids |
| `smoke.cjs` | Home (all feeds live, movers, filters, quick view, holdings, alerts, sorting, widget builder, service worker), coin and sector pages, widgets, about, embed, 404, phone layout, no console or CSP errors |
| `converter.cjs` | /convert/ and coin-page converter: live rates, both directions, swap, fiat rates, coins added after load, deep links, renamed tickers, phone layout |
| `heatmap.cjs` | Tile coverage and bounds, sector grouping, stablecoin toggle, links, phone layout |
| `search.cjs` | Header search on every sub-page (keyboard, Enter, old tickers), home Enter-to-open, light/dark first visit, alert notifications |
| `agent.cjs` | AI-agent tools (WebMCP, `assets/agent.js`): never downloaded without `document.modelContext`; with a stand-in, home and coin pages register 7 tools whose answers, watchlist and alert writes are checked |
| `ondevice.cjs` | On-device AI (`assets/ondevice.js`): never downloaded without Chrome's built-in model or translator; with stand-ins, a coin page answers a preset from its own numbers and translates the About section and back |
| `screener.cjs` | Plain-words filter (`assets/screener.js`): the rule reader on sample sentences; in the browser it loads on the search box's first focus, a sentence filters the table to coins whose live numbers match, Enter stays on the page, Clear resets, a stand-in Prompt API reads an unreadable sentence with a JSON Schema, no sideways scroll at 375 px. |
| `one-exchange.cjs` | One exchange decides a coin's 24 h change, on stand-in feeds (`fixtures/fake-feeds.cjs`): with three exchanges reporting different changes the shown figure never flips; the busiest leads, hands over after 2 quiet minutes and takes the lead back; flashes and price alerts follow it |
| `synclink.cjs` | Sync link (`assets/home-plus.js`), on stand-in feeds: the data sits after `#` and no request carries it; a first visit loads it, saved holdings are replaced only after OK, old `?w=&b=` links and a link opened in the same tab work |
| `depth.cjs` | Big-order cost box (`assets/depth.js`): the order-book walk on made-up levels; on BTC and SOL a $25k buy and sell read the live books, at least two exchanges answer with a cost against the mid price under 5%, Kraken's pair names work; no sideways scroll at 375 px. |
| `textsize.cjs` | Large text on phones: every page opts in to the phone's text-size setting; at 375 px with the root at 130% and 200%, body text grows with it, nothing sticks out past the right edge and no page scrolls sideways (light and Kali themes). |
| `flow.cjs` | Buyers vs sellers (`assets/flow.js`) and when it moves (`assets/moves.js`) on coin pages: taker-side rules per exchange, window counting that leaves out an exchange until it covers the window, hour grouping; on BTC nothing loads before the boxes come into view, the 1-minute row fills from live trades, shares stay within 0 to 100% and each bar matches its share, the hour chart has 24 bars and names the time zone; arriving from an alert (`#from-alert`) shows a note and scrolls to the box, and an alert's notification carries its coin page; no sideways scroll at 375 px. |
| `walls.cjs` | Order-book walls (`assets/walls.js`) on coin pages: band width, grouping across exchanges, biggest bands; on BTC no book is read before the box comes into view, then three buy and three sell walls appear on the right side of the price and within 2% of it, the reach line names the exchanges, and a second read 20 s later keeps the table; no sideways scroll at 375 px. |
| `classify.mjs` | The weekly data refresh's gate (`scripts/classify-change.mjs`): in a temporary copy of the tree, a simulated refresh (new dates, prices, market-cap order) must be `data-only`, and a hand edit to the home page or a script must be refused. No network |
| `minify.cjs` | Minified scripts (`scripts/lib/minify-js.mjs`): every `assets/*.min.js` parses to the same syntax tree as its source, string, template and regex text included. Needs acorn (CI installs it); prints "skipped" without it. |
| `moment.cjs` | Link to a moment (`assets/moment.js`) on coin pages, with fixed exchange answers: nothing is fetched before Show or a link; a `#at=` link fills the box, shows each exchange's minute candle, the gap between closes and a copyable link to the same minute; an old minute states Kraken's 12-hour limit; a minute with no trades, a future, impossible or unreadable time shows "—" and no link; no sideways scroll at 375 px. |
| `pricelist.cjs` | Price at any moment, list mode (`assets/pricelist.js`) in the Time Machine box: the line reader in New York time (dates, times, Z and +01:00 offsets, amounts, a time skipped by the spring clock change shows "—", a repeated autumn time is marked); then on `/coin/btc/` in a New York browser with fixed exchange answers, nothing is fetched before Look up, 10 mixed lines give prices or "—" with a reason, a repeated minute is fetched once, the CSV downloads with a header and a row per line, Binance and Kraken failures say why; no sideways scroll at 375 px. |
| `spikes.cjs` | Spike check (`assets/spikes.js`) on coin pages: on made-up minutes, a jump on one exchange only is marked with the other exchanges' prices, while a move every exchange made (one a minute late), a steady premium, a quiet market catching up and a jump under the threshold are not; in the browser, with the exchanges' minute candles replayed, nothing is read before the box comes into view, the replayed Coinbase spike is marked with Binance's and Kraken's prices, the market-wide step is listed as a real move, a 5% threshold redraws without a new request, Check again reads again, no sideways scroll at 375 px in all three themes. |
| `bell.cjs` | Bell Brief: `functions/bell.js` answers 204 without its KV binding, 405 for POST and the stored JSON otherwise; after a bell the static page lacks, the home page asks `/bell` once on a 204 and keeps its edition, or swaps in a newer one (escaped, countdown restarted) |
| `saved.cjs` | What a visitor saves, on made-up prices: My bag's 24 h change against yesterday's value, an alert that fires from below and from above, two open tabs that keep each other's holdings, stars and alerts, Enter in the alert box, a question before "Clear holdings", a message when the browser can't store, extra pairs after a reload |
| `widgets.cjs` | The builder's snippet at 343, 700 and 1,100 px (nothing out of reach), muted prices and "Connecting" until the first live tick, every figure of the single card refreshed, the preview in EUR |
| `chart.mjs` | Coin chart without a browser: each exchange's own candle length in the note, a new request after five minutes, none from a hidden tab |
| `market-weeks.mjs` | Weekly report: one entry per seven days whatever day the refresh runs, a missed week filled in, and the same figures from the stored closes as from the refresh |
| `bell-core.mjs` | Bell Brief edition on made-up feeds: BLS releases count from 8:30 am New York time, refused price calls are retried, a starting price found once is kept |
| `layout-shift.cjs` | Layout shift at 375 px with a slow phone's processor and network: home, the five coin pages with the longest names, a sector page, a compare page, /market/ and /heatmap/, scrolled to the end; fails above 0.05 (measured twice) and names what moved |
| `axe.cjs` | axe-core accessibility scan of every page type in the three themes, at desktop width and at 375 px, 4 pages at a time (skips if axe-core isn't installed) |
| `crawl.cjs` | Loads every sitemap URL plus widget variants and the 404 page; fails on console errors, uncaught errors, CSP violations or failed requests; lists browser warnings; only 12 sampled pages open a real Kraken socket (Kraken limits connections per IP) (~2 min, 4 pages at a time) |
| `wait-deploy.sh` | Waits until a URL serves the current local build (same hashed assets, same sitemap), so a deploy wait is one command |

Also run by `run.sh`: `scripts/build-coin-pages.mjs`, `scripts/seo-lint.mjs`, `scripts/check-live.mjs`.
Screenshots go to `$TMPDIR/cpt-qa` (or the second argument of each `.cjs` file).
Most tests use live exchange data, so they need network access to Binance, Coinbase and Kraken; `one-exchange`, `synclink` and
`screener` use made-up prices.

Chrome reports a cross-document view transition it skipped (an interrupted or instant automated navigation) as an
error even though the navigation completes. The browser tests ignore exactly those two messages ("Transition was
aborted because of invalid state", "Transition was skipped"); every other console or page error fails the run.
