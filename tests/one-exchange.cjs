// Part of the QA suite (see tests/README.md). One exchange decides a coin's 24 h change (applyTick in assets/app.js),
// with stand-in feeds: three exchanges report different changes for BTC and the shown figure never flips; the busiest
// exchange leads, hands over after 2 quiet minutes and takes the lead back; flashes and price alerts follow it.
// Usage: node tests/one-exchange.cjs [base-url]
const { chromium } = require('playwright');
const { feeds } = require('./fixtures/fake-feeds.cjs');
const B = process.argv[2] || 'http://localhost:8788';
const issues = []; const check = (ok, msg) => { if (!ok) issues.push(msg); };
(async () => {
  const b = await chromium.launch();
  for (const [path, cell] of [['/coin/btc/', '#cpChange'], ['/', '#chg-BTC']]) {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
    // __skew moves the page's clock forward, so two quiet minutes take no time. The alert sits between two exchanges' prices.
    await ctx.addInitScript(() => { const now = Date.now; window.__skew = 0; Date.now = () => now() + window.__skew; try { localStorage.setItem('cpt_alerts', '{"BTC":50030}'); } catch (_) {} });
    const f = await feeds(ctx); const p = await ctx.newPage();
    p.on('pageerror', e => issues.push(`${path}: pageerror: ${e.message}`));
    await p.goto(B + path); await p.waitForFunction(() => window.CPT);
    // Kraken streams BTC on coin pages only (on the home page it covers coins Binance lacks).
    const three = path !== '/';
    for (let i = 0; i < 100 && !(f.socks.BN && f.socks.CB && f.socks.KR); i++) await p.waitForTimeout(100);
    // A coin page redraws at most once a second; the home table five times.
    const shown = async () => { await p.waitForTimeout(three ? 1500 : 300); return (await p.textContent(cell)).trim(); };
    const btc = () => p.evaluate(() => { const c = window.CPT.state.coins.get('BTC'); return { price: c.price, chg: +c.change24h.toFixed(2), hi: c.high24h, dir: c.lastDir, src: c.lastSource, alert: window.CPT.state.alerts.BTC }; });
    const seen = new Set();
    // The smaller exchange answers first; the busiest one takes over when it appears.
    f.CB('BTC', 50060, 1.4, { vol: 3e8, range: [49000, 50900] }); check(/1\.40/.test(await shown()), `${path}: first exchange's change not shown`);
    f.BN('BTC', 50000, -0.8, { vol: 2e9, range: [49500, 50500] }); check(/0\.80/.test(await shown()), `${path}: the busiest exchange did not take the lead`);
    for (let i = 1; i <= 6; i++) {
      f.BN('BTC', 50000 + i, -0.8, { vol: 2e9, range: [49500, 50500] }); seen.add(await shown());
      if (i > 1) check((await btc()).dir === null, `${path}: flashed although the leading exchange rose and the number on screen fell`);
      f.CB('BTC', 50060 + i, 1.4, { vol: 2.1e9, range: [49000, 50900] }); seen.add(await shown());
      check((await btc()).dir === null, `${path}: a trade on another exchange flashed as a move`);
      if (three) { f.KR('BTC', 50040 - i, 2.9, { vol: 1e8, range: [48000, 51500] }); seen.add(await shown()); }
    }
    let s = await btc();
    console.log(`${path}: shown changes ${[...seen].join(' | ')} | price ${s.price} from ${s.src}`);
    check(seen.size === 1, `${path}: the 24 h change flipped between exchanges: ${[...seen].join(', ')}`);
    check(s.price > 50006, `${path}: the price no longer follows the latest trade (${s.price})`);
    check(s.hi === 50500, `${path}: 24 h high ${s.hi} is not the leading exchange's`);
    check(s.alert === 50030, `${path}: a price alert fired from another exchange's price`);
    // Up and down on the leading exchange alone.
    f.BN('BTC', 50010, -0.8, { vol: 2e9 }); await p.waitForTimeout(50); f.BN('BTC', 50020, -0.8, { vol: 2e9 }); await p.waitForTimeout(300);
    check((await btc()).dir === 'up', `${path}: no up flash on a rise`);
    f.BN('BTC', 50031, -0.7, { vol: 2e9 }); await p.waitForTimeout(300);
    check((await btc()).alert === undefined, `${path}: the alert did not fire when the leading exchange crossed it`);
    // The leading exchange goes quiet: after 2 minutes the next one takes over, and the busiest takes the lead back.
    await p.evaluate(() => { window.__skew += 60e3; });
    f.CB('BTC', 50062, 1.4, { vol: 3e8 }); check(/0\.70/.test(await shown()), `${path}: the lead changed after 1 quiet minute`);
    await p.evaluate(() => { window.__skew += 61e3; });
    f.CB('BTC', 50063, 1.4, { vol: 3e8 }); check(/1\.40/.test(await shown()), `${path}: no other exchange took over after 2 quiet minutes`);
    f.BN('BTC', 50033, -0.6, { vol: 2e9 }); check(/0\.60/.test(await shown()), `${path}: the busiest exchange did not take the lead back`);
    f.CB('BTC', 50064, 1.4, { vol: 3e8 }); check(/0\.60/.test(await shown()), `${path}: the lead flipped again after the return`);
    // The busiest exchange comes back beyond an alert it was below before: that is a crossing (a laptop waking from sleep).
    await p.evaluate(() => { window.CPT.state.alerts.BTC = 50200; window.__skew += 121e3; });
    f.CB('BTC', 50066, 1.4, { vol: 3e8 }); await p.waitForTimeout(100); f.BN('BTC', 50300, -0.1, { vol: 2e9 }); await p.waitForTimeout(300);
    check((await btc()).alert === undefined, `${path}: the alert was lost when the busiest exchange came back beyond it`);
    // Three exchanges, the busiest goes quiet: the next busiest leads, even when the smallest trades first.
    if (three) {
      f.CB('BTC', 50070, 1.4, { vol: 3e8 }); await p.evaluate(() => { window.__skew += 119.5e3; }); f.CB('BTC', 50071, 1.4, { vol: 3e8 }); await p.waitForTimeout(50);
      await p.evaluate(() => { window.__skew += 2e3; }); f.KR('BTC', 50040, 2.9, { vol: 1e8 }); await p.waitForTimeout(50);
      f.CB('BTC', 50072, 1.4, { vol: 3e8 }); f.KR('BTC', 50041, 2.9, { vol: 1e8 }); check(/1\.40/.test(await shown()), `${path}: a small exchange took the lead from a busier one`);
    }
    await ctx.close();
  }
  console.log(`ISSUES (${issues.length})`, issues.join('\n')); process.exitCode = issues.length ? 1 : 0; await b.close();
})().catch(e => { console.error(e); process.exit(1); });
