// Part of the QA suite (see tests/README.md). What a visitor saves on the home page, with stand-in price feeds: My bag's
// 24-hour change against yesterday's value; an alert that fires both ways; two open tabs that keep each other's holdings, stars and alerts; Enter in the
// alert box; a question before "Clear holdings"; a plain message when the browser can't store; and coins outside the
// site's list that come back after a reload. Usage: node tests/saved.cjs [base-url]
const { chromium } = require('playwright');
const { feeds } = require('./fixtures/fake-feeds.cjs');
const BASE = process.argv[2] || 'http://localhost:8788', issues = [];
const check = (ok, msg) => { if (!ok) issues.push(msg); };
(async () => {
  const browser = await chromium.launch();
  const open = async (init = {}, opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    ctx.setDefaultTimeout(8000);
    await ctx.addInitScript(o => { if (!localStorage.getItem('t')) { localStorage.setItem('t', '1'); Object.entries(o).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); } }, init);
    const f = await feeds(ctx, { snapshot: { BTC: [50000, 0, 1e10], ETH: [1600, 0, 5e9], SOL: [60, 0, 1e9] }, socketDelay: opts.socketDelay });
    if (opts.route) await ctx.route(/data-api\.binance\.vision.*PNUT/, opts.route);
    const tab = async () => { const p = await ctx.newPage(); p.on('pageerror', e => issues.push('pageerror: ' + e.message)); await p.goto(BASE + '/'); await p.waitForSelector('.bag-input[data-sym=BTC]', { state: 'attached' }); return p; };
    return { ctx, f, tab };
  };
  const type = (p, sym, v) => p.evaluate(([s, x]) => { const i = document.querySelector(`.bag-input[data-sym="${s}"]`); i.value = x; i.dispatchEvent(new Event('change', { bubbles: true })); }, [sym, v]);
  const saved = (p, k) => p.evaluate(key => JSON.parse(localStorage.getItem(key)), k);
  const alertAt = async (p, sym, v) => { await p.evaluate(s => window.CPT && document.querySelector(`[data-action="open-coin"][data-sym="${s}"]`).click(), sym); await p.fill('#md-alert', String(v)); await p.press('#md-alert', 'Enter'); await p.keyboard.press('Escape'); };
  try {
    { // 1 BTC from $50,000 to $40,000 lost $10,000, not 20% of today's $40,000
      const { ctx, f, tab } = await open({ cpt_bag: { BTC: 1 } }), p = await tab();
      f.BN('BTC', 40000, -20, { vol: 9e10 });
      const text = await p.waitForFunction(() => /10,000/.test(document.getElementById('bagPnlVal').textContent) && document.getElementById('bagPnlVal').textContent, null, { timeout: 8000 }).then(h => h.jsonValue()).catch(() => p.textContent('#bagPnlVal'));
      check(text === '−$10,000.00 (−20.00%)', `My bag's 24 h change: ${text}`);
      f.BN('BTC', 75000, 50, { vol: 9e10 });
      await p.waitForFunction(() => /\+/.test(document.getElementById('bagPnlVal').textContent), null, { timeout: 8000 }).catch(() => {});
      check(await p.textContent('#bagPnlVal') === '+$25,000.00 (+50.00%)', `My bag's 24 h gain: ${await p.textContent('#bagPnlVal')}`);
      await ctx.close();
    }
    { // an alert fires when the price reaches it from below or from above, once, and not before
      const { ctx, f, tab } = await open(), p = await tab(), left = async () => JSON.stringify(await saved(p, 'cpt_alerts')), fired = n => p.waitForFunction(k => (document.body.innerText.match(/BTC crossed/g) || []).length >= k, n, { timeout: 5000 }).then(() => true, () => false);
      f.BN('BTC', 50000, 0); await p.waitForTimeout(300);
      await alertAt(p, 'BTC', 50100); f.BN('BTC', 50050, 0.1); await p.waitForTimeout(400);
      check(await left() === '{"BTC":50100}', `alert before the price reached it: ${await left()}`);
      f.BN('BTC', 50200, 0.4); check(await fired(1) && await left() === '{}', 'no alert when the price rose through it');
      await alertAt(p, 'BTC', 50150); f.BN('BTC', 50100, 0.2); await p.waitForTimeout(500);
      check(await left() === '{}', 'no alert when the price fell through it');
      await ctx.close();
    }
    { // two tabs: each edit keeps the other's
      const { ctx, tab } = await open({ cpt_bag: { BTC: 1 }, cpt_watch: ['BTC'] }), a = await tab(), b = await tab();
      await type(b, 'SOL', 7); await alertAt(b, 'BTC', 60000);
      await b.click('[data-action=toggle-fav][data-sym=SOL]');
      await a.waitForFunction(() => document.querySelector('.bag-input[data-sym=SOL]').value === '7', null, { timeout: 5000 }).catch(() => issues.push("the first tab doesn't show what the second one saved"));
      await type(a, 'ETH', 5); await alertAt(a, 'ETH', 2000);
      await a.click('[data-action=toggle-fav][data-sym=ETH]');
      check(JSON.stringify(await saved(a, 'cpt_bag')) === '{"BTC":1,"SOL":7,"ETH":5}', `holdings from both tabs: ${JSON.stringify(await saved(a, 'cpt_bag'))}`);
      check(JSON.stringify(await saved(a, 'cpt_alerts')) === '{"BTC":60000,"ETH":2000}', `alerts from both tabs, saved with Enter: ${JSON.stringify(await saved(a, 'cpt_alerts'))}`);
      check((await saved(a, 'cpt_watch')).sort().join() === 'BTC,ETH,SOL', `stars from both tabs: ${await saved(a, 'cpt_watch')}`);
      // an amount half-typed in one tab isn't saved because the other tab saved something
      const box = '.bag-input[data-sym=BTC]';
      await a.bringToFront(); await a.click('[data-sector=BAG]'); await a.click(box); await a.press(box, 'Control+A'); await a.keyboard.type('25');
      await b.evaluate(() => document.querySelector('[data-action=toggle-fav][data-sym=ETH]').click());
      await a.waitForTimeout(400);
      check((await saved(a, 'cpt_bag')).BTC === 1, `a half-typed amount was saved: ${(await saved(a, 'cpt_bag')).BTC}`);
      await a.keyboard.type('000'); await a.keyboard.press('Tab');
      await a.waitForTimeout(400);
      check((await saved(a, 'cpt_bag')).BTC === 25000, `amount typed while the other tab saved: ${(await saved(a, 'cpt_bag')).BTC}, expected 25000`);
      check(await a.getAttribute('[data-action=toggle-fav][data-sym=ETH]', 'aria-pressed') === 'false', "the star taken off in the other tab still shows after leaving the box");
      // Clear holdings asks first
      let asked = 0, answer = false;
      a.on('dialog', d => { asked++; return answer ? d.accept() : d.dismiss(); });
      await a.evaluate(() => document.querySelector('[data-action=reset-bag]').click());
      check(asked === 1 && Object.keys(await saved(a, 'cpt_bag')).length === 3, 'Clear holdings: "Cancel" must keep everything');
      answer = true; await a.evaluate(() => document.querySelector('[data-action=reset-bag]').click());
      check(asked === 2 && Object.keys(await saved(a, 'cpt_bag')).length === 0, 'Clear holdings: "OK" clears');
      await ctx.close();
    }
    { // storage full: says so, keeps the amount on screen
      const { ctx, tab } = await open(), p = await tab();
      await p.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
      await type(p, 'BTC', 2); await type(p, 'ETH', 3);
      await p.waitForTimeout(300);
      check(/Not saved/.test(await p.evaluate(() => document.body.innerText)), 'no message when the browser cannot store');
      check(await p.inputValue('.bag-input[data-sym=BTC]') === '2', 'an amount typed while storage is full disappears from the page');
      await ctx.close();
    }
    { // a coin from "+ Show ~100 more Binance pairs" comes back with the page
      const t = { symbol: 'PNUTUSDT', lastPrice: '0.5', priceChangePercent: '3', highPrice: '0.6', lowPrice: '0.4', quoteVolume: '9000000', closeTime: Date.now() };
      const route = r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([t]) });
      const { ctx, f, tab } = await open({ cpt_bag: { PNUT: 10000 } }, { route, socketDelay: 700 }), p = await tab();
      await p.waitForFunction(() => /5,000/.test(document.getElementById('bagTotalVal').textContent), null, { timeout: 8000 }).catch(() => {});
      check(/5,000/.test(await p.textContent('#bagTotalVal')), `holdings in an extra pair after a reload: ${await p.textContent('#bagTotalVal')}`);
      // its price call was answered before the socket opened: the pair must still be asked for, and move
      for (let i = 0; i < 30 && !f.asked.some(([ex, m]) => ex === 'BN' && /pnutusdt/.test(m)); i++) await p.waitForTimeout(100);
      check(f.asked.some(([ex, m]) => ex === 'BN' && /SUBSCRIBE.*pnutusdt/.test(m)), 'an extra pair is not asked for when the socket opens late');
      f.BN('PNUT', 0.7, 40);
      await p.waitForFunction(() => /7,000/.test(document.getElementById('bagTotalVal').textContent), null, { timeout: 5000 }).catch(() => {});
      check(/7,000/.test(await p.textContent('#bagTotalVal')), `an extra pair's live price: ${await p.textContent('#bagTotalVal')}`);
      await ctx.close();
    }
  } catch (e) { issues.push(e.message.split('\n')[0]); } finally { await browser.close(); }
  console.log(`saved data: ISSUES (${issues.length}): ${issues.join('\n')}`);
  process.exitCode = issues.length ? 1 : 0;
})();
