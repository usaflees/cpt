// Part of the QA suite (see tests/README.md). Home page: "Liquidations, live" (assets/liq.js).
// Unit checks on the four exchanges' message parsers, the Rekt scale and the busiest-minute sum, then in the browser
// with stand-in sockets (the real streams turn away some countries, GitHub's runners included): nothing opens until the
// box comes into view, then forced closes from all four fill the tape and the figures, and the box keeps its height.
// No sideways scroll at 375 px. The real streams are checked by opening the preview, not here.
// Usage: node tests/liq.cjs [base-url]
const fs = require('node:fs'); const vm = require('node:vm'); const path = require('node:path');
const issues = []; const check = (ok, msg) => { if (!ok) issues.push(msg); };

// 1. Parsers and sums, without a browser.
const ctx = { self: {}, window: {}, document: { getElementById: () => null } }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets/liq.js'), 'utf8'), ctx);
const { parse, base, mag, burst } = ctx.self.cptLiq;
const j = x => JSON.stringify(x);
check(base('PF_XBTUSD') === 'BTC' && base('1000PEPEUSDT') === 'PEPE' && base('SHIB1000USDT') === 'SHIB' && base('SOL-USDT-SWAP') === 'SOL' && base('ETHUSDC') === 'ETH', 'contract symbol to coin');
const T = 1.8e12;
const bn = parse.BN({ e: 'forceOrder', o: { s: 'BTCUSDT', S: 'SELL', q: '0.5', z: '0.5', ap: '95100', T } });
check(j(bn) === j([{ ex: 'BN', sym: 'BTC', long: true, usd: 47550, t: T }]), `Binance: ${j(bn)}`);
const by = parse.BY({ topic: 'allLiquidation.ETHUSDT', data: [{ T, s: 'ETHUSDT', S: 'Sell', v: '10', p: '3000' }, { T, s: '1000PEPEUSDT', S: 'Buy', v: '1000', p: '0.02' }] });
check(j(by) === j([{ ex: 'BY', sym: 'ETH', long: false, usd: 30000, t: T }, { ex: 'BY', sym: 'PEPE', long: true, usd: 20, t: T }]), `Bybit: ${j(by)}`);
const okMsg = { arg: { channel: 'liquidation-orders', instType: 'SWAP' }, data: [
  { instId: 'SOL-USDT-SWAP', details: [{ bkPx: '200', side: 'sell', sz: '1000', ts: String(T) }] },
  { instId: 'BTC-USD-SWAP', details: [{ bkPx: '95000', side: 'buy', sz: '50', ts: String(T) }] },
  { instId: 'NOPE-USDT-SWAP', details: [{ bkPx: '1', side: 'buy', sz: '5', ts: String(T) }] }] };
const ok = parse.OK(okMsg, { 'SOL-USDT-SWAP': [1, 0], 'BTC-USD-SWAP': [100, 1] });
check(j(ok) === j([{ ex: 'OK', sym: 'SOL', long: true, usd: 200000, t: T }, { ex: 'OK', sym: 'BTC', long: false, usd: 5000, t: T }]),
  `OKX (linear: contracts x size x price; inverse: contracts x dollar size; unknown contract dropped): ${j(ok)}`);
check(parse.OK(okMsg, null).length === 0, 'OKX without contract sizes should count nothing');
const kf = parse.KF({ feed: 'trade', product_id: 'PF_XBTUSD', side: 'buy', type: 'liquidation', time: T, qty: 20, price: 95000 });
check(j(kf) === j([{ ex: 'KF', sym: 'BTC', long: false, usd: 1.9e6, t: T }]), `Kraken: ${j(kf)}`);
check(parse.KF({ feed: 'trade', product_id: 'PF_XBTUSD', side: 'buy', type: 'fill', time: T, qty: 1, price: 1 }).length === 0 && parse.KF({ feed: 'trade_snapshot', trades: [] }).length === 0, 'Kraken: ordinary trades and the snapshot are not liquidations');
check(parse.BN({}).length === 0 && parse.BY({ topic: 'orderbook.1.BTCUSDT', data: [] }).length === 0, 'unrelated messages count nothing');
check(Math.abs(mag(1e5) - 5) < 1e-9 && Math.abs(mag(2e6) - 6.30103) < 1e-4 && mag(0) === null, 'Rekt scale');
const b = burst([{ t: 0, usd: 10 }, { t: 30e3, usd: 20 }, { t: 70e3, usd: 5 }, { t: 200e3, usd: 25 }]);
check(b && b.usd === 30 && b.t === 30e3, `busiest minute: ${j(b)}`);
console.log('unit: parsers, Rekt scale and busiest minute checked');

// 2. The page, with stand-in sockets.
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://localhost:8788';
const seen = [];
const HOSTS = /futures\.kraken\.com|ws\.okx\.com|stream\.bybit\.com|fstream\.binance\.com/;
async function rig(context) {
  const opened = [], subs = [], socks = {};
  await context.route(/www\.okx\.com\/api\/v5\/public\/instruments/, r => { opened.push('okx-instruments');
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: j({ code: '0', data: [{ instId: 'SOL-USDT-SWAP', ctVal: '1', ctType: 'linear' }, { instId: 'BTC-USD-SWAP', ctVal: '100', ctType: 'inverse' }] }) }); });
  await context.routeWebSocket(HOSTS, ws => {
    const ex = /kraken/.test(ws.url()) ? 'KF' : /okx/.test(ws.url()) ? 'OK' : /bybit/.test(ws.url()) ? 'BY' : 'BN';
    opened.push(ex); socks[ex] = ws;
    ws.onMessage(m => { subs.push(`${ex} ${m}`); if (m === 'ping') ws.send('pong'); });
  });
  return { opened, subs, socks };
}
async function fill(p, r, extra = 0) {
  await p.waitForFunction(() => /Streaming from/.test(document.getElementById('liqFeeds').textContent), null, { timeout: 15000 })
    .catch(() => issues.push('no stream reported as live'));
  await p.waitForTimeout(500);
  const t = await p.evaluate(() => Date.now());
  const send = (ex, m) => r.socks[ex] ? r.socks[ex].send(j(m)) : issues.push(`${ex} socket never opened`);
  send('BN', { e: 'forceOrder', o: { s: 'BTCUSDT', S: 'SELL', q: '0.5', z: '0.5', ap: '95100', T: t - 4000 } });
  send('BY', { topic: 'allLiquidation.ETHUSDT', data: [{ T: t - 3000, s: 'ETHUSDT', S: 'Sell', v: '10', p: '3000' }] });
  send('OK', { arg: { channel: 'liquidation-orders', instType: 'SWAP' }, data: [{ instId: 'SOL-USDT-SWAP', details: [{ bkPx: '200', side: 'sell', sz: '1000', ts: String(t - 2000) }] }, { instId: 'BTC-USD-SWAP', details: [{ bkPx: '95000', side: 'buy', sz: '50', ts: String(t - 1500) }] }] });
  send('KF', { feed: 'trade', product_id: 'PF_XBTUSD', side: 'buy', type: 'liquidation', time: t - 1000, qty: 20, price: 95000 });
  send('KF', { feed: 'trade', product_id: 'PF_XBTUSD', side: 'buy', type: 'fill', time: t - 900, qty: 20, price: 95000 }); // not a liquidation
  send('BN', { e: 'forceOrder', o: { s: 'DOGEUSDT', S: 'SELL', q: '1', z: '1', ap: '0.4', T: t - 800 } }); // under $1K: figures only
  send('BN', { e: 'forceOrder', o: { s: 'BTCUSDT', S: 'SELL', q: '9', z: '9', ap: '95000', T: t - 3 * 3600e3 } }); // before the box started
  for (let i = 0; i < extra; i++) send('BN', { e: 'forceOrder', o: { s: 'ETHUSDT', S: 'BUY', q: '1', z: '1', ap: String(2000 + i), T: t - 700 + i } });
  const want = Math.min(5 + extra, 6); // the tape shows the latest 6 closes of $1K or more
  await p.waitForFunction(n => document.querySelectorAll('#liqTape .liq-row:not(.liq-wait)').length === n, want, { timeout: 8000 })
    .catch(() => issues.push(`tape did not show ${want} forced closes of $1K or more`));
  await p.waitForTimeout(1200);
}
(async () => {
  const br = await chromium.launch();
  const c = await br.newContext({ viewport: { width: 1366, height: 900 } });
  const r = await rig(c);
  const p = await c.newPage();
  p.on('pageerror', e => issues.push(`pageerror: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error') issues.push(`console: ${m.text()}`); });
  await p.goto(B + '/'); await p.waitForTimeout(2500);
  check(!r.opened.length, `opened before the box came into view: ${r.opened.join(',')}`);
  await p.evaluate(() => { document.getElementById('liqTape').closest('details').open = true; });
  const h0 = await p.evaluate(() => document.getElementById('liqBox').offsetHeight);
  await p.locator('#liqBox').scrollIntoViewIfNeeded();
  await fill(p, r);
  check(['KF', 'BY', 'BN', 'OK'].every(x => r.opened.includes(x)) && r.opened.includes('okx-instruments'), `streams opened: ${r.opened.join(',')}`);
  check(r.subs.some(s => /^KF .*"feed":"trade".*PF_XBTUSD/.test(s)) && r.subs.some(s => /^BY .*allLiquidation\.BTCUSDT/.test(s)) && r.subs.some(s => /^OK .*liquidation-orders/.test(s)),
    `subscriptions: ${r.subs.slice(0, 4).join(' | ')}`);
  const out = await p.evaluate(() => ({
    mag: document.getElementById('liqMag').textContent, magUsd: document.getElementById('liqMagUsd').textContent,
    best: document.getElementById('liqBest').textContent, long: document.getElementById('liqLong').textContent, short: document.getElementById('liqShort').textContent,
    split: document.getElementById('liqSplit').getAttribute('aria-label'), feeds: document.getElementById('liqFeeds').textContent,
    // Cells are joined with a space: the row's own textContent runs them together ("BTCShort closed…").
    rows: [...document.querySelectorAll('#liqTape .liq-row')].map(li => [li.className, [...li.children].map(c => c.textContent.trim()).join(' ').replace(/\s+/g, ' '), li.querySelector('a')?.getAttribute('href') || '']),
    h: document.getElementById('liqBox').offsetHeight, live: document.getElementById('liqBox').classList.contains('is-live') }));
  // Dollars: longs 47,550 + 200,000 + 0.40, shorts 30,000 + 5,000 + 1,900,000: $2.18M, all within the minute, so 6.3 on the scale.
  check(out.mag === '6.3' && /\$2\.18M in the last minute/.test(out.magUsd) && out.best === '6.3', `Rekt scale: ${out.mag} ${out.magUsd} best ${out.best}`);
  check(out.long === "$247.6K" && out.short === "$1.94M" && /^11% of the dollars closed were longs$/.test(out.split), `sides: ${out.long} ${out.short} ${out.split}`);
  check(/^Streaming from Kraken, OKX, Bybit and Binance, counting since /.test(out.feeds), `feeds line: ${out.feeds}`);
  const [first, ...rest] = out.rows;
  check(first && /liq-s/.test(first[0]) && /liq-huge/.test(first[0]) && /^BTC Short closed on Kraken \$1\.90M/.test(first[1]) && first[2] === '/coin/btc/', `newest row: ${j(first)}`);
  check(out.rows.some(x => /liq-l/.test(x[0]) && /liq-big/.test(x[0]) && /^SOL Long closed on OKX \$200\.0K/.test(x[1])), 'OKX $200K long row');
  check(out.rows.some(x => /^ETH Short closed on Bybit \$30\.0K/.test(x[1])) && out.rows.some(x => /^BTC Long closed on Binance \$47\.5K/.test(x[1])), `Bybit and Binance rows: ${j(rest)}`);
  check(!out.rows.some(x => /DOGE/.test(x[1])), 'a close under $1K reached the tape');
  check(out.live && Math.abs(out.h - h0) <= 1, `box height changed when it filled: ${h0} → ${out.h} px`);
  seen.push(`1366: ${out.mag} ${out.magUsd}, ${out.rows.length} rows, ${h0}/${out.h} px`);

  // Hidden tab: the streams close; visible again: they reopen.
  const n0 = r.opened.filter(x => x === 'KF').length;
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(800);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(1500);
  check(r.opened.filter(x => x === 'KF').length === n0 + 1, `streams did not reopen once after the tab came back: ${r.opened.join(',')}`);
  const back = await p.evaluate(() => ({ long: document.getElementById('liqLong').textContent, best: document.getElementById('liqBest').textContent, feeds: document.getElementById('liqFeeds').textContent }));
  check(back.long === '$247.6K' && back.best === '6.3' && /paused while this tab was hidden/.test(back.feeds), `after the tab came back the totals should stay and the pause be named: ${JSON.stringify(back)}`);

  // Tablet (768 px, dark) and phone (375 px, light): the tape full, no sideways scroll, same height before and after.
  for (const [w, scheme] of [[768, 'dark'], [375, 'light']]) {
    const mc = await br.newContext({ viewport: { width: w, height: 900 }, colorScheme: scheme });
    const mr = await rig(mc); const m = await mc.newPage();
    m.on('pageerror', e => issues.push(`${w} pageerror: ${e.message}`));
    await m.goto(B + '/'); await m.waitForTimeout(1500);
    await m.evaluate(() => { document.getElementById('liqTape').closest('details').open = true; });
    const m0 = await m.evaluate(() => document.getElementById('liqBox').offsetHeight);
    await m.locator('#liqBox').scrollIntoViewIfNeeded();
    await fill(m, mr, 3);
    const mm = await m.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h: document.getElementById('liqBox').offsetHeight,
      cut: [...document.querySelectorAll('#liqTape .liq-usd, #liqBestUsd, #liqMagUsd')].some(e => e.scrollWidth > e.clientWidth + 1),
      pair: document.querySelector('.liq-pair').offsetHeight }));
    check(mm.over <= 0, `sideways scroll at ${w} px: ${mm.over} px`);
    check(Math.abs(mm.h - m0) <= 1, `${w} px box height changed when it filled: ${m0} → ${mm.h} px`);
    check(!mm.cut, `an amount is cut off at ${w} px`);
    check(mm.pair < 48, `longs and shorts take more than a label and an amount each at ${w} px (${mm.pair} px)`);
    seen.push(`${w}: ${m0}/${mm.h} px`);
  }

  console.log('ISSUES (' + issues.length + ')', issues.join('\n'), seen.length ? '| ' + seen.join(' | ') : '');
  process.exitCode = issues.length ? 1 : 0; await br.close();
})().catch(e => { console.error(e); process.exitCode = 1; });
