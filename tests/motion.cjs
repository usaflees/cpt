// Part of the QA suite (see tests/README.md). Motion a visitor can stop, with stand-in price feeds: "Pause live prices" holds
// every number, says so in the header, still fires a price alert and stays on for the next page; "Resume" brings the prices
// back. The strip of prices stands still on phones and can be swiped. The biggest movers keep their order while a mouse is on
// them, and only their numbers change. Nothing in the stylesheet moves the page's text or runs forever but that strip.
// Usage: node tests/motion.cjs [base-url]
const { chromium } = require('playwright');
const { feeds } = require('./fixtures/fake-feeds.cjs');
const B = process.argv[2] || 'http://localhost:8788';
const issues = []; const check = (ok, msg) => { if (!ok) issues.push(msg); };
const COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'DOGE', 'ADA', 'LINK', 'AVAX', 'LTC'];

(async () => {
  const b = await chromium.launch();
  const open = async (width, path, wait = ['BN']) => {
    const ctx = await b.newContext({ viewport: { width, height: 844 }, locale: 'en-US' }), f = await feeds(ctx);
    await ctx.addInitScript(() => { try { localStorage.setItem('cpt_consent', 'denied'); } catch (_) {} });
    const p = await ctx.newPage(); p.on('pageerror', e => issues.push(`${path} at ${width} px: pageerror: ${e.message}`));
    await p.goto(B + path); await p.waitForFunction(() => window.CPT);
    for (let i = 0; i < 100 && !wait.every(ex => f.socks[ex]); i++) await p.waitForTimeout(100);
    return { ctx, f, p };
  };
  const text = (p, id) => p.locator(id).textContent();

  const pause = async () => { // Home: pause, an alert, the next page, resume
    const { ctx, f, p } = await open(1366, '/');
    f.BN('BTC', 50000, 1); await p.waitForTimeout(1300);
    check(await text(p, '#price-BTC') === '$50,000.00', `the first price is not on the page: ${await text(p, '#price-BTC')}`);
    await p.evaluate(() => { localStorage.setItem('cpt_alerts', '{"BTC":50500}'); }); await p.reload();
    await p.waitForFunction(() => window.CPT); await p.waitForTimeout(800); f.BN('BTC', 50000, 1); await p.waitForTimeout(1300);
    await p.click('.live-pop > summary'); await p.click('.live-pop [data-action="still"]');
    check(/Resume live prices/.test(await text(p, '.live-pop [data-action="still"]')), 'the button does not offer to resume');
    check(/^Paused at .*Alerts still work\.$/.test(await text(p, '#stillNote')), `no note about the pause: ${await text(p, '#stillNote')}`);
    check(/Paused/.test(await text(p, '.live-pop > summary')), 'the header still says Live');
    check(await p.evaluate(() => getComputedStyle(document.getElementById('tickerTape')).animationPlayState) === 'paused', 'the strip still moves');
    f.BN('BTC', 50100, 1.2); await p.waitForTimeout(1200); f.BN('BTC', 50600, 2.2); await p.waitForTimeout(2300);
    check(await text(p, '#price-BTC') === '$50,000.00', `a price changed while paused: ${await text(p, '#price-BTC')}`);
    check(/BTC crossed \$50500/.test(await text(p, '#toastContainer')), `the alert did not fire while paused: ${await text(p, '#toastContainer')}`);
    await p.goto(B + '/coin/btc/'); await p.waitForFunction(() => window.CPT); await p.waitForTimeout(800);
    await p.waitForTimeout(6000); // longer than the 5 s: the page waits for its first live price, not for the clock
    f.BN('BTC', 51000, 3); await p.waitForTimeout(1500);
    check(await text(p, '#cpPrice') === '$51,000.00', `the next page did not draw today's price first: ${await text(p, '#cpPrice')}`);
    await p.waitForTimeout(4500); f.BN('BTC', 52000, 5); await p.waitForTimeout(1600);
    check(await text(p, '#cpPrice') === '$51,000.00', `the pause was lost on the next page: ${await text(p, '#cpPrice')}`);
    await p.click('.menu-pop > summary'); await p.click('.menu-pop [data-action="still"]'); await p.waitForTimeout(1600);
    check(await text(p, '#cpPrice') === '$52,000.00' && /Live/.test(await text(p, '.live-pop > summary')), `Resume did not bring the price back: ${await text(p, '#cpPrice')}`);
    await ctx.close();
  };
  const phone = async () => { // The strip on a phone
    const { ctx, f, p } = await open(375, '/');
    COINS.forEach((s, i) => f.BN(s, 100 + i, i)); await p.waitForTimeout(1500);
    const t = await p.evaluate(() => { const e = document.getElementById('tickerTape'), w = e.parentElement, a = e.querySelector('.tape-again');
      w.scrollLeft = 120; return { name: getComputedStyle(e).animationName, left: w.scrollLeft, again: a.getClientRects().length + a.offsetWidth }; });
    check(t.name === 'none' && t.left === 120 && !t.again, `the strip on a phone: ${JSON.stringify(t)}`);
    await ctx.close();
  };
  const movers = async () => { // The biggest movers under a mouse
    const { ctx, f, p } = await open(1366, '/');
    COINS.forEach((s, i) => f.BN(s, 100, i + 1)); await p.waitForTimeout(3300); // the cards redraw at most every 3 s
    COINS.forEach((s, i) => f.BN(s, 100.5, i + 1)); await p.waitForTimeout(1500);
    const read = () => p.evaluate(() => [...document.querySelectorAll('#moversList a')].map(a => a.dataset.sym).join() + ' ' + document.querySelector('#moversList .mc-price').textContent);
    const was = await read(); await p.locator('#moversList a').first().hover();
    // Two rounds of trades: the cards redraw at most every 3 s, and only when a price comes in.
    for (const x of [119, 120]) { COINS.forEach((s, i) => f.BN(s, x, 20 - i)); await p.waitForTimeout(3300); }
    const now = await read();
    check(was.split(' ')[0] === now.split(' ')[0] && was !== now, `the movers under the mouse: ${was} became ${now}`);
    await p.mouse.move(5, 5); COINS.forEach((s, i) => f.BN(s, 121, 20 - i)); await p.waitForTimeout(4500);
    check((await read()).split(' ')[0] !== now.split(' ')[0], 'the movers never took their new order');
    await ctx.close();
  };
  const quiet = async () => { // No endless animation but the strip, none tied to scrolling
    const { ctx, p } = await open(1366, '/coin/btc/', []);
    await p.waitForTimeout(6000);
    const run = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && (a.effect.getTiming().iterations === Infinity || !(a.timeline instanceof DocumentTimeline))).map(a => `${a.animationName || a.transitionProperty} on ${a.effect.target?.className}`));
    check(!run.length, `still moving on a coin page: ${run.join('; ')}`);
    await ctx.close();
  };
  for (const r of await Promise.allSettled([pause(), phone(), movers(), quiet()])) if (r.reason) issues.push(r.reason.message.split('\n')[0]);
  await b.close();
  console.log(`motion: ISSUES (${issues.length})`, issues.join('\n'));
  process.exit(issues.length ? 1 : 0);
})().catch(e => { console.log(`motion: ISSUES (${issues.length + 1})`, issues.concat(e.message).join('\n')); process.exit(1); });
