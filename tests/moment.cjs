// Part of the QA suite (see tests/README.md). Link to a moment (assets/moment.js) on coin pages, with the three
// exchanges' minute-candle answers replaced by fixed ones so the numbers are known: a #at= link opens the page on
// that minute's row per exchange and a copyable link to it; an old minute marks Kraken's 12-hour limit; a minute
// with no Coinbase trades shows "—"; a future, impossible or unreadable time shows "—" and no link; nothing is
// fetched before Show or a link; no sideways scroll at 375 px.
// Usage: node tests/moment.cjs [base-url]
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://localhost:8788';
const issues = []; const check = (ok, msg) => { if (!ok) issues.push(msg); };
const MIN = 60e3;
const recent = Math.floor((Date.now() - 2 * 3600e3) / MIN) * MIN; // two hours ago: inside Kraken's window
const old = Date.UTC(2025, 10, 27, 14, 32); // 2025-11-27 14:32 UTC
const iso = t => new Date(t).toISOString().slice(0, 16) + 'Z';
let calls = 0, cbEmpty = false;

async function stub(ctx) {
  await ctx.route('https://data-api.binance.vision/api/v3/klines**', r => {
    const u = new URL(r.request().url()); if (u.searchParams.get('interval') !== '1m') return r.continue(); // other boxes' candles
    calls++; const t = +u.searchParams.get('startTime');
    check(u.searchParams.get('symbol') === 'BTCUSDT', `Binance asked ${u.search}`);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify([[t, '91000.10', '91050.00', '90990.00', '91020.50', '12.3456', t + MIN - 1, '0', 812]]) });
  });
  await ctx.route('https://api.exchange.coinbase.com/products/**', r => {
    const u = new URL(r.request().url()); if (!u.pathname.endsWith('/candles') || u.searchParams.get('granularity') !== '60') return r.continue();
    calls++; const t = Date.parse(u.searchParams.get('start'));
    check(u.pathname === '/products/BTC-USD/candles', `Coinbase asked ${u.pathname}${u.search}`);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(cbEmpty ? [] : [[t / 1000, 90980, 91060, 91005, 91030, 3.2]]) });
  });
  await ctx.route('https://api.kraken.com/0/public/OHLC**', r => {
    const u = new URL(r.request().url()); if (u.searchParams.get('interval') !== '1') return r.continue();
    calls++; const t = (+u.searchParams.get('since') + 60) * 1000;
    check(u.searchParams.get('pair') === 'XBTUSD', `Kraken asked ${u.search}`);
    r.fulfill({ contentType: 'application/json', body: JSON.stringify({ error: [], result: { XXBTZUSD: [[t / 1000, '91001.0', '91055.0', '90995.0', '91025.0', '91010.0', '1.5', 42]], last: t / 1000 } }) });
  });
}
const rowsOf = p => p.$$eval('#momentOut tbody tr', l => l.map(r => Array.from(r.children, x => x.textContent.trim())));

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } });
  await stub(ctx);
  const p = await ctx.newPage();
  p.on('pageerror', e => issues.push(`pageerror: ${e.message}`));

  // Nothing is fetched on a plain visit.
  await p.goto(`${B}/coin/btc/`); await p.waitForTimeout(1500);
  check(calls === 0, `${calls} minute-candle request(s) before Show`);
  check(await p.isHidden('#momentShare'), 'link row shown before any answer');

  // A #at= link: three rows with the stub's numbers, a gap line, a link back to the same minute.
  await p.goto(`${B}/coin/btc/#at=${iso(recent)}`);
  await p.waitForSelector('#momentOut table', { timeout: 15000 }).catch(() => issues.push('#at= link: no table'));
  let rows = await rowsOf(p);
  const by = n => rows.find(r => r[0].startsWith(n)) || [];
  check(by('Binance')[4] === '$91,020.50' && by('Binance')[5] === '12.3456', `Binance row ${by('Binance')}`);
  check(by('Coinbase')[1] === '$91,005.00' && by('Coinbase')[4] === '$91,030.00', `Coinbase row ${by('Coinbase')}`);
  check(by('Kraken')[4] === '$91,025.00', `Kraken row ${by('Kraken')}`);
  check(/0\.01% apart/.test(await p.textContent('#momentOut')), 'gap line missing or wrong');
  check(await p.isVisible('#momentShare'), 'link row hidden after an answer');
  const link = await p.inputValue('#momentUrl');
  check(link.endsWith(`/coin/btc/#at=${iso(recent)}`), `link is ${link}`);
  check(await p.inputValue('#momentAt') === iso(recent).slice(0, 16), 'box not filled from the link');
  check(await p.evaluate(() => { const r = document.getElementById('moment').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 'box not scrolled into view');
  // Content above that grows after the first scroll (chart, tables) must not leave the visitor past the box.
  // A fresh page, scroll anchoring off (Chromium would otherwise keep the box in place by itself), and 2000 px
  // added above the box after the first landing: only the later landings bring it back.
  const lp = await ctx.newPage();
  await lp.goto(`${B}/coin/btc/#at=${iso(recent - 5 * MIN)}`, { waitUntil: 'domcontentloaded' });
  await lp.waitForTimeout(100);
  await lp.evaluate(() => { document.documentElement.style.overflowAnchor = 'none'; const d = document.createElement('div'); d.style.height = '2000px'; document.querySelector('main').prepend(d); });
  await lp.waitForTimeout(3400);
  check(await lp.evaluate(() => { const r = document.getElementById('moment').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 'box out of view after content above grew');
  await lp.close();
  await p.click('#momentShare button');
  await p.waitForSelector('.toast', { timeout: 3000 }).catch(() => issues.push('no toast after Copy link'));

  // An old minute from the box: Kraken's limit is stated, the others answer, the address bar follows.
  cbEmpty = true;
  await p.fill('#momentAt', iso(old).slice(0, 16)); await p.click('#momentForm button[type=submit]');
  await p.waitForFunction(() => /Kraken keeps/.test(document.getElementById('momentOut').textContent), null, { timeout: 15000 }).catch(() => {});
  rows = await rowsOf(p);
  check(/12 hours/.test(by('Kraken')[1] || ''), `old minute, Kraken row ${by('Kraken')}`);
  check(/no trades/.test(by('Coinbase')[1] || ''), `empty Coinbase minute ${by('Coinbase')}`);
  check(by('Binance')[4] === '$91,020.50', `old minute, Binance row ${by('Binance')}`);
  check(p.url().endsWith(`#at=${iso(old)}`), `address bar is ${p.url()}`);
  cbEmpty = false;

  // Times that can't be answered: "—", no table, no link.
  for (const bad of [iso(Date.now() + 3600e3), '2026-02-30T10:00Z', 'yesterday']) {
    const before = calls;
    await p.goto(`${B}/coin/btc/#at=${encodeURIComponent(bad)}`); await p.waitForTimeout(600);
    const txt = await p.textContent('#momentOut');
    check(/^—/.test(txt.trim()) && !(await p.$('#momentOut table')), `#at=${bad}: ${txt.trim().slice(0, 80)}`);
    check(await p.isHidden('#momentShare'), `#at=${bad}: link row shown`);
    check(calls === before, `#at=${bad}: fetched anyway`);
  }

  const m = await (await br.newContext({ viewport: { width: 375, height: 812 } }));
  await stub(m);
  const mp = await m.newPage();
  await mp.goto(`${B}/coin/btc/#at=${iso(recent)}`);
  await mp.waitForSelector('#momentOut table', { timeout: 15000 }).catch(() => {});
  check(await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'sideways scroll at 375 px with the moment table');
  console.log(`moment: ${issues.length ? 'ISSUES (' + issues.length + ')\n' + issues.join('\n') : 'link, landing after late content, old minute, empty minute, 3 bad times and phone width checked'}`);
  process.exitCode = issues.length ? 1 : 0; await br.close();
})().catch(e => { console.error(e); process.exit(1); }); // exit: an open browser would keep a failed check running
