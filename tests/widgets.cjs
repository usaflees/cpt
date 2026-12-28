// Part of the QA suite (see tests/README.md). Widgets as other sites show them, with stand-in price feeds: the builder's own
// snippet in frames of three widths (every card and the credit line can be reached), prices shown muted and "Connecting"
// until the first live tick, every figure of the single card refreshed, and the builder's preview in a national currency.
// Usage: node tests/widgets.cjs [base-url]
const { chromium } = require('playwright');
const { feeds } = require('./fixtures/fake-feeds.cjs');
const BASE = process.argv[2] || 'http://localhost:8788', issues = [];
const check = (ok, msg) => { if (!ok) issues.push(msg); };
(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), f = await feeds(ctx);
    let asked = 0; // the first request for exchange rates fails: the next choice must ask again
    await ctx.route(/api\.coinbase\.com\/v2\/exchange-rates/, r => (asked++ ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ data: { rates: { EUR: '0.9', JPY: '150' } } }) }) : r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: '' })));
    const p = await ctx.newPage(); p.on('pageerror', e => issues.push('pageerror: ' + e.message));
    await p.goto(BASE + '/widgets/'); await p.click('[data-action=open-widget]'); await p.waitForSelector('#wgLayout');
    const code = async (layout, coins) => p.evaluate(([l, c]) => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }; set('wgLayout', l); set('wgCoins', c); return document.getElementById('wgEmbedCode').value; }, [layout, coins]);
    const heights = { grid: +/height="(\d+)"/.exec(await code('grid', 'BTC,ETH,SOL,TAO,XRP,LINK,AVAX,NEAR'))[1], single: +/height="(\d+)"/.exec(await code('single', 'BTC'))[1] };
    await p.evaluate(() => { const e = document.getElementById('wgCurr'); e.value = 'EUR'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.waitForTimeout(400);
    await p.evaluate(() => document.getElementById('wgCurr').dispatchEvent(new Event('input', { bubbles: true })));
    await p.waitForFunction(() => /€/.test(document.getElementById('wgPreviewStage').textContent), null, { timeout: 5000 }).catch(() => issues.push('builder preview in EUR shows no price'));
    await p.close();
    for (const [layout, coins] of [['grid', 'BTC,ETH,SOL,TAO,XRP,LINK,AVAX,NEAR'], ['single', 'BTC']]) for (const width of [343, 700, 1100]) {
      const w = await ctx.newPage(); await w.setViewportSize({ width, height: heights[layout] });
      w.on('pageerror', e => issues.push('pageerror: ' + e.message));
      await w.goto(`${BASE}/embed/?layout=${layout}&coins=${coins}&curr=USD&theme=light`); await w.waitForSelector('[data-wg-price=BTC]');
      const m = await w.evaluate(() => { const s = document.getElementById('embedShell'), fits = s.scrollHeight <= s.clientHeight + 1; s.scrollTop = 1e6; const c = document.querySelector('.embed-credit').getBoundingClientRect(); return { fits, reach: c.bottom <= innerHeight + 1 && c.top >= 0, need: s.scrollHeight, status: document.querySelector('[data-wg-live]').textContent, muted: document.querySelector('[data-wg-price=BTC]').classList.contains('is-stale') }; });
      check(m.reach, `${layout} at ${width} px: the end of the widget can't be reached (${m.need} px in ${heights[layout]})`);
      if (width >= 700) check(m.fits, `${layout} at ${width} px: ${m.need} px in a ${heights[layout]} px frame`);
      check(m.muted && /Connecting/.test(m.status), `${layout} at ${width} px, before any live price: "${m.status}", muted ${m.muted}`);
      if (layout === 'single' && width === 700) {
        const before = await w.evaluate(() => ['cap', 'vol'].map(k => document.querySelector(`[data-wg-${k}]`).textContent));
        f.BN('BTC', 100000, 10, { vol: 5e10, range: [90000, 101000] });
        await w.waitForFunction(() => /100,000/.test(document.querySelector('[data-wg-price=BTC]').textContent), null, { timeout: 5000 }).catch(() => {});
        const after = await w.evaluate(() => ({ v: ['cap', 'vol'].map(k => document.querySelector(`[data-wg-${k}]`).textContent), status: document.querySelector('[data-wg-live]').textContent, muted: document.querySelector('[data-wg-price=BTC]').classList.contains('is-stale'), range: document.querySelector('[data-wg-range]').style.width }));
        check(!after.muted && after.status === 'Live exchange feed' && after.v[0] !== before[0] && after.v[1] === '$50.00B' && after.range === '91%', `single card after a live tick: ${JSON.stringify({ before, after })}`);
      }
      await w.close();
    }
    { // "Live exchange feed" is about the coins shown, not about any coin that ticks
      const w = await ctx.newPage(); await w.goto(BASE + '/embed/?layout=single&coins=ETH&curr=BTC&theme=light'); await w.waitForSelector('[data-wg-price=ETH]');
      f.BN('BTC', 90000, 1); await w.waitForTimeout(1500);
      check(/Connecting/.test(await w.textContent('[data-wg-live]')), 'the ETH widget says it is live after a Bitcoin price only');
      f.BN('ETH', 3000, 1); await w.waitForFunction(() => /Live/.test(document.querySelector('[data-wg-live]').textContent), null, { timeout: 5000 }).catch(() => issues.push('the ETH widget never says it is live'));
      await w.close();
    }
  } catch (e) { issues.push(e.message.split('\n')[0]); } finally { await browser.close(); }
  console.log(`widgets: ISSUES (${issues.length}): ${issues.join('\n')}`);
  process.exitCode = issues.length ? 1 : 0;
})();
