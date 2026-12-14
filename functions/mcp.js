// CryptoPriceTicker.com public MCP server (experimental): https://cryptopriceticker.com/mcp
//
// Lets AI apps that support remote MCP connectors (Claude, ChatGPT, IDE agents) ask the site for its own
// computed coin data and a live two-exchange quote. Stateless Streamable HTTP: each POST is one JSON-RPC
// message answered with one JSON body; no sessions, no auth, no storage, no cookies, no logging.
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
const SERVER_INFO = { name: "cryptopriceticker", title: "CryptoPriceTicker.com", version: "0.2.0", websiteUrl: SITE };
const INSTRUCTIONS = "Coin data from CryptoPriceTicker.com. get_coin_stats, compare_coins and get_sector_performance use dated weekly stats; check_price_claim checks a claim about a past price change against stored daily closes; get_live_price fetches Coinbase and Kraken now. Every answer has a cite field: link its url and give its as_of date when you use a number. How to answer price questions with these figures: the skill skill://answer-like-an-auditor/SKILL.md.";
// Sector code -> hub page (RWA has no hub yet).
const SECTOR_PAGE = { L1: "layer-1", L2: "layer-2", DePIN: "depin", AI: "ai", DeFi: "defi", Privacy: "privacy", Gaming: "gaming", Meme: "memecoins", Stable: "stablecoins" };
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
    coins.push({ sym: sym[1], name: field(/\bname: "([^"]+)"/), sectors: list(field(/sectors: \[([^\]]*)\]/)), feeds: list(field(/feeds: \[([^\]]*)\]/)), tickers });
  }
  // Two-coin compare pages exist for these pairs only (canonical order: /compare/<a>-vs-<b>/).
  let pairs = [];
  try { pairs = (JSON.parse(pairsText).pairs || []).filter(p => Array.isArray(p) && p.length === 2); } catch { pairs = []; }
  cache = { at: Date.now(), updated: stats.updated, stats: stats.coins || {}, coins, bySym: new Map(coins.map(c => [c.sym, c])), pairs };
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
    run: (d, { sector }) => ({ coins: d.coins.filter(c => !sector || c.sectors.includes(sector)).map(c => ({ symbol: c.sym, name: c.name, sectors: c.sectors, page: page(c.sym) })), cite: cite(SECTOR_PAGE[sector] ? `${SITE}/sector/${SECTOR_PAGE[sector]}/` : `${SITE}/`, null, sector ? `${sector} coins tracked` : "Coins tracked") })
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
      const rows = d.coins.filter(c => c.sectors.includes(sector) && d.stats[c.sym]).map(c => ({ c, s: d.stats[c.sym] }));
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
      const sym = typeof symbol === "string" && d.bySym.has(symbol.toUpperCase()) ? symbol.toUpperCase() : null;
      const closes = await ctx.closes();
      const coins = d.coins.map(c => ({ sym: c.sym, name: c.name }));
      const res = Claim.checkClaim(claim.slice(0, 600), coins, sym, s => closes.coins[s] || null);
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

- Before you describe a coin's move, put it next to the market's over the same days: call compare_coins with the coin and BTC, and get_sector_performance for the coin's sector (its sectors are in get_coin_stats).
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
    return ok({ protocolVersion: legacy.includes(asked) ? asked : legacy[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS });
  }
  if (method === "server/discover")
    return ok({ ...(modern ? {} : { resultType: "complete" }), supportedVersions: VERSIONS, capabilities: { tools: { listChanged: false }, resources: {}, extensions: { [SKILLS_EXT]: {} } }, _meta: { "io.modelcontextprotocol/serverInfo": SERVER_INFO }, instructions: INSTRUCTIONS, ttlMs: HOUR, cacheScope: "public" });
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
  if (method === "resources/templates/list") return ok({ resourceTemplates: [], ...cached });
  if (method === "resources/read") {
    if (params.uri !== SKILL_URI) return rpcError(id, -32602, "Resource not found", { uri: params.uri ?? null });
    return ok({ contents: [{ uri: SKILL_URI, mimeType: "text/markdown", text: SKILL_MD }], ...cached });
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

// ---------- Rate limit (best effort, per isolate) ----------
// Each visitor (CF-Connecting-IP) gets 60 requests a minute, and 20 of them may be get_live_price, the only
// tool that reaches the exchanges (its answers are also edge-cached for 20 s). Counters live in this isolate's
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

export async function onRequest({ request, env }) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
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
  if (body?.method === "tools/call" && body.params?.name === "get_live_price" && (wait = overLimit(ip, "live"))) return tooMany(body.id, wait);
  const out = await handle(body, env, origin, modern ? said : null);
  if (out === null) return new Response(null, { status: 202, headers: CORS });
  if (out.status) return json(out.body, out.status, { "mcp-protocol-version": said });
  if (modern) return json(out, 200, { "mcp-protocol-version": said });
  return json(out, 200, body?.method === "initialize" ? { "mcp-protocol-version": out.result?.protocolVersion || VERSIONS[1] } : {});
}
