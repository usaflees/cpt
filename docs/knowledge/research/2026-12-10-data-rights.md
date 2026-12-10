# Data-rights digest: what each source lets the site do (10 Dec 2026)

AI resource plan, item 1 (the gate for any paid tool, per-call sale or licensing deal). Builds on
`2026-11-08-competitor-gaps-and-news.md` (section "Exchange terms already cover today's live prices") and fact
`exchange-data-terms`. Every verdict below is a reading of the source's own published terms for the owner to decide
on, not legal advice. "Unclear" means the source's own page did not settle the question; it is not a yes.

How it was read: each terms page was fetched on 10 Dec 2026 through a page-reading service; the date in brackets
after each quote is the copy date that service reported, or the page's own "last updated" date where it shows one.
Pages that could not be read directly are marked, with where the wording came from instead.

## The answer in one paragraph

Only the five US government sources the Bell Brief reads (Federal Reserve, BLS, BEA, SEC, CFTC) allow every use,
including selling derived figures. Every exchange the site uses (Coinbase, Kraken, Binance, OKX, Bybit) and both
aggregators (CoinLore, DefiLlama) reserve server-side redistribution and commercial use for their own written
consent or a paid licence; Coinbase, OKX, CoinLore and DefiLlama also bar plain public display without consent, and
for Kraken, Binance and Bybit display alone is unclear. Coinbase's terms (updated 7 Aug 2026) go further than the 8 Nov note said:
they now also forbid using its data "for any other purpose related to the ... operation of artificial
intelligence technologies", which reads directly on `/mcp` serving Coinbase prices and Coinbase-derived statistics
to AI agents. So no per-call paid tool, licence sale or AI-collective licence should carry exchange-derived numbers
until the owner has written consent or a licensed source. The cheapest licensed path found is CoinMarketCap
(free Basic key with a commercial licence for one product, attribution required), which still forbids passing its
data on "on a standalone basis", so it suits the pages but not a resale API.

## Verdict per source and use

"Display" is today's browser-direct display on the site. "Server fetch" is the site's own server or build fetching
the data and passing it on (as `/mcp` `get_live_price` does from Coinbase and Kraken, the weekly build does for
the stats `get_coin_stats` serves, and the Bell Brief Worker does for its bitcoin move). "Sell per call" is charging for derived figures (x402, Pay Per Use). "AI licence"
is licensing pages that carry the data to an AI collective (ILC) or to a crawler for pay.

| Source | Used for | Display | Server fetch | Sell per call | AI licence |
|---|---|---|---|---|---|
| Coinbase Exchange (`api.exchange`, `ws-feed`) | live prices, candles, order book, `/mcp` live price, Bell Brief bitcoin move (1-minute candles), weekly stats fallback (0 coins on 10 Dec) | No without consent | No without consent | No | No (AI clause) |
| Coinbase retail API (`api.coinbase.com/v2`) | fiat exchange rates | Unclear (likely same Market Data terms) | Unclear | No | Unclear |
| Kraken (spot REST/WS, futures WS) | live prices, candles, liquidations, `/mcp` live price, weekly stats (17 coins on 10 Dec) | Unclear (permission asked for commercial use) | Unclear, leans no | No without permission | Unclear |
| Binance (`data-api` / `data-stream.binance.vision`, `fstream`) | live prices, candles, weekly stats (97 coins on 10 Dec), liquidations | Unclear (current terms unreadable; old terms: no if profiting) | Unclear, leans no | No | No (non-commercial share-alike if Vision terms apply) |
| OKX (public instruments, WS) | liquidation tape | No without consent | No | No | No |
| Bybit (public WS) | liquidation tape | Unclear | No | No | No |
| CoinLore (`api.coinlore.net`) | coin list, supply, market cap (weekly) | No without consent | No without consent | No | No |
| DefiLlama free API | TVL, stablecoin supply (on-chain section) | No without permission | No without permission | No | No |
| CoinMarketCap (not used on the site) | identity watch comparison only | Yes with Basic key and attribution | Yes inside the one product | No (no standalone redistribution) | No |
| Federal Reserve, BLS, BEA, SEC, CFTC | Bell Brief release times and headlines | Yes, cite the source | Yes | Yes | Yes |

## What each source says

### Coinbase Exchange: no display, no server redistribution, no AI use without written consent
Source: [Market Data Terms of Use](https://www.coinbase.com/legal/market_data), "Last updated: August 7, 2026"
(copy of 9 Dec 2026). The licence is "solely for you and/or the officers and employees of your entity" and use "is
exclusively for you or your entity's personal or research purposes and may not be used to build an application
intended for use by end users other than for you or your officers/employees". Without "prior express written
consent" you may not "Redistribute, display, or disseminate the Market Data—or any data, charts, analytics,
research, or other works based on, referring to, or derived from the Market Data ('Derived Works') — to any third
party outside of your organization". Clause 3.5 bars using Market Data to "develop, train, fine-tune, teach,
validate, benchmark, or otherwise improve any artificial intelligence or machine learning model, algorithm,
chatbot, agent, or other automated system ... or for any other purpose related to the research, development, or
operation of artificial intelligence technologies." Clause 3.3 also bars "generic or fair value prices" and
"indexes, fixings, or other benchmarks" built from the data. Contact for questions: the address the page gives in
section 13. Coinbase's documentation says that using the Exchange market data API binds the user to these terms
(cited in the 8 Nov research).

What this means: the site's live ticks, heatmap, correlations, the Bell Brief's bitcoin move (computed on the server
from Coinbase 1-minute candles and published on the site and in its feed), and `/mcp` `get_live_price` (which fetches Coinbase on the server and hands the price to AI agents) are all inside the
restriction. The AI clause is new since the 8 Nov reading and is the sharpest point for the AI resource plan.

### Coinbase retail API (`/v2/exchange-rates`): unclear
The endpoint's docs page ([Data API, Exchange Rates](https://docs.cdp.coinbase.com/coinbase-business/track-apis/exchange-rates))
states no terms. The Coinbase App docs point to the Developer Platform terms
([Developer Platform Terms of Service](https://www.coinbase.com/legal/developer-platform/terms-of-service), "Last
modified: June 23, 2026"), which bar using the tools "in any manner that is not expressly authorized by these terms".
The Market Data terms define Market Data as "all data made available to you by Coinbase", which on its face covers
this endpoint too. Not confirmed which document Coinbase applies; treat as the stricter one.

### Kraken: commercial use of public data needs permission; display itself unclear
Source 1: [Kraken API intro, Notices](https://docs-legacy.kraken.com/api/docs/guides/global-intro/) (Kraken's legacy
docs site; the same notice on the current docs site was not confirmed): "You must seek our prior permission for
certain uses of the Kraken API's. This includes, but is not limited to, any non-personal commercial use of data
from publicly accessible endpoints, such as market data, exchange status, and any other data." It names a
market-data address for requests. Source 2: [Global Terms of Service](https://www.kraken.com/legal/global-terms)
("Last updated: December 2, 2026"), section 9: you may not "use ... sell, resell ... distribute or otherwise
commercially exploit or make available to any third party Our Content", "access or use Our Content to build or
support products or services competitive to our products or services", or "use any web scraping, web harvesting,
or data extraction methods to extract any data from Our Content". Whether "Our Content" covers API market data is
not defined in the excerpt read (unclear). Whether an ad-free, free site run by a company is "non-personal
commercial use" is the open question; selling anything built on it clearly is.

### Binance: current terms unreadable; archived and dataset terms restrict
The live [Binance Terms of Use](https://www.binance.com/en/terms) returned only a header to the reader (unclear,
not confirmed on the current page). Binance's own archived [Terms, June 2023](https://www.binance.com/en/about-legal/terms-june-2023)
say: "Without written consent from Binance, the following commercial uses of Binance data are prohibited: ...
2) Data feeding or streaming services that make use of any market data of Binance. 3) Any other
websites/apps/services that charge for or otherwise profit from (including through advertising or referral fees)
market data obtained from Binance." The [Binance Vision Dataset Terms](https://data.binance.vision/terms-of-use.html)
(version 1.0, "Last Updated: August 26, 2026") license the datasets "made available through data.binance.vision and
associated endpoints" under CC BY-NC-SA 4.0, state "Commercial licensing is strictly excluded", and say derivative
"charts, models, and derivative analytical indicators" fall under them. Whether `data-api.binance.vision` and
`data-stream.binance.vision`, which the site uses, count as "associated endpoints" is unclear; Binance's developer
docs list them as "Market Data Only URLs" without naming terms. A Binance maintainer told a user in the
binance-public-data repository (5 Nov 2026) that commercial models need the enterprise licensing team.

### OKX: no display, even from public endpoints
Source: [OKX API Agreement](https://www.okx.com/help/okx-api-agreement), "Last Updated: 28 July 2026" (copy of
17 Nov 2026). Section 9.4: Market Data may be used "solely for your own personal, non-commercial trading and account
management purposes"; you may not "resell, redistribute, publish, display, or otherwise make Market Data available
to any third party, whether for commercial gain or otherwise, without OKX's prior written consent", nor "use Market
Data to train, fine-tune, or evaluate any machine learning model or AI system that is intended to be commercialized
or made available to third parties". "The restrictions in this Section 9.4 apply equally to Market Data accessed
through public endpoints". The site uses OKX only in the liquidation tape (instrument list and liquidation stream).

### Bybit: no repackaging or commercial exploitation
Source: [Bybit API Terms & Conditions (PDF)](https://www.bybit.com/common-static/compliance/legal/BYBIT/df1923006718fbba8ba70d7d762b9866.pdf)
(date not shown in the excerpt read; a third-party review gives 16 Jan 2026). Section 6.7: you "shall not, under any
circumstances ... repackage or resell the services, or any part thereof, API or Service Data"; 6.9: you "shall not
commercially exploit the APIs"; "Service Data" is "any data, or information within the dataset and content that is
given by using the API". Whether these terms bind keyless public-stream users is not stated (unclear, leans no for
anything beyond display). Used only in the liquidation tape.

### CoinLore: no redistribution or commercial use without written consent
Source: [CoinLore Terms of Use](https://coinlore.com/terms-of-use) (date not shown in the excerpt read; a third-party
comparison gives 21 Dec 2025): "copying, redistributing, or commercial use of content is prohibited without our
express written consent", and users agree to "Not deploy automated bots, data mining, or scraping tools". The
[API page](https://www.coinlore.com/cryptocurrency-data-api) markets the API to "businesses building crypto apps,
dashboards, screeners" with no key, but publishes no separate API licence. CoinLore has no paid tier, so consent is
the only route. The weekly refresh takes coin names, supply and market cap from CoinLore, so this covers most coin
pages.

### DefiLlama: personal, non-commercial use; republishing needs permission
Source: [DefiLlama Terms of Use](https://defillama.com/terms), "Effective Date: 24 June 2025" (copy of 3 Dec 2026).
The terms cover the site's "official public API(s)". Section 7 grants a licence "for personal, non-commercial
purposes"; section 8 bars users from "republish[ing] the data in any form without permission" and from "copy,
scrape, harvest or otherwise exploit the Content & Data for commercial purposes without prior written consent";
section 14 sets "liquidated damages up to USD 100,000 per violation". The Pro plans page lists "Custom data licensing
agreements" without a published price. The on-chain section (TVL, stablecoin supply) is built from the free API.

### CoinMarketCap: the one licensed source with a free commercial tier
Sources: [API pricing](https://coinmarketcap.com/api/pricing/) (copy of 5 Dec 2026) and
[Commercial API Terms](https://coinmarketcap.com/legal/pro-api-terms-commercial/) (copy of 7 Dec 2026). Basic is free
with "Commercial use", 15,000 credits a month, 50 requests a minute, 15-second updates; paid plans are Builder
$29/mo, Startup $79/mo, Growth $299/mo, Professional $699/mo, Enterprise custom; x402 quotes cost 0.01 USDC a call.
The licence covers "no more than one: website, domain, subdomain, software application, channel, bot, or service" for
end users "utilizing Your Product for their own personal, non-commercial purposes"; you may "only distribute the
Content as part of Your Product but not on a standalone basis", may not "Copy, manipulate or aggregate any Content
(including data) for the purpose of making it available to any third party", and must show "Data provided by
CoinMarketCap.com" with a link. So: fine for the pages (one product), not for a paid or free data API that passes CMC
numbers on. Whether `/mcp` counts as part of the product or as standalone redistribution is unclear; read strictly,
an API whose whole job is handing numbers to agents is standalone.

### Federal Reserve, BLS, BEA: public domain, cite the source
[BLS Copyright Information](https://www.bls.gov/opub/copyright-information.htm): "everything that we publish ... is
in the public domain ... You are free to use our public domain material without specific permission, although we do
ask that you cite the Bureau of Labor Statistics as the source." [Federal Reserve Board disclaimer](https://www.federalreserve.gov/disclaimer.htm):
"Unless otherwise indicated, information on Board's website is in the public domain and may be copied and distributed
without permission. Please cite to the Board as the source". [BEA citing guidelines](https://www.bea.gov/help/guidelines-for-citing-bea):
"Citations are appreciated" and a reference "must not contain information that suggests an endorsement or
recommendation by BEA". [SEC privacy and security policy, Website Dissemination](https://www.sec.gov/privacy):
"Information presented on sec.gov is considered public information and may be copied or further distributed by users
of the web site without the SEC's permission. Please consider appropriate citation to the SEC as the source." (copy
of 5 Nov 2026). [CFTC Web Policy, Copyright](https://www.cftc.gov/WebPolicy/index.htm): "Government information at
the CFTC website is in the public domain. Public domain information may be freely distributed and copied, but it is
requested that in any subsequent use the CFTC be given appropriate acknowledgement" (copy of 2 Dec 2026). Logos, seals
and the SEC's trademarks are restricted. The Bell Brief already links each release, so its headlines and times need
no change. This is the one family of data the site can sell derived products from; the bitcoin move the Bell Brief
puts next to each release is Coinbase data and is not.

## Licensed alternatives and what they cost

| Option | What it gives | Price found | Catch |
|---|---|---|---|
| CoinMarketCap Basic | aggregated prices, market cap, supply for the pages | free, commercial licence, attribution | 15,000 credits a month and 50 calls a minute; key must sit in a Worker; no standalone redistribution |
| CoinMarketCap Startup and up | real-time updates, WebSocket | $79/mo and up | same redistribution limit |
| Coinbase authorised redistribution partners | Coinbase Exchange data under licence: Amberdata, Architect, CCData, Coin Metrics, CoinRoutes, Digital Asset Research, Kaiko, Lukka, NinjaTrader, Polygon.io, Tardis.dev ([Coinbase market data page](https://www.coinbase.com/institutional/market-data)) | no prices published | enterprise sales; meant for institutions |
| Bitstamp public API | exchange prices; its [API page](https://www.bitstamp.net/api/) says "Bitstamp allows the incorporation and redistribution of our exchange data for commercial purposes", including "ratios, calculations, new original works, statistics" | not stated | "Companies seeking to utilize Bitstamp's exchange data for their own commercial purposes" must sign a Data License Agreement; terms of that agreement not seen |
| Written consent from each source | keeps today's design | free if granted | may be refused or ignored; the drafts below ask |

Bitstamp is new in this round: it is the only exchange found whose own page says redistribution for commercial
purposes is allowed in principle. It is not used by the site today. Adding it as a source would be a separate
decision (CSP origin, coverage of the 114 coins not checked).

## What this changes in the AI resource plan

- **Paid tools, per-call sales, ILC and Pay Per Crawl:** wait. None should carry exchange or aggregator numbers until
  consent or a licence exists. Government release data, and the site's own records of it (Bell Brief history without
  its Coinbase bitcoin move, once item 5 stores it), are the only material that is clearly the site's to sell.
- **Item 3 (Terms and Privacy pages):** can now name each source and say the site shows their data and names each one (adding links to
  each source would match what CoinMarketCap and the agencies ask), without claiming a licence it does not hold.
- **Bell Brief today (owner decision, not changed here):** its bitcoin move per release already comes from Coinbase
  1-minute candles on the server, so it is a Derived Work shown publicly today. The Coinbase draft below asks about it.
- **Item 6 (release reaction table):** its "moves from Coinbase 1-minute candles" would be a Derived Work too. Build it
  only after Coinbase consents, or from a source that allows it (Bitstamp after its agreement, CoinMarketCap
  historical on a paid plan); the release times part is public domain and fine.
- **`/mcp` today (owner decision, not changed here):** `get_live_price` passes Coinbase and Kraken prices to AI agents
  from the site's server, and `get_coin_stats` passes statistics computed from Binance, Coinbase and Kraken candles.
  Under Coinbase's clause 3.5 and OKX-style wording this is the strongest exposure the site has. Options: keep it and
  ask (drafts below), drop Coinbase from `get_live_price` until it answers, or switch `/mcp` to figures from a source
  that allows it.

## Consent requests for the owner to send

Two drafts, one per exchange, written to be sent by the owner from the site's own address. Check each recipient
address on the source's own page (Coinbase: Market Data Terms section 13; Kraken: API docs "Notices") before
sending. Nothing here has been sent. The same text, with the source's name swapped, works for CoinLore, DefiLlama and
Binance.

### To Coinbase (market data team)

Subject: Permission to display Coinbase Exchange prices on CryptoPriceTicker.com

Hi,

I run CryptoPriceTicker.com, a free crypto price site with no ads, no accounts and no trading. Visitors' browsers
read Coinbase Exchange's public ticker and candle endpoints directly, and every price we show names Coinbase as its
source.

Your Market Data Terms of Use (updated 7 August 2026) require written consent to display Market Data or Derived
Works to third parties. I'd like that consent for three uses: showing live prices and charts on our pages, showing
statistics we compute from candles (daily changes, highs and lows, and the bitcoin move around US economic releases), and answering price questions from
AI assistants through our public tool endpoint, with attribution. We don't sell the data, build indexes or
benchmarks from it, or train models on it.

If any of these needs a paid licence or one of your redistribution partners instead, could you tell me which?

Thanks,
[owner's name]
CryptoPriceTicker.com

### To Kraken (market data team)

Subject: Permission request for Kraken public market data on CryptoPriceTicker.com

Hi,

I run CryptoPriceTicker.com, a free crypto price site with no ads, no accounts and no trading. Visitors' browsers
read Kraken's public ticker, candle and futures liquidation streams directly, and every figure names Kraken as its
source.

Your API documentation asks for permission before any non-personal commercial use of data from public endpoints. I'd
like permission for three uses: showing live prices, charts and the liquidation feed on our pages, showing statistics
we compute from daily candles, and answering price questions from AI assistants through our public tool endpoint,
with attribution. We don't resell the data or build a competing trading service.

If any of this needs a data licence, could you tell me what it would involve?

Thanks,
[owner's name]
CryptoPriceTicker.com

## Not confirmed (where I looked)

- Binance's current Terms of Use text: the live page gave the reader no body; wording above is Binance's own June
  2023 archive. Whether the Vision Dataset Terms cover the `data-api` and `data-stream` hosts: not stated on the
  developer docs page or the terms.
- Kraken's notice was read on the legacy docs site; the current docs site's equivalent was not found in the search.
- Bybit API terms and CoinLore terms show no date in what was read; dates given are third-party.
- Which Coinbase terms govern `api.coinbase.com/v2`: not stated on the endpoint's page.
- No enforcement action against a free display site was found in the 8 Nov research; none was searched for again.
