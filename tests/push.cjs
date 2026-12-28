// Part of the QA suite (see tests/README.md). Alerts with the site closed (Web Push):
//   1. scripts/alerts-worker/webpush.mjs: a message decrypts as a browser would (RFC 8291) and the VAPID token verifies.
//   2. functions/push.js: 204 until set up, same-site only, refuses unknown push services and bad input, stores and
//      replaces a browser's alerts (new or changed ones wait for the Worker to set their direction; an unchanged one
//      keeps it), an empty list deletes the sign-up.
//   3. scripts/alerts-worker/index.mjs: the first run only sets directions from its own prices; the next sends and
//      deletes only crossed alerts, drops a push address that is gone, and prices Kraken-only coins one by one when
//      Kraken refuses the combined call.
//   4. The site: the alert button is on a phone's first screen, #price-alert opens its box, and the box is closed as a
//      page loads (nothing moves); no offer while /push answers 204; for a saved alert the offer sends
//      this browser's alerts to /push and the line says so; a changed alert is sent again; Turn off sends an empty list.
// D1 is stood in for by node:sqlite with the real schema. Usage: node tests/push.cjs [base-url]
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { webcrypto: { subtle } } = require('node:crypto');
const B = process.argv[2] || 'http://localhost:8788';
const ROOT = path.join(__dirname, '..');
const lib = f => import('file://' + path.join(ROOT, f));
const enc = new TextEncoder();

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(ROOT, 'scripts/alerts-worker/schema.sql'), 'utf8'));
  const stmt = (sql, args = []) => ({
    sql, args, bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => db.prepare(sql).run(...args)
  });
  return {
    raw: db, prepare: sql => stmt(sql),
    batch: async list => { db.exec('BEGIN'); try { const r = list.map(s => db.prepare(s.sql).run(...s.args)); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }
  };
}

// A browser's side of a push subscription, and decryption of what it receives.
async function browserKeys(b64u) {
  const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { kp, pub, auth, p256dh: b64u.encode(pub), authB64: b64u.encode(auth) };
}
async function hkdf(salt, ikm, info, n) {
  const k = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8));
}
async function decrypt(body, ua) {
  const b = new Uint8Array(body), salt = b.slice(0, 16), rs = new DataView(b.buffer, b.byteOffset).getUint32(16), idlen = b[20];
  const asPub = b.slice(21, 21 + idlen), ct = b.slice(21 + idlen);
  if (rs !== 4096 || idlen !== 65) throw new Error('bad header');
  const asKey = await subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.kp.privateKey, 256));
  const ikm = await hkdf(ua.auth, ecdh, new Uint8Array([...enc.encode('WebPush: info\0'), ...ua.pub, ...asPub]), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const k = await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, k, ct));
  let end = plain.length - 1;
  while (end > 0 && plain[end] === 0) end--;
  if (plain[end] !== 2) throw new Error('no last-record delimiter');
  return new TextDecoder().decode(plain.slice(0, end));
}

(async () => {
  const issues = [];
  const { encrypt, vapidHeader, b64u } = await lib('scripts/alerts-worker/webpush.mjs');
  const { onRequest, validate } = await lib('functions/push.js');
  const worker = await lib('scripts/alerts-worker/index.mjs');

  // ---------- 1. Encryption and VAPID ----------
  const ua = await browserKeys(b64u);
  const msg = '{"title":"BTC crossed $60,000"}';
  try { if ((await decrypt(await encrypt(msg, ua.p256dh, ua.authB64), ua)) !== msg) issues.push('webpush: decrypted text differs'); }
  catch (e) { issues.push('webpush: decrypt failed: ' + e.message); }
  const vk = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const vapid = { publicKey: b64u.encode(await subtle.exportKey('raw', vk.publicKey)), privateJwk: await subtle.exportKey('jwk', vk.privateKey), subject: 'https://cryptopriceticker.com' };
  const hdr = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', vapid, Date.parse('2026-12-01T00:00:00Z'));
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(hdr) || [];
  const [h64, c64, s64] = (jwt || '').split('.');
  if (k !== vapid.publicKey) issues.push('vapid: k is not the public key');
  if (!jwt || !(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, vk.publicKey, b64u.decode(s64), enc.encode(h64 + '.' + c64)))) issues.push('vapid: signature does not verify');
  else {
    const claims = JSON.parse(new TextDecoder().decode(b64u.decode(c64)));
    if (claims.aud !== 'https://fcm.googleapis.com' || claims.sub !== vapid.subject || claims.exp !== Date.parse('2026-12-01T12:00:00Z') / 1000) issues.push('vapid: claims ' + JSON.stringify(claims));
  }

  // ---------- 2. functions/push.js ----------
  const db = d1();
  const env = { ALERTS: db, VAPID_PUBLIC: vapid.publicKey };
  const ep = 'https://fcm.googleapis.com/fcm/send/test-1';
  const sub = { endpoint: ep, keys: { p256dh: ua.p256dh, auth: ua.authB64 } };
  const call = (method, body, origin = 'https://cryptopriceticker.com', e = env) => onRequest({ env: e, request: new Request('https://cryptopriceticker.com/push', { method, headers: origin ? { origin, 'content-type': 'application/json' } : {}, body: body === undefined ? undefined : JSON.stringify(body) }) });
  if ((await call('GET', undefined, null, {})).status !== 204) issues.push('function: no binding should be 204');
  const g = await call('GET', undefined, null);
  if (g.status !== 200 || (await g.json()).key !== vapid.publicKey) issues.push('function: GET should give the key');
  const alerts1 = [{ sym: 'BTC', target: 60000 }, { sym: 'ETH', target: 2000 }];
  if ((await call('POST', { sub, alerts: alerts1 }, 'https://evil.example')).status !== 403) issues.push('function: other origin should be 403');
  if ((await call('POST', { sub, alerts: alerts1 }, null)).status !== 403) issues.push('function: no origin should be 403');
  if ((await call('PUT', { sub, alerts: alerts1 })).status !== 405) issues.push('function: PUT should be 405');
  for (const [why, bad] of [
    ['unknown push host', { ...sub, endpoint: 'https://attacker.example/x' }],
    ['http push address', { ...sub, endpoint: 'http://fcm.googleapis.com/x' }],
    ['host suffix trick', { ...sub, endpoint: 'https://fcm.googleapis.com.evil.example/x' }],
    ['short key', { ...sub, keys: { p256dh: 'AAAA', auth: ua.authB64 } }]
  ]) if (validate({ sub: bad, alerts: alerts1 })) issues.push('validate: accepted ' + why);
  if (validate({ sub, alerts: [{ sym: 'BTC', target: -1 }] })) issues.push('validate: accepted a negative price');
  if (validate({ sub, alerts: [{ sym: 'btc;', target: 1 }] })) issues.push('validate: accepted a bad symbol');
  if (validate({ sub, alerts: Array.from({ length: 21 }, (_, i) => ({ sym: 'C' + i, target: 1 })) })) issues.push('validate: accepted 21 alerts');
  if (!validate({ sub: { ...sub, endpoint: 'https://wns2-par02p.notify.windows.com/w/?token=x' }, alerts: alerts1 })) issues.push('validate: refused a Windows push address');
  let r = await call('POST', { sub, alerts: alerts1 });
  if (r.status !== 200) issues.push('function: valid POST answered ' + r.status);
  const rows = () => db.raw.prepare('SELECT sym, target, dir FROM alerts ORDER BY sym').all().map(x => `${x.sym}:${x.target}:${x.dir}`).join(' ');
  if (rows() !== 'BTC:60000:new ETH:2000:new') issues.push('function: stored ' + rows());
  // The Worker set BTC's direction; the same BTC price keeps it, a changed ETH price waits again, SOL is added.
  db.raw.exec("UPDATE alerts SET dir = 'up'");
  await call('POST', { sub, alerts: [{ sym: 'BTC', target: 60000, dir: 'down' }, { sym: 'ETH', target: 2500 }, { sym: 'SOL', target: 100 }] });
  if (rows() !== 'BTC:60000:up ETH:2500:new SOL:100:new') issues.push('function: after resync ' + rows());
  const nSubs = () => db.raw.prepare('SELECT COUNT(*) AS n FROM subs').get().n;
  if (nSubs() !== 1) issues.push('function: one browser should be one sign-up');
  await call('POST', { sub, alerts: [] });
  if (nSubs() !== 0 || rows() !== '') issues.push('function: empty list should delete everything');
  // The self-test: one waiting test alert per browser, signed up if it wasn't; the test name can't be set as a coin.
  r = await call('POST', { sub, test: 1 });
  await call('POST', { sub, test: 1 });
  if (r.status !== 200 || rows() !== '_TEST:1:up' || nSubs() !== 1) issues.push('function: test request stored ' + r.status + ' ' + rows());
  if ((await call('POST', { sub: { ...sub, endpoint: 'https://attacker.example/x' }, test: 1 })).status !== 400) issues.push('function: test request with a bad push address should be 400');
  if (validate({ sub, alerts: [{ sym: '_TEST', target: 1 }] })) issues.push('validate: accepted the test name as a coin');
  // The page's own sync can run while a test waits (it loads assets/push.js): the waiting test stays.
  await call('POST', { sub, alerts: [{ sym: 'BTC', target: 1 }] });
  if (rows() !== 'BTC:1:new _TEST:1:up') issues.push('function: a sync removed the waiting test: ' + rows());
  await call('POST', { sub, alerts: [] });
  if (nSubs() !== 1 || rows() !== '_TEST:1:up') issues.push('function: an empty list should keep only the waiting test: ' + rows());
  db.raw.exec('DELETE FROM alerts; DELETE FROM subs');

  // The page's direction is kept for a new alert; anything but up or down is refused.
  await call('POST', { sub, alerts: [{ sym: 'BTC', target: 50000, dir: 'down' }, { sym: 'ETH', target: 9000, dir: 'up' }] });
  if (rows() !== 'BTC:50000:down ETH:9000:up') issues.push('function: page direction not stored: ' + rows());
  if (validate({ sub, alerts: [{ sym: 'BTC', target: 1, dir: 'sideways' }] })) issues.push('validate: accepted a bad direction');
  await call('POST', { sub, alerts: [] });
  // A first sign-up is confirmed with a notification through the Worker (SENDER binding): an address the push service
  // refuses isn't stored, a push service that can't be reached means try later, and a known browser isn't asked again.
  const verifyCalls = [];
  const senderEnv = st => ({ ...env, SENDER: { fetch: async (u, init) => { verifyCalls.push(JSON.parse(init.body)); return Response.json({ status: st }); } } });
  const subV = { endpoint: 'https://fcm.googleapis.com/fcm/send/verify-1', keys: sub.keys };
  const nV = () => db.raw.prepare("SELECT COUNT(*) AS n FROM subs WHERE endpoint = ?").get(subV.endpoint).n;
  if ((await call('POST', { sub: subV, alerts: alerts1 }, undefined, senderEnv(410))).status !== 400 || nV()) issues.push('function: a refused push address was stored');
  if ((await call('POST', { sub: subV, test: 1 }, undefined, senderEnv(404))).status !== 400 || nV()) issues.push('function: a refused push address was stored by a test request');
  if ((await call('POST', { sub: subV, alerts: alerts1 }, undefined, senderEnv(500))).status !== 503 || nV()) issues.push('function: an unreachable push service should be 503');
  if ((await call('POST', { sub: subV, alerts: alerts1 }, undefined, senderEnv(201))).status !== 200 || nV() !== 1) issues.push('function: a confirmed sign-up was not stored');
  const asked = verifyCalls.length;
  if ((await call('POST', { sub: subV, alerts: [{ sym: 'BTC', target: 1 }] }, undefined, senderEnv(410))).status !== 200 || verifyCalls.length !== asked) issues.push('function: a known browser was asked to confirm again');
  if (verifyCalls[0] && (verifyCalls[0].endpoint !== subV.endpoint || verifyCalls[0].p256dh !== sub.keys.p256dh || verifyCalls[0].auth !== sub.keys.auth)) issues.push('function: confirmation sent ' + JSON.stringify(verifyCalls[0]));
  await call('POST', { sub: subV, alerts: [] });

  // ---------- 3. The cron Worker ----------
  const coinsJs = fs.readFileSync(path.join(ROOT, 'assets/coins.js'), 'utf8');
  await call('POST', { sub, alerts: [{ sym: 'BTC', target: 60000 }, { sym: 'ETH', target: 9000 }, { sym: 'XMR', target: 400 }, { sym: 'KAS', target: 1 }] });
  const gone = { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/gone', keys: sub.keys };
  await call('POST', { sub: gone, alerts: [{ sym: 'BTC', target: 60500 }] });
  const pushed = [], krCalls = [];
  let btc = '59000', xmr = '380';
  const fakeFetch = async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith('/assets/coins.js')) return new Response(coinsJs);
    if (u.includes('binance.vision')) return Response.json([{ symbol: 'BTCUSDT', price: btc }, { symbol: 'ETHUSDT', price: '3000' }]);
    if (u.includes('api.kraken.com')) {
      const pair = new URL(u).searchParams.get('pair'); krCalls.push(pair);
      if (pair.includes(',')) return Response.json({ error: ['EQuery:Unknown asset pair'] });
      return Response.json({ error: [], result: pair === 'XMRUSD' ? { XXMRZUSD: { c: [xmr, '1'] } } : { KASUSD: { c: ['0.05', '1'] } } });
    }
    if (u.startsWith('https://fcm.googleapis.com/')) { pushed.push({ u, init }); return new Response(null, { status: 201 }); }
    if (u.startsWith('https://updates.push.services.mozilla.com/')) return new Response(null, { status: 410 });
    return new Response('not mocked', { status: 500 });
  };
  const wenv = { ALERTS: db, VAPID_PUBLIC: vapid.publicKey, VAPID_PRIVATE_JWK: JSON.stringify(vapid.privateJwk) };
  if (!(await worker.run({}, {})).skipped) issues.push('worker: should skip without a binding');
  const rep1 = await worker.run(wenv, { now: Date.parse('2026-12-02T10:05:00Z'), fetchFn: fakeFetch });
  if (rep1.fired !== 0 || rep1.armed !== 5 || pushed.length) issues.push('worker: first run should only set directions ' + JSON.stringify(rep1));
  if (rows() !== 'BTC:60000:up BTC:60500:up ETH:9000:up KAS:1:up XMR:400:up') issues.push('worker: directions ' + rows());
  if (!krCalls.includes('XMRUSD,KASUSD') || !krCalls.includes('XMRUSD') || !krCalls.includes('KASUSD')) issues.push('worker: Kraken calls ' + krCalls.join(' | '));
  btc = '61000.5'; xmr = '401';
  const rep = await worker.run(wenv, { now: Date.parse('2026-12-02T10:06:00Z'), fetchFn: fakeFetch });
  if (rep.sent !== 2 || rep.gone !== 1 || rep.fired !== 3) issues.push('worker: report ' + JSON.stringify(rep));
  if (rows() !== 'ETH:9000:up KAS:1:up') issues.push('worker: left ' + rows() + ' (want only the uncrossed ETH and KAS alerts)');
  if (nSubs() !== 1) issues.push('worker: the gone push address should be deleted');
  if (pushed[0]) {
    const h = pushed[0].init.headers;
    if (h['content-encoding'] !== 'aes128gcm' || !/^vapid t=/.test(h.authorization) || h.topic !== 'BTC') issues.push('worker: push headers ' + JSON.stringify(h));
    try {
      const m = JSON.parse(await decrypt(pushed[0].init.body, ua));
      if (m.title !== 'BTC crossed $60,000' || !/Bitcoin is now \$61,001 on Binance/.test(m.body) || m.url !== '/coin/btc/#from-alert' || m.target !== 60000) issues.push('worker: message ' + JSON.stringify(m));
      if (m.feed !== 'Binance' || !(m.at > 0) || m.test) issues.push('worker: receipt fields ' + JSON.stringify(m));
    } catch (e) { issues.push('worker: message does not decrypt: ' + e.message); }
  } else issues.push('worker: nothing pushed');
  // A test alert goes out on the next run whatever the prices, and only once.
  await call('POST', { sub, test: 1 });
  pushed.length = 0;
  const rep3 = await worker.run(wenv, { now: Date.parse('2026-12-02T10:07:00Z'), fetchFn: fakeFetch });
  if (rep3.sent !== 1 || rows() !== 'ETH:9000:up KAS:1:up') issues.push('worker: test run ' + JSON.stringify(rep3) + ' left ' + rows());
  try {
    const m = pushed[0] && JSON.parse(await decrypt(pushed[0].init.body, ua));
    if (!m || m.test !== 1 || !(m.at > 0) || m.url !== '/' || !/Test alert/.test(m.title)) issues.push('worker: test message ' + JSON.stringify(m));
  } catch (e) { issues.push('worker: test message does not decrypt: ' + e.message); }
  // The sign-up confirmation (the Worker's /verify, reached through the Pages project's SENDER binding).
  pushed.length = 0;
  const vs = await worker.verify(wenv, { endpoint: ep, p256dh: ua.p256dh, auth: ua.authB64 }, fakeFetch);
  try {
    const m = pushed[0] && JSON.parse(await decrypt(pushed[0].init.body, ua));
    if (vs !== 201 || !m || m.title !== 'Price alerts are on' || m.sym || m.test) issues.push('worker: verify ' + vs + ' ' + JSON.stringify(m));
  } catch (e) { issues.push('worker: verify message does not decrypt: ' + e.message); }
  if (await worker.verify(wenv, { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/gone', p256dh: ua.p256dh, auth: ua.authB64 }, fakeFetch) !== 410) issues.push('worker: verify should pass on a gone address');
  const vr = await worker.default.fetch(new Request('https://cpt-alerts/other', { method: 'POST' }), wenv);
  if (vr.status !== 404) issues.push('worker: fetch should answer only /verify');

  // ---------- 4. The site ----------
  const b = await chromium.launch();
  // Playwright can't stand in for /push on a page a service worker controls, so the worker is blocked here and the
  // page gets a stand-in registration with a stand-in push subscription.
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  await ctx.grantPermissions(['notifications'], { origin: B });
  await ctx.addInitScript(() => {
    localStorage.setItem('cpt_alerts', JSON.stringify({ BTC: 999999 }));
    const fake = { endpoint: 'https://fcm.googleapis.com/fcm/send/page-test', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'BP' + 'A'.repeat(85), auth: 'A'.repeat(22) } }; }, unsubscribe: async () => true };
    let has = false;
    const pushManager = { subscribe: async () => { has = true; return fake; }, getSubscription: async () => (has ? fake : null) };
    if (self.ServiceWorkerContainer) Object.defineProperty(ServiceWorkerContainer.prototype, 'ready', { get: () => Promise.resolve({ pushManager }) });
    // Headless Chromium reports notifications as denied even after grantPermissions, so stand in for the answer.
    if (self.Notification) {
      Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
      Notification.requestPermission = async () => 'granted';
    }
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => issues.push('pageerror: ' + e.message));
  page.on('console', m => { if (/Content Security Policy/i.test(m.text())) issues.push('CSP: ' + m.text().slice(0, 120)); });
  // Not set up (local server or a preview without the binding): /push is 204 and nothing is offered.
  const live = (await fetch(B + '/push')).status;
  await page.goto(B + '/coin/btc/', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  if (live === 204 && await page.locator('.push-line button').count()) issues.push('site: offer shown while /push is 204');
  // Set up: answer /push with a key and record what the page sends.
  const posts = [];
  let keyAsks = 0;
  await page.route('**/push', async route => {
    const req = route.request();
    if (req.method() === 'GET') { keyAsks++; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: vapid.publicKey }) }); }
    posts.push(JSON.parse(req.postData()));
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(1500);
  if (await page.locator('#price-alert[open]').count()) issues.push('site: the alert box opened by itself on page load (it moves the page)');
  const label = () => page.locator('#cpAlertBtn').textContent();
  if (!/BTC alert set: \$999,999/.test(await label())) issues.push('site: the button does not show the saved alert: ' + await label());
  await page.setViewportSize({ width: 320, height: 640 });
  const at = await page.locator('#price-alert > summary').boundingBox();
  if (!at || at.y + at.height > 640 || at.height < 44) issues.push('site: alert button not on a small phone\'s first screen: ' + JSON.stringify(at));
  await page.click('#price-alert > summary');
  await page.click('#cp-clear');
  if (!/Set a BTC price alert/.test(await label())) issues.push('site: button text after Clear: ' + await label());
  await page.goto(B + '/coin/eth/#price-alert', { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('price-alert').open, null, { timeout: 5000 }).catch(() => issues.push('site: #price-alert did not open the box'));
  await page.waitForFunction(() => window.CPT?.renderLog, null, { timeout: 5000 }).catch(() => issues.push('site: the test and history did not load in a box that was open before flash.js ran'));
  await page.goto(B + '/coin/btc/', { waitUntil: 'load' });
  // Another coin's alert leaves this coin's box alone.
  await page.evaluate(() => { CPT.setAlert('BTC', 60000); CPT.setAlert('ETH', 3000); CPT.setAlert('ETH', 0); });
  if (await page.inputValue('#cp-alert') !== '60000' || await page.locator('#cp-clear').getAttribute('hidden') !== null) issues.push("site: another coin's alert emptied this coin's box");
  await page.click('.tool-nav a[href="#price-alert"]');
  await page.waitForFunction(() => document.getElementById('price-alert').open, null, { timeout: 5000 }).catch(() => issues.push('site: the Price alert link did not open the box'));
  await page.evaluate(() => document.querySelector('.toast')?.remove());
  await page.fill('#cp-alert', '777777');
  await page.click('[data-action="save-alert"][data-input="cp-alert"]');
  const offer = page.locator('#cp-push button');
  await offer.waitFor({ timeout: 8000 }).catch(async () => issues.push('site: no offer after saving an alert ' + JSON.stringify(await page.evaluate(() => ({
    line: document.getElementById('cp-push')?.textContent, pushUi: typeof window.CPT?.pushUi, perm: Notification.permission,
    script: !!document.querySelector('script[src*="/assets/push."]'), sw: 'serviceWorker' in navigator, alerts: window.CPT?.state.alerts
  }))) + ' key asks ' + keyAsks));
  if (await offer.count()) {
    await offer.click();
    await page.waitForFunction(() => /Also sent to this device/.test(document.getElementById('cp-push')?.textContent || ''), null, { timeout: 8000 }).catch(() => issues.push('site: line did not change after turning on'));
    const last = posts[posts.length - 1];
    if (!last || last.sub.endpoint !== 'https://fcm.googleapis.com/fcm/send/page-test' || !(last.alerts.length === 1 && last.alerts[0].sym === 'BTC' && last.alerts[0].target === 777777 && (last.alerts[0].dir === undefined || last.alerts[0].dir === 'up'))) issues.push('site: sent ' + JSON.stringify(last));
    if (await page.evaluate(() => localStorage.getItem('cpt_push')) !== '1') issues.push('site: choice not remembered');
    // Changing the alert sends the new list.
    await page.fill('#cp-alert', '888888');
    await page.click('[data-action="save-alert"][data-input="cp-alert"]');
    await page.waitForTimeout(500);
    if (!posts.some(p => p.alerts[0] && p.alerts[0].target === 888888)) issues.push('site: changed alert not sent');
    await page.click('#cp-push button');
    await page.waitForTimeout(500);
    if (!posts.some(p => p.alerts.length === 0) || (await page.evaluate(() => localStorage.getItem('cpt_push'))) !== '0') issues.push('site: Turn off did not send an empty list');
  }

  // The self-test and history sit in the coin page's alert box too.
  if (!await page.locator('#price-alert #alertTest').isVisible() || !await page.evaluate(() => !!window.CPT.renderLog)) issues.push('site: no test button or history in the coin page alert box');

  // ---------- 5. Alert receipts and the self-test (home page, assets/receipts.js) ----------
  const t0 = Date.now() - 60e3;
  await page.evaluate(t => localStorage.setItem('cpt_alertlog', JSON.stringify([
    { t: t + 700, msg: 'BTC crossed $70000', sym: 'BTC', f: 'BN', x: t },
    { t: t + 3100, msg: 'ETH crossed $3000', sym: 'ETH', f: 'Binance', x: t, push: 1 }
  ])), t0);
  await page.goto(B + '/', { waitUntil: 'load' });
  if (await page.locator('script[src*="/assets/receipts."]').count()) issues.push('receipts: loaded before the Alerts section was near');
  await page.click('.mainnav a[href="#alerts"]');
  await page.waitForFunction(() => window.CPT && window.CPT.renderLog, null, { timeout: 8000 }).catch(() => issues.push('receipts: script did not load with the Alerts section'));
  const hist = () => page.locator('#alertLog').textContent();
  let h = await hist();
  if (!/BTC crossed \$70000 Receipt: Binance price at \d[^,]*\.\d[^,]* \(Binance's clock\), alert at \d[^,]*, 0\.7 s later\./.test(h)) issues.push('receipts: page alert receipt: ' + h);
  if (!/our server read the Binance price at \d[^,]*, alert at \d[^,]*, 3\.1 s later by this device's clock\. Sent while the site was closed\./.test(h)) issues.push('receipts: pushed alert receipt: ' + h);
  const out = () => page.locator('#alertTestOut').textContent();
  await page.click('#alerts .alert-fold summary'); // How it works, with the test button
  // Phone alerts off here: sound and notification checks, a local test alert with its receipt, and how to turn them on.
  await page.click('#alertTest');
  await page.waitForFunction(() => /off in this browser/.test(document.getElementById('alertTestOut').textContent), null, { timeout: 8000 }).catch(() => {});
  let o = await out();
  if (!/Sound:/.test(o) || !/Notifications: allowed/.test(o) || !/off in this browser/.test(o)) issues.push('self-test (push off): ' + o);
  if (!/Test alert Receipt: you pressed the button at \d[^,]*, alert at \d[^,]*, \d+\.\d s later\./.test(await hist())) issues.push('self-test: no receipt for the test alert: ' + await hist());
  // Phone alerts on: the page asks the server for a test, then the service worker's note ends the wait.
  await page.evaluate(() => localStorage.setItem('cpt_push', '1'));
  await page.click('#alertTest');
  await page.waitForFunction(() => /next check/.test(document.getElementById('alertTestOut').textContent), null, { timeout: 8000 }).catch(() => {});
  if (!posts.some(p => p.test === 1 && p.sub && p.sub.endpoint === 'https://fcm.googleapis.com/fcm/send/page-test')) issues.push('self-test: no test request sent: ' + JSON.stringify(posts.slice(-2)) + ' ' + await out());
  await page.evaluate(async () => {
    const c = await caches.open('cpt-push');
    await c.put('/__push-fired', new Response(JSON.stringify([{ sym: '', target: 0, test: true, at: Date.now() - 1500, feed: '', shown: Date.now() }])));
    navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'cpt-push', test: true, shown: Date.now() } }));
  });
  await page.waitForFunction(() => /the test arrived/.test(document.getElementById('alertTestOut').textContent), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(500);
  o = await out();
  if (!/the test arrived \S+ s after you pressed/.test(o)) issues.push('self-test (push on): ' + o);
  if (!/Test alert from our server Receipt: our server sent it at \d[^,]*, alert at \d[^,]*, 1\.5 s later by this device's clock\. Sent while the site was closed/.test(await hist())) issues.push('self-test: server test not in the history: ' + await hist());
  // Blocked notifications name the fix.
  const ctx2 = await b.newContext({ serviceWorkers: 'block' });
  await ctx2.addInitScript(() => { if (self.Notification) Object.defineProperty(Notification, 'permission', { get: () => 'denied' }); });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', e => issues.push('pageerror: ' + e.message));
  await p2.goto(B + '/', { waitUntil: 'load' });
  await p2.click('.mainnav a[href="#alerts"]');
  await p2.waitForFunction(() => window.CPT && window.CPT.renderLog, null, { timeout: 8000 }).catch(() => {});
  await p2.click('#alerts .alert-fold summary');
  await p2.click('#alertTest');
  await p2.waitForTimeout(500);
  const o2 = await p2.locator('#alertTestOut').textContent();
  if (!/blocked for this site.*set Notifications to Allow/.test(o2)) issues.push('self-test (blocked): ' + o2);
  await b.close();
  if (issues.length) { console.log(issues.join('\n')); console.log(`push: ${issues.length} problem(s)`); process.exit(1); }
  console.log('push: all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
