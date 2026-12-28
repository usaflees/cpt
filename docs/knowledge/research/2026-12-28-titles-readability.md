# Titles, keywords and readability of every page (28 Dec 2026)

Asked by the owner: "Perform passes on all live pages and perform deep analysis on ways to improve the titles, keywords
and readability". All 154 sitemap pages were read from the deployed commit (titles, descriptions, headings and visible text, with
the reading level and the longest sentences measured). Fifteen were also read on
the live site and matched it: home, heatmap, converter, race, comparison list, widgets, About, Trust, Brand, Accessibility, ETH, GRAM,
Bitcoin vs Ethereum, AI and meme coins. The weekly report came back as an old stored copy, so it was read from the repo only.
Evidence is marked **official**, **study** (large sample), **case** (small sample or one vendor) or **seen** (we looked).

## What the evidence says

1. **Google rewrites boilerplate and repeated words, not good titles.** Its title-link page asks for titles that describe the page and
   avoid repeated words and text that is the same on every page (official). In a November sample, titles cut from a
   template were replaced 23.5% of the time, against 13.6% for the rest (pagespeedmatters.com, 25 Nov; case). Titles Google
   kept had a median of 48.5 characters (saaslinkbuilding.com, 25 Nov; case).
2. **Rewording a title that already matches the search brings little.** A December test of reworded titles found no gain
   (thecitedagency.com, 24 Dec; case). Another found gains mostly from shorter titles (alexfirdaus.com, 21 Dec; case, small
   sample). So most titles stay, and only the ones with a clear fault change.
3. **Descriptions should differ from page to page.** Google says the same or similar description on every page doesn't
   help, and that data specific to the page does (official). It rewrites about three in four, fewer on short searches such as
   "kaspa price" (saaslinkbuilding.com, 29 Oct; case).
4. **People search old names.** "matic price", "rndr price", "toncoin price", "worldcoin price" and "fetch ai price" each
   get about ten completions in Google's autocomplete, and "fantom price" completes too (seen, 28 Dec). Five of our titles
   didn't carry the old name.
5. **People ask how two coins differ, and whether a stablecoin holds its peg.** "Difference between bitcoin and
   ethereum" and "is usdc pegged to the dollar" complete (seen). The pages answer both since PR 104. Their titles didn't say so.
6. **Reading level doesn't bring AI citations, but people need it.** SISTRIX found no link between readability scores and AI
   citations (22 Oct; study). A title and a paragraph that match the question do help (arXiv 2610.15033; study).

## What was wrong, and what changed

| # | Pages | Fault | Change |
| --- | --- | --- | --- |
| 1 | 114 coins | One description with the name swapped | Each ends with one line that is true only of that coin (`content/coin-lines.json`), also shown at the top of the page as "BTC in short" |
| 2 | 20 comparisons | Titles and descriptions left out the "what is the difference" section, and the answer to "which did better" came second | "Differences" in every title, a hand-written description per pair (`descriptions` in `content/compare-notes.json`), the answer first |
| 3 | 9 renamed coins | Old name missing or doubled brackets: "Gram (formerly Toncoin) (GRAM)" | "Gram (GRAM, formerly Toncoin)" in title, H1 and share title |
| 4 | 4 sector lists | "Meme Coins List: Top Meme Coins" repeats itself. "Rollup Tokens" is wrong for Polygon, Immutable and Stacks. "Peg Tracker" promises live data on weekly closes | New titles below. The other five stay |
| 5 | 9 sector lists | Description promised "live prices" but the tables hold daily closes. Phones hid market cap, the figure the list is ranked by | Description names the returns that are there. Phones show 1-year return and market cap (stablecoins: price and market cap) |
| 6 | 4 stablecoins | Title didn't mention the peg | "Live Chart & Peg" |
| 7 | Coin, sector, comparison and report text | "Annualized", "lockstep", "non-stablecoins", "median" without an explanation, long sentences joined by semicolons | Short sentences, each term explained where it is used |
| 8 | About | One 11-sentence paragraph of definitions, one sentence of 72 words | A list with one line per figure. Reading level fell from grade 10 to 8 |
| 9 | About, Trust, Accessibility, Brand, Widgets, Race, Heatmap | British spelling and dates beside American ones | American throughout. The About page's Privacy section is untouched |
| 10 | Converter | "For every coin" above a list of 24 | "For the 24 largest coins" |

**Left alone on purpose:** the home page title (the only page Google has indexed so far), 101 coin titles that already match "<coin> price
today in USD", five sector titles, and the titles of the heatmap, converter, weekly report, race, widgets, About and Trust pages.

## Not built here

- **A 1-year chart on comparison pages.** "Chart" is what people type most after "<coin> vs <coin>" (already in `docs/QUEUE.md`).
- **All-time high on coin pages** (already in `docs/QUEUE.md`).
- Checking the result: Search Console shows which titles and descriptions Google uses once it has crawled the pages. Judge after late January.

## Titles, old and new

| Page | Old | New |
| --- | --- | --- |
| brand/ | Brand Kit: Logos, Colours & Banners \| CryptoPriceTicker | Brand Kit: Logos, Colors & Banners \| CryptoPriceTicker |
| coin/aero/ | Aero, formerly Aerodrome (AERO) Price Today in USD | Aero (AERO, formerly Aerodrome) Price Today in USD |
| coin/cake/ | Pancake, formerly PancakeSwap (CAKE) Price Today in USD | Pancake (CAKE, formerly PancakeSwap) Price Today in USD |
| coin/dai/ | Dai (DAI) Price Today in USD: Live Chart | Dai (DAI) Price Today in USD: Live Chart & Peg |
| coin/fdusd/ | First Digital USD (FDUSD) Price Today in USD: Live Chart | First Digital USD (FDUSD) Price Today: Live Chart & Peg |
| coin/fet/ | Artificial Superintelligence Alliance (FET) Price Today | ASI Alliance (FET, Fetch.ai) Price Today in USD: Live Chart |
| coin/gram/ | Gram, formerly Toncoin (GRAM) Price Today in USD | Gram (GRAM, formerly Toncoin) Price Today in USD: Live Chart |
| coin/pol/ | Polygon (POL) Price Today in USD: Live Chart | Polygon (POL, formerly MATIC) Price Today in USD: Live Chart |
| coin/render/ | Render (RENDER) Price Today in USD: Live Chart | Render (RENDER, formerly RNDR) Price Today in USD |
| coin/s/ | Sonic (S) Price Today in USD: Live Chart | Sonic (S, formerly Fantom) Price Today in USD: Live Chart |
| coin/sky/ | Sky, formerly Maker (SKY) Price Today in USD | Sky (SKY, formerly Maker) Price Today in USD: Live Chart |
| coin/usdc/ | USD Coin (USDC) Price Today in USD: Live Chart | USD Coin (USDC) Price Today in USD: Live Chart & Peg |
| coin/usdt/ | Tether (USDT) Price Today in USD: Live Chart | Tether (USDT) Price Today in USD: Live Chart & Peg |
| coin/wld/ | World (WLD) Price Today in USD: Live Chart | World (WLD, formerly Worldcoin) Price Today in USD |
| compare/ada-vs-eth/ | Cardano vs Ethereum: ADA vs ETH Price & Performance | Cardano vs Ethereum (ADA vs ETH): Differences & Performance |
| compare/ada-vs-sol/ | Cardano vs Solana: ADA vs SOL Price & Performance | Cardano vs Solana (ADA vs SOL): Differences & Performance |
| compare/arb-vs-op/ | Arbitrum vs Optimism: ARB vs OP Price & Performance | Arbitrum vs Optimism (ARB vs OP): Differences & Performance |
| compare/btc-vs-bch/ | Bitcoin vs Bitcoin Cash: BTC vs BCH Price & Performance | Bitcoin vs Bitcoin Cash (BTC vs BCH): Differences |
| compare/btc-vs-eth/ | Bitcoin vs Ethereum: BTC vs ETH Price & Performance | Bitcoin vs Ethereum (BTC vs ETH): Differences & Performance |
| compare/btc-vs-ltc/ | Bitcoin vs Litecoin: BTC vs LTC Price & Performance | Bitcoin vs Litecoin (BTC vs LTC): Differences & Performance |
| compare/btc-vs-sol/ | Bitcoin vs Solana: BTC vs SOL Price & Performance | Bitcoin vs Solana (BTC vs SOL): Differences & Performance |
| compare/btc-vs-xrp/ | Bitcoin vs XRP: BTC vs XRP Price & Performance | Bitcoin vs XRP (BTC vs XRP): Differences & Performance |
| compare/doge-vs-pepe/ | Dogecoin vs Pepe: DOGE vs PEPE Price & Performance | Dogecoin vs Pepe (DOGE vs PEPE): Differences & Performance |
| compare/doge-vs-shib/ | Dogecoin vs Shiba Inu: DOGE vs SHIB Price & Performance | Dogecoin vs Shiba Inu (DOGE vs SHIB): Differences |
| compare/eth-vs-bnb/ | Ethereum vs BNB: ETH vs BNB Price & Performance | Ethereum vs BNB (ETH vs BNB): Differences & Performance |
| compare/eth-vs-etc/ | Ethereum vs Ethereum Classic: ETH vs ETC Price & Performance | Ethereum vs Ethereum Classic (ETH vs ETC): Differences |
| compare/eth-vs-sol/ | Ethereum vs Solana: ETH vs SOL Price & Performance | Ethereum vs Solana (ETH vs SOL): Differences & Performance |
| compare/sol-vs-avax/ | Solana vs Avalanche: SOL vs AVAX Price & Performance | Solana vs Avalanche (SOL vs AVAX): Differences & Performance |
| compare/sol-vs-sui/ | Solana vs Sui: SOL vs SUI Price & Performance | Solana vs Sui (SOL vs SUI): Differences & Performance |
| compare/usdt-vs-usdc/ | USDT vs USDC: Tether vs USD Coin Peg and Market Cap | USDT vs USDC (Tether vs USD Coin): Differences & Peg |
| compare/xrp-vs-ada/ | XRP vs Cardano: XRP vs ADA Price & Performance | XRP vs Cardano (XRP vs ADA): Differences & Performance |
| compare/xrp-vs-eth/ | XRP vs Ethereum: XRP vs ETH Price & Performance | XRP vs Ethereum (XRP vs ETH): Differences & Performance |
| compare/xrp-vs-sol/ | XRP vs Solana: XRP vs SOL Price & Performance | XRP vs Solana (XRP vs SOL): Differences & Performance |
| compare/xrp-vs-xlm/ | XRP vs Stellar: XRP vs XLM Price & Performance | XRP vs Stellar (XRP vs XLM): Differences & Performance |
| sector/layer-2/ | Layer 2 Crypto List: Rollup Tokens by Market Cap | Layer 2 Crypto List by Market Cap, with 1-Year Returns |
| sector/memecoins/ | Meme Coins List: Top Meme Coins by Market Cap | Meme Coins List by Market Cap, with 1-Year Returns |
| sector/privacy/ | Privacy Coins List: Top Privacy Coins by Market Cap | Privacy Coins List by Market Cap, with 1-Year Returns |
| sector/stablecoins/ | Stablecoin List by Market Cap: USDT, USDC & Peg Tracker | Stablecoin List by Market Cap: USDT, USDC & Peg History |

## Descriptions, a sample (146 changed)

| Page | Old | New |
| --- | --- | --- |
| coin/btc/ | Bitcoin (BTC) price today in USD, live from Coinbase, Binance and Kraken: chart, market cap, 52-week range and monthly returns. | Bitcoin (BTC) price today in USD: live chart, 52-week range and supply. Digital money with no central operator, capped at 21 million coins. |
| coin/kas/ | Kaspa (KAS) price today in USD, live from Kraken: chart, market cap, 52-week range and monthly returns. | Kaspa (KAS) price today in USD, live from Kraken: chart, 52-week range and supply. A mined coin whose ledger can add ten blocks a second. |
| coin/usdc/ | USD Coin (USDC) price today in USD, live from Binance and Kraken: chart, market cap, 52-week range and monthly returns. | USD Coin (USDC) price today in USD: live chart, peg history and supply. Circle's dollar token, backed by cash and US government securities. |
| coin/pepe/ | Pepe (PEPE) price today in USD, live from Coinbase, Binance and Kraken: chart, market cap, 52-week range and monthly returns. | Pepe (PEPE) price today in USD, live from Coinbase, Binance and Kraken: chart, 52-week range and supply. The frog meme coin from 2023, fixed at 420.69 trillion. |
| compare/btc-vs-eth/ | Bitcoin (BTC) vs Ethereum (ETH) side by side: 1-year performance, volatility, market cap, 52-week range and monthly closing prices from daily exchange data. | Bitcoin vs Ethereum: one records payments, the other runs programs. How BTC and ETH differ in supply and security, and which did better over 1 year. |
| compare/xrp-vs-xlm/ | XRP vs Stellar (XLM) side by side: 1-year performance, volatility, market cap, 52-week range and monthly closing prices from daily exchange data. | XRP vs Stellar (XLM): two payment networks with a co-founder in common. How they differ in supply and smart contracts, and which did better over 1 year. |
| compare/doge-vs-shib/ | Dogecoin (DOGE) vs Shiba Inu (SHIB) side by side: 1-year performance, volatility, market cap, 52-week range and monthly closing prices from daily exchange data. | Dogecoin vs Shiba Inu: DOGE adds 5 billion coins a year, while about 41% of all SHIB has been destroyed. How they differ, and which did better. |
| sector/ai/ | 14 AI crypto coins ranked by market cap, including NEAR Protocol, Bittensor and World: live prices, 7-day, 30-day and 1-year performance, sector median. | 14 AI crypto coins ranked by market cap, led by NEAR Protocol, Bittensor and World: 7-day, 30-day and 1-year returns, and what each coin does. |
| sector/layer-2/ | 11 Layer 2 crypto tokens ranked by market cap, including OKB, Arbitrum and Mantle: live prices, 7-day, 30-day and 1-year performance, sector median. | 11 Layer 2 crypto tokens ranked by market cap, led by OKB, Arbitrum and Mantle: 7-day, 30-day and 1-year returns, and what each coin does. |
| sector/stablecoins/ | 4 stablecoins ranked by market cap, including Tether, USD Coin and Dai: live prices and how far each peg moved from $1.00 over the year. | 4 stablecoins ranked by market cap, led by Tether, USD Coin and Dai: who issues each one, how it holds its peg, and how far it moved from $1.00 over the year. |
| compare/ | 20 crypto comparisons, from Bitcoin vs Ethereum to USDT vs USDC: 1-year performance, volatility, market cap and monthly closes from daily exchange data. | 20 crypto comparisons, from Bitcoin vs Ethereum to USDT vs USDC: how each coin works, which did better over 1 year, market cap, volatility and monthly closes. |
| heatmap/ | Live crypto heatmap of the top 100 coins: each tile sized by market cap and coloured by its 24-hour price change. Group by sector. Free, no sign-up. | Live crypto heatmap of the top 100 coins: each tile sized by market cap and colored by its 24-hour price change. Group by sector. Free, no sign-up. |
