# MCP growth: who calls /mcp, and four tools nobody else offers (21 Dec 2026)

## What the data says (Cloudflare zone analytics, 14-21 Dec 2026)
- `/mcp` got about 7,000 POSTs in the week. Nearly all are directory and liveness crawlers, not people: SentinelOracle
  (glimind.com) ~1,300, mcpbeat ~1,300, alalanet ~320, contextdog ~300, Glama ~380, ainet ~360, protogrid ~120, then
  about 50 smaller indexers (mcptry, BrickBlue, EveryMCP, InvokeRank, Ryft census, agentprobe, sniffmcp, histor ...).
  The Function logs nothing, so how many are real `tools/call` requests is not measured.
- Discovery files agents asked for and got 404: `/.well-known/glama.json` (Glama, 70 a week), A2A
  `/.well-known/agent-card.json` and `agent.json` (synthfide, 7Maps, MCPStation, Aver, ainet), `/.well-known/mcp.json`
  (probelab), x402 paths, and the OAuth metadata paths (correct to 404: /mcp needs no sign-in).
- Served and read: `/.well-known/ai-catalog.json`, `/mcp/server-card`, `/.well-known/mcp/server-card.json`, `/llms.txt`,
  `/updates.xml` (AhrefsBot 76, ClaudeBot 26, Bing 8).
- MCP Registry: still 0.1.0 (registry API, 21 Dec).

## What other crypto MCP servers offer (read 21 Dec)
CoinGecko (search_docs + execute over its SDK), CoinMarketCap (12 tools: quotes, technical analysis, news, narratives,
on-chain, derivatives, macro), CoinPaprika (27 keyless tools: tickers, history, OHLCV, exchanges, contracts),
DexPaprika (20 DEX tools incl. pool indicators), Messari (search, dataset queries, timeseries, deep research). All
return raw prices or series; none splits a move into the market's part and the coin's own, ranks by drawdown or
distance under the 52-week high, gives exact any-date performance with drawdown and best/worst day in one call, or
returns pairwise correlation. Sources: docs.coingecko.com/ai-integration/mcp-tools, coinmarketcap.com/api/documentation/ai-agent-hub/mcp,
coinpaprika.com/api/agents, docs.dexpaprika.com/ai-integration/mcp, docs.messari.io/mcp-server.

## Ranked ideas (by expected growth in agent discovery and calls)
1. **explain_move** (built, 0.3.0): coin's change over N days, BTC's change, beta and correlation to BTC from up to 90
   daily returns, market part, own part, sector median and rank. Answers the most common agent question ("did X beat
   the market?") with arithmetic and a cite.
2. **get_period_performance** (built): exact closes, change, largest fall, best and worst day, high and low, volatility
   between any two dates, up to 5 coins.
3. **rank_coins** (built): ranks by change, volatility, largest fall in the year or distance under the 52-week high, by sector.
4. **get_correlation** (built): pairwise daily-return correlation for 2-8 coins, plus beta to BTC.
5. **Prompts and a resource template** (built): directory scanners grade on tools + prompts + resources.
6. **/.well-known/glama.json** (built): names the GitHub maintainer, so the owner can claim the Glama listing.
7. **Registry republish 0.3.0**: owner's yes (public).
Not built: an A2A agent card (the endpoint is MCP, not A2A, so a card would describe an interface we don't serve);
`/.well-known/mcp.json` (no spec defines it); x402 paid tools (exchange-data-terms forbids selling exchange numbers).

## Data rights
The four new tools read only `content/daily-closes.json` and `content/coin-stats.json`, whose closes come from Kraken
(17 coins) and Binance (97) as of 13 Dec; no Coinbase-sourced figure is added. Each call is plain arithmetic on data
cached 10 minutes per isolate, with no upstream request, inside the $5 Workers plan.

## Found
- `content/daily-closes.json` and `coin-stats.json` end 2026-12-13: the weekly refresh has not written new closes since.

## 28 Dec 2026: futures positioning tool (0.4.0)
Built on the owner's yes ("1, 2, 3 and 4", item 4). `get_futures_positioning` reads the CFTC's Traders in Financial
Futures report (futures only, Public Reporting dataset gpe5-46if) for CME Bitcoin (code 133741) and CME Ether cash
settled (146021): open interest and long, short and net contracts of dealers, asset managers, leveraged funds, other
reportables and small traders, with up to 26 past reports. Public domain (CFTC web policy: "appropriate
acknowledgement" requested), so it is the first /mcp data that could later be sold. Report dates in the fixture: 8, 14, 16 and 21 Dec 2026 (one third-party site says the CFTC moved to twice-weekly
reports in December 2026; not confirmed on the CFTC's own pages, so the tool doesn't claim a schedule). One upstream request per call, edge-cached 6 h,
counted in the same 20-a-minute bucket as get_live_price. Not checked: the live Socrata endpoint from Cloudflare (this
workspace can't reach publicreporting.cftc.gov; the fixture came through a web fetch on 28 Dec).
