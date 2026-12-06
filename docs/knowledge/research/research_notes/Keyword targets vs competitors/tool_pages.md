# Tool pages: search demand, target phrases and competitor ownership (1 Dec 2026, English, US-first)

Method and limits, read first:
- Autocomplete: 44 Google calls to `suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=…` on 1 Dec 2026 from a cloud IP. Suggestion order is a relative popularity signal inside one list, not a volume. An empty list means Google offered nothing for that prefix (very low or filtered demand), not proof of zero searches. One call ("compare crypto") failed with a non-JSON reply.
- DuckDuckGo `duckduckgo.com/ac/?q=…&type=list` returned HTTP 200 with an empty body for all 6 tries, so there is no DDG data. Google Trends `trends.google.com/trends/api/explore` returned 429. Semrush's free keyword-volume tool renders its numbers in JavaScript, so per-keyword volumes for the tool phrases could not be read; the only volumes below come from Semrush's public domain overview pages (US, Oct 2026).
- Search-result ownership comes from the WebSearch tool (a US web index that is not Google, so the order is indicative only) and from fetching competitor pages directly (title, H1 and meta description read from the HTML on 1 Dec 2026). CoinGecko returned a "Challenge Verification" page for every URL, and Coinbase's converter and Cryptohopper's widgets page returned Cloudflare "Just a moment" pages; their titles are unconfirmed.
- Current titles, H1s and H2s of our pages are read from the repo files (`index.html`, `heatmap/`, `convert/`, `widgets/`, `race/`) on 1 Dec 2026.

## 1. What people type around each tool topic (raw autocomplete lists)

### Takeaway
Every tool topic has real autocomplete demand, but the long tails split sharply: heatmap demand leans to "live/today/tool/chart" plus other products (liquidation, RSI, bubbles); converter demand leans to "to USD / calculator / online" plus local currencies; widget and ticker demand is mostly phone, Windows/Mac and hardware-display intent, with a smaller "for website / html" web slice. Phrases such as "crypto ticker obs", "crypto ticker html", "wordpress crypto", "picture in picture crypto" and "crypto price alerts without" return no suggestions at all.

### Cited Findings
Raw Google suggestion lists, in Google's order (1 Dec 2026, `hl=en&gl=us`):

Heatmap
- "crypto heatmap" → crypto heatmap | liquidation | tradingview | today | rsi | tool | bubbles | live | chart | coinmarketcap — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20heatmap)
- "crypto heat map" → crypto heat map | live | tradingview | rsi | app | today | liquidation | chart | bitcoin heatmap | xrp heat map — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20heat%20map)
- "crypto market heatmap" → today | rsi | "crypto market rsi heatmap coinglass" | "…coin rank" | liquidation heatmap | "crypto market cap heatmap" | rsi app | rsi binance | rsi free — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20market%20heatmap)

Converter
- "crypto converter" → to usd | calculator app | calculator | online | app | to naira | to inr | to usdt | to usdt calculator — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20converter)
- "crypto calculator" → profit | usd | future profit | app | market cap | free | converter | mining | what if — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20calculator)
- "coin converter" → near me | (bare) | machine near me | machine | dnd | calculator | to dollars | tiktok | to cash | to cash near me (physical coin-counting machines and games, not crypto) — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=coin%20converter)

Widget / ticker
- "crypto price widget" → iphone | android | windows 11 | windows | windows 10 | html | mac | ios | github — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20widget)
- "crypto ticker widget" → android | iphone | bitcoin ticker widget | bitcoin ticker widget android | xrp ticker widget | crypto market widget | crypto stock widget | crypto ticker desktop | crypto ticker desktop app — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20widget)
- "crypto widget" → iphone | windows 11 | for windows | mac | windows 10 | android | for website | ios | iphone lock screen — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20widget)
- "crypto widget for" → windows | website | android | mac | iphone | windows 11 | pc | desktop | apple watch | ios — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20widget%20for)
- "bitcoin price widget" → android | iphone | windows 10 | samsung | ios | windows 11 | mac | windows | reddit — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20price%20widget)
- "crypto ticker for website" → only "crypto ticker website" and "what is the best crypto website" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20for%20website)
- "crypto ticker html" → no suggestions — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20html)
- "crypto ticker" → display | for desktop | display app | tickers list | app | widget | live | war | device — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker)
- "crypto ticker for" → desktop | mac | windows | gold | bitcoin ticker for thinkorswim | for google finance | for google sheets | excel bitcoin ticker | for iphone | for desktop — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20for)
- "crypto ticker app" → bitcoin ticker app | bitcoin ticker apple watch | crypto stock app | display app | desktop app | best crypto ticker app | … — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20app)
- "crypto price ticker" → display | widget | bitcoin price ticker | xrp price ticker | bitcoin price ticker display | bitcoin price ticker tick by tick | ethereum price ticker | bitcoin price ticker live | ethereum price ticker live — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20ticker)
- "bitcoin ticker" → symbol | live | price | device | display | widget | miner | chart | app — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20ticker)
- "crypto ticker tape" → bitcoin ticker tape | ticker tape example | ticker tape history — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20tape)
- "crypto overlay" → overlay charts | bitcoin overlay | ethereum overlay | blockchain overlay | **crypto stream overlay** | **crypto price overlay** | "crypto com screen overlay detected" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20overlay)
- "crypto ticker obs" → no suggestions; "obs crypto" → unrelated (OBS medical, agent obs) — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20obs), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=obs%20crypto)
- "crypto ticker for stream" → only "crypto ticker pro stream deck" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20for%20stream)
- "wordpress crypto" → no suggestions — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=wordpress%20crypto)
- "notion crypto" → trading journal | tracker | template | portfolio | template free | portfolio tracker | (cryptography noise) — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=notion%20crypto)

Live prices (home)
- "live crypto prices" → today | usd | uk | in inr | api | aud | api free | widget | cad — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=live%20crypto%20prices)
- "crypto prices live" → live chart | usd | uk | live chart graph | cryptocurrency prices live | cryptocurrency prices live chart | bitcoin prices live | cryptocurrency prices live app | cryptocurrency prices live aud — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20prices%20live)
- "crypto prices today" → live | chart | usd | uk | inr | australia | news | bitcoin prices today | xrp prices today — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20prices%20today)
- "crypto prices real time" → only coin-specific completions (bitcoin/xrp/ethereum price real time, "bitcoin price real time ticker", "…graph", "…chart") — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20prices%20real%20time)
- "crypto price tracker" → app | app by harshita arora | extension | harshita arora | display | api | github | widget | chrome extension — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20tracker)
- "crypto tracker no" → node tracker, "crypto portfolio tracker notion", "notion crypto tracker", Nordnet; nothing about "no account / no login" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20tracker%20no)

Alerts, liquidations, exchange gaps, TV, race
- "crypto price alert" → alerts | alert app | alert bot telegram | alert app free | alert bot | alerts free | alert chrome extension | "crypto price alerts & rsi monitor for binance" | alerts and widgets | alert apk — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20alert)
- "crypto price alerts without" → no suggestions — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20alerts%20without)
- "crypto liquidations" → today | heatmap | live | last 24 hours | map | chart | meaning | "$521 million" (news) | coinglass — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20liquidations)
- "crypto liquidation" → liquidations | heatmap | today | map | chart | tracker | levels | calculator | live | max pain — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20liquidation)
- "liquidations live" → live btc | **live liquidations crypto** | **btc live liquidations youtube** | **live liquidations bitcoin** | (retail liquidation-store noise) — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=liquidations%20live)
- "crypto price difference between exchanges" → bitcoin price difference between exchanges | ethereum price different exchanges | bitcoin price different exchanges | xrp price different exchanges | crypto prices different exchanges — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20difference%20between%20exchanges)
- "crypto arbitrage" → bots | scanner | trading | reddit | trading platform | finder | app | platform | bot github — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20arbitrage)
- "crypto tv" → tv show | tvl | (bare) | app | show netflix | live | apk | live today | app download | download — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20tv)
- "picture in picture crypto" → no suggestions; "crypto price floating" → only "bitcoin float price", "why is crypto price falling" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=picture%20in%20picture%20crypto), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20floating)
- "crypto race" → apex | racer | race horse | race game | race track | xrp raceway … (games and a racetrack, nothing about price races) — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20race)
- "crypto performance" → today | 2026 | chart | ytd | dundee | by month | 2025 | tracker | comparison — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20performance)

Third-party volume anchors (Semrush public domain pages, US, Oct 2026)
- "crypto bubbles" 14,800/mo and "crypto bubble" 4,400/mo, both ranked #1 by cryptobubbles.net; the site had 1.95M visits and 151.41K organic search visits in Oct 2026 — [Semrush: cryptobubbles.net](https://www.semrush.com/website/cryptobubbles.net/overview)
- "coinglass" 9,900/mo, "coin glass" 2,400/mo; coinglass.com 8.89M visits Oct 2026; it also ranks #14 for "ethereum price" (2,740,000/mo), "btc price" (1,830,000/mo) and #15 for "bitcoin price today" (550,000/mo) — [Semrush: coinglass.com](https://www.semrush.com/website/coinglass.com/overview/)
- livecoinwatch.com: 1.15M visits Oct 2026; top US keywords are its brand (12,100 and 6,600), "ethereum price" (#23) and "sol price" (#1, 27,100/mo) — [Semrush: livecoinwatch.com](https://www.semrush.com/website/livecoinwatch.com/overview/)
- coin360.com: 451.29K visits Oct 2026, top country Brazil; its top keywords are all brand ("coin 360" 1,600, "coin360" 4,400) — no generic "crypto heatmap" keyword appears in its top 5 — [Semrush: coin360.com](https://www.semrush.com/website/coin360.com/overview/)
- An agency list claims "Bitcoin price today" has over 10 million monthly searches (global, sourced from Ahrefs and Keyword Planner); Semrush shows 550,000 for the US, so the figures are different geographies and tools and should not be mixed — [The Kollab](https://thekollab.io/articles/top-crypto-keywords); [Semrush: coinglass.com](https://www.semrush.com/website/coinglass.com/overview/)

### Inferences
- "heatmap" and "heat map" are both live spellings; the page should carry both (title uses one, body/H2 uses the other).
- "crypto calculator" on its own is mostly profit / what-if / mining intent, which /convert/ does not serve; only "crypto converter calculator" and "crypto calculator converter/usd" fit.
- Never use "coin converter" as a target: it is coin-counting machines.
- "crypto price ticker" (our brand phrase) is pulled toward hardware displays and "bitcoin price ticker live"; "bitcoin ticker" is pulled toward "symbol" (BTC as a ticker symbol).

### Gaps
- No per-keyword monthly volumes for heatmap, converter, widget, ticker, liquidation or alert phrases: Semrush's free tool needs JavaScript, Google Trends returned 429, DuckDuckGo returned empty bodies, and no published third-party figure turned up. A Keyword Planner or Ubersuggest export by the owner would close this (Ubersuggest was already used for backlinks on 30 Nov 2026).
- Autocomplete was read from a cloud IP; personalised or location-specific suggestions may differ.

## 2. Which intents are app/download (we can't serve) vs web-tool (we can)

### Takeaway
Most "widget", "ticker", "alert" and "tracker" demand is app, OS-widget, browser-extension, bot or hardware intent. The web-tool slices we can serve are: crypto heatmap (live/today/tool/chart/market cap), crypto converter (to USD/USDT/INR/naira, online, calculator), crypto widget for website / price widget HTML / ticker tape, crypto stream/price overlay, live crypto prices (today/USD/chart), live liquidations, and price difference between exchanges.

### Cited Findings
- App / OS / hardware intent dominates widget suggestions: iphone, android, windows 11/10, mac, ios, apple watch, lock screen, samsung — [Google autocomplete "crypto price widget"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20widget); [Google autocomplete "crypto widget for"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20widget%20for); [Google autocomplete "bitcoin price widget"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20price%20widget)
- Hardware and desktop-app intent dominates "crypto ticker": display, display app, device, for desktop, desktop app, for mac, for windows — [Google autocomplete "crypto ticker"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker); [Google autocomplete "crypto ticker for"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20for)
- Alert intent is app / Telegram bot / Chrome extension / APK — [Google autocomplete "crypto price alert"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20alert). Results for "free crypto price alerts no account" were app-store listings, a Product Hunt extension, Coinwink and Cryptocurrency Alerting; the search summary says Coinwink allows 5 email alerts without an account — [WebSearch results incl. Product Hunt, App Store, Jean Galea](https://jeangalea.com/crypto-price-alerts/); [Cryptocurrency Alerting](https://cryptocurrencyalerting.com/guide/free-ios-android-push.html)
- Our in-page alerts "are stored in your browser and only fire while this page is open" (current home page FAQ copy) — `index.html` line 387 in this repo; STRATEGY item F3 (Web Push alerts) is not built — `docs/STRATEGY.md` lines 125–127, 261.
- "crypto tv" is mostly a TV show (Netflix) or an app/APK — [Google autocomplete "crypto tv"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20tv)
- "notion crypto" intent is templates and portfolio trackers, not price widgets — [Google autocomplete "notion crypto"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=notion%20crypto)
- Web-tool slices that appear in autocomplete: "crypto heatmap tool/live/today/chart", "crypto market cap heatmap", "crypto converter online / to usd / to usdt / to inr / to naira", "crypto widget for website", "crypto price widget html/github", "crypto price ticker widget", "live crypto prices widget", "crypto stream overlay", "crypto price overlay", "live liquidations crypto/bitcoin", "bitcoin price difference between exchanges" — see the lists in section 1 ([heatmap](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20heatmap), [converter](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20converter), [widget](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20widget), [overlay](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20overlay), [liquidations live](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=liquidations%20live), [exchange difference](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20difference%20between%20exchanges))
- The converter covers USDT, INR and NGN (naira), matching three of the top "crypto converter to …" completions — `convert/index.html` option lists in this repo; [Google autocomplete "crypto converter"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20converter)

### Inferences
- Partial fit: "crypto ticker for desktop / windows / mac" and "crypto widget for pc / desktop" are app intents, but the pop-out (Picture-in-Picture) ticker is a no-install answer. It is worth one H2 or FAQ line in plain words ("keep a crypto ticker on your desktop, no download"), not a title. Searchers do not use the words "picture in picture" or "floating" (no suggestions), so avoid that jargon in headings.
- Do not headline "free crypto price alerts": the demand is for push/app/bot alerts that fire in the background, and ours only fire while the tab is open. Mention alerts in the description and FAQ with the honest caveat.
- "crypto tracker no account / no login" has no autocomplete demand; "no account" is a differentiator for copy and snippets, not a target phrase.

### Gaps
- Mobile vs desktop split for each phrase is unknown (no Ahrefs/Semrush access).
- Did not confirm what Google itself shows for "crypto ticker for desktop" (apps, Microsoft Store, GitHub or web pages); the WebSearch engine is not Google.

## 3. Who owns which phrases, and where the gaps are

### Takeaway
The head phrases are owned: CoinMarketCap, Coin360, TradingView, CoinStats and Crypto Bubbles own "crypto heatmap"; CoinMarketCap and CoinCodex own per-pair converter queries and Coinpaprika owns "cryptocurrency converter & calculator"; WordPress.org plugins, Coinlib and Live Coin Watch own "crypto price widget for website"; CoinGlass owns liquidation data and news sites own "liquidations today"; arbitrage scanners own "crypto arbitrage". Thin, winnable corners: crypto stream/price overlay for OBS, live liquidations feed (as opposed to CoinGlass's data dashboard), cross-exchange price differences for majors (Coinbase vs Binance vs Kraken), "market cap heatmap by sector", and a single-page converter for 114 coins × 20 fiat.

### Cited Findings
Heatmap
- Coin360: title "Crypto Heatmap & Live Cryptocurrency Prices | COIN360", H1 "Cryptocurrency Heatmap & Live Crypto Prices" — [coin360.com](https://coin360.com/) (fetched 1 Dec 2026)
- CoinMarketCap has a dedicated page titled "Today's Crypto Heatmap" — [CoinMarketCap heatmap](https://coinmarketcap.com/crypto-heatmap/)
- TradingView: "Cryptocurrency Heatmap — TradingView" — [TradingView](https://www.tradingview.com/heatmap/crypto/); CoinStats: "Cryptocurrency Heatmap | CoinStats", H1 "Cryptocurrency Heatmap Complete Crypto Market Tracking Tool" — [CoinStats](https://coinstats.app/heatmap/); Crypto Bubbles: "Crypto Bubbles – Live Crypto Heatmap, Prices & Market Cap" — [cryptobubbles.net](https://cryptobubbles.net/)
- Other heatmap pages in the results: Finviz crypto map, Blockchain.com, BabyPips MarketMilk, CoinCodex, Sharpe.ai, Altcoinbuzz, CoinSwitch, Binance — [Finviz](https://finviz.com/blog/introducing-the-finviz-crypto-map), [Blockchain.com](https://www.blockchain.com/en/explorer/prices/heatmap), [MarketMilk](https://marketmilk.babypips.com/crypto/heat-map), [CoinCodex](https://coincodex.com/heatmap), [Sharpe.ai](https://sharpe.ai/heatmap), [Altcoinbuzz](https://www.altcoinbuzz.io/markets/heatmap), [CoinSwitch](https://coinswitch.co/crypto-heatmap)
- "crypto heatmap liquidation" and "crypto market rsi heatmap coinglass" point to CoinGlass products (liquidation and RSI heatmaps), a different tool from a market-cap treemap — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20market%20heatmap)
- Similarweb: cryptobubbles.net had more total visits than coin360.com in Sept 2026 (global rank #24,570 vs #169,362) — [Similarweb](https://www.similarweb.com/website/cryptobubbles.net/vs/coin360.com)

Converter
- CoinMarketCap /converter/ is pair-first: title "BTC to USD: Convert Bitcoin to United States Dollar | CoinMarketCap", H1 "Convert Bitcoin (BTC) to United States Dollar (USD)", description carries a live price and timestamp — [CoinMarketCap converter](https://coinmarketcap.com/converter/)
- CoinCodex is also pair-first: "Convert BTC to USD — Bitcoin to US dollar Converter | CoinCodex" — [CoinCodex convert](https://coincodex.com/convert/)
- Coinpaprika fills results for "crypto converter calculator live rates" with thousands of "Cryptocurrency Converter & Calculator" pair pages; Spark Money ("Crypto Converter: Live Exchange Rates", 13 coins × 15 fiat) and an iOS app ("Crypto Converter: Live Prices") also appear — [Coinpaprika](https://coinpaprika.com/converter/cowgorithm-cowgorithm/usd-us-dollars/1/), [Spark Money](https://www.spark.money/tools/crypto-converter), [App Store](https://apps.apple.com/us/app/id1349701490)

Widgets
- Coinlib: title "Free Crypto Widgets for Your Website | Coinlib", H1 "Free Crypto Widgets" (tables, charts, single coin, converter, live ticker) — [Coinlib widgets](https://coinlib.io/widgets)
- Live Coin Watch: "Live Web Widgets - Live Coin Watch", H1 "Live Cryptocurrency Price Widgets" — [Live Coin Watch widgets](https://www.livecoinwatch.com/widgets)
- CoinCodex widgets are B2B ("Contact us to get started") — [CoinCodex widgets](https://coincodex.com/widgets/)
- For "crypto price widget for website" the result set was almost entirely WordPress.org plugin pages (Cryptocurrency Price Widget, Cryptocurrency Widgets – Price Ticker & Coins List, Cryptocurrency Widgets Pack, CryptoWP, Coinlore ticker) plus one DEV Community "add live crypto prices to any website" post — [WordPress.org plugin](https://wordpress.org/plugins/cryptocurrency-price-widget/), [WordPress.org plugin](https://en-au.wordpress.org/plugins/cryptocurrency-price-ticker-widget/), [DEV Community](https://dev.to/robocular/add-live-crypto-prices-to-any-website-in-60-seconds-free-widget-1511)
- For "crypto ticker OBS overlay for stream" the results were thin: an itch.io "Crypto Stream Widget", a GitHub crypto-chart OBS plugin, a generic stream ticker (keepthescore), OBS forum threads asking how to put a TradingView ticker on OBS, paid overlay packs (Nerd or Die) and Streamlabs tip tickers — [itch.io](https://og-miyagi.itch.io/crypto-stream-widget/purchase), [crypto-chart-obs-plugin](https://awesome.ecosyste.ms/projects/github.com%2Fimaarov%2Fcrypto-chart-obs-plugin), [OBS forum](https://obsproject.com/forum/threads/not-sure-where-to-ask-find-this-but-trying-to-get-tradingview-widget-as-a-ticker-on-obs-studio.79632/latest), [Nerd or Die](https://nerdordie.com/product/crypto-stream-package/), [keepthescore](https://keepthescore.com/stream-ticker/)
- Polymarket ships a ticker overlay for its own markets; no crypto-price equivalent turned up in our earlier research (unverified absence) — `docs/knowledge/research/2026-11-08-competitor-gaps-and-news.md` line 32 in this repo, citing [Polymarket ticker](https://ticker.polymarket.com/)

Liquidations
- CoinGlass: title "Bitcoin & Crypto Liquidations: Real-Time Data & Charts | CoinGlass", H1 "Liquidation Data", description "Track real-time Bitcoin and crypto liquidations across Binance, OKX and Bybit. Liquidation heatmap, long/short totals, live orders…" — [CoinGlass](https://www.coinglass.com/LiquidationData)
- "crypto liquidations live" results were news articles (Yahoo Finance, The Block, CryptoSlate, Decrypt, The Defiant, KuCoin flash, Dextools) and the search summary notes most cite CoinGlass as their data source — [The Block](https://www.theblock.co/news/markets/2025-09-22-crypto-liquidations-surpass-1-billion-371560), [The Defiant](https://thedefiant.io/news/markets/crypto-liquidations-near-1-billion-24-hours-g13uhz), [Dextools](https://www.dextools.io/news/crypto-liquidations-3-billion-two-days-june-2026)

Exchange price gaps / arbitrage
- Arbitrage scanners own "crypto arbitrage": ArtemonTools ("Crypto Arbitrage Scanner: 47 Exchanges, Live", no signup), Yieldo, ArbiScreen, Arbiq, ArbTide, SpreadScan (paid), BJF — [ArtemonTools](https://artemontools.com/en), [Yieldo](https://yieldo.me/arbitrage), [ArbiScreen](https://arbiscreen.com/), [Arbiq](https://arbiq.io/spreads), [ArbTide](https://arbtide.com/), [SpreadScan](https://spreadscan.com/)
- Cross-venue price display for one coin: CryptoTrades ("Five exchanges. Five different prices. We publish all of them.") and CoinBeacon ("Free Crypto Price Comparison — 50+ Exchanges") — [CryptoTrades](https://cryptotrades.to/), [CoinBeacon](https://coinbeacon.io/features/multi-exchange); Maketo ranks bid-ask spread by exchange for Binance, Coinbase, Bybit and Kraken — [Maketo](https://maketo.com/exchanges/bid-ask-spread)

Live prices (home)
- Results for "live crypto prices" and "crypto price ticker" were exchange and media price hubs: Bybit, Binance.US, Coinbase Explore, Ledger, CoinDesk, Blockworks, Yahoo Finance, Seeking Alpha — [CoinDesk](https://www.coindesk.com/price?bpi=bpi), [Blockworks](https://blockworks.co:443/prices), [Ledger](https://www.ledger.com/price), [Yahoo Finance](https://uk.finance.yahoo.com/markets/crypto)
- CoinMarketCap H1 "Today's Cryptocurrency Prices by Market Cap" — [CoinMarketCap](https://coinmarketcap.com/); Live Coin Watch title "Live Cryptocurrency Prices, Charts & Portfolio", H1 "Cryptocurrency Prices Live" — [Live Coin Watch](https://www.livecoinwatch.com/)

### Inferences
- With DA 12 and 1 of 134 pages indexed (CLAUDE.md), none of the head phrases ("crypto heatmap", "crypto converter", "live crypto prices", "crypto price widget") is a realistic near-term win. Use the head phrase in titles for relevance, and aim H2s and body copy at modifiers where the top results are weak or off-intent.
- Gaps worth owning in headings: "crypto stream overlay / crypto price overlay for OBS" (thin result set, no crypto-price incumbent found); "live liquidations" as a stream of individual orders (CoinGlass is a dashboard; "btc live liquidations youtube" shows people want to watch a live feed); "bitcoin price difference between exchanges" for Coinbase/Binance/Kraken (scanners target traders, with sign-ups and bonus links); "crypto market cap heatmap by sector"; "crypto converter to INR / naira / USDT" on one page (incumbents are pair-per-page).
- Avoid "arbitrage" as a target: the intent is bots and scanners that net out fees and transfers, which we do not do, and it invites a misleading claim.

### Gaps
- CoinGecko's heatmap, converter and widgets titles could not be read (challenge page). Coinbase's converter and Cryptohopper's widgets were behind Cloudflare. xe.com's crypto converter URL returned 404.
- The ranking order is from a non-Google engine; actual Google top-10 for each phrase is unconfirmed.

## 4. Home page: strongest head phrase and H2 phrases

### Takeaway
"live crypto prices" is the right head phrase. It and "crypto prices today" complete into each other ("live crypto prices today", "crypto prices today live"), so one title can carry both. "crypto price ticker" is the brand and a secondary phrase, but its long tail is hardware displays and coin-specific tickers. The current title can stay; the gains are in the H1 and H2s, where four built features have demand and are currently labelled with in-house words.

### Cited Findings
- "live crypto prices" completes to today, usd, uk, inr, aud, cad, api, widget — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=live%20crypto%20prices)
- "crypto prices today" completes to live, chart, usd, uk, inr, australia, news — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20prices%20today)
- "crypto prices live" completes to live chart, usd, "cryptocurrency prices live", app — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20prices%20live)
- "crypto price ticker" completes to display, widget, "bitcoin price ticker live", "ethereum price ticker live", "bitcoin price ticker tick by tick" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20ticker)
- "crypto prices real time" has no generic completions, only coin-specific ones ("bitcoin price real time ticker") — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20prices%20real%20time)
- Competitor wording: CoinMarketCap "Today's Cryptocurrency Prices by Market Cap" — [CoinMarketCap](https://coinmarketcap.com/); Live Coin Watch "Cryptocurrency Prices Live" — [Live Coin Watch](https://www.livecoinwatch.com/); Coin360 "Live Crypto Prices" in its heatmap title — [Coin360](https://coin360.com/)
- Current home: title "Live Crypto Prices & Real-Time Ticker | CryptoPriceTicker" (57 chars); H1 "Live crypto prices from Coinbase, Binance & Kraken"; H2s "Biggest movers", "Exchange price gaps", "Liquidations", "Newsflash", "How CryptoPriceTicker.com works", "Frequently asked questions", "Live price pages" — `index.html` in this repo
- Rule: titles ≤ 60 chars without prices or dates — `docs/knowledge/DECISIONS.md` line 93 in this repo

### Inferences
Recommended home metadata (lengths measured):
- Title: keep "Live Crypto Prices & Real-Time Ticker | CryptoPriceTicker" (57). Adding "Today" gives 63 chars with the brand suffix, so it only fits without the suffix: "Live Crypto Prices Today & Real-Time Ticker" (43). That is an A/B candidate, not a must; "Today" is a word, not a date, so it does not break the title rule.
- H1: keep "Live crypto prices from Coinbase, Binance & Kraken". It is specific and matches the head phrase.
- Description (144): "Live crypto prices from Coinbase, Binance and Kraken for 110+ coins, plus live liquidations, exchange price gaps and alerts. No account, no ads." The "no ads" claim must change if AdSense goes live (goal 4).
- H2 renames, ranked by evidence:
  1. "Liquidations" → "Live crypto liquidations" (autocomplete: "crypto liquidations live", "live liquidations crypto", "live liquidations bitcoin").
  2. "Exchange price gaps" → "Bitcoin price difference between exchanges", or "Price difference between exchanges" if the section covers all coins (autocomplete: crypto/bitcoin/ethereum/xrp variants).
  3. "Biggest movers" → "Biggest crypto movers today" if the section shows 24h moves, or "…this week" if it shows 7-day moves. Use the label that matches the data.
  4. Add a short H2 or FAQ entry on the pop-out ticker in plain words, e.g. "Keep a crypto ticker on your desktop", which matches "crypto ticker for desktop / windows / mac". Do not use "Picture-in-Picture" as the heading.
  5. FAQ question wording on currencies: "Crypto prices in USD, GBP, INR and more" (autocomplete: usd, uk, inr, aud, cad).
- Do not chase "crypto price tracker" in a heading: its tail is apps, extensions and one app developer's name.

### Gaps
- No volume ratio between "live crypto prices" and "crypto prices today" (Trends blocked). Google Search Console impressions for the home page, once indexed, are the right arbiter.

## 5. Per tool page: ranked target phrases and recommended title / H1 / description

### Takeaway
Keep each page's head phrase first in the title. Add the strongest web-tool modifier ("today", "calculator", "ticker"), and move off-intent or app wording out. /race/ has no demand for "coin race" or "crypto race" (those are games and a racetrack), so it should lead with "compare crypto performance".

### Cited Findings
- Heatmap modifiers: live, today, tool, chart, market cap; "bitcoin heatmap" appears — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20heatmap), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20heat%20map), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20market%20heatmap). CoinMarketCap uses "Today's Crypto Heatmap" — [CoinMarketCap](https://coinmarketcap.com/crypto-heatmap/)
- Current /heatmap/: title "Crypto Heatmap: Live Market Map of the Top 100 Coins"; H1 "Crypto heatmap"; H2s "Biggest moves of the week", "How to read the heatmap", "Sector performance tables" — `heatmap/index.html` in this repo
- Converter modifiers: to usd, calculator, online, to naira, to inr, to usdt — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20converter); "crypto calculator converter / usd" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20calculator)
- Current /convert/: title "Crypto Converter: Live Rates for Coins & 20 Currencies"; H1 "Crypto converter"; H2s "How the conversion works", "Coin to US dollar converters" — `convert/index.html` in this repo
- Widget modifiers (web only): for website, html, github, ticker widget, "live crypto prices widget", "crypto stream overlay", "crypto price overlay", "bitcoin ticker tape" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20widget), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20widget), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20overlay), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20tape)
- Current /widgets/: title "Free Live Crypto Price Widget for Any Website"; H1 "A free live crypto ticker for your website"; H2s "Three layouts", "How to add it", "For exchanges, coin projects and blogs", "Questions"; description already names Notion and WordPress — `widgets/index.html` in this repo
- Race: "crypto race" suggestions are games, horses and a racetrack — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20race); "crypto performance" completes to today, chart, ytd, by month, tracker, comparison (and year variants) — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20performance)
- Current /race/: title "Coin Race: Live Head-to-Head Crypto Price Race"; H1 "Coin Race"; H2s "Since…", "Biggest moves of the week", "How the race works" — `race/index.html` in this repo

### Inferences
Ranked target phrases and recommended metadata. Character counts were measured; all titles are ≤ 60 and descriptions ≤ 160, with no prices or dates.

**/heatmap/**
- Targets: 1 crypto heatmap · 2 crypto heat map (spelling variant, body/H2) · 3 crypto heatmap today / live · 4 crypto market cap heatmap · 5 crypto market heatmap (by sector) · 6 bitcoin heatmap (weak; body mention only). Do not target: liquidation heatmap, RSI heatmap (CoinGlass products we don't have), "crypto bubbles" (a brand).
- Title (58): "Crypto Heatmap Today: Live Market Cap Map of Top 100 Coins". A safer alternative that only adds "Cap" (54): "Crypto Heatmap: Live Market Cap Map by Sector, Top 100".
- H1: "Crypto heatmap: live market map of the top 100 coins".
- Description (148): "Live crypto heatmap of the top 100 coins: each tile sized by market cap and coloured by its 24-hour price change. Group by sector. Free, no sign-up."
- H2: "How to read the crypto heat map" (adds the two-word spelling); "Sector performance tables" → "Crypto market heatmap by sector".

**/convert/**
- Targets: 1 crypto converter · 2 crypto converter calculator · 3 crypto converter to USD · 4 crypto converter online · 5 crypto converter to USDT / INR / naira · 6 crypto calculator converter. Do not target: "crypto calculator" alone (profit/mining intent), "coin converter".
- Title (58): "Crypto Converter & Calculator: Live Rates in 20 Currencies".
- H1: "Crypto converter and calculator".
- Description (154): "Crypto converter and calculator: convert 114 coins to each other or to USD, EUR, GBP, INR, NGN and 15 more currencies at live exchange prices. No sign-up."
- H2: "Coin to US dollar converters" → "Crypto to USD converter"; consider adding the line "Convert to USDT, INR or Nigerian naira" in body copy (NGN and INR are already in the selector).

**/widgets/**
- Targets: 1 crypto price widget (for website) · 2 crypto widget for website · 3 crypto ticker widget / crypto price ticker widget · 4 crypto price widget HTML · 5 crypto stream overlay / crypto price overlay (OBS, Streamlabs) · 6 crypto ticker tape · 7 WordPress / Notion embed (supporting, no autocomplete demand of its own). Do not target: iPhone/Android/Windows/Mac widget phrases (OS widgets).
- Title (49): "Free Crypto Price Widget & Ticker for Any Website". Or (58) "Free Crypto Price Widget & Ticker for Websites and Streams" if the OBS overlay is to be signalled in the title.
- H1: "Free crypto price widget and ticker for your website".
- Description (155): "Free live crypto price widget for any website: an HTML ticker bar, coin cards or one coin. Works in WordPress, Notion and as an OBS stream overlay. No ads."
- H2s: "Three layouts" → "Scrolling ticker tape, coin cards or one coin"; "How to add it" → "Add the crypto widget HTML to your site" with sub-steps for WordPress (Custom HTML block) and Notion; new short H2 "Crypto price overlay for OBS and Streamlabs". Widget credit links stay brand-only (site rule).

**/race/**
- Targets: 1 compare crypto performance / crypto performance comparison · 2 crypto performance today · 3 crypto performance chart · 4 head to head (supporting). "coin race" is a brand label only; it has no search demand.
- Title (56): "Coin Race: Compare Crypto Performance Live, Head to Head".
- H1: "Coin Race: compare crypto performance live".
- Description (151): "Compare crypto performance head to head: race up to six coins from 24 hours ago, 1 hour ago or now, with live prices from Coinbase, Binance and Kraken."
- Avoid "crypto performance 2026 / ytd / by month" wording (dates, and the race only covers 24 hours).

### Gaps
- Whether /compare/ pages (generated "X vs Y") compete with /race/ for "compare crypto performance" was not checked. The report writer should flag a possible cannibalisation check.
- The "compare crypto" autocomplete call failed, so demand for "compare crypto prices/coins" is unconfirmed.

## 6. Demand for built features that no title or H1 mentions yet

### Takeaway
Ranked by evidence of demand and fit: (1) live liquidations, which has strong demand but is owned by CoinGlass and the news; the winnable angle is a "live feed", via a home H2. (2) Exchange price differences: clear informational demand, scanners own the arbitrage angle, home H2. (3) Desktop ticker without install: strong app-intent demand, partial fit, one H2/FAQ line. (4) Stream overlay for OBS: tiny demand but almost no competition, widgets H2. (5) Widget HTML, WordPress and Notion: supporting wording on /widgets/. (6) Free alerts, crypto TV, Picture-in-Picture, "no account" tracker: weak or mismatched demand, no heading.

### Cited Findings
- Liquidations: "crypto liquidations" → today, heatmap, live, last 24 hours, map, chart, meaning, coinglass; "crypto liquidation" → tracker, levels, calculator, max pain; "liquidations live" → live liquidations crypto/bitcoin, "btc live liquidations youtube" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20liquidations), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20liquidation), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=liquidations%20live). Owner: CoinGlass ("Bitcoin & Crypto Liquidations: Real-Time Data & Charts"; brand "coinglass" 9,900 US searches/mo) — [CoinGlass](https://www.coinglass.com/LiquidationData), [Semrush](https://www.semrush.com/website/coinglass.com/overview/)
- Exchange price difference: crypto/bitcoin/ethereum/xrp "price difference between exchanges / different exchanges" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20difference%20between%20exchanges); "crypto arbitrage" → bots, scanner, finder, app — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20arbitrage); owners: arbitrage scanners and cross-venue tools — [ArtemonTools](https://artemontools.com/en), [CryptoTrades](https://cryptotrades.to/), [CoinBeacon](https://coinbeacon.io/features/multi-exchange)
- Desktop ticker: "crypto ticker for desktop / mac / windows", "crypto ticker desktop app", "crypto widget for pc / desktop", "crypto price widget windows 11 / 10", "bitcoin ticker for desktop" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20for), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20widget%20for), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20widget); "picture in picture crypto" and "crypto price floating" give nothing relevant — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=picture%20in%20picture%20crypto)
- Stream overlay: "crypto stream overlay", "crypto price overlay" exist; "crypto ticker obs" and "crypto ticker for stream" give nothing useful — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20overlay), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20ticker%20obs). Results are thin and partly paid packs or old forum questions — [OBS forum](https://obsproject.com/forum/threads/not-sure-where-to-ask-find-this-but-trying-to-get-tradingview-widget-as-a-ticker-on-obs-studio.79632/latest), [itch.io](https://og-miyagi.itch.io/crypto-stream-widget/purchase), [Nerd or Die](https://nerdordie.com/product/crypto-stream-package/)
- Widget HTML / WordPress / Notion: "crypto price widget html", "crypto widget for website" exist; "crypto ticker html" and "wordpress crypto" give no suggestions; "notion crypto" is tracker/template intent — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20widget), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=wordpress%20crypto), [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=notion%20crypto). WordPress.org plugins fill the widget results — [WordPress.org](https://wordpress.org/plugins/cryptocurrency-price-widget/)
- Alerts: app, bot and extension intent; ours fire only while the tab is open — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20price%20alert); `index.html` line 387 in this repo
- Crypto TV: show/app/APK intent; "crypto tv live" exists but is ambiguous — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20tv)

### Inferences
- Placement, with no new pages (site rule): liquidations and exchange differences go in home H2s (section 4); desktop ticker goes in a home H2 or FAQ; the stream overlay, HTML, WordPress and Notion wording goes in /widgets/ H2s (section 5). "btc live liquidations youtube" suggests people keep a live liquidation stream open, which supports linking the liquidations H2 to Market TV mode (/?tv=1) in the body copy. It is not a title target.
- "Rekt scale", "Bell Brief", "Market TV" and "pop-out" are in-house names with no search demand found. Keep them as labels under plain-words headings.
- No feature justifies changing the home title away from "Live Crypto Prices". Liquidations is the only feature strong enough to consider for the title, and it does not fit within 60 characters with the brand suffix ("Live Crypto Prices, Liquidations & Ticker | CryptoPriceTicker" is 61).

### Gaps
- No volumes for any of these feature phrases; ranking above is by autocomplete presence and position, competitor strength, and fit.
- Did not verify whether the home "Exchange price gaps" and "Biggest movers" sections show 24-hour or 7-day data. The H2 wording in section 4 depends on it; check `index.html` before renaming.
