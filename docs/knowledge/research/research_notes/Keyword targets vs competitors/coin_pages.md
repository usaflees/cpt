# Keyword targets for coin pages (/coin/<ticker>/), US English, as of 1 December 2026

Method and limits, read first:
- Google autocomplete was read on 1 Dec 2026 (about 18:00 UTC) from
  `https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=<query>`, 38 queries in all.
  Autocomplete order is a relative signal of how often people type a phrase, not a search volume. Lists are
  capped at 10 and personalisation is off for this endpoint, but Google also filters suggestions, so a phrase
  that is missing has not been shown to have zero demand.
- DuckDuckGo (`https://duckduckgo.com/ac/?q=...`) answered HTTP 200 with an empty body on 4 tries, with and without
  `type=list`, so there is no DuckDuckGo data. Bing was not tried (the brief said it returns nothing here).
- Google Trends: the autocomplete endpoint answered, but `trends.google.com/trends/api/explore` returned HTTP 429.
  The weekly "bitcoin" series below comes from Google's Trends page as indexed by the Parallel search tool,
  not from my own query.
- Search volumes are third-party estimates. None comes from Google Keyword Planner run for this site. Each one is
  marked with its source and date.
- Page facts (titles, headings, sections) come from the built files in this repo (`coin/*/index.html`, data as of
  29 Nov 2026).

## 1. Which modifiers do people type after "<coin> price" and "<coin>"? (BTC, ETH, SOL, XRP, DOGE, PEPE, LINK, SUI, HYPE, TAO)

### Takeaway
"usd", "today" and "chart" appear after "<coin> price" for all 10 coins. On average "usd" ranks 3.5, "today" 3.7
and "chart" 4.9. "live" shows up only for the big coins (BTC, ETH, XRP). "history" shows up for 6 of 10 coins.
"prediction" (with year variants) shows up for every coin and comes first for 6 of the 10. The site's rules ban
prediction pages, so we can't target that demand.

### Cited Findings
Raw Google autocomplete lists (US, English, 1 Dec 2026), in the order Google returned them:
- "bitcoin price " → usd, today, live, prediction, chart, now, in 2010, history, 2009, prediction 2030 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20price%20)
- "ethereum price " → usd, today, prediction, prediction 2030, chart, live, prediction 2027, usd prediction, history data, prediction 2040 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=ethereum%20price%20)
- "solana price " → usd, prediction, today, prediction 2030, chart, prediction 2040, prediction 2027, history, usd chart, now — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=solana%20price%20)
- "xrp price " → today, usd, prediction, chart, live, prediction 2040, prediction 2027, today in usd, prediction 2028, forecast 2027 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=xrp%20price%20)
- "dogecoin price " → prediction, usd, prediction 2030, prediction 2027, history, prediction 2026, prediction 2040, today, 2030, chart — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=dogecoin%20price%20)
- "pepe price " → prediction, prediction 2030, today, prediction 2040, prediction 2026, chart, prediction 2027, in 2030, prediction 2050, usd — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=pepe%20price%20)
- "chainlink price " → prediction, prediction 2030, chart, today, usd, prediction 2040, prediction 2027, history, prediction 2028, news — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=chainlink%20price%20)
- "sui price " → prediction, prediction 2030, usd, today, chart, prediction 2040, prediction 2027, prediction 2026, target, usd chart — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=sui%20price%20)
- "hyperliquid price " → prediction, prediction 2030, chart, prediction 2040, usd, today, prediction 2027, target, prediction 2026, prediction 2028 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=hyperliquid%20price%20)
- "bittensor price " → prediction, prediction 2030, chart, today, usd, prediction 2040, target, prediction reddit, history, 2030 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bittensor%20price%20)
- "bitcoin " (bare name) → bitcoin price, bitcoin price usd, bitcoin price today, bitcoin news, bitcoin usd, bitcoin price live, bitcoin chart, bitcoin stock, bitcoin value, bitcoin today — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20)
- "pepe coin " → pepe coin price, price prediction, news, price prediction 2030, price prediction 2040, price 2030, value, reddit, price today, price prediction 2050 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=pepe%20coin%20)
- Ticker forms:
  - "btc price " → usd, today, live, chart, prediction, now, usdt, reddit, today usd, prediction 2030 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=btc%20price%20)
  - "eth price " → usd, prediction, today, prediction 2030, chart, live, prediction 2027, target, history, prediction 2040 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=eth%20price%20)
  - "sol price " → usd, chart, prediction, today, prediction 2030, right now, then off-topic completions (costco, person, net worth, school of public policy) — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=sol%20price%20)
  - "doge price " → prediction, today, usd, prediction 2030, chart, prediction 2040, history, prediction 2050, prediction 2027, now — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=doge%20price%20)
  - "hype price " → prediction, usd, chart, prediction 2030, today, crypto, target, live, prediction 2040, prediction 2027 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=hype%20price%20)
  - "tao price " → prediction, today, prediction 2030, usd, chart, prediction 2040, prediction 2027, crypto, prediction 2050, prediction 2026 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=tao%20price%20)
  - "link price " → prediction, usd, prediction 2030, today, chart, crypto, prediction 2027, target, prediction 2040, prediction 2026 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=link%20price%20)
- Question prefixes:
  - "how much is bitcoin " → right now, worth, worth right now, today, worth now, selling for today, stock, per share, at, in 2010 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=how%20much%20is%20bitcoin%20)
  - "is bitcoin " → dead, a good investment, going to go back up, still a good investment, going up, mining legal, mining profitable, safe, crashing, cryptocurrency — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=is%20bitcoin%20)
  - "bitcoin price by " → year, minute, end of 2026, 2030, the second, hour, year end, year chart, december 2026, end of 2027 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20price%20by%20)
  - "bitcoin price history " → chart, chart 10 years, chart 20 years, by year, chart 15 years, 5 years, graph, chart 5 years, all time, by month — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20price%20history%20)

### Inferences
Modifier tally over the 10 "<full name> price " lists (position 1 is the top suggestion; "–" means not in the top 10):

| Modifier | BTC | ETH | SOL | XRP | DOGE | PEPE | LINK | SUI | HYPE | TAO | Lists | Mean position |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| usd | 1 | 1 | 1 | 2 | 2 | 10 | 5 | 3 | 5 | 5 | 10/10 | 3.5 |
| today | 2 | 2 | 3 | 1 | 8 | 3 | 4 | 4 | 6 | 4 | 10/10 | 3.7 |
| chart | 5 | 5 | 5 | 4 | 10 | 6 | 3 | 5 | 3 | 3 | 10/10 | 4.9 |
| prediction (any form) | 4 | 3 | 2 | 3 | 1 | 1 | 1 | 1 | 1 | 1 | 10/10 | first for 6 coins |
| history | 8 | 9 | 8 | – | 5 | – | 8 | – | – | 9 | 6/10 | – |
| live | 3 | 6 | – | 5 | – | – | – | – | – | – | 3/10 | – |
| now | 6 | – | 10 | – | – | – | – | – | – | – | 2/10 | – |
| target / forecast | – | – | – | 10 | – | – | – | 9 | 8 | 7 | 4/10 | prediction-type |
| news | – | – | – | – | – | – | 10 | – | – | – | 1/10 | – |

- People look for the price first in USD and "today", then as a chart. "Live" and "now" matter only for the big
  coins. This matches the order on the bare-name list for Bitcoin: price, price usd, price today, news, usd,
  price live, chart.
- For smaller coins (PEPE, LINK, SUI, HYPE, TAO) most of the top 10 is predictions, so the demand left for an
  allowed page is "today", "usd", "chart" and sometimes "history".
- Ticker searches carry the same modifiers. "sol", "link" and "hype" are ambiguous: "sol price" drifts to a person
  named Sol Price and a Costco link, and Google adds "crypto" to "hype"/"link"/"tao". So the full name plus the
  ticker in parentheses (the current pattern) is the right title anchor.
- None of the 18 "<coin|ticker> price" lists had "market cap" in its top 10. That doesn't mean nobody searches
  "<coin> market cap" (I didn't query it), but it isn't a modifier people add after "price".
- The suggestion lists for BTC carry suggest-subtype code 131 on several of the top items. I didn't interpret
  this undocumented field.

### Gaps
- I couldn't get volume per modifier, so the ranking above is by suggestion order, not search counts. Google
  Keyword Planner needs an Ads account. KWS Trends has no report for "bitcoin price" (`/keywords/us/bitcoin-price`
  returns 404).
- No DuckDuckGo or Bing comparison (empty responses).
- I didn't run the full alphabet soup ("bitcoin price a", "b", …) because of the call budget. Only "bitcoin price by",
  "bitcoin price on" and "bitcoin price history" were expanded.

## 2. Which long-tail data questions have demand that our unique sections answer?

### Takeaway
Autocomplete shows real, multi-variant demand for several data questions the coin pages already answer: "if I
invested $1000 in <coin> …", "<coin> 52 week high/low", "<coin> monthly returns", "<coin> order book", "<coin> price
difference between exchanges", "<coin> drawdown", "best/worst month" and "crypto slippage calculator". The headings
and text on the pages mostly don't use those words. The strongest data question we can't answer is "<coin> all
time high", because the page has no all-time-high figure.

### Cited Findings
Raw lists (Google autocomplete, US, 1 Dec 2026):
- "bitcoin best month" → bitcoin best months historically, bitcoin best month, crypto best months, btc best months, bitcoin best performing months, polymarket bitcoin best month, polymarket bitcoin best month 2026, bitcoin best and worst months, best bitcoin etf with monthly dividends — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20best%20month)
- "bitcoin worst month" → bitcoin worst month, bitcoin worst month since 2022, btc worst month, crypto worst months, bitcoin worst performing months, bitcoin best and worst months — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20worst%20month)
- "bitcoin monthly returns" → monthly returns, chart, chart 2026, table, coinglass, percentage, 2026, heatmap, calculator, average monthly returns — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20monthly%20returns)
- "bitcoin drawdown" → drawdown, history, chart, from ath, from all time high, from ath to cycle low, (a named analyst's analysis), crypto drawdown, btc drawdown depth recovery time, crypto drawdown chart — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20drawdown)
- "how far is bitcoin from" → Google gave no completions for this phrasing and returned "how much is bitcoin …" variants instead (from 2009 worth, at right now, on cash app, at its peak, on binance, on coinbase, on bybit, on robinhood, on 2010, for one share) — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=how%20far%20is%20bitcoin%20from)
- "solana correlation" → solana correlation, solana correlation to bitcoin, solana ethereum correlation, solana how to buy (only 4 suggestions) — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=solana%20correlation)
- "if i invested 1000 in bitcoin" → in 2010, in 2009, 10 years ago, in 2010 worth today, in 2015, when it started, 5 years ago, in 2013, 20 years ago, in 2010 how much would it be today — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=if%20i%20invested%201000%20in%20bitcoin)
- "bitcoin price on " → on release, on coinbase, on 2010, on robinhood, on 2018, on 2017, on 2016, on 2013, on 2009, on 2015 — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20price%20on%20)
- "best time to buy bitcoin" → best time to buy bitcoin, in 2026, before halving, 2025, reddit, in history, during the week, now, in australia, on cash app — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=best%20time%20to%20buy%20bitcoin)
- "bitcoin price coinbase vs" → only "bitcoin price vs coinbase price" — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20price%20coinbase%20vs)
- "bitcoin order book" → order book, live, heatmap, depth, pressure, tradingview, data, coinglass, coinbase, chart — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20order%20book)
- "bitcoin slippage" → bitcoin slippage, crypto slippage, crypto slippage meaning, btc slippage, crypto slippage calculator, crypto slippage explained, crypto slippage tolerance — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20slippage)
- "bitcoin price difference" → between exchanges, (bare), between countries, crypto price difference between exchanges, crypto price difference, bitcoin price different exchanges, bitcoin price comparison, comparison year wise, comparison calculator, comparison chart — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20price%20difference)
- "bitcoin all time high" → (bare), price, date, and low chart, chart, and low, prediction, in inr, usd, cad — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20all%20time%20high)
- "bitcoin 52 week" → low, high and low, high, range, moving average, high and low in usd, high and low in inr, average, (bare), moving average usd — [Google autocomplete](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%2052%20week)
- What the BTC page carries today (built 29 Nov 2026):
  - Headings: "BTC price performance", "BTC monthly closing prices", "BTC on-chain activity", "BTC price on each
    exchange", "Who's buying BTC right now, and who's selling?", "What would a big BTC order cost?", "Where are the
    big BTC orders waiting?", "When does BTC usually move?", "What would BTC be worth now?", "Convert BTC to USD".
  - Text: "Bitcoin's best full month was Aug 2026 (+24.95%) and its worst was Jun 2026 (-20.43%). Its largest fall
    between daily closes within the year was 39.5%".
  - The monthly table has Month / Close (USD) / Change for 12 months.
  - The Time Machine date input runs from `min="2015-01-01"`.
  - The words "all-time high", "drawdown" and "correlation" appear 0 times in the BTC page text.
  - Source: [repo coin/btc/index.html](../../../../../coin/btc/index.html)
- The SOL page says "Over the last 90 days its daily moves had a correlation of 0.87 with Bitcoin's" — [repo coin/sol/index.html](../../../../../coin/sol/index.html)
- Competitors put the all-time high in text: Coinbase "Bitcoin's all time high is $126,210.50, which was reached on
  October 6, 2025", Binance an "All Time High Oct 6, 2025 $126,198.07" block, CoinDesk a "What is Bitcoin's All-Time
  High?" section — [Coinbase](https://www.coinbase.com/price/bitcoin); [Binance](https://www.binance.com/en/price/bitcoin); [CoinDesk](https://www.coindesk.com/price/bitcoin) (via Parallel web_fetch, 29 Nov–1 Dec 2026)
- CoinGecko's coin page shows a markets table with spread and ±2% depth per exchange, so exchange depth isn't unique
  to us as a table. As far as I saw it has no slippage calculator and no hour-of-day section — [CoinGecko](https://www.coingecko.com/en/coins/bitcoin)

### Inferences
Ranked target phrases. Head terms go first, then long-tail, ranked by evidence strength × how well the page answers ×
effort. "BTC" stands for any coin; long-tail evidence was collected for Bitcoin, plus Solana for correlation.

| # | Target phrase (pattern) | Demand evidence (autocomplete) | Page element that answers it | Fit / action |
|---|---|---|---|---|
| 1 | <coin> price today | 10/10 coin lists, mean pos 3.7; "how much is bitcoin today / right now / worth right now" | Title, H1, live price block, key-facts sentence | Add "Today" to title and H1 (see Q3) |
| 2 | <coin> price usd, <coin> usd, btc to usd | 10/10, mean pos 3.5; "bitcoin usd" #5 on bare list | Title/description; "Convert BTC to USD" section | Add "USD" to title; converter section already matches "to usd" |
| 3 | <coin> price chart, <coin> chart | 10/10, mean pos 4.9 | Chart (30d/1y) | Keep "Chart" in title |
| 4 | <coin> price live / now / right now | BTC, ETH, XRP (+btc, hype tickers); "now" BTC, SOL, doge | Live price from Coinbase/Binance/Kraken | Keep "Live" in title |
| 5 | if i invested 1000 in <coin> [N years ago / in YEAR] | 10 completions for BTC | "What would BTC be worth now?" (Time Machine) | Strong fit. Rename H2 to use "invested" wording. Data starts 2015-01-01, so the 2009/2010/2013 variants are out of reach |
| 6 | <coin> 52 week high / low / range | 10 completions | Performance section (52-week high/low with dates) | Already in description; name it in the H2 |
| 7 | <coin> monthly returns [table/chart/percentage/average] | 10 completions; Coinglass appears as a navigational variant | Monthly closes table (has a Change column) | Rename H2 "monthly returns and closing prices"; 12 months only |
| 8 | <coin> price on <exchange> / price difference between exchanges | "bitcoin price on coinbase" #2; "price difference between exchanges" #1, plus "crypto price difference between exchanges" | "BTC price on each exchange" + exchange gaps | Name the exchanges in the H2 |
| 9 | <coin> order book [live/depth/pressure] | 10 completions | "Where are the big BTC orders waiting?" + buyers vs sellers | Put "order book" in the H2; "pressure" fits the buyers/sellers block |
| 10 | <coin> price history [by month / by year / chart N years] | 6/10 coin lists; 10 completions for BTC | Monthly table (12 months), 1y chart, Time Machine (from 2015) | Partial: our history is 1 year of text. Use "price history" in an H2 or description, not the title |
| 11 | <coin> all time high [price/date/chart] | 10 completions; "how much is bitcoin at its peak" | Not on page | Data gap: queue item (all-time high, its date and % below it, from a verifiable source) |
| 12 | <coin> drawdown [history / from ath / chart] | 10 completions | Key facts: "largest fall … within the year" | Partial: add the word "drawdown". "From ATH" needs #11 |
| 13 | <coin> best / worst month(s) [historically] | 9 + 6 completions, including "best and worst months" | Key facts: best/worst full month (last 12 months) | Partial: people want multi-year seasonality; we cover one year |
| 14 | crypto / bitcoin slippage [calculator] | 7 completions, mostly generic "crypto slippage" | "What would a big BTC order cost?" | Use the word "slippage" in the H2 or lead sentence |
| 15 | <coin> price by hour; best time to buy bitcoin [during the week] | "by hour" 1 of 10; "best time to buy bitcoin" 10 completions | "When does BTC usually move?" | Partial. Use "by hour" wording and describe it as data, not "best time to buy" advice |
| 16 | <coin> correlation to bitcoin | Only 4 suggestions for "solana correlation" | Key facts: 90-day correlation | Low demand. Keep as text; a labelled stat is optional |
| 17 | <coin> news | "bitcoin news" #4 on bare list; "chainlink price news" | Newsflash section | Low fit for ranking (fresh-news competition); no action |

- The page is strongest on #5–#9: each has 7–10 autocomplete variants, and the page holds the actual numbers. The
  usual blocker is that the heading wording doesn't match the query ("What would BTC be worth now?" vs "if I
  invested 1000 in bitcoin").
- In several of these query families, the top completions point to data we don't hold: multi-year history,
  all-time highs, 2010 prices. Headings should match honestly and not promise those.

### Gaps
- No volume figures for any long-tail phrase. Third-party tools that would give them (Ahrefs, Semrush, Keyword
  Planner) weren't reachable without accounts.
- I didn't query the long-tail families for altcoins (for example "ethereum all time high", "xrp monthly returns",
  "if i invested in solana"), so their demand for smaller coins is unconfirmed. Smaller coins probably have far
  fewer completions.
- I didn't query "why is <coin> down today", "<coin> market cap" or "<coin> price alert". See Q5 for the Trends
  evidence of a "why is crypto down" spike.
- I didn't check whether the Time Machine shows the dated price itself (which would answer "bitcoin price on
  2017") or only the current value.

## 3. Which head-term modifiers go in the title vs description vs H2s? Is "Price Today", "Live Price" or "Price Chart" the stronger title phrase?

### Takeaway
"Price Today" plus "USD" is the strongest title phrase: "today" and "usd" appear in all 10 lists and rank above
"chart", while "live" appears in only 3. Every major competitor title we read has "today" and/or "USD". Ours has
neither. Recommended title: "{Name} ({SYM}) Price Today in USD: Live Chart". Its 31-character suffix is the same
length as the current " Price: Live Chart & Market Cap", so the current fallback tiers still apply. Move "market
cap" to the description, which already has it, and put data-question wording in the H2s.

### Cited Findings
- CoinMarketCap: "Bitcoin price today, BTC to USD live price, marketcap and chart | CoinMarketCap". The PEPE page uses
  the same pattern. — [CoinMarketCap BTC](https://coinmarketcap.com/currencies/bitcoin/); [CoinMarketCap PEPE](https://coinmarketcap.com/currencies/pepe/) (curl, 1 Dec 2026)
- CoinDesk: "Bitcoin price today, BTC to USD live price, marketcap and chart | CoinDesk" — [CoinDesk](https://www.coindesk.com/price/bitcoin) (Parallel fetch, 29 Nov 2026)
- CoinGecko: "Bitcoin Price: BTC/USD Live Price Chart, Market Cap & News Today | Coingecko"; H1 "Bitcoin BTC Price" — [CoinGecko](https://www.coingecko.com/en/coins/bitcoin) (Parallel fetch, 30 Nov 2026)
- Coinbase: "Bitcoin (BTC) Price USD Today, News, Charts, Market Cap | Coinbase"; H1 "Bitcoin Price (BTC)" — [Coinbase](https://www.coinbase.com/price/bitcoin)
- Binance: "$60,467.27 Bitcoin Price (BTC/USD) Today | Live Chart". It puts a live price in the title, which our rules
  ban. — [Binance](https://www.binance.com/en/price/bitcoin)
- Kraken: "Bitcoin price today - BTC price chart & live trends"; H1 "Bitcoin Price" — [Kraken](https://www.kraken.com/prices/bitcoin) (curl, 1 Dec 2026)
- LiveCoinWatch: "Bitcoin (BTC) live coin price, charts, markets & liquidity" — [LiveCoinWatch](https://www.livecoinwatch.com/price/Bitcoin-BTC)
- CoinLore: "Bitcoin Price, Chart, Market Cap, BTC Coin Essentials | CoinLore" — [CoinLore](https://www.coinlore.com/coin/bitcoin)
- Ours: "Bitcoin (BTC) Price: Live Chart & Market Cap" (44 chars); H1 "Bitcoin (BTC) price"; description "Bitcoin (BTC)
  price today in USD, live from Coinbase, Binance and Kraken. 24h change, chart, market cap, 1-year performance and
  52-week range." The longest titles already use shorter fallbacks: "Artificial Superintelligence Alliance (FET) Live
  Price", "World Liberty Financial (WLFI) Price & Live Chart". The longest standard title is "Virtuals Protocol
  (VIRTUAL) Price: Live Chart & Market Cap" (58). — [repo coin/*/index.html](../../../../../coin/btc/index.html)
- Site rules: titles ≤ 60 characters with no prices or dates; descriptions ≤ 160 — [DECISIONS.md](../../../DECISIONS.md) (2026-10-30 entries)
- A crypto agency keyword list puts "Bitcoin price today" at KD 91. It says CoinMarketCap and CoinGecko "own these
  keywords" and advises targeting sub-queries instead. (Third-party; KD is the tool's difficulty score.) — [The Kollab, 15 Apr 2026](https://thekollab.io/articles/top-crypto-keywords)

### Inferences
Recommended patterns. Lengths were computed with Python against the real coin names.

| Element | Recommended pattern | Length check |
|---|---|---|
| Title (default) | `{Name} ({SYM}) Price Today in USD: Live Chart` | Suffix 31 chars, the same as today's, so names up to 29 chars fit. BTC = 44. The same coins as now fall back. |
| Title fallback 1 | `{Name} ({SYM}) Price Today & Live Chart` | Suffix 25, names up to 35 |
| Title fallback 2 | `{Name} ({SYM}) Price Today` | Suffix 12, names up to 48 (FET's 43-char name fits) |
| Title alternative (keeps market cap) | `{Name} ({SYM}) Price Today: Live USD Chart & Market Cap` | Suffix 41, names only up to 19; many coins would fall back, so not recommended as the default |
| H1 | `{Name} ({SYM}) price today` | Matches the title's lead phrase. "today" is true once the live price loads. The no-JavaScript snapshot shows a dated "As of …" close, which is honest. |
| Description | `{Name} ({SYM}) price today in USD, live from Coinbase, Binance and Kraken: chart, market cap, 52-week range and monthly returns.` | Fixed part 114 chars, names up to 46: BTC 127, HYPE 132, VIRTUAL 141, FET 157. All coins fit, so no fallback is needed. |
| H2s (data questions) | "BTC monthly returns and closing prices"; "BTC price on Coinbase, Binance and Kraken"; "BTC slippage: what would a big order cost?"; "BTC order book: where are the big orders waiting?"; "BTC price by hour: when does it usually move?"; "If you had invested in BTC: what would it be worth now?"; "BTC price performance and 52-week range" | Each puts the query noun first and keeps the plain question after it, so it isn't keyword stuffing |
| Key-facts sentence | Add "drawdown" after "largest fall" and "best and worst months" wording; when all-time-high data exists, add "X% below its all-time high of $Y (date)" | Text only |

- "Live" stays in the title: it comes 3rd for BTC, which is the most valuable page, and every competitor uses it.
  "Chart" stays because it appears in 10/10 lists. "Market Cap" leaves the title because it is the weakest
  modifier in autocomplete, and the description keeps it.
- "History" fits the H2s and description better than the title. Our history in text is 12 months, while the
  completions ask for "10 years", "20 years" and "all time".
- Whether "Today" counts as a "date" under the DECISIONS rule is for the owner to confirm. It isn't a calendar
  date and doesn't go stale, and it's what CoinMarketCap, CoinDesk, Kraken, Coinbase, CoinGecko and Binance all use.
- Ticker H2s ("BTC …") read naturally for majors. For ambiguous tickers (SOL, LINK, HYPE, SUI, TAO) the full name
  is safer in at least one H2 and in the key-facts sentence (the current sentences already use "Solana's",
  "Bitcoin's").
- Expect little measurable effect until pages are indexed. Google had indexed 1 of 134 pages (CLAUDE.md), and title
  wording doesn't drive indexing. Google may also rewrite titles. Ship this as one site-wide template change and
  measure it later with the 14/28-day windows in the experimentation notes.

### Gaps
- No click-through data compares "Price Today" with "Price Chart" titles for crypto. The ranking rests on
  autocomplete order and competitor convention only.
- I didn't verify how Google renders our current title in results (no SERP snapshot for our domain).

## 4. Which phrases must we avoid per site rules, and which in-scope variants fit an existing page?

### Takeaway
Avoid every prediction, forecast or target phrase, even though "prediction" ranks first for 6 of 10 coins. Also
avoid per-currency variants ("in inr", "cad"), opinion or advice questions ("is bitcoin a good investment", "best
time to buy" framed as advice), and stock/share confusions. In-scope variants map to existing elements with no new
URLs: "btc to usd" / "bitcoin usd" → the converter section on the coin page plus `/convert/`; "price on coinbase" →
the exchange section; "52 week" → performance; "news" → newsflash.

### Cited Findings
- Prediction and target completions are in every coin list ("prediction 2030/2040/2027/2026/2050", "target",
  "forecast 2027") — [Google autocomplete, e.g. "pepe price "](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=pepe%20price%20)
- Per-currency completions: "bitcoin all time high in inr", "… cad"; "bitcoin 52 week high and low in inr" — [Google autocomplete "bitcoin all time high"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20all%20time%20high); [Google autocomplete "bitcoin 52 week"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%2052%20week)
- Opinion/advice completions: "is bitcoin dead / a good investment / going to go back up / going up / safe /
  crashing" — [Google autocomplete "is bitcoin "](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=is%20bitcoin%20)
- Prediction-market completions: "polymarket bitcoin best month 2026" — [Google autocomplete "bitcoin best month"](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20best%20month)
- Stock/ETF confusion: "bitcoin stock", "how much is bitcoin stock / per share / for one share" — [Google autocomplete "bitcoin "](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=bitcoin%20); [Google autocomplete "how much is bitcoin "](https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl=us&q=how%20much%20is%20bitcoin%20)
- Site rule: "No pages per currency pair or price predictions; converter is one page plus a section per coin" — [DECISIONS.md](../../../DECISIONS.md) (2026-10-30)
- The coin page already has a "Convert BTC to USD" section, and `/convert/` is a single page — [repo coin/btc/index.html](../../../../../coin/btc/index.html)
- CoinGecko links per-currency pages from every coin page ("BTC / CAD", "BTC / INR", …), which is the URL family the
  rules exclude for us — [CoinGecko](https://www.coingecko.com/en/coins/bitcoin)

### Inferences
- Avoid as targets anywhere (title, H1, description, H2): prediction, forecast, price target, "price by 2030", "by
  end of 2026", "in 2030"; "<coin> price in <currency>" and "<coin> to <fiat other than USD>"; "is <coin> a good
  investment / dead / going up"; "best time to buy" as advice; "<coin> stock / per share"; "polymarket …"; anything
  with "reddit". Don't add "Prediction" even as a "we don't predict" note in headings. It would be keyword bait.
- In scope on existing elements:
  - "btc to usd", "bitcoin usd", "btc price usdt" → converter section (our prices are USD; Binance's feed may be
    USDT, so check how it is labelled)
  - "bitcoin price on coinbase/binance/kraken", "price vs coinbase price", "price difference between exchanges" →
    exchange section
  - "how much is bitcoin right now/worth now" → H1 and key facts
  - "bitcoin price by minute/by the second" → live price (no heading needed)
  - "<coin> news" → newsflash
  - "bitcoin 52 week high and low in usd" → performance section
- "Best time to buy bitcoin during the week" sits next to "When does it usually move?" Match it with neutral
  wording ("by hour", "by day of week" if that ever gets built), never "best time to buy".

### Gaps
- I didn't check whether Google treats "today" in a title as a date-like freshness claim. I found no guidance
  either way.

## 5. How big is the demand, and what does Google show for these queries? (volume estimates, Trends, SERP features)

### Takeaway
Head crypto price terms are large but owned by CoinMarketCap, CoinGecko and exchanges, and Google answers
"bitcoin"/"bitcoin price" with its own price card. Retail search interest in Bitcoin is near five-year lows (Google
Trends "bitcoin" worldwide was 19 in mid-October 2026 and 28 in the week of 22 Nov 2026). AI Overviews and People
Also Ask are common on crypto results. Realistic clicks for a new site are in the long-tail data questions, not the
head terms.

### Cited Findings
- Third-party volume estimates (agency list, "cross-referenced" Ahrefs and Keyword Planner; country not stated):
  "Bitcoin price today" KD 91 / 719K, "Ethereum price USD" KD 89 / 300K, "XRP price live" KD 85 / 28,000,
  "Dogecoin price today" KD 71 / 12,000, "BTC to USD converter" 5,000, "Solana price prediction" 40,000. The same
  page also says "Bitcoin price today" alone has "over 10 million monthly searches", which contradicts its own
  719K figure, so treat these as rough. — [The Kollab, 15 Apr 2026](https://thekollab.io/articles/top-crypto-keywords)
- Google Keyword Planner averages for "bitcoin" by year, as reported secondhand: 2021 18.6M, 2022 9.15M a month
  (scope not stated) — [ExpertBeacon, 19 Feb 2024](https://expertbeacon.com/bitcoin-search-trends-a-window-into-the-worlds-fascination-with-crypto)
- Coinbase's ~68,000 /price/ pages bring "roughly 2.3 million monthly visits" and rank top-10 for "32,000+
  keywords" (third-party estimate, undated) — [GrackerAI case study](https://gracker.ai/case-studies/coinbase)
- Google Trends, worldwide, "bitcoin", weekly: 98 on 1 Feb 2026, 19 on 11 and 18 Oct 2026, 22 on 1 Nov, 30 on 15 Nov,
  28 on 22 Nov 2026 — [Google Trends explore page (as indexed)](https://trends.google.com/trends/explore?date=today%205-y&q=bitcoin)
- Several outlets reported "bitcoin" search interest at a five-year low in late October 2026 — [crypto.news, 28 Oct 2026](https://crypto.news/bitcoin-search-interest-five-year-low-robinhood); [Journal du Coin, 26 Oct 2026](https://journalducoin.com/bitcoin/bitcoin-crypto-recherches-google-trends-plus-bas-5-ans)
- "buy crypto" was near its yearly peak in October 2026 while "buy bitcoin" fell to its lowest in a year — [Gate blog, 4 Nov 2026](https://www.gate.com/blog/crypto-entry-intent-is-recovering-why-is-btcs-search-purchase-intent-declining-instead)
- Google Trends, worldwide: "is crypto dead" was 7–20 each day from 12–25 Nov 2026, and "why is crypto down" peaked
  at 100 on 14 Nov 2026 — [BTSE blog, 26 Nov 2026](https://www.btse.com/blog/is-crypto-dead-nov-26/)
- Searching "Bitcoin" on Google shows a Google Finance BTC-USD price card with a chart, market cap and volume — [MEXC, 22 Nov 2026](https://www.mexc.fm/learn/article/google-finance-bitcoin-track-btc-usd-price-trends-and-sentiment-for-free/1).
  CoinMarketCap says Google's live price chart for "Bitcoin price" appears above every result and uses CoinMarketCap
  metadata (vendor's own claim) — [CoinMarketCap, Apr 2026](http://coinmarketcap.com/academy/article/how-google-powers-its-finance-products-with-coinmarketcap-api).
  Google briefly removed BTC/ETH charts in Oct 2024 over "inaccurate data" and then restored them — [Decrypt, 17 Oct 2024](https://decrypt.co/286836/bitcoin-ethereum-price-charts-return-to-google-search)
- AI Overviews: an agency reports AI Overviews on 93% of "major branded crypto queries" after September 2026, with
  methodology not disclosed — [ICODA, 14 Oct 2026](https://icoda.io/ai/ai-overviews-branded-crypto-queries-research).
  Semrush found finance had the largest growth in commercial queries triggering AI Overviews, +231% in six months
  (Nov 2025–Apr 2026, US desktop) — [Semrush, 2 Jul 2026](https://www.semrush.com/blog/ai-overviews-commercial-search-study).
  Ahrefs found AI Overviews mean 58% lower CTR for top-ranking pages (Dec 2025 data) — [Business Wire via Yahoo Finance, 19 May 2026](https://finance.yahoo.com/sectors/technology/articles/research-googles-ai-overviews-now-081300259.html)
- People Also Ask was on 51% and AI Overviews on 31% of 648 Google US result pages on 29 Oct 2026 (a general keyword
  set, not crypto-specific) — [Linkeddit, 29 Oct 2026](https://linkeddit.com/blog/people-also-ask-ai-overviews)
- Binance's coin page carries its own "People Also Ask" style questions ("What is 1 Bitcoin Price in USD today?",
  "What Is the Current Price of Bitcoin (BTC)?") — [Binance](https://www.binance.com/en/price/bitcoin)

### Inferences
- Head terms ("<coin> price today/usd/live") are answered on the results page by Google's price card and contested
  by sites with KD 85–91. They belong in the title for relevance, but they won't be the traffic source in the near
  term.
- Demand is cyclical. Today's low retail interest means smaller absolute numbers for every phrase. The news-led
  completions ("bitcoin worst month since 2022", "why is crypto down") show that sharp falls create spikes our
  dated key-facts sentence and monthly table can answer factually.
- Pages that state the specific, dated number (best month, largest fall, exchange gap, slippage for $X) are what
  an AI Overview can cite. This fits the existing citation box. The ICODA and Semrush figures support "AI Overviews
  are frequent on crypto" but don't give a crypto-price-specific share.

### Gaps
- No US-specific, dated volume for any coin-price phrase from a primary tool (Keyword Planner, Ahrefs, Semrush).
- I didn't take a live Google SERP snapshot for "bitcoin price", "bitcoin monthly returns" or "if i invested 1000
  in bitcoin", so AI Overview and People Also Ask presence per query is unconfirmed. The Trends explore API
  returned 429.
- The ICODA 93% figure has no disclosed method. Treat it as an agency claim.
