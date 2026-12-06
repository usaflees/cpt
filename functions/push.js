// Sign-ups for price alerts that reach a device when the site is closed (Web Push). Used by assets/push.js; the
// cron Worker in scripts/alerts-worker sends the alerts.
//
//   GET  /push  → 200 {"key": VAPID public key} once the alerts engine is set up; 204 until then (the site then
//                 doesn't offer it)
//   POST /push  {"sub": PushSubscription JSON, "alerts": [{"sym","target"}]} → replaces this browser's alerts;
//                 an empty list deletes the browser's sign-up. Same-site requests only.
//   POST /push  {"sub": PushSubscription JSON, "test": 1} → the alert history's self-test (assets/receipts.js):
//                 one test alert, sent by the Worker on its next minute check. One waiting test per browser.
//
// Stores only what sending needs (push address, its two keys, coin, USD price, direction) in D1 (bound as ALERTS).
// No IP, cookie or account; nothing is logged. Runs only for /push (listed in /_routes.json).
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];
// Caps keep the Worker's minute-by-minute read (every alert) inside the plan: 5,000 × 20 rows × 43,200 runs a month.
const MAX_ALERTS = 20, MAX_SUBS = 5000, MAX_BODY = 4096;
const TEST = "_TEST"; // same as scripts/alerts-worker TEST; validate() refuses it as a coin
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", ...extra } });
const b64uLen = (s, n) => typeof s === "string" && /^[A-Za-z0-9_-]+={0,2}$/.test(s) && Math.floor((s.replace(/=+$/, "").length * 3) / 4) === n;

export function validate(body) {
  const sub = body && body.sub, alerts = body && body.alerts;
  if (!sub || typeof sub.endpoint !== "string" || sub.endpoint.length > 1024 || !Array.isArray(alerts) || alerts.length > MAX_ALERTS) return null;
  let url;
  try { url = new URL(sub.endpoint); } catch (e) { return null; }
  if (url.protocol !== "https:" || url.port || url.username || !PUSH_HOSTS.some(h => h.test(url.hostname))) return null;
  const keys = sub.keys || {};
  if (!b64uLen(keys.p256dh, 65) || !b64uLen(keys.auth, 16)) return null;
  const seen = new Set(), list = [];
  for (const a of alerts) {
    if (!a || typeof a.sym !== "string" || !/^[A-Z0-9]{1,12}$/.test(a.sym) || seen.has(a.sym)) return null;
    const target = Number(a.target);
    if (!(target > 0 && target < 1e12)) return null;
    seen.add(a.sym);
    list.push({ sym: a.sym, target });
  }
  return { endpoint: sub.endpoint, p256dh: keys.p256dh, auth: keys.auth, alerts: list };
}

async function subId(endpoint) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function onRequest({ request, env }) {
  const db = env.ALERTS;
  if (!db || !env.VAPID_PUBLIC) return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  if (request.method === "GET") return json({ key: env.VAPID_PUBLIC }, 200, { "cache-control": "public, max-age=600" });
  if (request.method !== "POST") return json({ error: "method" }, 405, { allow: "GET, POST" });
  // Only this site's pages may sign up (stops other sites from using the store).
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return json({ error: "origin" }, 403);
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: "size" }, 413);
  let body;
  try { body = JSON.parse(text); } catch (e) { return json({ error: "json" }, 400); }
  const test = body && body.test === 1;
  const v = validate(test ? { sub: body.sub, alerts: [] } : body);
  if (!v) return json({ error: "invalid" }, 400);
  const id = await subId(v.endpoint), now = Date.now();
  if (!v.alerts.length && !test) {
    // A waiting self-test stays (the page's own sync can run while it waits); the Worker sends it and then, as the
    // browser has no alerts left, the hourly clean-up deletes the sign-up.
    await db.batch([db.prepare("DELETE FROM alerts WHERE sub_id = ? AND sym != ?").bind(id, TEST), db.prepare("DELETE FROM subs WHERE id = ? AND NOT EXISTS (SELECT 1 FROM alerts WHERE sub_id = subs.id)").bind(id)]);
    return json({ ok: true, alerts: 0 });
  }
  const known = await db.prepare("SELECT 1 FROM subs WHERE id = ?").bind(id).first();
  if (!known) {
    const n = await db.prepare("SELECT COUNT(*) AS n FROM subs").first();
    if (n && n.n >= MAX_SUBS) return json({ error: "full" }, 503, { "retry-after": "86400" });
  }
  const upsert = db.prepare("INSERT INTO subs (id, endpoint, p256dh, auth, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, created = excluded.created").bind(id, v.endpoint, v.p256dh, v.auth, now);
  if (test) {
    await db.batch([upsert, db.prepare("INSERT INTO alerts (sub_id, sym, target, dir, created) VALUES (?, ?, 1, 'up', ?) ON CONFLICT (sub_id, sym) DO UPDATE SET created = excluded.created").bind(id, TEST, now)]);
    return json({ ok: true, test: true });
  }
  const stmts = [
    upsert,
    db.prepare(`DELETE FROM alerts WHERE sub_id = ? AND sym NOT IN (${v.alerts.map(() => "?").join(", ")}, ?)`).bind(id, ...v.alerts.map(a => a.sym), TEST)
  ];
  // The Worker sets a new or changed alert's direction from its own next price ('new' until then); an unchanged
  // alert keeps its direction.
  for (const a of v.alerts) stmts.push(db.prepare(
    "INSERT INTO alerts (sub_id, sym, target, dir, created) VALUES (?, ?, ?, 'new', ?) ON CONFLICT (sub_id, sym) DO UPDATE SET dir = CASE WHEN alerts.target = excluded.target THEN alerts.dir ELSE 'new' END, created = CASE WHEN alerts.target = excluded.target THEN alerts.created ELSE excluded.created END, target = excluded.target"
  ).bind(id, a.sym, a.target, now));
  await db.batch(stmts);
  return json({ ok: true, alerts: v.alerts.length });
}
