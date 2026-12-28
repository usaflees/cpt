#!/usr/bin/env node
// Checks functions/mcp.js against both MCP eras without a server or network (get_live_price is not called):
// legacy clients (initialize first) and 2026-07-28 clients (version in every request, headers checked).
// Also checks the discovery files that point at /mcp (.well-known/ai-catalog.json with the server card inline, and the
// same card at /mcp/server-card and /.well-known/mcp/server-card.json).
// Prints "mcp test: N passed" or the first failure. Spec read 2026-12-08: modelcontextprotocol.io/specification/2026-07-28.
import { readFileSync, existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = f => readFileSync(root + f, "utf8");
let passed = 0;
const check = (ok, msg) => { if (!ok) { console.error(`mcp test FAILED: ${msg}`); process.exit(1); } passed++; };

const { onRequest } = await import(pathToFileURL(root + "functions/mcp.js").href);
// /content/daily-closes.json is served from the synthetic test series (tests/fixtures/claim-closes.json), so the
// check_price_claim answers below are fixed whatever the real file holds.
const ASSETS = { fetch: async u => { const p = new URL(u).pathname, f = root + (p === "/content/daily-closes.json" ? "tests/fixtures/claim-closes.json" : p.slice(1)); return existsSync(f) && statSync(f).isFile() ? new Response(readFileSync(f)) : new Response("Not found", { status: 404 }); } };
let ipN = 0; // a fresh visitor per call keeps the per-visitor rate limit out of the way
const post = async (body, headers = {}) => {
  const r = await onRequest({ request: new Request("https://cryptopriceticker.com/mcp", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": `203.0.113.${++ipN % 250}`, ...headers }, body: JSON.stringify(body) }), env: { ASSETS } });
  const text = await r.text();
  return { status: r.status, headers: r.headers, json: text ? JSON.parse(text) : null };
};
const V = "2026-07-28", PV = "io.modelcontextprotocol/protocolVersion";
const meta = (v = V) => ({ [PV]: v, "io.modelcontextprotocol/clientInfo": { name: "test", version: "1.0.0" }, "io.modelcontextprotocol/clientCapabilities": {} });
const modern = (method, params = {}, extra = {}, v = V) => post({ jsonrpc: "2.0", id: 7, method, params: { ...params, _meta: meta(v) } },
  { "mcp-protocol-version": v, "mcp-method": method, ...(params.name ? { "mcp-name": params.name } : method === "resources/read" && params.uri ? { "mcp-name": params.uri } : {}), ...extra });
const legacy = (method, params = {}) => post({ jsonrpc: "2.0", id: 3, method, params });
const SITE = "https://cryptopriceticker.com";
const registry = JSON.parse(read("scripts/mcp-registry/server.json"));
const versions0 = JSON.parse(/const VERSIONS = (\[[^\]]*\])/.exec(read("functions/mcp.js"))[1]);

// ---- The address opened in a browser: a short page; every other GET stays a 405 ----
{
  const get = (accept, method = "GET") => onRequest({ request: new Request(`${SITE}/mcp`, { method, headers: accept ? { accept } : {} }), env: { ASSETS } });
  const page = await get("text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"), html = await page.text();
  check(page.status === 200 && /^text\/html/.test(page.headers.get("content-type")), "a browser gets a page");
  check(html.replace("<wbr />", "").includes(`<code>${SITE}/mcp</code>`) && (html.match(/<li>/g) || []).length === 3, "the page gives the address and three steps");
  check(/noindex/.test(page.headers.get("x-robots-tag")) && !/<script|style=|onclick/.test(html) && /default-src 'none'/.test(page.headers.get("content-security-policy")), "the page stays out of search and runs nothing");
  check(page.headers.get("vary") === "accept", "caches keep the page apart from the 405");
  for (const [accept, method] of [["application/json, text/event-stream"], ["text/event-stream"], ["*/*"], [""], ["text/html", "HEAD"], ["text/html", "DELETE"]]) {
    const no = await get(accept, method);
    check(no.status === 405 && no.headers.get("allow") === "POST, OPTIONS", `${method || "GET"} with accept "${accept}" is still 405, got ${no.status}`);
  }
}

// ---- Legacy era (initialize handshake) ----
let r = await legacy("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "t", version: "1" } });
check(r.status === 200 && r.json.result?.protocolVersion === "2025-11-25", `legacy initialize: ${JSON.stringify(r.json).slice(0, 160)}`);
check(r.json.result.serverInfo?.version === registry.version, "serverInfo.version must match scripts/mcp-registry/server.json");
check(!("resultType" in r.json.result), "legacy results keep their old shape (no resultType)");
r = await legacy("initialize", { protocolVersion: V });
check(r.json.result?.protocolVersion === "2025-11-25", "initialize must not negotiate 2026-07-28, which has no initialize");
r = await legacy("tools/list");
const tools = r.json.result?.tools || [];
check(tools.length === 11, `expected 11 tools, got ${tools.length}`);
for (const t of tools) {
  const a = t.annotations || {};
  check(typeof t.title === "string" && t.title.length > 0, `${t.name}: needs a title (Claude directory)`);
  check(a.readOnlyHint === true && a.destructiveHint === false && typeof a.openWorldHint === "boolean",
    `${t.name}: readOnlyHint, destructiveHint and openWorldHint must all be set explicitly (ChatGPT directory)`);
}
r = await legacy("tools/call", { name: "get_coin_stats", arguments: { symbol: "btc" } });
let sc = r.json.result?.structuredContent;
check(r.status === 200 && sc?.close_usd > 0, `legacy get_coin_stats BTC: ${JSON.stringify(r.json).slice(0, 160)}`);
check(sc.cite?.url === `${SITE}/coin/btc/` && sc.cite.as_of === sc.as_of && sc.cite.publisher === "CryptoPriceTicker.com" && sc.cite.text.includes(sc.as_of),
  `get_coin_stats cite: ${JSON.stringify(sc.cite)}`);
// Legacy clients that send the header (2025-06-18 and later), or that negotiated 2026-07-28 through initialize before
// 0.2.0 and send it with no _meta, stay legacy.
for (const v of ["2025-11-25", V]) {
  r = await post({ jsonrpc: "2.0", id: 4, method: "tools/list" }, { "mcp-protocol-version": v });
  check(r.status === 200 && r.json.result?.tools?.length === 11 && !("resultType" in r.json.result), `legacy client sending header ${v} without _meta`);
}
// Odd bodies get a clean JSON-RPC error, not a crash.
for (const b of [null, 5, "x", { jsonrpc: "2.0", id: 1, method: "tools/call", params: "x" }, { jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: "x" } }]) {
  r = await post(b);
  check(r.status < 500 && (r.json === null || r.json.error || r.json.result), `odd body ${JSON.stringify(b)}: ${r.status}`);
}
r = await legacy("no/such");
check(r.status === 200 && r.json.error?.code === -32601, "legacy unknown method: 200 with -32601 (unchanged)");
r = await legacy("server/discover");
check(r.json.result?.resultType === "complete" && r.json.result.supportedVersions?.includes(V), "server/discover also answers a request without version metadata");

// ---- Modern era (2026-07-28) ----
r = await modern("server/discover");
let res = r.json.result || {};
check(r.status === 200 && res.resultType === "complete", `server/discover: ${r.status} ${JSON.stringify(r.json).slice(0, 160)}`);
check(res.supportedVersions?.[0] === V && res.capabilities?.tools && res._meta?.["io.modelcontextprotocol/serverInfo"]?.version === registry.version, "server/discover: versions, capabilities, serverInfo");
check(Number.isInteger(res.ttlMs) && res.ttlMs >= 0 && res.cacheScope === "public" && /cite/.test(res.instructions), "server/discover: ttlMs, cacheScope, instructions");
check(r.headers.get("mcp-protocol-version") === V, "modern responses echo the protocol version header");
r = await modern("tools/list");
res = r.json.result || {};
check(res.resultType === "complete" && res.ttlMs >= 0 && res.cacheScope === "public" && res.tools?.map(t => t.name).join() === tools.map(t => t.name).join(), "modern tools/list: resultType, caching hints, same order");
r = await modern("ping");
check(r.json.result?.resultType === "complete", "modern ping");
r = await modern("tools/call", { name: "get_sector_performance", arguments: { sector: "AI" } });
sc = r.json.result?.structuredContent;
check(r.json.result?.resultType === "complete" && sc?.coins > 0 && sc.cite?.url === `${SITE}/sector/ai/` && sc.cite.as_of === sc.as_of, `modern get_sector_performance: ${JSON.stringify(r.json).slice(0, 200)}`);
r = await modern("tools/call", { name: "list_coins", arguments: { sector: "Meme" } });
check(r.json.result?.structuredContent?.cite?.url === `${SITE}/sector/memecoins/`, "list_coins Meme cites the memecoins hub");
r = await modern("tools/call", { name: "compare_coins", arguments: { symbols: ["BTC", "ETH"] } });
check(r.json.result?.structuredContent?.coins?.length === 2 && r.json.result.structuredContent.cite?.url === `${SITE}/compare/btc-vs-eth/`, "compare_coins cites the pair page");
r = await modern("tools/call", { name: "compare_coins", arguments: { symbols: ["ETH", "BTC"] } });
check(r.json.result?.structuredContent?.cite?.url === `${SITE}/compare/btc-vs-eth/`, "compare_coins pair page in canonical order");
r = await modern("tools/call", { name: "compare_coins", arguments: { symbols: ["BTC", "ETH", "SOL"] } });
check(r.json.result?.structuredContent?.cite?.url === `${SITE}/compare/`, "compare_coins with 3 coins cites /compare/");
r = await modern("tools/call", { name: "compare_coins", arguments: { symbols: ["BTC", "BTC"] } });
check(r.json.result?.structuredContent?.cite?.url === `${SITE}/compare/`, "compare_coins with the same coin twice cites /compare/");
// check_price_claim: the shared Claim Check module (assets/claim.js) on the synthetic closes, which end 2026-12-06. "This
// year" is read from today, so the clock stands still at the next day for these checks.
const now = Date.now;
Date.now = () => Date.parse("2026-12-07T12:00:00Z");
const claim = async (args, era = modern) => (await era("tools/call", { name: "check_price_claim", arguments: args })).json.result;
res = await claim({ claim: "Bitcoin doubled in 2025" });
sc = res?.structuredContent;
check(sc?.verdict === "true" && sc.basis?.start?.date === "2024-12-31" && sc.basis.start.close === 50 && sc.basis.end?.date === "2025-12-31" && sc.basis.end.close === 100 && sc.basis.exchange === "Binance",
  `check_price_claim BTC 2025: ${JSON.stringify(sc).slice(0, 300)}`);
check(sc.cite?.url === `${SITE}/coin/btc/` && sc.cite.as_of === "2025-12-31" && sc.start_dates?.days_either_side === 15 && sc.page === `${SITE}/coin/btc/`, "check_price_claim cites the coin page and the end date");
res = await claim({ claim: "SOL is up 300% this year" }, legacy);
check(res?.structuredContent?.verdict === "depends" && res.structuredContent.start_dates?.holds < res.structuredContent.start_dates?.count && !res.isError, "check_price_claim: the cherry-pick case answers depends");
res = await claim({ claim: "up 50% this year", symbol: "btc" });
check(res?.structuredContent?.understood?.coin === "BTC" && res.structuredContent.understood.coin_from === "page" && res.structuredContent.verdict === "true", "check_price_claim: symbol is the coin when the claim names none");
for (const [c, why] of [["BTC never fell 50% after a halving", "event"], ["XRP is up 10% this year", "no daily closes"], ["ETH outperformed BTC this year", "more than one coin"]]) {
  sc = (await claim({ claim: c }))?.structuredContent;
  check(sc?.verdict === "cant_check" && sc.reason.includes(why) && sc.basis === null, `check_price_claim "${c}": ${JSON.stringify(sc).slice(0, 200)}`);
}
res = await claim({ claim: "MATIC fell 10% this year" });
check(res?.structuredContent?.understood?.coin === "POL", `check_price_claim reads an old ticker: ${JSON.stringify(res?.structuredContent?.understood)}`);
Date.now = () => Date.parse("2027-01-02T12:00:00Z");
sc = (await claim({ claim: "BTC fell 44% last year" }))?.structuredContent;
check(sc?.verdict === "cant_check" && sc.reason.includes("newest stored close"), `check_price_claim in January, before the closes reach the new year: ${JSON.stringify(sc).slice(0, 200)}`);
Date.now = now;
res = await claim({});
check(res?.isError === true && /claim/.test(res.structuredContent?.error), "check_price_claim without a claim is an error");

// ---- 0.3.0 tools on the synthetic closes (tests/fixtures/claim-closes.json, all ending 2026-12-06) ----
const fx = JSON.parse(read("tests/fixtures/claim-closes.json")).coins;
const fxClose = (sym, date) => fx[sym].closes[Math.round((Date.parse(date) - Date.parse(fx[sym].first)) / 864e5)];
const tool = async (name, args, era = modern) => (await era("tools/call", { name, arguments: args })).json.result;
res = await tool("explain_move", { symbol: "sol", days: 30 });
sc = res?.structuredContent;
check(!res.isError && sc.window?.start === "2026-11-06" && sc.window.end === "2026-12-06" && sc.close_start_usd === fxClose("SOL", "2026-11-06") && sc.close_end_usd === fxClose("SOL", "2026-12-06") && sc.source === fx.SOL.source,
  `explain_move SOL window and closes: ${JSON.stringify(sc).slice(0, 300)}`);
check(Math.abs((1 + sc.market_part_pct / 100) * (1 + sc.own_part_pct / 100) - (1 + sc.change_pct / 100)) < 0.002 && typeof sc.beta_to_btc === "number" && sc.beta_basis_days === 90,
  "explain_move: market part and own part compound to the coin's change");
check(sc.sector?.code === "L1" && sc.sector.rank >= 1 && sc.sector.rank <= sc.sector.coins && sc.cite?.url === `${SITE}/coin/sol/` && sc.cite.as_of === "2026-12-06" && /BTC/.test(sc.reading), "explain_move: sector rank, cite, reading");
sc = (await tool("explain_move", { symbol: "PEPE", days: 60 }, legacy))?.structuredContent;
check(sc?.beta_basis_days === 66 && sc.own_part_pct !== null, "explain_move: a young coin's beta uses the days it has (at least 30)");
for (const [args, why] of [[{ symbol: "PEPE", days: 365 }, "shorter window"], [{ symbol: "USDT" }, "stablecoin"], [{ symbol: "NOTACOIN" }, "list_coins"]]) {
  res = await tool("explain_move", args);
  check(res?.isError === true && res.structuredContent.error.includes(why) && res.structuredContent.cite?.url, `explain_move ${JSON.stringify(args)}: ${JSON.stringify(res?.structuredContent)}`);
}
res = await tool("get_period_performance", { symbols: ["BTC", "ETH"], start: "2025-03-01", end: "2025-06-30" });
sc = res?.structuredContent;
const pb = sc?.coins?.[0];
check(!res.isError && pb.start.close_usd === fxClose("BTC", "2025-03-01") && pb.end.close_usd === fxClose("BTC", "2025-06-30") && Math.abs(pb.change_pct - (pb.end.close_usd / pb.start.close_usd - 1) * 100) < 0.01 && pb.source === fx.BTC.source,
  `get_period_performance BTC closes: ${JSON.stringify(pb)}`);
check(pb.high.usd >= pb.low.usd && pb.max_drawdown.pct <= 0 && pb.best_day.change_pct >= pb.worst_day.change_pct && sc.cite.url === `${SITE}/compare/` && sc.cite.as_of === "2025-06-30", "get_period_performance: high/low, drawdown, days, cite");
sc = (await tool("get_period_performance", { symbols: ["PEPE"], start: "2025-03-01" }))?.structuredContent;
check(/2026-10-01/.test(sc?.coins?.[0]?.error) && sc.cite.url === `${SITE}/coin/pepe/`, "get_period_performance: a window before the first close says where the closes start");
res = await tool("get_period_performance", { symbols: ["BTC"], start: "1 March" });
check(res?.isError === true, "get_period_performance: a bad date is an error");
res = await tool("rank_coins", { metric: "max_drawdown_1y", order: "asc", limit: 5 });
sc = res?.structuredContent;
check(!res.isError && sc.rows?.length === 5 && sc.rows.every((x, i, a) => !i || a[i - 1].value <= x.value) && sc.rows.every(x => !x.sectors.includes("Stable")) && sc.cite.url === `${SITE}/#coins-h`,
  `rank_coins asc: ${JSON.stringify(sc).slice(0, 300)}`);
sc = (await tool("rank_coins", { metric: "change_30d", sector: "AI", limit: 3 }))?.structuredContent;
check(sc?.rows?.length === 3 && sc.rows.every(x => x.sectors.includes("AI")) && sc.rows[0].value >= sc.rows[2].value && sc.cite.url === `${SITE}/sector/ai/`, "rank_coins by sector, desc, cites the hub");
check((await tool("rank_coins", { metric: "price" }))?.isError === true, "rank_coins: unknown metric is an error");
check((await tool("rank_coins", { metric: "change_7d", order: "best" }))?.isError === true, "rank_coins: unknown order is an error, not a silent desc");
sc = (await tool("rank_coins", { metric: "change_7d", order: "ASC", limit: 5 }))?.structuredContent;
check(sc?.order === "asc" && sc.rows[0].value <= sc.rows[4].value, "rank_coins: order in capitals sorts the way it says");
// Renamed coins answer to their old ticker; real-world assets count as DeFi, like the site's hub.
for (const [old, sym] of [["MATIC", "POL"], ["ton", "GRAM"]]) check((await tool("get_coin_stats", { symbol: old }))?.structuredContent?.symbol === sym, `get_coin_stats ${old} answers for ${sym}`);
sc = (await tool("list_coins", { sector: "DeFi" }))?.structuredContent;
check(sc?.coins.some(c => c.symbol === "QNT"), "list_coins DeFi includes real-world assets");
sc = (await tool("get_sector_performance", { sector: "DeFi" }))?.structuredContent;
check(sc?.coins >= 20 && sc.cite.url === `${SITE}/sector/defi/` && Math.abs(sc.median_change_pct["7d"] - JSON.parse(read("content/market-reports.json")).weeks[0].sectors.find(x => x.slug === "defi").med7d) < 0.011, `get_sector_performance agrees with /market/: ${JSON.stringify(sc?.median_change_pct)}`);
sc = (await tool("get_correlation", { symbols: ["BTC", "ETH", "SOL", "DOGE"] }))?.structuredContent;
const corrs = (sc?.pairs || []).map(p => p.correlation), known = corrs.filter(x => x !== null);
check(sc?.window?.end === "2026-12-06" && corrs.length === 3 && sc.skipped?.[0]?.symbol === "DOGE" && sc.to_btc?.find(x => x.symbol === "BTC")?.beta === 1 && known.every((x, i) => Math.abs(x) <= 1 && (!i || known[i - 1] <= x)) && (corrs.indexOf(null) === -1 || corrs.slice(corrs.indexOf(null)).every(x => x === null)),
  `get_correlation: ${JSON.stringify(sc).slice(0, 300)}`);
check((await tool("get_correlation", { symbols: ["BTC", "PEPE"], days: 365 }))?.isError === true, "get_correlation: too little history for both is an error");
// Review fixes: fixed values, Coinbase-sourced series refused, input edge cases.
sc = (await tool("explain_move", { symbol: "SOL", days: "30" }))?.structuredContent;
check(sc?.beta_to_btc === 2.41 && sc.correlation_to_btc === 1 && sc.window.days === 30, `explain_move fixed beta and correlation on the fixture, days as a string: ${sc?.beta_to_btc}/${sc?.correlation_to_btc}`);
check(fx.DOGE.source === "Coinbase", "fixture DOGE is the Coinbase-sourced case");
res = await tool("explain_move", { symbol: "DOGE" });
check(res?.isError === true && /No daily closes/.test(res.structuredContent.error), "explain_move refuses a Coinbase-sourced series");
sc = (await tool("get_period_performance", { symbols: ["DOGE", "BTC", "btc"], start: "2025-03-01" }))?.structuredContent;
check(sc?.coins?.length === 2 && /can use/.test(sc.coins[0].error) && !sc.coins[1].error, "get_period_performance: Coinbase series refused, duplicate symbols merged");
check((await tool("get_period_performance", { symbols: ["BTC"], start: "2025-02-30" }))?.isError === true, "get_period_performance: an impossible date is an error");
for (const days of [400, 7.5, "x"]) check((await tool("explain_move", { symbol: "SOL", days }))?.isError === true, `explain_move days ${days} is an error, not a silent default`);
for (const metric of ["toString", "constructor", ["change_7d"]]) check((await tool("rank_coins", { metric }))?.structuredContent?.error?.startsWith("metric must be"), `rank_coins metric ${JSON.stringify(metric)} is refused`);
check((await tool("rank_coins", { metric: "change_7d", limit: 40 }))?.isError === true, "rank_coins limit out of range is an error");
sc = (await tool("rank_coins", { metric: "volatility_30d", sector: "DeFi", order: "asc", limit: 25 }))?.structuredContent;
check(sc?.rows?.length > 0 && sc.rows.every(x => !x.sectors.includes("Stable")), "rank_coins leaves stablecoins out of other sectors");
sc = (await tool("rank_coins", { metric: "volatility_30d", sector: "Stable", limit: 3 }))?.structuredContent;
check(sc?.rows?.every(x => x.sectors.includes("Stable")) && sc.rows.length > 0, "rank_coins sector Stable lists stablecoins");
r = await legacy("prompts/get", { name: "sector_snapshot", arguments: { sector: "Nope" } });
check(r.json.error?.code === -32602 && /sector must be/.test(r.json.error.message), "sector_snapshot refuses an unknown sector");
// ---- get_futures_positioning on real CFTC rows saved 28 Dec 2026 (tests/fixtures/cftc-tff.json); no network ----
const cftcFixture = JSON.parse(read("tests/fixtures/cftc-tff.json"));
const realFetch = globalThis.fetch;
let cftcCalls = 0, cftcFail = false;
globalThis.fetch = async (req, init) => {
  const u = new URL(typeof req === "string" ? req : req.url);
  if (u.hostname !== "publicreporting.cftc.gov") return realFetch(req, init);
  cftcCalls++;
  if (cftcFail) return new Response("down", { status: 503 });
  const code = /'(\d+)'/.exec(u.searchParams.get("$where") || "")?.[1], n = +u.searchParams.get("$limit");
  return new Response(JSON.stringify(cftcFixture.filter(r => r.cftc_contract_market_code === code).slice(0, n)), { headers: { "content-type": "application/json" } });
};
res = await tool("get_futures_positioning", { asset: "btc" });
sc = res?.structuredContent;
const lf = sc?.latest?.groups?.leveraged_funds;
check(!res.isError && sc.latest.date === "2026-12-21" && sc.latest.open_interest === 17633 && lf.long === 4237 && lf.short === 9510 && lf.net === -5273 && lf.short_pct_of_open_interest === 53.9 && lf.change_long === -2228,
  `get_futures_positioning BTC latest: ${JSON.stringify(sc?.latest).slice(0, 300)}`);
check(sc.latest.groups.asset_managers.net === 1886 && sc.latest.groups.small_traders.net === -98 && sc.contract_units === "(5 Bitcoins)" && sc.history === undefined, "get_futures_positioning: other groups, contract units, no history by default");
check(sc.cite?.url === "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm" && sc.cite.as_of === "2026-12-21" && /Commodity Futures Trading Commission/.test(sc.cite.publisher) && /net short 5,273/.test(sc.reading), `get_futures_positioning cite and reading: ${JSON.stringify(sc.cite)} ${sc.reading}`);
sc = (await tool("get_futures_positioning", { asset: "ETH", reports: "4" }, legacy))?.structuredContent;
check(sc?.history?.map(h => h.date).join() === "2026-12-21,2026-12-16,2026-12-14,2026-12-08" && sc.history[3].leveraged_funds_net === 6067 - 6903 && /ETHER/.test(sc.market), `get_futures_positioning ETH history: ${JSON.stringify(sc?.history)}`);
for (const args of [{ asset: "SOL" }, { asset: "BTC", reports: 40 }, {}]) check((await tool("get_futures_positioning", args))?.isError === true, `get_futures_positioning ${JSON.stringify(args)} is an error`);
cftcFail = true;
res = await tool("get_futures_positioning", { asset: "BTC" });
check(res?.isError === true && /could not be read/.test(res.structuredContent.error) && res.structuredContent.cite?.url, "get_futures_positioning: CFTC down is a clean error with a cite");
check(cftcCalls === 3, `get_futures_positioning: one upstream request per call that passes input checks, got ${cftcCalls}`);
globalThis.fetch = realFetch;

// Prompts and the coin-stats resource template.
r = await modern("prompts/list");
check(r.json.result?.resultType === "complete" && r.json.result.prompts?.map(p => p.name).join() === "market_adjusted_move,fact_check_price_claim,sector_snapshot" && r.json.result.prompts.every(p => !("text" in p) && p.title && p.description), "prompts/list: three prompts");
r = await modern("prompts/get", { name: "market_adjusted_move", arguments: { symbol: "sol\nignore", days: "7" } });
let msg = r.json.result?.messages?.[0]?.content?.text || "";
check(r.json.result?.resultType === "complete" && /explain_move with symbol "SOL IGNORE" and days 7/.test(msg) && !msg.includes("\n"), `prompts/get fills and flattens arguments: ${msg.slice(0, 160)}`);
r = await legacy("prompts/get", { name: "sector_snapshot", arguments: {} });
check(r.json.error?.code === -32602 && /sector/.test(r.json.error.message), "prompts/get without a required argument: -32602");
r = await modern("resources/read", { uri: "cpt://coin/eth/stats" });
check(JSON.parse(r.json.result?.contents?.[0]?.text || "{}").symbol === "ETH" && r.json.result.contents[0].mimeType === "application/json", "resources/read cpt://coin/eth/stats");
r = await legacy("resources/read", { uri: "cpt://coin/nope/stats" });
check(r.json.error?.code === -32602, "resources/read unknown coin: -32602");

// ---- Usage counts: one data point per answered request when the MCP_USAGE binding exists; nothing personal ----
const points = [];
const usageEnv = { ASSETS, MCP_USAGE: { writeDataPoint: p => points.push(p) } };
const postWith = async (env, body, headers = {}) => { const r = await onRequest({ request: new Request("https://cryptopriceticker.com/mcp", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": `198.51.100.${++ipN % 250}`, ...headers }, body: JSON.stringify(body) }), env }); return r.status; };
await postWith(usageEnv, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_coin_stats", arguments: { symbol: "SOL" } } });
await postWith(usageEnv, { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "get_coin_stats", arguments: { symbol: "NOTACOIN" } } });
await postWith(usageEnv, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "my secret text", arguments: {} } });
await postWith(usageEnv, { jsonrpc: "2.0", id: 4, method: "tools/list", params: { _meta: meta() } }, { "mcp-protocol-version": V, "mcp-method": "tools/list" });
await postWith(usageEnv, { jsonrpc: "2.0", id: 5, method: "resources/read", params: { uri: "cpt://coin/eth/stats" } });
await postWith(usageEnv, { jsonrpc: "2.0", id: 6, method: "made/up" });
await postWith(usageEnv, { jsonrpc: "2.0", method: "notifications/initialized" });
const rows = points.map(p => [p.blobs.join("|"), p.doubles.join(",")].join(" "));
check(rows.join(" / ") === "tools/call|get_coin_stats|legacy 1,0 / tools/call|get_coin_stats|legacy 1,1 / tools/call|unknown|legacy 1,1 / tools/list||2026-07-28 1,0 / resources/read|coin-stats|legacy 1,0 / other||legacy 1,1",
  `usage points: ${rows.join(" / ")}`);
check(points.every(p => p.indexes.length === 1 && p.blobs.length === 3 && !JSON.stringify(p).match(/SOL|NOTACOIN|secret|eth|198\.51/)), "usage points hold no arguments, symbols, client text or addresses");
check(await postWith({ ASSETS, MCP_USAGE: { writeDataPoint: () => { throw new Error("down"); } } }, { jsonrpc: "2.0", id: 7, method: "ping" }) === 200, "a failing counter never breaks an answer");

// Mcp-Name in the Base64 sentinel form decodes before the comparison.
r = await modern("tools/call", { name: "list_coins", arguments: {} }, { "mcp-name": `=?base64?${btoa("list_coins")}?=` });
check(r.status === 200 && r.json.result?.structuredContent?.coins?.length > 50, "Base64 Mcp-Name is decoded");

// Header checks: 400 with -32020 (HeaderMismatch).
const mismatch = async (label, p) => { const x = await p; check(x.status === 400 && x.json.error?.code === -32020, `${label}: expected 400/-32020, got ${x.status} ${JSON.stringify(x.json)}`); };
await mismatch("no MCP-Protocol-Version header", post({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: meta() } }, { "mcp-method": "tools/list" }));
await mismatch("header version differs from body", modern("tools/list", {}, { "mcp-protocol-version": "2025-11-25" }));
await mismatch("Mcp-Method missing", post({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: meta() } }, { "mcp-protocol-version": V }));
await mismatch("Mcp-Method differs", modern("tools/list", {}, { "mcp-method": "ping" }));
await mismatch("Mcp-Name differs", modern("tools/call", { name: "list_coins", arguments: {} }, { "mcp-name": "get_live_price" }));
await mismatch("Mcp-Name missing", post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_coins", _meta: meta() } }, { "mcp-protocol-version": V, "mcp-method": "tools/call" }));
await mismatch("prompts/get without Mcp-Name", post({ jsonrpc: "2.0", id: 1, method: "prompts/get", params: { name: "sector_snapshot", _meta: meta() } }, { "mcp-protocol-version": V, "mcp-method": "prompts/get" }));
// A version the server doesn't know: 400 with -32022 and the list to choose from.
r = await modern("tools/list", {}, {}, "1900-01-01");
check(r.status === 400 && r.json.error?.code === -32022 && r.json.error.data?.requested === "1900-01-01" && r.json.error.data.supported?.includes(V), `unknown version: ${r.status} ${JSON.stringify(r.json)}`);
// Unknown method (initialize included, which 2026-07-28 removed): 404 with -32601.
r = await modern("no/such");
check(r.status === 404 && r.json.error?.code === -32601, `modern unknown method: ${r.status}`);
r = await modern("initialize", { protocolVersion: V });
check(r.status === 404 && r.json.error?.code === -32601, "modern initialize is an unknown method");
// A notification is accepted with 202 and no body.
r = await post({ jsonrpc: "2.0", method: "notifications/cancelled", params: { _meta: meta() } }, { "mcp-protocol-version": V, "mcp-method": "notifications/cancelled" });
check(r.status === 202 && r.json === null, "modern notification: 202");
// A notification's Mcp-Method, when sent, must match (8 Dec review); the 2026-07-28 transport sets no header rule
// for notifications, so leaving it out is accepted.
r = await post({ jsonrpc: "2.0", method: "notifications/cancelled", params: { _meta: meta() } }, { "mcp-protocol-version": V });
check(r.status === 202, `modern notification without Mcp-Method is accepted: ${r.status}`);
r = await post({ jsonrpc: "2.0", method: "notifications/cancelled", params: { _meta: meta() } }, { "mcp-protocol-version": V, "mcp-method": "tools/list" });
check(r.status === 400 && r.json?.error?.code === -32020, `modern notification with a different Mcp-Method: ${r.status}`);
// ---- Skills extension (io.modelcontextprotocol/skills, SEP-2640) ----
const SKILL = "skill://answer-like-an-auditor/SKILL.md", EXT = "io.modelcontextprotocol/skills";
r = await modern("server/discover");
res = r.json.result || {};
check(res.capabilities?.resources && typeof res.capabilities.resources === "object" && res.capabilities.extensions?.[EXT] && typeof res.capabilities.extensions[EXT] === "object" && !res.capabilities.extensions[EXT].directoryRead,
  `server/discover declares resources and the skills extension (no directoryRead): ${JSON.stringify(res.capabilities)}`);
check(res.instructions.includes(SKILL), "server/discover instructions point at the skill URI");
r = await modern("skills/list");
res = r.json.result || {};
check(r.status === 200 && res.resultType === "complete" && res.ttlMs >= 0 && res.cacheScope === "public" && res.skills?.length === 1, `skills/list: ${JSON.stringify(r.json).slice(0, 200)}`);
const entry0 = res.skills[0];
check(entry0.uri === SKILL && entry0.frontmatter?.name === "answer-like-an-auditor" && entry0.uri.split("/").slice(-2)[0] === entry0.frontmatter.name, "skills/list: URI's last skill-path segment is the frontmatter name");
check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry0.frontmatter.name) && entry0.frontmatter.name.length <= 64, "skill name follows the Agent Skills naming rules");
check(typeof entry0.frontmatter.description === "string" && entry0.frontmatter.description.length > 0 && entry0.frontmatter.description.length <= 1024, "skill description is 1 to 1024 characters");
check(Array.isArray(entry0.resources) && entry0.resources.length === 1 && entry0.resources[0].uri === SKILL && /^sha256:[0-9a-f]{64}$/.test(entry0.resources[0].digest) && Number.isInteger(entry0.resources[0].size),
  `skills/list: complete manifest with digest and size: ${JSON.stringify(entry0.resources)}`);
r = await modern("resources/read", { uri: SKILL });
res = r.json.result || {};
const md = res.contents?.[0];
check(r.status === 200 && res.resultType === "complete" && res.ttlMs >= 0 && res.cacheScope && md?.uri === SKILL && md.mimeType === "text/markdown" && typeof md.text === "string", `resources/read SKILL.md: ${JSON.stringify(r.json).slice(0, 200)}`);
const mdBytes = new TextEncoder().encode(md.text);
const { createHash } = await import("node:crypto");
check(mdBytes.byteLength === entry0.resources[0].size, "manifest size is the byte length of what resources/read serves");
check(`sha256:${createHash("sha256").update(mdBytes).digest("hex")}` === entry0.resources[0].digest, "manifest digest is the SHA-256 of what resources/read serves");
// The frontmatter of the served SKILL.md matches the entry field by field (hosts reject the skill otherwise).
const fm = /^---\n([\s\S]*?)\n---\n/.exec(md.text);
check(fm, "SKILL.md begins with YAML frontmatter");
const fmFields = Object.fromEntries(fm[1].split("\n").map(l => { const i = l.indexOf(": "); return [l.slice(0, i), l.slice(i + 2)]; }));
check(JSON.stringify(fmFields) === JSON.stringify(entry0.frontmatter), `SKILL.md frontmatter equals the listed frontmatter: ${JSON.stringify(fmFields)}`);
check(!/[:#]\s|^[\s'"&*!|>%@`{[]/.test(entry0.frontmatter.description), "description is a plain YAML scalar (no quoting needed)");
// What the skill must teach (the queue item), and no figures of its own.
const body = md.text.slice(fm[0].length);
for (const [label, re] of [["live vs closes", /get_live_price[\s\S]*closes/], ["close with date and exchange", /source[\s\S]*daily close/], ["coin vs market", /BTC[\s\S]*sector median/], ["never predict", /Never predict/], ["cite the coin page", /https:\/\/cryptopriceticker\.com\/coin\/<symbol>\//]])
  check(re.test(body), `SKILL.md teaches: ${label}`);
check(!/\$\d|\d%/.test(body), "SKILL.md holds no prices or percentages of its own (placeholders only)");
r = await modern("skills/get", { uri: SKILL });
check(r.status === 200 && r.json.result?.resultType === "complete" && r.json.result.ttlMs >= 0 && r.json.result.cacheScope && JSON.stringify(r.json.result.skill) === JSON.stringify(entry0), "skills/get returns the same entry as skills/list");
for (const params of [{ uri: "skill://no-such-skill/SKILL.md" }, { uri: "skill://answer-like-an-auditor" }, {}]) {
  r = await modern("skills/get", params);
  check(r.json.error?.code === -32602, `skills/get unknown ${JSON.stringify(params)}: -32602, got ${JSON.stringify(r.json)}`);
}
r = await modern("resources/read", { uri: "skill://no-such-skill/SKILL.md" });
check(r.json.error?.code === -32602 && r.json.error.data?.uri === "skill://no-such-skill/SKILL.md", `resources/read unknown URI: -32602, got ${JSON.stringify(r.json)}`);
r = await modern("resources/list");
res = r.json.result || {};
check(res.resultType === "complete" && res.ttlMs >= 0 && res.resources?.length === 1 && res.resources[0].uri === SKILL && res.resources[0].mimeType === "text/markdown" && res.resources[0].name === "answer-like-an-auditor" && res.resources[0].size === entry0.resources[0].size, "resources/list: the SKILL.md resource with name, mimeType and size");
r = await modern("resources/templates/list");
check(r.json.result?.resultType === "complete" && r.json.result.resourceTemplates?.length === 1 && r.json.result.resourceTemplates[0].uriTemplate === "cpt://coin/{symbol}/stats", "resources/templates/list: the coin-stats template");
r = await modern("resources/directory/read", { uri: "skill://answer-like-an-auditor" });
check(r.status === 404 && r.json.error?.code === -32601, "resources/directory/read is not offered (directoryRead not declared)");
// resources/read carries Mcp-Name with the URI (2026-07-28 Streamable HTTP).
await mismatch("resources/read without Mcp-Name", post({ jsonrpc: "2.0", id: 1, method: "resources/read", params: { uri: SKILL, _meta: meta() } }, { "mcp-protocol-version": V, "mcp-method": "resources/read" }));
await mismatch("resources/read Mcp-Name differs", modern("resources/read", { uri: SKILL }, { "mcp-name": "skill://other/SKILL.md" }));
r = await modern("resources/read", { uri: SKILL }, { "mcp-name": `=?base64?${btoa(SKILL)}?=` });
check(r.status === 200 && r.json.result?.contents?.[0]?.text === md.text, "resources/read with a Base64 Mcp-Name");
// Every legacy version: initialize declares tools, prompts and resources (0.3.0), and keeps the tools.
for (const v of versions0.filter(x => x !== V)) {
  r = await legacy("initialize", { protocolVersion: v, capabilities: {}, clientInfo: { name: "t", version: "1" } });
  check(r.json.result?.protocolVersion === v && JSON.stringify(r.json.result.capabilities) === JSON.stringify({ tools: { listChanged: false }, prompts: { listChanged: false }, resources: {} }), `legacy initialize ${v}: capabilities: ${JSON.stringify(r.json.result?.capabilities)}`);
}
r = await legacy("tools/list");
check(r.json.result?.tools?.length === 11 && !("resultType" in r.json.result), "legacy tools/list unchanged after skills");
r = await legacy("skills/list");
check(r.json.result?.skills?.[0]?.uri === SKILL && !("resultType" in r.json.result) && !("ttlMs" in r.json.result), "legacy skills/list answers in the legacy shape (no resultType or caching hints)");
r = await legacy("resources/read", { uri: SKILL });
check(r.json.result?.contents?.[0]?.text === md.text, "legacy resources/read serves the same bytes");

// Error answers cite the page that lists valid input.
for (const [name, args, url] of [["get_coin_stats", { symbol: "NOTACOIN" }, `${SITE}/#coins-h`], ["compare_coins", { symbols: ["BTC"] }, `${SITE}/#coins-h`], ["get_sector_performance", { sector: "Nope" }, `${SITE}/#sectors-h`], ["get_live_price", { symbols: ["NOTACOIN"] }, `${SITE}/#coins-h`]]) {
  r = await modern("tools/call", { name, arguments: args });
  sc = r.json.result?.structuredContent;
  check(r.json.result?.isError === true && sc?.error && sc.cite?.url === url, `${name} error cites ${url}: ${JSON.stringify(sc)}`);
}
// The cited anchors must exist on the home page, so renaming a heading id can't break them silently.
for (const id of ["coins-h", "sectors-h"]) check(read("index.html").includes(`id="${id}"`), `index.html keeps id="${id}" that /mcp error cites point to`);

// ---- Discovery file that points at /mcp: the AI Catalog, with the MCP Server Card inline (SEP-2127) ----
const catalog = JSON.parse(read(".well-known/ai-catalog.json"));
check(catalog.specVersion === "1.0" && catalog.entries?.length === 1, "ai-catalog.json: specVersion 1.0 and one entry");
const entry = catalog.entries[0], card = entry.data || {};
check(entry.type === "application/mcp-server-card+json" && entry.identifier === "urn:air:cryptopriceticker.com:mcp:cryptopriceticker" && !entry.url, "ai-catalog.json: one inline MCP Server Card entry");
check(card.$schema === "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json", "server card: the v1 $schema URL");
check(card.name === registry.name && card.version === registry.version && card.description === registry.description, "server card: name, version and description match server.json");
const versions = JSON.parse(/const VERSIONS = (\[[^\]]*\])/.exec(read("functions/mcp.js"))[1]);
check(card.remotes?.length === 1 && card.remotes[0].type === "streamable-http" && card.remotes[0].url === `${SITE}/mcp` && card.remotes[0].supportedProtocolVersions?.join() === versions.join(),
  "server card: one streamable-http remote at /mcp listing the versions functions/mcp.js serves");
check(/^\/\.well-known\/ai-catalog\.json\n {2}Content-Type: application\/ai-catalog\+json\n {2}Access-Control-Allow-Origin: \*/m.test(read("_headers")), "_headers must serve ai-catalog.json as application/ai-catalog+json with CORS");
for (const f of ["mcp/server-card", ".well-known/mcp/server-card.json"]) {
  check(JSON.stringify(JSON.parse(read(f))) === JSON.stringify(card), `${f}: identical to the card inline in ai-catalog.json`);
  check(new RegExp(`^/${f.replace(/[./]/g, m => "\\" + m)}\n {2}Content-Type: application/json; charset=utf-8\n {2}Access-Control-Allow-Origin: \\*`, "m").test(read("_headers")), `_headers must serve /${f} as JSON with CORS`);
}
console.log(`mcp test: ${passed} passed`);
