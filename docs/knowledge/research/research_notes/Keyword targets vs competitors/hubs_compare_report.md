# Keyword targets for the sector hubs, compare pages and weekly report (US, English, 1 Dec 2026)

Method. All data was pulled on 2026-12-01. Primary data:
- Google autocomplete (`suggestqueries.google.com`, `client=firefox&hl=en&gl=us`), 39 seed queries. DuckDuckGo autocomplete, 4 seeds, of which 3 came back empty, probably rate-limited.
- Google Trends, US, last 12 months (weekly) and last 90 days (daily), through the unofficial `trends.google.com/trends/api` endpoints: 8 comparison sets.
- Competitor `<title>`, description and H1 read with curl. CoinGecko, CryptoRank and Messari block curl (challenge pages), so their titles come from search-engine snippets.

Secondary data: 10 web searches (Parallel Search and WebSearch). The WebSearch tool's results are not confirmed to match Google's ranking, so the ranking lists below show who competes, not exact positions.

How to read the data:
- Autocomplete order is a relative signal of popularity, not search volume.
- Google Trends values are relative (0–100) within each comparison set, use broad match, and round low-volume terms down to 0. Treat them as rough ratios, never as volumes.
- I found no third-party per-keyword volume figures for these phrases (see Gaps).

## Q1. Sector hubs: what do people type, and is "list", "top", "best" or "prices" the main modifier?

### Takeaway
"List" is the one modifier that appears in Google autocomplete for every sector. "By market cap" appears for Layer 1, privacy and stablecoins. "Price" (singular) shows up sometimes and "prices" (plural, our current lead word) never does. In Google Trends the factual modifiers rank "top" > "list" > "prices"; "best" is larger than all three but we can't use it. Lead each hub title with "<Sector> … List" and add "Top … by Market Cap", which is factual because the hub tables are ordered by market cap.

The heads differ hugely in size. In the US, "ai crypto" and "meme coins" are far larger than Layer 1, Layer 2, DePIN, privacy or DeFi searches. AI and memecoins are the hubs worth the most title effort.

### Cited Findings
**Autocomplete (Google, US English, verbatim order):**
- "ai crypto coins" → ai crypto coins list | to buy | that will explode | on robinhood | 2026 | name | name list | price | top 10 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=ai%20crypto%20coins)
- "list of ai crypto" → list of ai crypto coins | tokens | (bare) | projects | cryptocurrencies | top ai crypto coins | all ai crypto coins | ai agents crypto — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=list%20of%20ai%20crypto)
- "ai crypto" → ai cryptography (x3 variants) | ai crypto | ai crypto coins | ai crypto trading | trading bot | news | to invest in. "ai crypto" shares its stem with "cryptography", so a title must say "coins" or "tokens" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=ai%20crypto)
- "layer 1 crypto" → list | coins | coins list | currencies | meaning | presale | list coinmarketcap | cryptocurrency | projects — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=layer%201%20crypto)
- "layer 1 blockchains" → list | by market cap | meaning | coins | projects | development company | coins list — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=layer%201%20blockchains)
- "layer 2 crypto" → list | coins list | coins | examples | news | list coinmarketcap | meaning | cryptocurrency | projects — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=layer%202%20crypto)
- "defi tokens" → list | meaning | crypto | examples | price | risk | coingecko | top defi tokens — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=defi%20tokens)
- "defi crypto" → list | meaning | wallet | price | coins | exchange | price prediction | loan — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=defi%20crypto)
- "depin crypto" → projects | price | meaning | list | projects list | miner | coins | mining | airdrop — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=depin%20crypto)
- "meme coins" → to buy | to buy now | trading | list | that will explode | reddit | on robinhood | website | explained — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=meme%20coins)
- "memecoin list" (one word) → mostly exchange-listing intent: memecoin listing date | listing sites | listing binance | memecoins listed on coinbase | tier list. The one-word spelling does not mean "list of meme coins" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=memecoin%20list)
- "privacy coins" → crypto | list | like zcash | crypto list | on coinbase | banned | coingecko | coinmarketcap | by market cap — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=privacy%20coins)
- "stablecoin list" → by market cap | binance | to buy | listed companies | binance price | etf list | issuers list | crypto list | decentralized stablecoin list — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=stablecoin%20list)
- "stablecoins" → list | explained | meaning | vs crypto | in crypto | vs tokenized deposits | by market cap | price | vs bitcoin — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=stablecoins)
- "gaming crypto" → gaming crypto coins | (bare) | tokens | coins list | coins to buy | news — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=gaming%20crypto)
- "crypto sectors" → heatmap | list | performance | chart | cryptocurrency sectors by 24h price change (this is CoinMarketCap's page title) | grayscale crypto sectors | crypto market sectors — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20sectors)
- DuckDuckGo "ai crypto coins": empty response (probably rate-limited), so nothing to cross-check — [DuckDuckGo autocomplete](https://duckduckgo.com/ac/?q=ai%20crypto%20coins&type=list)

**Google Trends (US, 12 months to 1 Dec 2026, weekly; each set scaled on its own):**
- Set A: mean / median / mean of last 4 weeks
  - ai crypto 40.8 / 42 / 6.8 (peak 100, week of 1–7 Mar 2026)
  - stablecoins 10.7 / 13 / 2
  - meme coins 6.8 / 7 / 5 (peak 11, week of 5–11 Jul 2026)
  - gaming crypto 4.9 / 5 / 0.2
  - defi crypto 2.4 / 3 / 0
  - [Trends set A](https://trends.google.com/trends/explore?date=today%2012-m&geo=US&q=meme%20coins,ai%20crypto,gaming%20crypto,defi%20crypto,stablecoins)
- Earlier run of set A with "privacy coins": privacy coins 1.0 against meme coins 6.8 (about 0.15× meme coins) — [Trends](https://trends.google.com/trends/explore?date=today%2012-m&geo=US&q=meme%20coins,ai%20crypto,stablecoins,privacy%20coins,defi)
- Set B: mean / mean of last 4 weeks
  - meme coins 55.6 / 40.2
  - depin crypto 3.8 / 0
  - layer 2 crypto 2.0 / 0
  - layer 1 crypto 1.8 / 0.2
  - So Layer 1, Layer 2 and DePIN each run at about 3–7% of "meme coins" — [Trends set B](https://trends.google.com/trends/explore?date=today%2012-m&geo=US&q=meme%20coins,layer%201%20crypto,layer%202%20crypto,depin%20crypto,gaming%20crypto)
- Modifier set: mean / median / mean of last 4 weeks
  - meme coins 59.7 / 58 / 43
  - best meme coins 10.5 / 10 / 2.5
  - top meme coins 4.6 / 5 / 0.8
  - meme coins list 3.1 / 1 / 0.2
  - meme coin prices 1.2 / 0 / 0
  - [Trends modifier set](https://trends.google.com/trends/explore?date=today%2012-m&geo=US&q=meme%20coins,meme%20coins%20list,best%20meme%20coins,top%20meme%20coins,meme%20coin%20prices)
- Last 90 days (daily, US): ai crypto mean 29.0 (last 4 points 18.8) and meme coins 16.8 (13). Over that window "ai crypto" is still about 1.5× "meme coins" — [Trends 90-day](https://trends.google.com/trends/explore?date=today%203-m&geo=US&q=meme%20coins,ai%20crypto,bitcoin%20vs%20ethereum,crypto%20gainers,crypto%20weekly)

**Market context:**
- Across 62 US crypto keywords, the median 12-month change in search volume was about −56% (Aug 2026). Explainer terms fell least: "what is blockchain" −18%. Commercial "best/review" terms fell most: "best crypto wallets" −76% — [Curio](https://oncurio.com/blog/crypto-search-demand-2026)
- Google Trends interest in "Memecoin" reached 77, its highest since Oct 2023, while "BTC" fell to 33 (Sept 2026). This is an exchange blog, so treat it as secondary — [Gate Blog](https://www.gate.com/blog/btc-search-volume-hits-a-one-year-low-why-is-meme-coin-search-volume-rising-against-the-trend)
- Worldwide Google interest in "crypto" sat near a one-year low in Feb 2026, at 30/100 against a peak of 100 in Aug 2025 — [Cointelegraph](https://cointelegraph.com/news/google-search-crypto-hover-yearly-low)

**Our pages:** each hub table is ordered by market cap and has a "Market cap" column. Layer 1 rows run BTC, ETH, BNB, XRP, SOL, TRX, HYPE, DOGE. Source: local build files `sector/layer-1/index.html` and `sector/ai/index.html`, checked 2026-12-01.

### Inferences
- Modifier ranking we can use: "list" (every sector) ≈ "top … by market cap" > "coins/tokens/projects" > "price". "Prices" adds little as a lead word, so keep "live prices" in the description and H1 tail. "To buy", "that will explode" and "best" are advice intent and stay out. A factual "Top … by market cap" title still matches the "top" share of those searches.
- Use the noun people pair with each sector:
  - "AI crypto coins" (+ "tokens")
  - "Layer 1 crypto" or "Layer 1 blockchains"
  - "Layer 2 crypto"
  - "DeFi tokens"
  - "DePIN crypto projects" ("projects" is the top DePIN completion)
  - "meme coins" (two words; the one-word "memecoin list" means exchange listings)
  - "privacy coins"
  - "stablecoin list"
  - "gaming crypto coins"
- Priority by demand: AI > memecoins > stablecoins > gaming > DeFi > DePIN ≈ Layer 2 ≈ Layer 1 > privacy. Layer 1 and Layer 2 are small heads where CoinMarketCap and CoinGecko are named in the autocomplete itself ("layer 1 crypto list coinmarketcap"), so they are navigational and hard to win.
- Two navigational completions show people want a dated, sortable list from a neutral source: "privacy coins by market cap" and "stablecoin list by market cap". Our extra columns (1-year rank, 52-week range, largest fall) are what can earn the click over CoinMarketCap and CoinGecko.
- "Crypto sectors" completes with heatmap, list, performance and chart. There is no `/sector/` index page (only the 9 hub folders exist), so this phrase is unserved. Any change belongs on an existing page (for example `/heatmap/`), not a new URL, while the indexing hold lasts.

#### Recommended hub patterns (titles measured ≤ 60 characters; no prices or dates)
Title pattern: `<Sector phrase> List: Top <noun> by Market Cap`. H1 is the same in sentence case. The description leads with the count, then "ranked by market cap", then our unique columns.

| Hub | Lead phrase (title) | Proposed title (length) | Secondaries for H1, description and H2 |
|---|---|---|---|
| ai | AI crypto coins list | AI Crypto Coins List: Top AI Tokens by Market Cap (49) | list of AI crypto tokens or projects; AI crypto coins price; top AI crypto coins |
| memecoins | meme coins list | Meme Coins List: Top Meme Coins by Market Cap (45) | top meme coins; meme coins by market cap; Dogecoin, Shiba Inu, Pepe |
| stablecoins | stablecoin list by market cap | Stablecoin List by Market Cap: USDT, USDC & Peg Tracker (55) | stablecoins list; stablecoins by market cap; stablecoin price/peg |
| gaming | gaming crypto coins list | Gaming Crypto Coins List: GameFi Tokens by Market Cap (53) | gaming crypto tokens; GameFi |
| defi | DeFi tokens list | DeFi Tokens List: DeFi & RWA Coins by Market Cap (48) | top DeFi tokens; DeFi crypto list; DeFi tokens price |
| depin | DePIN crypto projects list | DePIN Crypto Projects List: Tokens by Market Cap (48) | DePIN crypto list; DePIN coins; DePIN crypto price |
| layer-2 | layer 2 crypto list | Layer 2 Crypto List: Rollup Tokens by Market Cap (48) | layer 2 crypto coins list; layer 2 projects |
| layer-1 | layer 1 crypto list | Layer 1 Crypto List: Blockchain Coins by Market Cap (51) | layer 1 blockchains list; layer 1 blockchains by market cap; layer 1 crypto coins |
| privacy | privacy coins list | Privacy Coins List: Top Privacy Coins by Market Cap (51), or "Privacy Coins List: Monero, Zcash & More by Market Cap" | privacy coins by market cap; privacy coins like Zcash; privacy coins crypto list |

- Description example (138 chars): "23 AI crypto coins ranked by market cap: live prices, 7-day, 30-day and 1-year performance, sector median, 52-week range and largest fall."
- H2 ideas, replacing the current "AI performance", "AI coins one by one" and "Other sectors":
  - "AI crypto coins by 1-year performance"
  - "AI coins list: price, market cap and 52-week range"
  - "Other crypto sectors"
- Keep it factual and data-led. No "best", no FAQ markup.

### Gaps
- No search volumes. I had no Keyword Planner, Semrush or Ahrefs access, and found no published per-keyword US volumes for these phrases (looked in Parallel Search results; the closest was Curio's aggregate −56%). The owner's Ubersuggest account (used for `docs/BACKLINKS.md`) could pull volumes for the ~25 phrases in the table.
- Google Trends anomaly, unexplained. Many unrelated terms share a peak in the week of 1–7 Mar 2026 (ai crypto, gaming crypto, defi crypto, stablecoins, bitcoin vs ethereum, xrp vs bitcoin, usdt vs usdc, crypto weekly). It could be a real market event or a sampling artifact. I did not confirm which.
- The broad "ai crypto" Trends term may include trading-bot and "crypto AI" queries, so it overstates demand for an AI-coin list.
- Not tested: "top ai crypto", "layer 2 coins", "defi coins list", "rwa crypto". The DeFi hub is "DeFi & RWA" and RWA demand was not measured.

## Q2. Compare pages: which "X vs Y" pairs have demand, what modifiers follow, and which pairs are missing?

### Takeaway
17 of the 20 existing pairs show up in Google autocomplete as top-10 completions. I found no evidence for eth-vs-bnb, sol-vs-avax or arb-vs-op. US Trends ranks "bitcoin vs ethereum" first, then "ethereum vs solana", "xrp vs bitcoin" and "usdt vs usdc". "dogecoin vs shiba inu" is still an autocomplete pair but scores near zero in Trends. The modifiers that follow a pair are mostly "chart / chart overlay / graph". "Which is better", "difference" and "price" come next; "price prediction" and "investment" are off-limits; "market cap" never appeared.

Our compare pages have no chart: 0 SVGs in `compare/btc-vs-eth/index.html`. The first lever is a normalized 1-year overlay chart on the existing pages, which adds no new URL. After that, put "Chart" in the titles.

Pairs with clear demand that we lack, to hold for later: doge-vs-btc, doge-vs-xrp, hype-vs-sol, ada-vs-btc, ltc-vs-sol, ltc-vs-xrp, ltc-vs-zec, doge-vs-ltc, ada-vs-avax, sui-vs-xrp, pepe-vs-shib.

### Cited Findings
**Autocomplete for each seed (Google, US English, verbatim order):**
- "bitcoin vs" → ethereum | crypto | bitcoin cash | usd | sp500 | xrp | dollar | stocks | stablecoins | ethereum chart overlay — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20vs)
- "bitcoin vs ethereum " → chart overlay | vs solana | chart | chart overlay free | reddit | which is better | vs solana vs xrp | xrp solana performance | difference | graph — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20vs%20ethereum%20)
- "ethereum vs" → bitcoin | solana | xrp | ethereum classic | ether | bitcoin chart | bitcoin long term | usd | solana investment | bitcoin price — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=ethereum%20vs)
- "solana vs" → ethereum | xrp | bitcoin | hyperliquid | ethereum vs bitcoin | xrp price prediction | robinhood | cardano | sui | (one unrelated product query) — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=solana%20vs)
- "xrp vs" → bitcoin | xlm | solana | ethereum | ripple | xrpl | xrpc | usd | rlusd | bitcoin chart — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=xrp%20vs)
- "dogecoin vs" → bitcoin | shiba inu | xrp | litecoin | xrp price outlook 2026 | xrp fund demand | xrp which is better | usd | pepe | shiba inu investment — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=dogecoin%20vs)
- "cardano vs" → xrp | solana | ethereum | midnight | bitcoin | avalanche | ethereum 2030 comparison | xrp price 2027 | xrp price prediction | usd — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=cardano%20vs)
- "litecoin vs" → bitcoin | solana | zcash | xrp | ethereum | bitcoin cash | usd | dogecoin | bitcoin fees | bitcoin reddit — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=litecoin%20vs)
- "usdt vs" → usdc | usd | bitcoin | usdc crypto | usdt0 | usdc fees | usdc difference | solana | usdc reddit | usat — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=usdt%20vs)
- "btc vs" → usd | eth | sp500 | bch | ibit | gold chart | s&p 500 chart | eth chart | fbtc | xrp — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=btc%20vs)
- "eth vs" → btc | (non-crypto) | usd | sol | btc chart | (non-crypto) | solana | ethe | bitcoin | xrp — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=eth%20vs)
- "hyperliquid vs" → solana | lighter | ethereum | xrp | liquid | binance | kalshi | coinbase | aster | zcash — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=hyperliquid%20vs)
- "sui vs" → mostly sports fixtures. Crypto completions: solana (#2), xrp (#4), sol — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=sui%20vs)
- "shiba inu vs" → only dog breeds (akita, corgi, jindo …), no crypto completions — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=shiba%20inu%20vs)
- "pepe vs" → mostly football and memes. The one crypto completion is "pepe vs shiba inu" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=pepe%20vs)

**Google Trends:**
- US, 12 months, mean / median / mean of last 4 weeks:
  - bitcoin vs ethereum 33.5 / 37 / 4.2 (peak 100, week of 1–7 Mar 2026)
  - ethereum vs solana 14.5 / 15 / 0.8
  - xrp vs bitcoin 10.7 / 11 / 3
  - usdt vs usdc 5.9 / 7 / 1
  - dogecoin vs shiba inu 0.1 / 0 / 0
  - [Trends compare set](https://trends.google.com/trends/explore?date=today%2012-m&geo=US&q=bitcoin%20vs%20ethereum,ethereum%20vs%20solana,xrp%20vs%20bitcoin,dogecoin%20vs%20shiba%20inu,usdt%20vs%20usdc)
- Scale against the hubs (same set, US 12 months): bitcoin vs ethereum 3.1, meme coins 6.8, ai crypto 40.8. So the biggest compare query runs at about half of "meme coins" — [Trends cross-group](https://trends.google.com/trends/explore?date=today%2012-m&geo=US&q=meme%20coins,ai%20crypto,bitcoin%20vs%20ethereum,crypto%20gainers,crypto%20weekly)

**Who ranks and how they title (WebSearch results, not confirmed to match Google's order):**
- The "bitcoin vs ethereum" results are mostly explainers:
  - ethereum.org "Ethereum vs Bitcoin"
  - Nasdaq
  - CoinGecko Learn
  - MoonPay
  - Motley Fool "Bitcoin vs. Ethereum: How the 2 Crypto Giants Stack Up"
  - Kraken `/compare/ethereum-vs-bitcoin`
  - NerdWallet "Bitcoin vs. Ethereum: What's the Biggest Difference?"
  - iShares
  - CoinMarketCap Academy
  - Benzinga "Bitcoin vs Ethereum: Which Is Better To Buy?"
  - [WebSearch "bitcoin vs ethereum"](https://www.nerdwallet.com/investing/learn/bitcoin-vs-ethereum) (example result) and [Kraken compare](https://www.kraken.com/de/compare/ethereum-vs-bitcoin)
- Data-style comparison pages that rank:
  - Bit2Me, "XRP vs Solana (XRP vs SOL) — Price Comparison | Bit2Me". Prices in EUR inside the description, 24h/7d data only, FAQ block — [Bit2Me](https://bit2me.com/compare/ripple-vs-solana)
  - CryptoBeast, "Ethereum vs Solana (2026) – Honest Comparison". Sentiment blocks reading "Data being processed / Analysis in progress" — [CryptoBeast](https://cryptobeast.ai/compare/eth-vs-sol)
  - Coinbase converter "XRP to SOL Exchange Rate" also ranks for "xrp vs solana compare" — [Coinbase](https://www.coinbase.com/converter/xrp/sol)
- Advice-framed articles: Phemex "XRP vs Solana 2026: Which Altcoin to Buy in Bear Market"; CoinDCX "Shiba Inu vs Dogecoin: Can SHIB Reach DOGE's Heights?" — [Phemex](https://phemex.com/blogs/xrp-vs-solana-which-altcoin-to-buy-bear-market), [CoinDCX](https://coindcx.com/blog/cryptocurrency/shiba-inu-vs-dogecoin)
- CoinCodex has no `/compare/bitcoin-vs-ethereum/` page (returned 404 on 2026-12-01) — [CoinCodex](https://coincodex.com/compare/bitcoin-vs-ethereum/)
- Our compare pages: title "Bitcoin vs Ethereum: BTC vs ETH Price Comparison". The H2s are "BTC vs ETH: what the numbers show", "BTC and ETH side by side" and "BTC and ETH monthly closing prices". There is no SVG chart in the built page (local `compare/btc-vs-eth/index.html`, checked 2026-12-01).

### Inferences
- Demand for existing pairs, by evidence (autocomplete position plus Trends):
  1. btc-vs-eth (strongest)
  2. eth-vs-sol
  3. btc-vs-xrp (people type "xrp vs bitcoin" first)
  4. usdt-vs-usdc
  5. xrp-vs-sol, xrp-vs-eth, btc-vs-bch, btc-vs-sol, ada-vs-sol, xrp-vs-ada, ada-vs-eth, xrp-vs-xlm, btc-vs-ltc, eth-vs-etc, sol-vs-sui, doge-vs-pepe (all top-10 completions)
  6. No evidence in my seeds: eth-vs-bnb, sol-vs-avax and arb-vs-op. I did not run "bnb vs", "avalanche vs" or "arbitrum vs".
  7. doge-vs-shib: the autocomplete pair exists, but its Trends level is near zero in 2026. A 2021-era pair that has faded.
- Modifier strategy. Searchers want to see the two coins on one chart ("chart overlay", "graph", "performance"), and the explainer results serve the "difference / which is better" intent.
  - A normalized 1-year overlay (base 100) on the existing pages is the data feature that answers the top modifier. No competitor in my sample offers it with dated daily closes.
  - "Which is better" can be met factually: "Which performed better over 1 year" from our data. No advice.
  - Never "price prediction", "investment", "long term" or "to buy".
- Weak spots in the competition:
  - Explainers have no live or dated data.
  - Bit2Me shows only 24h/7d data in EUR and puts live prices in the meta description.
  - CryptoBeast has placeholder text.
  - CoinMarketCap and CoinGecko rank with Academy/Learn articles, not data tools.
  - So the data angle (1-year performance, volatility, largest fall, monthly closes) is open, but the head term is informational. Expect to rank for the "chart / performance / market cap" long tail first.
- Missing pairs to queue for after the indexing hold. Ranked by autocomplete position; check that we carry each coin first:
  1. Dogecoin vs Bitcoin: #1 for "dogecoin vs"
  2. Dogecoin vs XRP: #3, plus three more XRP completions including "which is better"
  3. Hyperliquid vs Solana: #4 for "solana vs", #1 for "hyperliquid vs". Hyperliquid vs Ethereum and vs XRP also appear.
  4. Cardano vs Bitcoin: #5 for "cardano vs"
  5. Litecoin vs Solana (#2), vs Zcash (#3), vs XRP (#4), vs Ethereum (#5) for "litecoin vs"
  6. Dogecoin vs Litecoin: in both directions
  7. Cardano vs Avalanche: #6
  8. Sui vs XRP
  9. Pepe vs Shiba Inu
  10. Newer niche pairs, check data coverage first: Cardano vs Midnight, Hyperliquid vs Lighter or Aster, XRP vs RLUSD, USDT vs USAT
- Out of scope (not coin-vs-coin): bitcoin vs gold, S&P 500, stocks or USD; BTC vs IBIT or FBTC (ETFs).
- A multi-coin query exists: "bitcoin vs ethereum vs solana", "bitcoin vs ethereum vs solana vs xrp", "bitcoin vs ethereum xrp solana performance". A 4-coin 1-year performance table on the existing `/compare/` index could serve it without a new URL.

#### Recommended compare patterns
- Titles, measured:
  - Now: `<A> vs <B>: <TA> vs <TB> Price & Performance`. Bitcoin vs Ethereum is 51 characters; the longest pair, Ethereum vs Ethereum Classic, is 60.
  - Once the overlay chart ships: `<A> vs <B>: <TA> vs <TB> Chart & Performance`. Bitcoin vs Ethereum 51, Ethereum vs Ethereum Classic 60, Dogecoin vs Shiba Inu 55, Bitcoin vs Bitcoin Cash 55, Arbitrum vs Optimism 51.
  - Stablecoin pair: "USDT vs USDC: Tether vs USD Coin Peg and Market Cap" (51). People type tickers here ("usdt vs usdc" is #1 for "usdt vs"), so lead with tickers.
- H1: keep "Bitcoin vs Ethereum (BTC vs ETH)".
- H2s:
  - "BTC vs ETH chart: 1-year performance" (after the chart ships)
  - "Which performed better: BTC or ETH over 1 year"
  - "BTC vs ETH market cap and volatility"
  - "BTC and ETH monthly closing prices"
  - Where people type the reverse order ("xrp vs bitcoin", "ethereum vs bitcoin"), add the reverse phrase once in the description or an H2.
- Description (144 chars): "Bitcoin vs Ethereum side by side: 1-year performance, volatility, market cap, 52-week range and monthly closing prices from daily exchange data."
- `/compare/` index: "crypto comparison" phrasing was not tested (gap). Candidate title: "Crypto Comparisons: Coin vs Coin Charts & Performance" (53), only after the charts exist.

### Gaps
- I did not test autocomplete for "bnb vs", "avalanche vs", "arbitrum vs", "optimism vs", "stellar vs", "compare crypto" or "crypto comparison". Demand for eth-vs-bnb, sol-vs-avax and arb-vs-op is unconfirmed.
- I could not read Kraken's compare page title by curl (no `<title>` in the response); its WebSearch title is "Ethereum vs. Bitcoin". CoinGecko Learn's title is blocked by a challenge page.
- No absolute volumes for any pair.
- "dogecoin vs shiba inu" at 0.1 may be rounding against a much bigger term in the same set. It is unconfirmed whether it has any real 2026 demand.

## Q3. Weekly report: which phrasing wins?

### Takeaway
The large daily-intent searches are "crypto gainers today" and "crypto market report today". The CoinMarketCap, CoinGecko and Yahoo live tables own those. A weekly page should target "weekly crypto market report" or "crypto weekly report/recap" as the head, and "crypto gainers this week" and "biggest crypto losers this week" as H2 long tails, because autocomplete offers both.

In Trends the broad heads rank "crypto market report" > "crypto weekly" > "crypto gainers" > "crypto losers" ≈ "crypto market this week". Keep "Weekly Crypto Market Report" as the title lead (it already is) and add "Gainers & Losers".

One cheap win: "crypto weekly close time" is the #1 completion for "crypto weekly". A one-line factual statement of when our week closes (UTC) would answer it.

### Cited Findings
**Autocomplete (Google, US English, verbatim order):**
- "crypto weekly" → close time | candle close time | (bare) | outlook | report | news | recap | sip calculator | cnbc arabia | close — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20weekly)
- "weekly crypto" → close time | asset flows | (bare) | etf | news | asset flows coinshares | crypto weekly forecast | weekly crypto report | weekly cryptocurrency and forex forecast | weekly crypto update — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=weekly%20crypto)
- "crypto market this week" → (bare) | this weekend | prediction | bitcoin market this week | events this week | outlook this week | news this week | crash this week | weekly close time | weekly close — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20market%20this%20week)
- "crypto gainers" → today | (bare) | and losers | and losers today | prediction | last hour | 1 hour | 2025 | this week | binance — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20gainers)
- "crypto losers" → today | (bare) | and gainers | this week | bitcoin losers | cryptocurrency losers | top crypto losers today | crypto biggest losers | crypto top losers | biggest crypto losers this week — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20losers)
- "crypto market report" → (bare) | today | 2026 | 2025 | bitcoin market report | cryptocurrency market report | blockchain market report | xrp market report | crypto industry report — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20market%20report)
- "crypto market summary" → (bare) | today | bitcoin market summary | xrp market summary | ethereum market summary | … | crypto market overview | crypto market trends — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=crypto%20market%20summary)
- DuckDuckGo "crypto gainers" → today | (bare) | tradingview | gainers and losers today | gainers and losers | top gainers today | biggest gainers | top gainers — [DuckDuckGo autocomplete](https://duckduckgo.com/ac/?q=crypto%20gainers&type=list)

**Google Trends:**
- US, 12 months, mean / median / peak week:
  - crypto market report 43.6 / 48 / 100 (week of 28 Jun–4 Jul 2026)
  - crypto weekly 24.4 / 31 / 53 (week of 1–7 Mar 2026)
  - crypto gainers 13.2 / 12 / 32 (week of 12–18 Apr 2026)
  - crypto losers 4.4 / 0 / 15
  - crypto market this week 3.8 / 0 / 23
  - All five round to about 0–1 over the last 4 weeks
  - [Trends report set](https://trends.google.com/trends/explore?date=today%2012-m&geo=US&q=crypto%20gainers,crypto%20losers,crypto%20weekly,crypto%20market%20this%20week,crypto%20market%20report)
- Cross-group set: crypto weekly 2.3 and crypto gainers 1.2, against meme coins 6.8 and ai crypto 40.8 — [Trends cross-group](https://trends.google.com/trends/explore?date=today%2012-m&geo=US&q=meme%20coins,ai%20crypto,bitcoin%20vs%20ethereum,crypto%20gainers,crypto%20weekly)

**Our page:** title "Weekly Crypto Market Report: Biggest Movers and Sectors". H2s: "Top 10 by 7-day change", "Bottom 10 by 7-day change", "Sectors this week", "New 52-week highs and lows", "Earlier weeks", "How this report is made". The page does not state the time of the daily close (local `market/index.html`, checked 2026-12-01).

### Inferences
- "Biggest movers" in the current title matches no completion I saw. The phrase people actually type is "gainers and losers". Replace "Biggest Movers" with "Gainers & Losers".
- The H2s "Top 10 by 7-day change" and "Bottom 10 by 7-day change" carry no search phrase. Rename them to the autocomplete long tails, "Top crypto gainers this week" and "Biggest crypto losers this week", keeping "(7-day change)" as a subtitle or caption.
- "Today" intent can't be served by a weekly page, so don't chase it. "Prediction", "outlook" and "forecast" completions are out of bounds.
- Add one sentence stating the weekly close, for example "The week closes at 00:00 UTC Monday". Verify against the build first. It answers "crypto weekly close time", the top completion. It is factual, not filler.

#### Recommended report pattern
- Title: "Weekly Crypto Market Report: Gainers, Losers & Sectors" (54). Alternative: "Crypto Gainers & Losers This Week: Weekly Market Report" (55), which leads with the long tail. I prefer the first, because "crypto market report" and "crypto weekly" are the larger Trends heads and it matches the current URL's topic.
- H1: "Weekly crypto market report: top gainers and losers this week"
- Description (145): "The biggest crypto gainers and losers this week, sector medians and new 52-week highs and lows, from exchange daily closes. Updated every Monday."
- H2s:
  - "Top crypto gainers this week"
  - "Biggest crypto losers this week"
  - "Crypto sectors this week"
  - "New 52-week highs and lows"
  - "Earlier weekly reports" (secondary phrases: "weekly crypto recap", "crypto weekly report")

### Gaps
- The Trends heads are broad match: "crypto market report" includes "… today" and "… 2026" queries. The share that is really weekly intent is unknown.
- I did not test "weekly crypto recap", "crypto weekly recap" or "top crypto gainers this week" as separate Trends terms. They likely round to 0 next to the heads.
- I could not confirm what close time our build uses for the week. Not visible in `market/index.html`.

## Q4. Where do CoinMarketCap, CoinGecko, CoinCodex, CryptoRank, Messari and CoinDesk rank, and how do they title these pages?

### Takeaway
CoinMarketCap and CoinGecko own the sector heads with near-identical templates: "Top <X> Tokens by Market Capitalization" and "Top <X> Coins by Market Cap". Both are 1h/24h/7d tables; CoinGecko adds AI-written "Category Overview" summaries. CoinCodex (a sectors page since Mar 2026), CryptoRank, CoinLore and several small sites copy the format. None in my sample leads with 1-year performance, largest fall or dated daily closes, which are our differentiators.

For weekly reports, CoinDesk has no public weekly recap page, only newsletters. CryptoRank publishes monthly recaps, and Messari could not be checked. The closest competitors are small data sites with exactly our concept (CoinPulseHQ, CryptosEyes), plus news sites (CryptoPotato, CoinGape) and institutional weeklies (Coinbase Institutional, Zerocap, Gate Ventures).

### Cited Findings
**CoinMarketCap** (titles, descriptions and H1s read by curl, 2026-12-01):
- Title pattern "Top <X> Tokens by Market Capitalization | CoinMarketCap", with an identical H1, for AI & Big Data, Layer 1, Layer 2, Memes, Stablecoin, DePIN, Gaming and DeFi.
- Description pattern "See today's latest prices of <X> crypto tokens listed by market capitalization ✔️ 24h volume ✔️ 24h price change ✔️".
- Sector index: "Cryptocurrency Sectors by 24h Price Change | CoinMarketCap".
- [CMC AI & Big Data](https://coinmarketcap.com/view/ai-big-data/), [CMC Layer 1](https://coinmarketcap.com/view/layer-1/), [CMC Memes](https://coinmarketcap.com/view/memes/), [CMC Stablecoin](https://coinmarketcap.com/view/stablecoin/), [CMC sectors](https://coinmarketcap.com/cryptocurrency-category/)
- Privacy: "Top Privacy Tokens by Market Capitalization | CoinMarketCap", columns 1h/24h/7d — [CMC Privacy](https://coinmarketcap.com/view/privacy)
- Gainers and losers: "See The Top Crypto Gainers And Losers Today [Updated] | CoinMarketCap" (has a timeframe selector) — [CMC gainers-losers](https://coinmarketcap.com/gainers-losers)

**CoinGecko:**
- Category pages: "Top Layer 1 (L1) Coins by Market Cap | Coingecko"; "Top DePIN Coins by Market Cap | Coingecko"; "Top Privacy Coins by Market Cap | Coingecko".
- Description pattern "Discover top <X> coins and view today's prices, market cap, 24h volume, charts, and more info."
- Pages carry AI-generated "Category Overview / Summary / Opportunities & Catalysts" blocks.
- [CoinGecko L1](https://www.coingecko.com/en/categories/layer-1), [CoinGecko DePIN](https://www.coingecko.com/en/categories/depin), [CoinGecko Privacy](https://www.coingecko.com/en/categories/privacy)
- Category index: "Top Crypto Categories: List of Crypto Sectors by Market Cap | Coingecko" (782 categories) — [CoinGecko categories](https://www.coingecko.com/en/categories)
- Gainers and losers: "Top Crypto Gainers & Losers Today | Coingecko", with 1h, 24h, 7d, 14d, 30d, 60d and 1y filters — [CoinGecko gainers-losers](https://www.coingecko.com/en/crypto-gainers-losers)
- CoinGecko blocks curl, so these titles come from search snippets.

**CoinCodex:**
- "Crypto Sectors & Categories | CoinCodex". Category names: "AI Crypto", "DeFi Coins", "Meme Coins", "Privacy Coins", "Layer 1", "Layer 2", "Gaming". 24h-centric columns — [CoinCodex sectors](http://coincodex.com/cryptocurrencies/sectors)
- The sector landing page launched in March 2026 — [CoinCodex announcement](https://coincodex.com/article/89753/new-crypto-sector-page-and-better-chart-performance)
- No `/compare/bitcoin-vs-ethereum/` page (404) — [CoinCodex](https://coincodex.com/compare/bitcoin-vs-ethereum/)

**CryptoRank:**
- "All Categories | CryptoRank.io". 26 broad categories (Blockchain, Stablecoin, Meme, DeFi, AI, DePIN, GameFi …) with 24h change and gainer/loser counts — [CryptoRank categories](https://cryptorank.io/categories)
- Monthly, not weekly, reports: "Crypto Market Recap: August 2026", "Crypto Fundraising Recap: November 2026" — [CryptoRank reports](https://cryptorank.io/insights/reports)

**CoinLore:** "AI Crypto Coins – Artificial Intelligence Blockchain Projects | CoinLore". Shows "Median 24h Change" and Bulls/Bears counts, close to our sector-median idea but over 24h only — [CoinLore AI](https://www.coinlore.com/crypto/artificial-intelligence)

**Small sites with the same format:**
- TrendiView "Crypto Categories — Layer 1, DeFi & Meme Coins" — [TrendiView](https://trendiview.com/crypto/categories)
- CoinClass "Crypto Categories & Sector Performance | AI, DeFi, Meme & More" — [CoinClass](https://coinclass.com/category)

**Listicles for "ai crypto coins list"** (WebSearch):
- Koinly "10 Best AI Crypto Coins (2026)"
- CryptoPotato "11 Best AI Crypto Coins in 2026: Top Projects to Watch"
- Finder
- Kraken `/categories/artificial-intelligence`
- CoinGecko categories
- [CryptoPotato](https://cryptopotato.com/best-ai-crypto-coins/), [Koinly](https://koinly.io/blog/ai-crypto-coins/), [Kraken](https://www.kraken.com/categories/artificial-intelligence?page=2)

**CoinDesk:** newsletters only. "Crypto Daybook Americas" (weekdays), "Crypto Long & Short" (Wednesdays), "Crypto for Advisors" (Thursdays). No public weekly market-recap page found — [CoinDesk newsletters](https://www.coindesk.com/newsletters)

**Messari:** `messari.io/sectors` returned a Vercel security checkpoint to curl, and the site shows a "Blockworks acquires Messari" banner. Its titles are not confirmed — [Messari](https://messari.io/report/crypto-news)

**Weekly-report competitors:**
- CoinPulseHQ "Weekly Crypto Market Wrap: Recap & Top Movers". Every Sunday, built only from data, top 50 coins, one URL with an archive below, "no price targets, no predictions" — [CoinPulseHQ](https://coinpulsehq.com/crypto-market-wrap)
- CryptosEyes "Weekly Movers: Top 10 Gainers & Losers". Top 100 coins, with a researched catalyst per mover and dated editions — [CryptosEyes](https://cryptoseyes.com/markets/weekly-movers/)
- CoinGape "Top Crypto Gainers of the Week" — [CoinGape](https://coingape.com/trending/top-crypto-gainers-of-the-week/)
- CryptoPotato "This Week's Biggest Winners and Losers Revealed … : Weekend Watch" and "…: Weekly Recap" — [CryptoPotato](https://cryptopotato.com/this-weeks-biggest-winners-and-losers-revealed-as-btc-dips-below-59k-weekend-watch)
- Gate Ventures "Weekly Crypto Recap (November 30, 2026)" — [Gate](https://www.gate.com/blog/gate-ventures-weekly-crypto-recap-november-30-2026)
- Zerocap "Weekly Crypto Market Wrap: 16 November 2026" — [Zerocap](https://zerocap.com/insights/weekly-crypto-market-wrap/weekly-crypto-market-wrap-16-november-2026)
- Coinbase Institutional "Weekly Market Commentary" — [Coinbase](https://www.coinbase.com/institutional/research-insights/research/weekly-market-commentary/weekly-2026-11-13)
- ETF Action "Cryptocurrency – Weekly Recap", which has visible "[Commentary pending …]" placeholders — [ETF Action](https://www.etfaction.com/cryptocurrency-weekly-recap)
- Yahoo Finance "Top Crypto Gainers Today" and "This Week's Top Altcoin Gainers" also appear for "crypto gainers this week" — [Yahoo](https://finance.yahoo.com/markets/crypto/gainers/)

### Inferences
- Copying the CoinMarketCap/CoinGecko template exactly ("Top X Coins by Market Cap") puts us in a contest we can't win on authority. Use their matching words ("list", "top", "by market cap") but make the description and H2s say what they lack: 1-year performance rank, 52-week range, largest fall, dated daily close, and a sector median over 7d/30d/1y (CoinLore's median is 24h only).
- CoinGecko's AI-written category summaries and CryptoBeast's or ETF Action's placeholders are the weakness our "no AI filler, no fake data" rules avoid. The page should show that with a visible "data as of <daily close>" line (not in the title).
- On the weekly report, CoinPulseHQ is the direct look-alike (Sunday, data-only, one URL plus archive), and CryptosEyes is close. What we have that they lack: sector medians, 52-week highs and lows, exchange closes and an Atom feed. Name them in H2s ("Crypto sectors this week", "New 52-week highs and lows") so the page matches those sub-queries.
- Compare pages compete mainly with explainers and a few thin data pages. A dated 1-year overlay chart is the clearest gap (see Q2).

### Gaps
- Not confirmed: Messari's sector pages and titles (blocked), CryptoRank per-category page titles (Cloudflare challenge), CoinGecko's current AI, meme, stablecoin, gaming and DeFi category titles (blocked; pattern inferred from the L1, DePIN and privacy snippets), and Kraken's compare page title (empty HTML to curl).
- I did not check Google positions directly. The WebSearch and Parallel results show who competes, not their Google rank for the exact query.
