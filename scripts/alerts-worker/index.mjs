// Alerts engine: a Cloudflare cron Worker that checks visitors' price alerts every minute and sends each one that
// crossed its price to the visitor's device as a Web Push notification, so alerts work with the site closed.
//
// Sign-ups come from the site (assets/push.js → functions/push.js) into the D1 database bound as ALERTS here and on
// the Pages project. A row is only what sending needs: the browser's push address and keys, and coin, price and
// direction. No IP, cookie, email or account. A fired alert is deleted; a push address the browser gave up on
// (404/410) is deleted with its alerts; alerts older than 180 days and empty sign-ups are cleared every hour.
//
// Prices: one Binance call for every pair, then Kraken (one call) and Coinbase for coins Binance doesn't list,
// the same exchanges the site reads in the browser. Nothing is stored or shown; prices only decide which alerts fire.
// Setup and deploy: scripts/alerts-worker/wrangler.toml. Tests: tests/push.cjs.
import { sendPush } from "./webpush.mjs";

const SITE = "https://cryptopriceticker.com";
const UA = { "user-agent": "cryptopriceticker.com alerts", accept: "application/json" };
const KRAKEN_REST = { BTC: "XBT", DOGE: "XDG" };
const MAX_SENDS = 300, BUDGET_MS = 40e3; // per run (cron runs are a minute apart); the rest go next minute
const MAX_AGE_MS = 180 * 864e5;
export const TEST = "_TEST"; // the self-test's alert row (functions/push.js); no coin can have this name

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(run(env, { now: event.scheduledTime }).then(r => console.log(JSON.stringify(r))));
  },
  // Reached only through the Pages project's SENDER service binding (this Worker has no route or workers.dev address).
  async fetch(request, env) {
    if (request.method !== "POST" || new URL(request.url).pathname !== "/verify") return new Response(null, { status: 404 });
    return Response.json({ status: await verify(env, await request.json().catch(() => null)) });
  }
};

// A new sign-up's confirmation notification (functions/push.js): proves the push service takes this address.
// Returns the push service's HTTP status (201 sent; 404/410 no such address), or 0 when it couldn't be tried.
export async function verify(env, sub, fetchFn = fetch) {
  if (!sub || typeof sub.endpoint !== "string" || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE_JWK) return 0;
  const vapid = { publicKey: env.VAPID_PUBLIC, privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK), subject: env.VAPID_SUBJECT || SITE };
  const payload = JSON.stringify({ title: "Price alerts are on", body: "Your CryptoPriceTicker alerts will reach this device even with the site closed.", url: "/" });
  try { return (await sendPush(sub, payload, vapid, { topic: "verify", fetchFn })).status; }
  catch (e) { console.log("verify:", e.message); return 0; }
}

// Registry from the live site's coins.js (one object per line), cached per isolate for an hour.
let registry = null;
export async function loadRegistry(fetchFn = fetch, now = Date.now()) {
  if (registry && now - registry.at < 3600e3) return registry.map;
  const r = await fetchFn(`${SITE}/assets/coins.js`, { headers: UA, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`coins.js ${r.status}`);
  const map = new Map();
  for (const line of (await r.text()).split("\n")) {
    const sym = /\bsym: "([A-Z0-9]+)"/.exec(line);
    if (!sym) continue;
    const name = (/\bname: "([^"]+)"/.exec(line) || [])[1] || sym[1];
    const feeds = ((/feeds: \[([^\]]*)\]/.exec(line) || [])[1] || "").match(/CB|BN|KR/g) || [];
    const tickers = {};
    for (const [, ex, t] of ((/tickers: \{([^}]*)\}/.exec(line) || [])[1] || "").matchAll(/(CB|BN|KR): "([A-Z0-9]+)"/g)) tickers[ex] = t;
    map.set(sym[1], { sym: sym[1], name, feeds, tickers });
  }
  registry = { at: now, map };
  return map;
}

const getJson = async (fetchFn, url) => {
  const r = await fetchFn(url, { headers: UA, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r.json();
};

// USD price for each wanted coin (Binance USDT counts as USD, as on the site). Missing coins are skipped this run.
export async function getPrices(coins, fetchFn = fetch) {
  const prices = new Map(), source = new Map();
  const put = (sym, p, src) => { if (p > 0 && !prices.has(sym)) { prices.set(sym, p); source.set(sym, src); } };
  const t = (c, ex) => c.tickers[ex] || c.sym;
  const bn = coins.filter(c => c.feeds.includes("BN"));
  if (bn.length) {
    try {
      const all = new Map((await getJson(fetchFn, "https://data-api.binance.vision/api/v3/ticker/price")).map(x => [x.symbol, parseFloat(x.price)]));
      for (const c of bn) put(c.sym, all.get(t(c, "BN") + "USDT"), "Binance");
    } catch (e) { console.log("binance:", e.message); }
  }
  const kr = coins.filter(c => !prices.has(c.sym) && c.feeds.includes("KR"));
  if (kr.length) {
    const names = kr.map(c => [c, KRAKEN_REST[t(c, "KR")] || t(c, "KR")]);
    // One call for all; an unknown pair fails the whole call, so then ask for each coin on its own (as app.js does).
    // Older pairs answer as XXMRZUSD, newer ones as typed (KASUSD).
    const ask = async list => {
      const j = await getJson(fetchFn, `https://api.kraken.com/0/public/Ticker?pair=${list.map(([, n]) => n + "USD").join(",")}`);
      if ((j.error || []).length) throw new Error(String(j.error));
      const r = j.result || {};
      for (const [c, n] of list) {
        const v = r[n + "USD"] || r["X" + n + "ZUSD"] || r["X" + n + "USD"] || r[n + "ZUSD"];
        if (v) put(c.sym, parseFloat(v.c && v.c[0]), "Kraken");
      }
    };
    try { await ask(names); }
    catch (e) {
      console.log("kraken:", e.message);
      await Promise.all(names.slice(0, 15).map(x => ask([x]).catch(() => {})));
    }
  }
  const cb = coins.filter(c => !prices.has(c.sym) && c.feeds.includes("CB")).slice(0, 20);
  await Promise.all(cb.map(async c => {
    try { put(c.sym, parseFloat((await getJson(fetchFn, `https://api.exchange.coinbase.com/products/${t(c, "CB")}-USD/ticker`)).price), "Coinbase"); }
    catch (e) { console.log("coinbase:", c.sym, e.message); }
  }));
  return { prices, source };
}

const usd = n => "$" + (n >= 1 ? n.toLocaleString("en-US", { maximumFractionDigits: n >= 1000 ? 0 : 2 }) : n.toPrecision(4));

export async function run(env, { now = Date.now(), fetchFn = fetch } = {}) {
  const db = env.ALERTS;
  if (!db || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE_JWK) return { skipped: "no ALERTS binding or VAPID keys" };
  const report = { alerts: 0, fired: 0, sent: 0, gone: 0, retry: 0 };
  if (new Date(now).getUTCMinutes() === 0) {
    await db.batch([
      db.prepare("DELETE FROM alerts WHERE created < ?").bind(now - MAX_AGE_MS),
      db.prepare("DELETE FROM subs WHERE created < ? AND NOT EXISTS (SELECT 1 FROM alerts WHERE sub_id = subs.id)").bind(now - 864e5)
    ]);
  }
  const { results: alerts } = await db.prepare(
    "SELECT a.sub_id, a.sym, a.target, a.dir, s.endpoint, s.p256dh, s.auth FROM alerts a JOIN subs s ON s.id = a.sub_id" // at most 5,000 × 20 rows (functions/push.js caps)
  ).all();
  report.alerts = alerts.length;
  if (!alerts.length) return report;

  const reg = await loadRegistry(fetchFn, now);
  const wanted = [...new Set(alerts.map(a => a.sym))].map(s => reg.get(s)).filter(Boolean);
  const { prices, source } = await getPrices(wanted, fetchFn);
  const checked = Date.now(); // when these prices were read: the page's alert receipt measures from here
  // A new or changed alert gets its direction from this run's price (not the page's, which can be an old snapshot):
  // "up" fires when the price rises to the target, "down" when it falls to it. It can fire from the next run on.
  const fresh = alerts.filter(a => a.dir === "new" && prices.get(a.sym) > 0);
  if (fresh.length) {
    await db.batch(fresh.map(a => db.prepare("UPDATE alerts SET dir = ? WHERE sub_id = ? AND sym = ? AND target = ? AND dir = 'new'")
      .bind(prices.get(a.sym) < a.target ? "up" : "down", a.sub_id, a.sym, a.target)));
    report.armed = fresh.length;
  }
  // A test alert (the alert history's self-test, functions/push.js) is sent on the first run after it is asked for.
  const fired = alerts.filter(a => {
    const p = prices.get(a.sym);
    return a.sym === TEST || p > 0 && (a.dir === "up" ? p >= a.target : a.dir === "down" && p <= a.target);
  });
  report.fired = fired.length;

  const vapid = { publicKey: env.VAPID_PUBLIC, privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK), subject: env.VAPID_SUBJECT || SITE };
  const gone = new Set(), started = Date.now();
  // Each sent alert is deleted straight away, so a slow run or a failure later on can't send it twice.
  const drop = a => db.prepare("DELETE FROM alerts WHERE sub_id = ? AND sym = ? AND target = ?").bind(a.sub_id, a.sym, a.target).run();
  for (const a of fired.slice(0, MAX_SENDS)) {
    if (Date.now() - started > BUDGET_MS) { report.retry += 1; break; }
    if (gone.has(a.sub_id)) continue;
    const c = reg.get(a.sym), p = prices.get(a.sym);
    // Same tag as the alert the open page shows (assets/app.js checkAlert), so a device that gets both shows one
    // notification. `target` lets the site clear the fired alert from this browser's list (assets/push.js).
    // `at` and `feed` are the alert's receipt (sw.js keeps them; the alert history shows the delay).
    const payload = JSON.stringify(a.sym === TEST
      ? { title: "Test alert from CryptoPriceTicker", body: "Price alerts reach this device even when the site is closed.", test: 1, at: checked, url: "/" }
      : {
        title: `${a.sym} crossed ${usd(a.target)}`,
        body: `${c.name} is now ${usd(p)} on ${source.get(a.sym)}`,
        sym: a.sym, target: a.target, at: checked, feed: source.get(a.sym), url: `/coin/${a.sym.toLowerCase()}/#from-alert`
      });
    let res;
    try { res = await sendPush(a, payload, vapid, { topic: a.sym, fetchFn }); }
    catch (e) { console.log("push:", e.message); report.retry++; continue; }
    if (res.ok) { report.sent++; await drop(a); }
    // Gone (404/410), or refused for this site's key (403: the browser signed up with an older VAPID key; the page
    // signs it up again with the current one): the sign-up and its alerts are deleted.
    else if (res.status === 404 || res.status === 410 || res.status === 403) {
      report.gone++; gone.add(a.sub_id);
      await db.batch([db.prepare("DELETE FROM alerts WHERE sub_id = ?").bind(a.sub_id), db.prepare("DELETE FROM subs WHERE id = ?").bind(a.sub_id)]);
    }
    else if (res.status === 400 || res.status === 413) { console.log("push refused:", res.status, new URL(a.endpoint).host); report.refused = (report.refused || 0) + 1; await drop(a); }
    else report.retry++; // 429 or 5xx: the alert stays and is tried next minute
  }
  return report;
}
