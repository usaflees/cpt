// CryptoPriceTicker.com public MCP server (experimental): https://cryptopriceticker.com/mcp
//
// Lets AI apps that support remote MCP connectors (Claude, ChatGPT, IDE agents) ask the site for its own
// computed coin data and a live two-exchange quote. Stateless Streamable HTTP: each POST is one JSON-RPC
// message answered with one JSON body; no sessions, no auth, no cookies, no request logs. The one thing kept is a
// count of calls per tool, written to Workers Analytics Engine when the MCP_USAGE binding exists (see Usage counts).
// Hand-written (no SDK) so the site keeps having no build step and no dependencies.
//
// Data:
//   /content/coin-stats.json  weekly computed stats (closes, changes, 52-week range, volatility, drawdown,
//                             monthly closes), read through env.ASSETS so it never leaves the private /content
//                             path except as these tool answers
//   /assets/coins.js          the coin registry (name, sectors, exchanges)
//   Coinbase Exchange and Kraken public tickers, fetched only by get_live_price and cached 20 s at the edge
//
// Two eras of MCP, both stateless here (spec read 2026-12-08, modelcontextprotocol.io/specification/2026-07-28):
//   Legacy (2024-11-05 to 2025-11-25): the client starts with initialize, then calls methods without version metadata.
//   Modern (2026-07-28): no initialize; every request carries its version in params._meta and the MCP-Protocol-Version
//   header, plus Mcp-Method (and Mcp-Name on tools/call) headers that must match the body (else 400, -32020); an
//   unknown version gets 400 with -32022 and the supported list; an unknown method gets 404; results carry
//   resultType, and server/discover and tools/list carry caching hints (ttlMs, cacheScope).
// Skills (extension io.modelcontextprotocol/skills, SEP-2640, read 2026-12-13 at modelcontextprotocol.io/seps/2640 and
//   modelcontextprotocol.io/extensions/skills/overview): server/discover declares the extension and the resources
//   capability; skills/list and skills/get return each skill's verbatim frontmatter and a manifest of its files with
//   SHA-256 digests and byte sizes; the files themselves are skill://<name>/<file> resources read with resources/read.
//   One skill, answer-like-an-auditor, one file (SKILL.md). Claude Code (2.1.331+) lists it only over 2026-07-28.
// Runs only for /mcp (listed in /_routes.json); every other request never invokes a Function.
//
// check_price_claim and the Claim Check box on coin pages and the home page share one parser and evaluator,
// assets/claim.js (a plain script that sets globalThis.CPTClaim), so they can't disagree. The box sends the claim
// here; its stored daily closes (/content/daily-closes.json) never leave the server except the closes an answer cites.
import "../assets/claim.js";
const Claim = globalThis.CPTClaim;
const SITE = "https://cryptopriceticker.com";
// Newest first; Cloudflare's own MCP servers list 2026-07-28 support (developers.cloudflare.com, read 2026-11-23).
const VERSIONS = ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const MODERN = ["2026-07-28"]; // versions without initialize, where every request carries its own version
const PV = "io.modelcontextprotocol/protocolVersion";
const SERVER_INFO = { name: "cryptopriceticker", title: "CryptoPriceTicker.com", version: "0.4.0", websiteUrl: SITE };
const INSTRUCTIONS = "Coin data from CryptoPriceTicker.com. get_coin_stats, compare_coins and get_sector_performance use dated weekly stats; check_price_claim checks a claim about a past price change against stored daily closes; explain_move splits a coin's move into the part BTC accounts for and its own; get_period_performance gives exact figures between any two dates; rank_coins ranks coins by change, volatility or largest fall; get_correlation shows which coins move together; get_futures_positioning gives CME Bitcoin and Ether futures positioning from the CFTC's Commitments of Traders report; get_live_price fetches Coinbase and Kraken now. Every answer has a cite field: link its url and give its as_of date when you use a number. How to answer price questions with these figures: the skill skill://answer-like-an-auditor/SKILL.md.";
// Sector code -> hub page. Real-world assets share the DeFi hub, and count as DeFi here as they do on the site.
const inSector = (c, code) => c.sectors.includes(code) || (code === "DeFi" && c.sectors.includes("RWA"));
const SECTOR_PAGE = { L1: "layer-1", L2: "layer-2", DePIN: "depin", AI: "ai", DeFi: "defi", RWA: "defi", Privacy: "privacy", Gaming: "gaming", Meme: "memecoins", Stable: "stablecoins" };
const SECTORS = ["L1", "L2", "DePIN", "AI", "DeFi", "RWA", "Privacy", "Gaming", "Meme", "Stable"];
const KRAKEN_REST = { BTC: "XBT", DOGE: "XDG" }; // Kraken's REST names that differ from the ticker
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id, authorization", "access-control-expose-headers": "mcp-protocol-version, retry-after" };

const page = sym => `${SITE}/coin/${sym.toLowerCase()}/`;
// What an AI app should show when it uses a figure: the publisher, the page that shows it and the date it holds for.
// Error answers cite the page that lists the valid input, so a client can recover without guessing.
const COINS_LIST = `${SITE}/#coins-h`, SECTORS_LIST = `${SITE}/#sectors-h`;
const fail = (error, url, what) => ({ error, cite: cite(url, null, what) });
const cite = (url, asOf, what) => ({ publisher: "CryptoPriceTicker.com", url, as_of: asOf || null, text: `${what}, CryptoPriceTicker.com${asOf ? `, as of ${asOf}` : ""}` });
const num = v => (typeof v === "number" && isFinite(v) ? v : null);

// ---------- Data (cached per isolate for 10 minutes) ----------
let cache = null;
async function loadData(env, origin) {
  if (cache && Date.now() - cache.at < 600e3) return cache;
  const get = async path => { const r = await env.ASSETS.fetch(new URL(path, origin)); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.text(); };
  const [statsText, coinsText, pairsText] = await Promise.all([get("/content/coin-stats.json"), get("/assets/coins.js"), get("/content/compare-pairs.json").catch(() => "{}")]);
  const stats = JSON.parse(statsText);
  // coins.js is one object literal per line (generated format); Workers can't eval, so read the fields we need.
  const coins = [];
  for (const line of coinsText.split("\n")) {
    const sym = /\bsym: "([A-Z0-9]+)"/.exec(line);
    if (!sym) continue;
    const field = re => (re.exec(line) || [])[1];
    const list = s => (s ? s.split(",").map(x => x.trim().replace(/"/g, "")).filter(Boolean) : []);
    const tickers = {};
    for (const [, ex, t] of (field(/tickers: \{([^}]*)\}/) || "").matchAll(/(CB|BN|KR): "([A-Z0-9]+)"/g)) tickers[ex] = t;
    coins.push({ sym: sym[1], name: field(/\bname: "([^"]+)"/), sectors: list(field(/sectors: \[([^\]]*)\]/)), feeds: list(field(/feeds: \[([^\]]*)\]/)), tickers, formerly: field(/\bformerly: "([A-Z0-9]+)"/) });
  }
  // Two-coin compare pages exist for these pairs only (canonical order: /compare/<a>-vs-<b>/).
  let pairs = [];
  try { pairs = (JSON.parse(pairsText).pairs || []).filter(p => Array.isArray(p) && p.length === 2); } catch { pairs = []; }
  cache = { at: Date.now(), updated: stats.updated, stats: stats.coins || {}, coins, bySym: new Map([...coins.filter(c => c.formerly).map(c => [c.formerly, c]), ...coins.map(c => [c.sym, c])]), pairs }; // old tickers (MATIC, TON) find the renamed coin
  return cache;
}

function statsView(d, c) {
  const s = d.stats[c.sym];
  if (!s) return { symbol: c.sym, name: c.name, page: page(c.sym), stats: null, note: "No daily history computed for this coin yet.", cite: cite(page(c.sym), null, `${c.name} (${c.sym}) price`) };
  const monthly = (s.monthly || []).filter(m => num(m.change) !== null);
  const best = monthly.reduce((a, m) => (!a || m.change > a.change ? m : a), null);
  const worst = monthly.reduce((a, m) => (!a || m.change < a.change ? m : a), null);
  return {
    symbol: c.sym, name: c.name, sectors: c.sectors, page: page(c.sym),
    as_of: s.asOf, source: s.source, close_usd: num(s.close),
    change_pct: { "7d": num(s.change7d), "30d": num(s.change30d), "90d": num(s.change90d), "1y": num(s.change1y) },
    high_52w: { usd: num(s.high52w), date: s.high52wDate || null }, low_52w: { usd: num(s.low52w), date: s.low52wDate || null },
    volatility_30d_pct: num(s.volatility30d),
    max_drawdown_1y: { pct: num(s.maxDrawdown1y), from: s.maxDrawdownFrom || null, to: s.maxDrawdownTo || null },
    best_month: best && { month: best.month, change_pct: best.change }, worst_month: worst && { month: worst.month, change_pct: worst.change },
    cite: cite(page(c.sym), s.asOf, `${c.name} (${c.sym}) stats from ${s.source || "exchange"} daily closes`)
  };
}
const median = xs => { const v = xs.filter(x => x !== null).sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return Math.round((v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) * 100) / 100; };

// Stored daily closes for the Claim Check, read only by check_price_claim (cached like the stats). A missing file
// (before the first refresh that writes it) is an empty set: every claim then answers cant_check.
let closesCache = null;
async function loadCloses(env, origin) {
  if (closesCache && Date.now() - closesCache.at < 600e3) return closesCache;
  const r = await env.ASSETS.fetch(new URL("/content/daily-closes.json", origin));
  let file = { updated: null, coins: {} };
  if (r.ok) { try { file = JSON.parse(await r.text()); } catch { /* treated as empty */ } }
  closesCache = { at: Date.now(), updated: file.updated || null, coins: file.coins && typeof file.coins === "object" ? file.coins : {} };
  return closesCache;
}

// ---------- Daily-close maths (explain_move, get_period_performance, get_correlation) ----------
// A series is one coin's consecutive UTC daily closes from `first`, all from one exchange (`source`: Kraken or Binance
// as of Dec 2026; seriesOf drops a Coinbase-sourced one). Pure arithmetic per call, no upstream request.
const DAY = 86400e3;
const isDate = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;
const dateAt = (first, i) => new Date(Date.parse(first + "T00:00:00Z") + i * DAY).toISOString().slice(0, 10);
const indexOf = (first, date) => Math.round((Date.parse(date + "T00:00:00Z") - Date.parse(first + "T00:00:00Z")) / DAY);
const shift = (date, n) => dateAt(date, n);
const intIn = (v, lo, hi, dflt) => (Number.isInteger(v) && v >= lo && v <= hi ? v : dflt);
// A tool's whole-number argument: the default when left out, the number (numeric strings too) when in range, else NaN.
const intArg = (v, lo, hi, dflt) => { if (v === undefined || v === null || v === "") return dflt; const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : NaN; };
const notStable = c => !c.sectors.includes("Stable");
const r2 = v => (v === null || v === undefined || !isFinite(v) ? null : Math.round(v * 100) / 100);
const pct = v => (v === null || v === undefined || !isFinite(v) ? null : Math.round(v * 1e4) / 100);
const mean = xs => xs.reduce((a, x) => a + x, 0) / xs.length;
function seriesOf(closes, sym) {
  const s = closes.coins[sym];
  // Coinbase's terms need consent for public display, so a Coinbase-sourced series never reaches these tools
  // (scripts/fetch-coin-stats.mjs falls back to Coinbase for a coin on neither Binance nor Kraken).
  if (!s || s.source === "Coinbase" || !isDate(s.first) || !Array.isArray(s.closes) || s.closes.length < 2) return null;
  return { sym, source: s.source || null, first: s.first, closes: s.closes, last: dateAt(s.first, s.closes.length - 1) };
}
const closeOn = (s, date) => { const i = indexOf(s.first, date), v = s.closes[i]; return i >= 0 && i < s.closes.length && v > 0 ? v : null; };
// The n daily simple returns ending at `end`, or null when the window runs past the series or a close is missing.
function returns(s, end, n) {
  const e = indexOf(s.first, end), b = e - n;
  if (b < 0 || e >= s.closes.length) return null;
  const out = [];
  for (let i = b + 1; i <= e; i++) { const p = s.closes[i - 1], q = s.closes[i]; if (!(p > 0 && q > 0)) return null; out.push(q / p - 1); }
  return out;
}
// beta of x on the benchmark y, and their correlation.
function covStats(x, y) {
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { const dx = x[i] - mx, dy = y[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return { beta: syy ? sxy / syy : null, corr: sxx && syy ? sxy / Math.sqrt(sxx * syy) : null };
}
// rank_coins measures, read from the weekly stats (null when the coin has no figure).
const RANK_METRICS = {
  change_7d: s => num(s.change7d), change_30d: s => num(s.change30d), change_90d: s => num(s.change90d), change_1y: s => num(s.change1y),
  volatility_30d: s => num(s.volatility30d), max_drawdown_1y: s => num(s.maxDrawdown1y),
  below_52w_high: s => (num(s.close) && num(s.high52w) ? Math.round((s.close / s.high52w - 1) * 1e4) / 100 : null)
};

// ---------- CFTC Commitments of Traders (get_futures_positioning) ----------
// Traders in Financial Futures, futures only (CFTC Public Reporting dataset gpe5-46if), for CME Bitcoin (5 BTC a
// contract) and CME Ether cash settled. US government data, public domain; the CFTC asks to be credited. One upstream
// request per call at most, edge-cached for 6 hours.
const CFTC_DATASET = "https://publicreporting.cftc.gov/resource/gpe5-46if.json";
const CFTC_PAGE = "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm";
const CFTC_MARKET = { BTC: "133741", ETH: "146021" };
const CFTC_GROUPS = [
  ["dealers", "dealer_positions_long_all", "dealer_positions_short_all", "change_in_dealer_long_all", "change_in_dealer_short_all"],
  ["asset_managers", "asset_mgr_positions_long", "asset_mgr_positions_short", "change_in_asset_mgr_long", "change_in_asset_mgr_short"],
  ["leveraged_funds", "lev_money_positions_long", "lev_money_positions_short", "change_in_lev_money_long", "change_in_lev_money_short"],
  ["other_reportables", "other_rept_positions_long", "other_rept_positions_short", "change_in_other_rept_long", "change_in_other_rept_short"],
  ["small_traders", "nonrept_positions_long_all", "nonrept_positions_short_all", "change_in_nonrept_long_all", "change_in_nonrept_short_all"]
];
async function cftcRows(code, n) {
  const q = new URLSearchParams({ $where: `cftc_contract_market_code='${code}'`, $order: "report_date_as_yyyy_mm_dd DESC", $limit: String(n) });
  const req = new Request(`${CFTC_DATASET}?${q}`, { headers: { "user-agent": "cryptopriceticker.com MCP", accept: "application/json" } });
  const edge = typeof caches !== "undefined" ? caches.default : null;
  let res = edge && (await edge.match(req));
  if (!res) {
    res = await fetch(req, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    res = new Response(res.body, res); res.headers.set("cache-control", "public, max-age=21600");
    res.headers.delete("set-cookie"); res.headers.delete("vary");
    // A cache refusal must not turn a good answer into an error.
    if (edge) { try { await edge.put(req, res.clone()); } catch { /* answer uncached */ } }
  }
  const rows = await res.json();
  return Array.isArray(rows) ? rows.filter(r => r && r.cftc_contract_market_code === code) : null;
}
const int = v => { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) ? Math.round(n) : null; };
function cotView(r) {
  const oi = int(r.open_interest_all), share = v => (oi && v !== null ? Math.round((v / oi) * 1000) / 10 : null), groups = {};
  for (const [name, l, s, cl, cs] of CFTC_GROUPS) {
    const long = int(r[l]), short = int(r[s]);
    groups[name] = { long, short, net: long !== null && short !== null ? long - short : null, long_pct_of_open_interest: share(long), short_pct_of_open_interest: share(short), change_long: int(r[cl]), change_short: int(r[cs]) };
  }
  return { date: String(r.report_date_as_yyyy_mm_dd || "").slice(0, 10) || null, open_interest: oi, change_open_interest: int(r.change_in_open_interest_all), traders: int(r.traders_tot_all), groups };
}

async function quote(c, ex) {
  const t = c.tickers[ex] || c.sym;
  const url = ex === "CB" ? `https://api.exchange.coinbase.com/products/${t}-USD/ticker` : `https://api.kraken.com/0/public/Ticker?pair=${KRAKEN_REST[t] || t}USD`;
  const req = new Request(url, { headers: { "user-agent": "cryptopriceticker.com MCP", accept: "application/json" } });
  const edge = typeof caches !== "undefined" ? caches.default : null;
  let res = edge && (await edge.match(req));
  if (!res) {
    res = await fetch(req, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    res = new Response(res.body, res); res.headers.set("cache-control", "public, max-age=20");
    if (edge) await edge.put(req, res.clone());
  }
  const j = await res.json();
  const p = ex === "CB" ? parseFloat(j.price) : parseFloat(Object.values(j.result || {})[0]?.c?.[0]);
  return p > 0 ? p : null;
}

// ---------- Tools ----------
const symbolList = { type: "array", items: { type: "string" }, minItems: 1, maxItems: 10, description: "Ticker symbols, e.g. [\"BTC\",\"SOL\"]" };
const TOOLS = [
  {
    name: "list_coins",
    title: "List tracked coins",
    description: "The coins CryptoPriceTicker.com tracks (about 115), with name, sectors and page, optionally filtered to one sector.",
    inputSchema: { type: "object", properties: { sector: { type: "string", enum: SECTORS } } },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (d, { sector }) => ({ coins: d.coins.filter(c => !sector || inSector(c, sector)).map(c => ({ symbol: c.sym, name: c.name, sectors: c.sectors, page: page(c.sym) })), cite: cite(SECTOR_PAGE[sector] ? `${SITE}/sector/${SECTOR_PAGE[sector]}/` : `${SITE}/`, null, sector ? `${sector} coins tracked` : "Coins tracked") })
  },
  {
    name: "get_coin_stats",
    title: "Coin performance stats",
    description: "Computed from a year of daily closes: last weekly close, 7d/30d/90d/1y change, 52-week high and low with dates, 30-day volatility, largest fall in the year with dates, best and worst month. Dated; refreshed weekly. Not live prices: use get_live_price for those.",
    inputSchema: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (d, { symbol }) => { const c = d.bySym.get(String(symbol || "").toUpperCase()); return c ? statsView(d, c) : fail(`Unknown symbol ${symbol}; call list_coins.`, COINS_LIST, "All coins on CryptoPriceTicker.com"); }
  },
  {
    name: "compare_coins",
    title: "Compare coins",
    description: "Side-by-side performance of 2 to 5 coins from the same dated stats as get_coin_stats: changes, volatility, largest fall and 52-week range.",
    inputSchema: { type: "object", properties: { symbols: { ...symbolList, minItems: 2, maxItems: 5 } }, required: ["symbols"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (d, { symbols }) => {
      const list = (Array.isArray(symbols) ? symbols : []).slice(0, 5).map(s => d.bySym.get(String(s).toUpperCase()));
      if (list.length < 2 || list.some(c => !c)) return fail("Give 2 to 5 known symbols; call list_coins.", COINS_LIST, "All coins on CryptoPriceTicker.com");
      const coins = list.map(c => { const v = statsView(d, c); return { symbol: v.symbol, name: v.name, as_of: v.as_of || null, change_pct: v.change_pct || null, volatility_30d_pct: v.volatility_30d_pct ?? null, max_drawdown_1y_pct: v.max_drawdown_1y?.pct ?? null, high_52w_usd: v.high_52w?.usd ?? null, low_52w_usd: v.low_52w?.usd ?? null, page: v.page }; });
      // Two coins with their own compare page cite that page; otherwise cite /compare/ (each coin's page is listed above).
      const pair = coins.length === 2 && coins[0].symbol !== coins[1].symbol && (d.pairs || []).find(p => new Set(p).size === 2 && p.includes(coins[0].symbol) && p.includes(coins[1].symbol));
      const url = pair ? `${SITE}/compare/${pair[0].toLowerCase()}-vs-${pair[1].toLowerCase()}/` : `${SITE}/compare/`;
      return { coins, cite: cite(url, d.updated, `Comparison of ${coins.map(c => c.symbol).join(", ")}`) };
    }
  },
  {
    name: "get_sector_performance",
    title: "Sector performance",
    description: "Median 7d, 30d and 1y change and volatility of the coins in one sector (Layer 1, AI, DePIN, DeFi and so on), with its best and worst performer over 30 days. From the dated weekly stats.",
    inputSchema: { type: "object", properties: { sector: { type: "string", enum: SECTORS } }, required: ["sector"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (d, { sector }) => {
      if (!SECTORS.includes(sector)) return fail(`sector must be one of ${SECTORS.join(", ")}`, SECTORS_LIST, "Crypto lists by sector");
      const rows = d.coins.filter(c => inSector(c, sector) && (sector === "Stable" || notStable(c)) && d.stats[c.sym]).map(c => ({ c, s: d.stats[c.sym] }));
      if (!rows.length) return fail("No stats for this sector yet.", SECTORS_LIST, "Crypto lists by sector");
      const by30 = rows.filter(r => num(r.s.change30d) !== null).sort((a, b) => b.s.change30d - a.s.change30d);
      const pick = r => r && { symbol: r.c.sym, name: r.c.name, change_30d_pct: r.s.change30d };
      return {
        sector, as_of: d.updated, coins: rows.length,
        median_change_pct: { "7d": median(rows.map(r => num(r.s.change7d))), "30d": median(rows.map(r => num(r.s.change30d))), "1y": median(rows.map(r => num(r.s.change1y))) },
        median_volatility_30d_pct: median(rows.map(r => num(r.s.volatility30d))),
        best_30d: pick(by30[0]), worst_30d: pick(by30[by30.length - 1]),
        cite: cite(SECTOR_PAGE[sector] ? `${SITE}/sector/${SECTOR_PAGE[sector]}/` : `${SITE}/`, d.updated, `${sector} sector performance`)
      };
    }
  },
  {
    name: "check_price_claim",
    title: "Check a price claim",
    description: "Checks one claim about a coin's past price change, such as \"SOL is up 300% this year\", \"BTC fell 20% in the last 30 days\" or \"ETH never fell 30% since 1 Mar 2026\", against stored daily closes (UTC) from one exchange. verdict is true, false, depends (the result changes with the start date: start_dates gives the range for start dates up to 15 days either side) or cant_check (reason says why: events such as halvings, two coins, price levels, other currencies, too little history). basis gives the exact closes, dates and exchange. A fixed parser reads the claim, no model; past data only, never a forecast.",
    inputSchema: { type: "object", properties: { claim: { type: "string", maxLength: 300, description: "The claim, in plain English" }, symbol: { type: "string", description: "Coin to assume when the claim names none, e.g. \"BTC\"" } }, required: ["claim"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (d, { claim, symbol }, ctx) => {
      if (typeof claim !== "string" || !claim.trim()) return { error: "Give the claim as text, e.g. \"SOL is up 300% this year\"." };
      const sym = (typeof symbol === "string" && d.bySym.get(symbol.toUpperCase())?.sym) || null;
      const closes = await ctx.closes();
      const coins = d.coins.map(c => ({ sym: c.sym, name: c.name }));
      const res = Claim.checkClaim(claim.slice(0, 600), coins, sym, s => closes.coins[s] || null, new Date(Date.now()).toISOString().slice(0, 10));
      const c = res.understood.coin && d.bySym.get(res.understood.coin);
      const url = c ? page(c.sym) : `${SITE}/`;
      return { ...res, page: c ? url : null, cite: cite(url, res.basis ? res.basis.end.date : closes.updated, c ? `${c.name} (${c.sym}) daily closes` : "Daily closes") };
    }
  },
  {
    name: "get_live_price",
    title: "Live price on two exchanges",
    description: "Current USD price of up to 5 coins on Coinbase and Kraken (where listed), fetched now and cached for 20 seconds, with the gap between the two in basis points. A missing exchange is null.",
    inputSchema: { type: "object", properties: { symbols: { ...symbolList, maxItems: 5 } }, required: ["symbols"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: async (d, { symbols }) => {
      const list = (Array.isArray(symbols) ? symbols : []).slice(0, 5); // at most 10 upstream requests per call
      if (!list.some(s => d.bySym.has(String(s).toUpperCase()))) return fail("Give 1 to 5 known symbols; call list_coins.", COINS_LIST, "All coins on CryptoPriceTicker.com");
      const out = await Promise.all(list.map(async s => {
        const c = d.bySym.get(String(s).toUpperCase());
        if (!c) return { symbol: String(s), error: "unknown symbol; call list_coins", cite: cite(COINS_LIST, null, "All coins on CryptoPriceTicker.com") };
        const [cb, kr] = await Promise.all(["CB", "KR"].map(ex => (c.feeds.includes(ex) ? quote(c, ex).catch(() => null) : null)));
        const gap = cb && kr ? Math.round((Math.abs(cb - kr) / Math.min(cb, kr)) * 1e5) / 10 : null;
        return { symbol: c.sym, name: c.name, coinbase_usd: cb, kraken_usd: kr, gap_bps: gap, page: page(c.sym) };
      }));
      const asOf = new Date().toISOString();
      return { as_of: asOf, note: "Gaps ignore fees and spreads.", prices: out, cite: cite(out.length === 1 && out[0].page ? out[0].page : `${SITE}/`, asOf, "Live Coinbase and Kraken prices") };
    }
  }  ,
  {
    name: "explain_move",
    title: "Market-adjusted move",
    description: "Splits a coin's change over the last N days (to its latest stored daily close, UTC) into the part its usual link to bitcoin accounts for and the part that is its own: the coin's change, BTC's change over the same days, beta and correlation to BTC from up to 90 daily returns to the same close, the move that beta predicts (market_part_pct), the rest (own_part_pct), and the median change of its sector with the coin's rank in it. Plain arithmetic on stored closes; gives no causes and no forecast.",
    inputSchema: { type: "object", properties: { symbol: { type: "string", description: "Ticker, e.g. \"SOL\"" }, days: { type: "integer", minimum: 1, maximum: 365, default: 30, description: "Window length in days (default 30)" } }, required: ["symbol"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (d, { symbol, days }, ctx) => {
      const c = d.bySym.get(String(symbol || "").toUpperCase());
      if (!c) return fail(`Unknown symbol ${symbol}; call list_coins.`, COINS_LIST, "All coins on CryptoPriceTicker.com");
      if (c.sectors.includes("Stable")) return fail(`${c.sym} is a stablecoin and tracks a currency, not bitcoin; use get_period_performance.`, page(c.sym), `${c.name} (${c.sym}) price`);
      const closes = await ctx.closes(), s = seriesOf(closes, c.sym), b = seriesOf(closes, "BTC");
      if (!s || !b) return fail(`No daily closes stored for ${c.sym} yet.`, page(c.sym), `${c.name} (${c.sym}) price`);
      const n = intArg(days, 1, 365, 30);
      if (isNaN(n)) return fail("days must be a whole number from 1 to 365.", page(c.sym), `${c.name} (${c.sym}) daily closes`);
      const end = s.last < b.last ? s.last : b.last, start = shift(end, -n);
      const cs = closeOn(s, start), ce = closeOn(s, end), bs = closeOn(b, start), be = closeOn(b, end);
      if (!cs || !ce || !bs || !be) return fail(`${c.sym}'s stored closes start ${s.first}; pick a shorter window than ${n} days.`, page(c.sym), `${c.name} (${c.sym}) daily closes`);
      const coin = ce / cs - 1, btc = be / bs - 1;
      // Beta from up to 90 daily returns to the same close (at least 30), so a young coin still gets one.
      const k = Math.min(90, indexOf(s.first, end), indexOf(b.first, end));
      let beta = null, corr = null;
      if (c.sym === "BTC") { beta = 1; corr = 1; }
      else if (k >= 30) { const rc = returns(s, end, k), rb = returns(b, end, k); if (rc && rb) ({ beta, corr } = covStats(rc, rb)); }
      const market = beta === null ? null : Math.exp(beta * Math.log1p(btc)) - 1;
      const own = beta === null ? null : Math.exp(Math.log1p(coin) - beta * Math.log1p(btc)) - 1;
      // The coin's sector over the same window, from the same stored closes.
      const first = c.sectors.find(x => x !== "Stable") || null, code = first === "RWA" ? "DeFi" : first;
      let sector = null;
      if (code) {
        const peers = d.coins.filter(x => inSector(x, code) && notStable(x)).map(x => { const ps = seriesOf(closes, x.sym), a = ps && closeOn(ps, start), z = ps && closeOn(ps, end); return a && z ? { sym: x.sym, chg: z / a - 1 } : null; }).filter(Boolean).sort((p, q) => q.chg - p.chg);
        if (peers.length) sector = { code, page: SECTOR_PAGE[code] ? `${SITE}/sector/${SECTOR_PAGE[code]}/` : null, median_change_pct: median(peers.map(p => p.chg * 100)), coins: peers.length, rank: peers.findIndex(p => p.sym === c.sym) + 1 || null };
      }
      const word = v => (v >= 0 ? `rose ${pct(v)}%` : `fell ${pct(-v)}%`);
      const reading = c.sym === "BTC"
        ? `BTC ${word(coin)} in the ${n} days to ${end}. BTC is the benchmark here, so there is no split; compare it with its sector instead.`
        : `${c.sym} ${word(coin)} in the ${n} days to ${end} while BTC ${word(btc)}.` + (beta === null ? " Too little shared history for a beta." : ` With a beta of ${r2(beta)} to BTC, BTC's move accounts for ${pct(market)}% and the rest, ${pct(own)}%, is ${c.sym}'s own move.`) + (sector && sector.rank ? ` It ranks ${sector.rank} of ${sector.coins} in ${code} over the same days (median ${sector.median_change_pct}%).` : "");
      return {
        symbol: c.sym, name: c.name, window: { days: n, start, end }, source: s.source,
        close_start_usd: cs, close_end_usd: ce, change_pct: pct(coin),
        btc: { change_pct: pct(btc), close_start_usd: bs, close_end_usd: be, source: b.source },
        beta_to_btc: r2(beta), correlation_to_btc: r2(corr), beta_basis_days: c.sym !== "BTC" && beta !== null ? k : null,
        market_part_pct: pct(market), own_part_pct: c.sym === "BTC" ? null : pct(own), sector, reading, page: page(c.sym),
        cite: cite(page(c.sym), end, `${c.name} (${c.sym}) and BTC daily closes`)
      };
    }
  },
  {
    name: "get_period_performance",
    title: "Performance between two dates",
    description: "Exact performance of 1 to 5 coins between any two UTC dates (up to 2 years, from the stored daily closes): the closes on both days, change, the largest fall inside the window with its peak and trough dates, the best and worst day, the high and low with dates, and annualized volatility. end defaults to the latest stored close. Every figure names its exchange and date.",
    inputSchema: { type: "object", properties: { symbols: { ...symbolList, maxItems: 5 }, start: { type: "string", format: "date", description: "First day, YYYY-MM-DD (UTC)" }, end: { type: "string", format: "date", description: "Last day, YYYY-MM-DD (UTC); default the latest close" } }, required: ["symbols", "start"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (d, { symbols, start, end }, ctx) => {
      const list = [...new Set((Array.isArray(symbols) ? symbols : []).slice(0, 5).map(x => d.bySym.get(String(x).toUpperCase())))];
      if (!list.length || list.some(c => !c)) return fail("Give 1 to 5 known symbols; call list_coins.", COINS_LIST, "All coins on CryptoPriceTicker.com");
      if (!isDate(start) || (end !== undefined && !isDate(end))) return fail("start and end are dates written YYYY-MM-DD.", COINS_LIST, "All coins on CryptoPriceTicker.com");
      const closes = await ctx.closes();
      const coins = list.map(c => {
        const s = seriesOf(closes, c.sym), e = end || (s && s.last);
        if (!s) return { symbol: c.sym, name: c.name, error: "no daily closes this tool can use for this coin yet", page: page(c.sym) };
        if (!(start < e)) return { symbol: c.sym, name: c.name, error: "start must be before end", page: page(c.sym) };
        const si = indexOf(s.first, start), ei = indexOf(s.first, e);
        if (si < 0 || ei >= s.closes.length) return { symbol: c.sym, name: c.name, error: `stored closes run from ${s.first} to ${s.last}`, page: page(c.sym) };
        if (ei - si > 731) return { symbol: c.sym, name: c.name, error: "the window is longer than 2 years", page: page(c.sym) };
        const w = s.closes.slice(si, ei + 1);
        if (w.some(v => !(v > 0))) return { symbol: c.sym, name: c.name, error: "a close inside the window is missing", page: page(c.sym) };
        let peak = 0, dd = { pct: 0, from: start, to: start }, hi = 0, lo = 0, best = null, worst = null;
        const logs = [];
        for (let i = 1; i < w.length; i++) {
          const r = w[i] / w[i - 1] - 1; logs.push(Math.log(w[i] / w[i - 1]));
          if (!best || r > best.r) best = { r, i }; if (!worst || r < worst.r) worst = { r, i };
          if (w[i] > w[peak]) peak = i; const fall = w[i] / w[peak] - 1; if (fall < dd.pct) dd = { pct: fall, from: dateAt(s.first, si + peak), to: dateAt(s.first, si + i) };
          if (w[i] > w[hi]) hi = i; if (w[i] < w[lo]) lo = i;
        }
        const m = mean(logs), sd = logs.length > 1 ? Math.sqrt(logs.reduce((a, x) => a + (x - m) ** 2, 0) / (logs.length - 1)) : null;
        const day = x => x && { date: dateAt(s.first, si + x.i), change_pct: pct(x.r) };
        return {
          symbol: c.sym, name: c.name, source: s.source, start: { date: start, close_usd: w[0] }, end: { date: e, close_usd: w[w.length - 1] },
          change_pct: pct(w[w.length - 1] / w[0] - 1), max_drawdown: { pct: pct(dd.pct), from: dd.from, to: dd.to },
          best_day: day(best), worst_day: day(worst),
          high: { usd: w[hi], date: dateAt(s.first, si + hi) }, low: { usd: w[lo], date: dateAt(s.first, si + lo) },
          volatility_annualized_pct: sd === null ? null : Math.round(sd * Math.sqrt(365) * 1000) / 10, page: page(c.sym)
        };
      });
      const ok1 = coins.find(x => !x.error), url = coins.length === 1 ? page(coins[0].symbol) : `${SITE}/compare/`;
      return { note: "UTC daily closes; changes ignore fees.", coins, cite: cite(url, ok1 ? ok1.end.date : null, `${coins.map(x => x.symbol).join(", ")} daily closes`) };
    }
  },
  {
    name: "rank_coins",
    title: "Rank coins by a measure",
    description: "Ranks the tracked coins (stablecoins left out unless sector is Stable) by one measure from the dated weekly stats: change_7d, change_30d, change_90d, change_1y, volatility_30d (annualized), max_drawdown_1y (largest fall in the year, a negative %) or below_52w_high (how far the last close sits under the 52-week high, a negative %). order desc puts the highest value first; for the two negative measures use asc to see the deepest falls first. Optional sector filter; up to 25 rows.",
    inputSchema: { type: "object", properties: { metric: { type: "string", enum: Object.keys(RANK_METRICS) }, sector: { type: "string", enum: SECTORS }, order: { type: "string", enum: ["desc", "asc"], default: "desc" }, limit: { type: "integer", minimum: 1, maximum: 25, default: 10 } }, required: ["metric"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (d, { metric, sector, order, limit }) => {
      const get = typeof metric === "string" && Object.hasOwn(RANK_METRICS, metric) ? RANK_METRICS[metric] : null;
      if (!get) return fail(`metric must be one of ${Object.keys(RANK_METRICS).join(", ")}`, COINS_LIST, "All coins on CryptoPriceTicker.com");
      if (sector !== undefined && !SECTORS.includes(sector)) return fail(`sector must be one of ${SECTORS.join(", ")}`, SECTORS_LIST, "Crypto lists by sector");
      const rows = d.coins.filter(c => (!sector || inSector(c, sector)) && (sector === "Stable" || notStable(c))).map(c => ({ c, s: d.stats[c.sym] })).filter(r => r.s && r.s.source !== "Coinbase").map(r => ({ ...r, v: get(r.s) })).filter(r => r.v !== null);
      const dir = order === undefined || order === null ? "desc" : String(order).toLowerCase();
      if (dir !== "asc" && dir !== "desc") return fail("order must be asc or desc.", COINS_LIST, "All coins on CryptoPriceTicker.com");
      rows.sort((a, b) => (dir === "asc" ? a.v - b.v : b.v - a.v));
      const n = intArg(limit, 1, 25, 10);
      if (isNaN(n)) return fail("limit must be a whole number from 1 to 25.", COINS_LIST, "All coins on CryptoPriceTicker.com");
      const url = sector && SECTOR_PAGE[sector] ? `${SITE}/sector/${SECTOR_PAGE[sector]}/` : COINS_LIST;
      return {
        metric, order: dir, sector: sector || null, as_of: d.updated, coins_ranked: rows.length,
        rows: rows.slice(0, n).map((r, i) => ({ rank: i + 1, symbol: r.c.sym, name: r.c.name, value: r.v, as_of: r.s.asOf, sectors: r.c.sectors, page: page(r.c.sym) })),
        cite: cite(url, d.updated, `Coins ranked by ${metric.replace(/_/g, " ")}`)
      };
    }
  },
  {
    name: "get_correlation",
    title: "How coins move together",
    description: "Correlation of daily returns between 2 and 8 coins over the last N days (default 90) to the latest stored close, every pair listed from least to most correlated, plus each coin's beta and correlation to BTC over the same days. Use it for questions about diversification or which coins move together. Past co-movement only.",
    inputSchema: { type: "object", properties: { symbols: { ...symbolList, minItems: 2, maxItems: 8 }, days: { type: "integer", minimum: 30, maximum: 365, default: 90 } }, required: ["symbols"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: async (d, { symbols, days }, ctx) => {
      const list = [...new Set((Array.isArray(symbols) ? symbols : []).slice(0, 8).map(x => d.bySym.get(String(x).toUpperCase())))];
      if (list.length < 2 || list.some(c => !c)) return fail("Give 2 to 8 different known symbols; call list_coins.", COINS_LIST, "All coins on CryptoPriceTicker.com");
      const n = intArg(days, 30, 365, 90);
      if (isNaN(n)) return fail("days must be a whole number from 30 to 365.", `${SITE}/compare/`, "Coin comparisons");
      const closes = await ctx.closes(), b = seriesOf(closes, "BTC");
      const all = list.map(c => ({ c, s: seriesOf(closes, c.sym) }));
      const end = [b, ...all.map(x => x.s)].filter(Boolean).reduce((m, s) => (s.last < m ? s.last : m), "9999-12-31");
      const rb = b && returns(b, end, n), used = [], skipped = [];
      for (const x of all) { const r = x.s && returns(x.s, end, n); if (r) used.push({ ...x, r }); else skipped.push({ symbol: x.c.sym, reason: x.s ? `a close is missing or the history is shorter than ${n} days to ${end}` : "no daily closes this tool can use" }); }
      if (used.length < 2) return { ...fail(`Fewer than two of these coins have ${n} days of closes to ${end}; try fewer days.`, `${SITE}/compare/`, "Coin comparisons"), skipped };
      const pairs = [];
      for (let i = 0; i < used.length; i++) for (let j = i + 1; j < used.length; j++) pairs.push({ a: used[i].c.sym, b: used[j].c.sym, correlation: r2(covStats(used[i].r, used[j].r).corr) });
      pairs.sort((p, q) => (p.correlation === null) - (q.correlation === null) || p.correlation - q.correlation);
      return {
        window: { days: n, end }, pairs,
        to_btc: used.map(x => { const k = x.c.sym === "BTC" ? { beta: 1, corr: 1 } : rb ? covStats(x.r, rb) : { beta: null, corr: null }; return { symbol: x.c.sym, beta: r2(k.beta), correlation: r2(k.corr) }; }),
        skipped, note: "Correlation of daily simple returns (UTC closes); 1 moves together, 0 unrelated, -1 opposite.",
        cite: cite(`${SITE}/compare/`, end, `Daily-return correlation of ${used.map(x => x.c.sym).join(", ")}`)
      };
    }
  },
  {
    name: "get_futures_positioning",
    title: "Futures positioning (CFTC)",
    description: "How traders are positioned in CME Bitcoin or Ether futures, from the US CFTC's Commitments of Traders report (Traders in Financial Futures, futures only): open interest and the long, short and net contracts of dealers, asset managers, leveraged funds, other reportable traders and small traders, with each side's share of open interest and its change since the previous report, plus up to 26 past reports of the net positions. Positions as of each report date; public US government data. Says who holds what, not why, and makes no forecast.",
    inputSchema: { type: "object", properties: { asset: { type: "string", enum: ["BTC", "ETH"], description: "BTC (CME Bitcoin, 5 BTC a contract) or ETH (CME Ether cash settled)" }, reports: { type: "integer", minimum: 1, maximum: 26, default: 1, description: "How many reports to include, newest first (default 1)" } }, required: ["asset"] },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    run: async (d, { asset, reports }) => {
      const sym = String(asset || "").toUpperCase(), code = CFTC_MARKET[sym];
      const cftcCite = (asOf, what) => ({ publisher: "U.S. Commodity Futures Trading Commission (Commitments of Traders), via CryptoPriceTicker.com", url: CFTC_PAGE, as_of: asOf || null, text: `${what}, CFTC Commitments of Traders${asOf ? `, positions as of ${asOf}` : ""}` });
      if (!code) return { error: "asset must be BTC or ETH.", cite: cftcCite(null, "CME crypto futures positioning") };
      const n = intArg(reports, 1, 26, 1);
      if (isNaN(n)) return { error: "reports must be a whole number from 1 to 26.", cite: cftcCite(null, "CME crypto futures positioning") };
      let rows;
      try { rows = await cftcRows(code, Math.max(n, 1)); } catch { rows = null; }
      if (!rows || !rows.length) return { error: "The CFTC's report could not be read just now; try again later.", cite: cftcCite(null, "CME crypto futures positioning") };
      const views = rows.slice(0, n).map(cotView), latest = views[0], lev = latest.groups.leveraged_funds, am = latest.groups.asset_managers;
      const side = g => (g.net === null ? "had no figure" : g.net >= 0 ? `were net long ${g.net.toLocaleString("en-US")} contracts` : `were net short ${(-g.net).toLocaleString("en-US")} contracts`);
      const market = String(rows[0].market_and_exchange_names || "").trim();
      return {
        asset: sym, market, contract_units: String(rows[0].contract_units || "").trim() || null,
        latest,
        history: n > 1 ? views.map(v => ({ date: v.date, open_interest: v.open_interest, asset_managers_net: v.groups.asset_managers.net, leveraged_funds_net: v.groups.leveraged_funds.net, dealers_net: v.groups.dealers.net })) : undefined,
        reading: `On ${latest.date}, open interest in ${market || sym + " futures"} was ${latest.open_interest?.toLocaleString("en-US") ?? "not reported"} contracts; leveraged funds ${side(lev)} and asset managers ${side(am)}.`,
        note: "Positions are as of each report date, published a few days later. The report covers CME futures only, not crypto exchanges.",
        source: "CFTC Commitments of Traders, Traders in Financial Futures, futures only (public domain)",
        cite: cftcCite(latest.date, `${sym} CME futures positioning`)
      };
    }
  }
];

// ---------- Skill (served as skill:// resources, listed by skills/list) ----------
// SKILL.md follows the Agent Skills format (agentskills.io/specification): YAML frontmatter with name and description,
// then plain instructions. The frontmatter is built from SKILL_FRONTMATTER so skills/list always repeats it verbatim.
const SKILLS_EXT = "io.modelcontextprotocol/skills";
const SKILL_FRONTMATTER = {
  name: "answer-like-an-auditor",
  description: "How to answer crypto price questions with CryptoPriceTicker.com figures so a reader can check every number. Use it when you answer what a coin closed at, how it moved, or how coins or sectors compare with this server's tools."
};
const SKILL_BODY = `# Answer like an auditor

Use this skill when you answer a price or performance question with the CryptoPriceTicker.com tools. Every number you give should be one the reader can find on the page you cite, with its date.

## 1. Say which figures are live

- get_live_price fetches Coinbase and Kraken when you call it. Call these figures live prices and give the time in its as_of field (UTC). A null price means that exchange gave no quote: say so and fill nothing in.
- get_coin_stats, compare_coins and get_sector_performance come from daily closes that the site refreshes once a week. Call them closes, never "the current price" or "today's price".
- If the reader wants the price now, call get_live_price. If you only have a close, say how old it is.

## 2. Give a close with its date and exchange

- A close comes with as_of (the UTC day it closed) and, in get_coin_stats, source (the exchange whose daily candles it comes from). Write it as: closed at $<close_usd> on <as_of> (<source> daily close, UTC).
- The 7d, 30d, 90d and 1y changes run up to that same close. Say "in the 30 days to <as_of>", not "this month".
- The 52-week high and low and the largest fall in the year carry their own dates. Give those dates with them.
- If a field is null, say the site has no figure for it. Do not estimate, round into a new number or take a figure from elsewhere without naming that source.

## 3. Separate the coin's move from the market's

- Before you describe a coin's move, put it next to the market's over the same days: call explain_move with the coin and the number of days. It gives the coin's change, BTC's change, the part of the move that the coin's beta to BTC accounts for (market_part_pct), the rest (own_part_pct) and the sector median, all to the same close. For the weekly windows you can also call compare_coins with the coin and BTC, and get_sector_performance.
- Give the coin's change, BTC's change and the sector median for the same window and the same as_of date, then say which part is the coin's own: for example "fell <x>% in the 30 days to <as_of>, while BTC fell <y>% and the median Layer 1 coin fell <z>%".
- Compare only figures with the same as_of date. Never set a live price against a weekly close's change as if they were one series.
- The tools give no causes. If the reader asks why a coin moved, say what the numbers show (with the market, against it, more or less than its sector) and that you have no data on the reason unless another source gives one, which you then name.

## 4. Never predict

- Do not forecast a price, give a target or say whether to buy, sell or hold.
- Past changes, volatility, highs and lows describe what happened up to the as_of date and say nothing about what comes next. If the reader asks for a prediction, give the dated figures and say that you do not make predictions.

## 5. Cite the page

- Every tool answer has a cite field with url, as_of and text. Link the url next to the figures it supports and give the as_of date.
- A coin's page is https://cryptopriceticker.com/coin/<symbol>/ (symbol in lower case). It shows the same close, the exchange and the date, so the reader can check them.
- An error answer also has a cite: it points at the list of valid symbols or sectors. Use it to correct the input instead of guessing.

## Answer shape

<Coin> (<SYMBOL>) closed at $<close_usd> on <as_of> (<source> daily close, UTC), <change> over the 30 days to that date; over the same days BTC moved <BTC change> and the median <sector> coin <sector median>. Live now: $<coinbase_usd> on Coinbase, $<kraken_usd> on Kraken at <time> UTC. Source: CryptoPriceTicker.com, <cite url>.

Fill each <...> only from a tool answer, leave out a sentence whose figures you do not have, and add no forecast.
`;
const SKILL_MD = `---\nname: ${SKILL_FRONTMATTER.name}\ndescription: ${SKILL_FRONTMATTER.description}\n---\n\n${SKILL_BODY}`;
const SKILL_URI = `skill://${SKILL_FRONTMATTER.name}/SKILL.md`;
// The manifest: every file of the skill with the SHA-256 digest and byte length of exactly the bytes resources/read serves.
let skillEntry = null;
async function getSkillEntry() {
  if (skillEntry) return skillEntry;
  const bytes = new TextEncoder().encode(SKILL_MD);
  const hex = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map(b => b.toString(16).padStart(2, "0")).join("");
  skillEntry = { uri: SKILL_URI, frontmatter: SKILL_FRONTMATTER, resources: [{ uri: SKILL_URI, digest: `sha256:${hex}`, size: bytes.byteLength }] };
  return skillEntry;
}

// ---------- Prompts and a resource template ----------
// Prompts are ready-made requests a person can pick in their AI app (prompts/list, prompts/get); each names the tools to
// call and asks for the cite. Arguments are trimmed and put in as plain text.
const arg = (v, max) => String(v ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
const PROMPTS = [
  {
    name: "market_adjusted_move", title: "Did this coin beat the market?",
    description: "How a coin moved over the last N days against bitcoin and its sector, split into the market's part and its own.",
    arguments: [{ name: "symbol", description: "Ticker, e.g. SOL", required: true }, { name: "days", description: "Window in days (default 30)", required: false }],
    text: a => { const sym = arg(a.symbol, 12).toUpperCase(), n = intIn(parseInt(a.days, 10), 1, 365, 30); return `How did ${sym} move over the last ${n} days compared with bitcoin and its sector? Call explain_move with symbol "${sym}" and days ${n}. Give the coin's change, BTC's change, the part the coin's beta to BTC accounts for and the coin's own part, each with the window's dates, and the sector median. Link the cite url and give its as_of date. Do not give a cause that no source states, and do not forecast.`; }
  },
  {
    name: "fact_check_price_claim", title: "Fact-check a price claim",
    description: "Checks a claim about a coin's past price change against stored daily closes and explains the verdict.",
    arguments: [{ name: "claim", description: "The claim, e.g. SOL is up 300% this year", required: true }],
    text: a => `Fact-check this claim with the CryptoPriceTicker.com tools: "${arg(a.claim, 300)}". Call check_price_claim with it. Give the verdict, the two closes with their dates and exchange from basis, and if the verdict is depends, say how the answer changes with the start date. Link the cite url.`
  },
  {
    name: "sector_snapshot", title: "Sector snapshot",
    description: "A dated snapshot of one crypto sector: median changes, the leaders and laggards, and the most volatile coins.",
    arguments: [{ name: "sector", description: `One of ${SECTORS.join(", ")}`, required: true }],
    check: a => (SECTORS.some(x => x.toLowerCase() === arg(a.sector, 12).toLowerCase()) ? null : `sector must be one of ${SECTORS.join(", ")}`),
    text: a => { const sec = SECTORS.find(x => x.toLowerCase() === arg(a.sector, 12).toLowerCase()) || arg(a.sector, 12); return `Give me a dated snapshot of the ${sec} crypto sector. Call get_sector_performance with sector "${sec}", then rank_coins with sector "${sec}" and metric change_30d (limit 5), and again with metric volatility_30d (limit 3). Give the medians, the leaders and laggards and the most volatile coins with the as_of date, and link each cite url. No forecast.`; }
  }
];
const STATS_TEMPLATE = { uriTemplate: "cpt://coin/{symbol}/stats", name: "coin-stats", title: "Coin stats", description: "The same dated weekly stats as get_coin_stats for one coin, as JSON. symbol is a ticker such as BTC.", mimeType: "application/json" };
const STATS_URI = /^cpt:\/\/coin\/([A-Za-z0-9]{1,15})\/stats$/;

// ---------- JSON-RPC over Streamable HTTP ----------
const json = (body, status = 200, extra = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex", ...CORS, ...extra } });
const rpcError = (id, code, message, data) => ({ jsonrpc: "2.0", id: id ?? null, error: data === undefined ? { code, message } : { code, message, data } });
const HOUR = 3600e3;

// modern: the request's 2026-07-28-style version, or null for a legacy request. Returns a JSON-RPC message, or
// { status, body } when the HTTP status is not 200.
async function handle(msg, env, origin, modern = null) {
  if (!msg || typeof msg !== "object") return rpcError(null, -32600, "Invalid Request");
  const { id, method } = msg;
  const params = msg.params && typeof msg.params === "object" ? msg.params : {};
  // A JSON-RPC response or error posted by the client (no method): accepted, nothing to answer.
  if (msg.jsonrpc === "2.0" && method === undefined && ("result" in msg || "error" in msg)) return null;
  if (msg.jsonrpc !== "2.0" || typeof method !== "string") return rpcError(id, -32600, "Invalid Request");
  if (id === undefined) return null; // notification (e.g. notifications/initialized): nothing to answer
  // Modern results say how to read them (resultType); legacy clients get the shapes they always had.
  const ok = result => ({ jsonrpc: "2.0", id, result: modern ? { resultType: "complete", ...result } : result });
  if (method === "initialize" && !modern) {
    const asked = params.protocolVersion;
    // initialize only exists in the legacy versions, so a client that asks for 2026-07-28 here gets the newest legacy one.
    const legacy = VERSIONS.filter(v => !MODERN.includes(v));
    return ok({ protocolVersion: legacy.includes(asked) ? asked : legacy[0], capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: {} }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS });
  }
  if (method === "server/discover")
    return ok({ ...(modern ? {} : { resultType: "complete" }), supportedVersions: VERSIONS, capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: {}, extensions: { [SKILLS_EXT]: {} } }, _meta: { "io.modelcontextprotocol/serverInfo": SERVER_INFO }, instructions: INSTRUCTIONS, ttlMs: HOUR, cacheScope: "public" });
  if (method === "ping") return ok({});
  if (method === "tools/list") return ok({ tools: TOOLS.map(({ run, ...t }) => t), ...(modern ? { ttlMs: HOUR, cacheScope: "public" } : {}) });
  // Skills extension and the resources that carry its files (legacy requests get the same answers without caching hints).
  const cached = modern ? { ttlMs: HOUR, cacheScope: "public" } : {};
  if (method === "skills/list") return ok({ skills: [await getSkillEntry()], ...cached });
  if (method === "skills/get") {
    if (params.uri !== SKILL_URI) return rpcError(id, -32602, `Unknown skill: ${params.uri}; call skills/list.`, { uri: params.uri ?? null });
    return ok({ skill: await getSkillEntry(), ...cached });
  }
  if (method === "resources/list") {
    const e = await getSkillEntry();
    return ok({ resources: [{ uri: SKILL_URI, name: SKILL_FRONTMATTER.name, title: "Answer like an auditor", description: SKILL_FRONTMATTER.description, mimeType: "text/markdown", size: e.resources[0].size }], ...cached });
  }
  if (method === "resources/templates/list") return ok({ resourceTemplates: [STATS_TEMPLATE], ...cached });
  if (method === "resources/read") {
    const m = STATS_URI.exec(typeof params.uri === "string" ? params.uri : "");
    if (m) {
      let c, d;
      try { d = await loadData(env, origin); c = d.bySym.get(m[1].toUpperCase()); } catch { return rpcError(id, -32603, "The site's data could not be read just now; try again."); }
      if (!c) return rpcError(id, -32602, "Resource not found: unknown symbol; call list_coins.", { uri: params.uri });
      return ok({ contents: [{ uri: params.uri, mimeType: "application/json", text: JSON.stringify(statsView(d, c)) }] });
    }
    if (params.uri !== SKILL_URI) return rpcError(id, -32602, "Resource not found", { uri: params.uri ?? null });
    return ok({ contents: [{ uri: SKILL_URI, mimeType: "text/markdown", text: SKILL_MD }], ...cached });
  }
  if (method === "prompts/list") return ok({ prompts: PROMPTS.map(({ text, check, ...p }) => p), ...cached });
  if (method === "prompts/get") {
    const p = PROMPTS.find(x => x.name === params.name);
    if (!p) return rpcError(id, -32602, `Unknown prompt: ${params.name}; call prompts/list.`);
    const a = params.arguments && typeof params.arguments === "object" ? params.arguments : {};
    const missing = p.arguments.filter(x => x.required && !arg(a[x.name], 300)).map(x => x.name);
    if (missing.length) return rpcError(id, -32602, `Missing argument: ${missing.join(", ")}`);
    const bad = p.check && p.check(a);
    if (bad) return rpcError(id, -32602, bad);
    return ok({ description: p.description, messages: [{ role: "user", content: { type: "text", text: p.text(a) } }] });
  }
  if (method === "tools/call") {
    const tool = TOOLS.find(t => t.name === params.name);
    if (!tool) return rpcError(id, -32602, `Unknown tool: ${params.name}`);
    let data;
    try { data = await tool.run(await loadData(env, origin), params.arguments && typeof params.arguments === "object" ? params.arguments : {}, { closes: () => loadCloses(env, origin) }); }
    catch (e) { data = { error: "The site's data could not be read just now; try again." }; }
    return ok({ content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data, isError: Boolean(data && data.error) });
  }
  const notFound = rpcError(id, -32601, `Method not found: ${method}`);
  return modern ? { status: 404, body: notFound } : notFound;
}

// Mcp-Name may carry a Base64 sentinel (=?base64?...?=) for values that are not plain ASCII.
const headerValue = v => {
  const m = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(v || "");
  if (!m) return v;
  try { return new TextDecoder().decode(Uint8Array.from(atob(m[1]), ch => ch.charCodeAt(0))); } catch { return undefined; }
};
// The checks a modern (2026-07-28) request must pass before its body is trusted; returns an error response or null.
function checkModern(request, body) {
  const id = body.id;
  const said = body.params?._meta?.[PV], header = request.headers.get("mcp-protocol-version");
  const mismatch = message => json(rpcError(id, -32020, `Header mismatch: ${message}`), 400);
  if (!header) return mismatch("the MCP-Protocol-Version header is missing");
  if (header !== said) return mismatch(`MCP-Protocol-Version header '${header}' does not match the body's ${PV} '${said ?? "(none)"}'`);
  if (!MODERN.includes(said)) return json(rpcError(id, -32022, "Unsupported protocol version", { supported: VERSIONS, requested: String(said) }), 400);
  // Requests must carry Mcp-Method. The 2026-07-28 transport defines no header rules for notifications, so a
  // notification may leave it out, but one that sends it must match the body. tools/call, resources/read and
  // prompts/get requests also carry Mcp-Name.
  const m = request.headers.get("mcp-method");
  if (m === null) return id === undefined ? null : mismatch("the Mcp-Method header is missing");
  if (m !== body.method) return mismatch(`Mcp-Method header '${m}' does not match body value '${body.method}'`);
  if (id === undefined) return null; // a notification: nothing more to check
  // Mcp-Name mirrors params.name (tools/call, prompts/get) or params.uri (resources/read).
  const field = { "tools/call": "name", "prompts/get": "name", "resources/read": "uri" }[body.method];
  if (field) {
    const n = request.headers.get("mcp-name");
    if (n === null) return mismatch("the Mcp-Name header is missing");
    if (headerValue(n) !== body.params?.[field]) return mismatch(`Mcp-Name header does not match params.${field} in the body`);
  }
  return null;
}

// ---------- Usage counts (optional MCP_USAGE binding, Workers Analytics Engine dataset cpt_mcp_usage) ----------
// One data point per answered request, so the owner and sponsors can see which tools are used: the method, the tool
// or prompt name for tools/call and prompts/get (the resource kind for resources/read), the protocol version and
// whether the answer was an error. Never an IP address, user agent, argument, coin symbol or answer. Names the server
// doesn't serve are written as "unknown", so a client can't put its own text in the dataset. Cloudflare keeps data
// points for three months. Without the binding (local tests, previews) nothing is written.
const COUNTED_METHODS = ["initialize", "server/discover", "ping", "tools/list", "tools/call", "prompts/list", "prompts/get", "resources/list", "resources/templates/list", "resources/read", "skills/list", "skills/get"];
function usageName(body) {
  const m = body?.method, p = body?.params || {};
  if (m === "tools/call") return TOOLS.some(t => t.name === p.name) ? p.name : "unknown";
  if (m === "prompts/get") return PROMPTS.some(x => x.name === p.name) ? p.name : "unknown";
  if (m === "resources/read") return p.uri === SKILL_URI ? "skill" : STATS_URI.test(typeof p.uri === "string" ? p.uri : "") ? "coin-stats" : "unknown";
  return "";
}
function countUse(env, body, era, isError) {
  const ds = env && env.MCP_USAGE;
  if (!ds || typeof ds.writeDataPoint !== "function") return;
  const method = COUNTED_METHODS.includes(body?.method) ? body.method : "other";
  try { ds.writeDataPoint({ indexes: [method], blobs: [method, usageName(body), era], doubles: [1, isError ? 1 : 0] }); } catch { /* counting never breaks an answer */ }
}

// ---------- Rate limit (best effort, per isolate) ----------
// Each visitor (CF-Connecting-IP) gets 60 requests a minute, and 20 of them may be get_live_price or
// get_futures_positioning, the tools that reach an outside service (their answers are edge-cached for 20 s and 6 h). Counters live in this isolate's
// memory for one minute and are never written anywhere; a busy edge location runs several isolates, so this
// caps runaway clients, not a determined one. A Cloudflare WAF rate-limiting rule is the hard limit.
const LIMITS = { all: 60, live: 20 }, WINDOW = 60e3, MAX_BODY = 16_384;
const hits = new Map();
let swept = 0;
// IPv6 visitors are counted by their /64, which one client controls whole.
const visitor = ip => {
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.split("::"), a = head ? head.split(":") : [], b = tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b] : a;
  return full.slice(0, 4).map(x => parseInt(x, 16) || 0).join(":") + "::/64";
};
function overLimit(ip, kind, now = Date.now()) {
  // Sweep expired counters at most once a second; past 20,000 counters start over (a flood of addresses).
  if (hits.size > 5000 && now - swept > 1000) { swept = now; for (const [k, v] of hits) if (now - v.at > WINDOW) hits.delete(k); }
  if (hits.size > 20_000) hits.clear();
  const key = kind + "|" + visitor(ip);
  let h = hits.get(key);
  if (!h || now - h.at > WINDOW) { h = { at: now, n: 0 }; hits.set(key, h); }
  h.n++;
  return h.n > LIMITS[kind] ? Math.ceil((h.at + WINDOW - now) / 1000) : 0;
}
const tooMany = (id, wait) => json(rpcError(id ?? null, -32000, `Too many requests: try again in ${wait} s.`), 429, { "retry-after": String(wait) });

// The page behind GET /mcp in a browser. It stands alone (no script, own styles), stays out of search, and says only what
// the server above does. CSP: `_headers` doesn't apply to Functions.
const HELP = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<meta name="color-scheme" content="light dark" />
<title>Connect your AI app | CryptoPriceTicker</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<style>
:root { --bg: #f5f7fa; --card: #fff; --ink: #0f172a; --soft: #475569; --line: #818c9e; --go: #0b5f59; }
@media (prefers-color-scheme: dark) { :root { --bg: #0b0f17; --card: #121826; --ink: #e8edf6; --soft: #aab6ca; --line: #606d84; --go: #7fb0ff; } }
body { margin: 0; padding: 24px 16px 48px; background: var(--bg); color: var(--ink); font: 1rem/1.55 system-ui, sans-serif; }
main { max-width: 640px; margin: 0 auto; }
h1 { margin: 20px 0 8px; font-size: 1.75rem; line-height: 1.2; text-wrap: balance; }
p { margin: 0 0 12px; }
.soft { color: var(--soft); }
ol { margin: 20px 0; padding: 0 20px 0 40px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
li { margin: 16px 0; padding-left: 4px; }
code { display: block; margin-top: 6px; padding: 12px; border: 1px solid var(--line); border-radius: 8px; font: 1rem ui-monospace, monospace; overflow-wrap: anywhere; user-select: all; }
a { color: var(--go); }
.brand { display: flex; align-items: center; gap: 10px; font-weight: 700; color: var(--ink); text-decoration: none; }
.go { display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 10px; background: #0f766e; color: #fff; font-weight: 600; text-decoration: none; }
a:focus-visible { outline: 3px solid var(--go); outline-offset: 2px; }
</style>
</head>
<body>
<main>
<a class="brand" href="/"><img src="/brand/mark.svg" width="34" height="34" alt="" />CryptoPriceTicker</a>
<h1>Connect your AI app to live crypto prices</h1>
<p class="soft">This address is for AI apps, not for a browser. It's free, with no account and no key.</p>
<ol>
<li>In your AI app, open the settings for connectors. Some apps call them MCP servers.</li>
<li>Add a custom connector and paste this address: <code>https://cryptopriceticker.com<wbr />/mcp</code></li>
<li>Ask something like “What is Bitcoin's price right now?” or “Compare Bitcoin and Ethereum over a year.”</li>
</ol>
<p class="soft">Your app needs support for remote MCP connectors. Answers use this site's daily figures, live Coinbase and Kraken prices or US government futures reports, and each names its source.</p>
<p><a class="go" href="/">See live prices</a></p>
</main>
</body>
</html>
`;
const HELP_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600", vary: "accept", "x-robots-tag": "noindex", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "strict-transport-security": "max-age=31536000",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };

export async function onRequest({ request, env }) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  // A person who opened the address in a browser gets the steps. MCP clients ask for JSON or an event stream, not HTML.
  if (request.method === "GET" && /text\/html/.test(request.headers.get("accept") || "")) return new Response(HELP, { headers: HELP_HEADERS });
  if (request.method !== "POST") return json(rpcError(null, -32000, "This MCP endpoint takes JSON-RPC over POST (Streamable HTTP, no sessions). Add https://cryptopriceticker.com/mcp to your AI app as a remote MCP connector."), 405, { allow: "POST, OPTIONS" });
  const origin = new URL(request.url).origin;
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  let wait = overLimit(ip, "all");
  if (wait) return tooMany(null, wait);
  if (+(request.headers.get("content-length") || 0) > MAX_BODY) return json(rpcError(null, -32600, "Request too large"), 413);
  let body;
  try {
    // Read at most MAX_BODY bytes, also when no Content-Length was sent (chunked).
    const reader = request.body?.getReader(), parts = [];
    let size = 0;
    for (let r; reader && !(r = await reader.read()).done;) {
      size += r.value.byteLength;
      if (size > MAX_BODY) { reader.cancel().catch(() => {}); return json(rpcError(null, -32600, "Request too large"), 413); }
      parts.push(r.value);
    }
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const p of parts) { bytes.set(p, at); at += p.byteLength; }
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch (e) { return json(rpcError(null, -32700, "Parse error"), 400); }
  if (Array.isArray(body)) return json(rpcError(null, -32600, "Batches are not supported"), 400);
  // Modern when the body's _meta names 2026-07-28, or a version this server has never heard of (a newer client, which
  // gets -32022 with the list to choose from). Anything else is a legacy request, including a client that sends only
  // the header: until 0.2.0, initialize could negotiate 2026-07-28, and those clients send no _meta.
  const said = body?.params?._meta?.[PV];
  const modern = said !== undefined && (MODERN.includes(said) || !VERSIONS.includes(said));
  if (modern) { const bad = checkModern(request, body); if (bad) return bad; }
  if (body?.method === "tools/call" && ["get_live_price", "get_futures_positioning"].includes(body.params?.name) && (wait = overLimit(ip, "live"))) return tooMany(body.id, wait);
  const out = await handle(body, env, origin, modern ? said : null);
  if (out === null) return new Response(null, { status: 202, headers: CORS });
  countUse(env, body, modern ? String(said) : "legacy", Boolean(out.status || out.error || out.result?.isError));
  if (out.status) return json(out.body, out.status, { "mcp-protocol-version": said });
  if (modern) return json(out, 200, { "mcp-protocol-version": said });
  return json(out, 200, body?.method === "initialize" ? { "mcp-protocol-version": out.result?.protocolVersion || VERSIONS[1] } : {});
}
