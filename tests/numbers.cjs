// Part of the QA suite (see tests/README.md). Figures a visitor reads, with stand-in price feeds: a busy coin price
// changes at most once a second, the "Latest price" time belongs to the price shown, very small prices are shown whole
// at 390 px and Bitcoin's at 320 px, the converter never prints "5e-8" and starts at a readable amount, added Binance pairs have no market cap or rank
// and come last, the price-gap list leaves out rounded quotes and cuts nothing, widgets draw a labelled 7-day line and their builder opens.
// Usage: node tests/numbers.cjs [base-url]
const { chromium } = require('playwright');
const { feeds } = require('./fixtures/fake-feeds.cjs');
const B = process.argv[2] || 'http://localhost:8788';
const issues = []; const check = (ok, msg) => { if (!ok) issues.push(msg); };
const json = body => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
const PAIRS = [['AAAX', 9e9], ['BBBX', 5e8], ['CCCX', 6e6]];
(async () => {
  const b = await chromium.launch();
  const open = async (path, width, wait) => {
    const ctx = await b.newContext({ viewport: { width, height: 844 }, locale: 'en-US' }), f = await feeds(ctx);
    // Binance: every pair's 24 h figures (the "+ Show ~100 more" button) and 7 days of candles rising 1%, then falling 2%.
    await ctx.route(/data-api\.binance\.vision\/api\/v3\/(ticker\/24hr$|uiKlines)/, r => r.fulfill(json(/uiKlines/.test(r.request().url())
      ? Array.from({ length: 43 }, (_, i) => [0, '0', '0', '0', String(i < 21 ? 50000 + i * 25 : 50500 - (i - 21) * 50), '0'])
      : PAIRS.map(([s, vol]) => ({ symbol: s + 'USDT', lastPrice: '2', openPrice: '2', priceChangePercent: '1', highPrice: '2.1', lowPrice: '1.9', quoteVolume: String(vol), closeTime: Date.now() })))));
    const p = await ctx.newPage(); p.on('pageerror', e => issues.push(`${path} at ${width} px: pageerror: ${e.message}`));
    await p.goto(B + path); if (!/embed|convert/.test(path)) await p.waitForFunction(() => window.CPT);
    for (let i = 0; i < 100 && !wait.every(ex => f.socks[ex]); i++) await p.waitForTimeout(100);
    return { ctx, f, p };
  };
  const whole = p => p.evaluate(() => [...document.querySelectorAll('.ex-strip dd')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.id + ' ' + e.textContent).join(', '));

  { // A busy price
    const { ctx, f, p } = await open('/coin/btc/', 390, ['BN', 'KR']);
    f.BN('BTC', 50000, 1, { vol: 2e9 }); await p.waitForTimeout(1500);
    await p.evaluate(() => { window.__seen = []; new MutationObserver(() => { const t = document.getElementById('cpPrice').textContent; if (window.__seen.at(-1)?.t !== t) window.__seen.push({ t, at: performance.now() }); }).observe(document.getElementById('cpPrice'), { childList: true, subtree: true, characterData: true }); });
    for (let i = 1; i <= 40; i++) { f.BN('BTC', 50000 + i * 3, 1, { vol: 2e9 }); await p.waitForTimeout(100); }
    await p.waitForTimeout(1300);
    const s = await p.evaluate(() => ({ seen: window.__seen, now: document.getElementById('cpPrice').textContent }));
    check(s.seen.length >= 3 && s.seen.length <= 7, `the coin price changed ${s.seen.length} times in about 5 s of trades every 0.1 s`);
    check(s.now === '$50,120.00', `the last trade is not shown: ${s.now}`);
    check(!(await whole(p)), `cut exchange price at 390 px: ${await whole(p)}`);
    // Another exchange's quote replaces the number without rolling it: nothing moved.
    f.CB('BTC', 50200, 1.4, { vol: 1e6 }); await p.waitForTimeout(1500);
    const roll = await p.evaluate(() => document.getElementById('cpPrice').textContent + ' ' + document.querySelectorAll('#cpPrice .roll-up, #cpPrice .roll-down').length);
    check(roll === '$50,200.00 0', `a quote from another exchange rolled the digits like a move: ${roll}`);
    await ctx.close();
  }
  { // A quiet coin, a very small price, its converter
    const { ctx, f, p } = await open('/coin/mog/', 390, ['BN', 'CB', 'KR']);
    f.KR('MOG', 6e-8, 1, { vol: 1e5 }); f.CB('MOG', 5e-8, 1, { vol: 1e4 }); await p.waitForTimeout(1400);
    const at = () => p.textContent('#cpSource'); const t0 = await at();
    check(/^Latest price: Coinbase, \d{1,2}:\d\d:\d\d\s[AP]M$/.test(t0), `time of the price: "${t0}"`);
    for (let i = 0; i < 6; i++) { f.BN('BTC', 50000 + i, 1); await p.waitForTimeout(500); }
    check(await at() === t0, `a Bitcoin trade moved the time of MOG's price: "${t0}" to "${await at()}"`);
    check(await p.textContent('#cpEx-CB') === '$0.0000000500' && await p.textContent('#cpEx-KR') === '$0.0000000600' && !(await whole(p)), `MOG's exchange prices: ${await p.textContent('.ex-strip')} cut: ${await whole(p)}`);
    check(await p.textContent('#cp-spread') === 'Rounded prices', `two one-digit prices give a spread of ${await p.textContent('#cp-spread')}`);
    const cv = () => p.evaluate(() => ['cvA', 'cvB'].map(i => document.getElementById(i).value));
    check((await cv())[0] === '1000000' && Math.abs((await cv())[1] - .05) < 1e-9, `MOG converter starts at ${await cv()}`);
    await p.fill('#cvA', '1'); check((await cv())[1] === '0.00000005', `1 MOG converts to ${(await cv())[1]}`);
    await ctx.close();
  }
  { // The converter's starting amount belongs to the coin, and the widget builder opens from its own file
    const { ctx, p } = await open('/convert/?from=pepe', 390, ['BN']);
    const a = () => p.inputValue('#cvA'); check(await a() === '1000000', `/convert/ from PEPE starts at ${await a()}`);
    await p.selectOption('#cvFrom', 'BTC'); check(await a() === '1', `1,000,000 carried over from PEPE to BTC: ${await a()}`);
    await p.goto(B + '/coin/btc/'); await p.waitForFunction(() => window.CPT); await p.click('.hero-actions [data-action=open-widget]');
    await p.waitForSelector('#wgLayout', { timeout: 8000 }).catch(() => issues.push('the widget builder did not open on a coin page'));
    check(/layout=single&coins=BTC/.test(await p.inputValue('#wgEmbedCode').catch(() => '')), 'the widget builder made no snippet for BTC');
    await ctx.close();
  }
  { // Bitcoin on the smallest phone
    const { ctx, f, p } = await open('/coin/btc/', 320, ['BN', 'CB', 'KR']);
    f.CB('BTC', 100060.12, 1); f.BN('BTC', 100000.5, 1); f.KR('BTC', 100040.7, 1); await p.waitForTimeout(1400);
    check(!(await whole(p)) && /100,060\.12/.test(await p.textContent('.ex-strip')), `cut exchange price at 320 px: ${await whole(p)}`);
    await ctx.close();
  }
  { // Added pairs and the price gaps
    const { ctx, f, p } = await open('/', 320, ['BN', 'CB', 'KR']);
    const ranks = () => p.evaluate(() => [...document.querySelectorAll('#tableBody tr')].map(r => r.dataset.sym + r.querySelector('.col-rank').textContent).join());
    await p.click('#showAllBtn'); await p.waitForTimeout(300); const before = await ranks();
    await p.evaluate(() => document.querySelector('[data-action=expand]').click());
    await p.waitForFunction(() => window.CPT.state.coins.has('AAAX'), null, { timeout: 5000 }).catch(() => issues.push('the pairs were not added'));
    await p.waitForTimeout(300); const after = await ranks();
    check(after === before + ',AAAX—,BBBX—,CCCX—', `ranks after adding pairs: …${after.slice(-60)}`);
    check(await p.evaluate(() => document.getElementById('mcap-AAAX').textContent) === '—', 'an added pair shows a market cap');
    for (const dir of ['first', 'second']) {
      await p.evaluate(() => document.querySelector('th[data-sort="mcap"] button').click()); await p.waitForTimeout(400);
      check(/AAAX—,BBBX—,CCCX—$/.test(await ranks()), `sorted by market cap (${dir} press), the added pairs are not last: …${(await ranks()).slice(-60)}`);
    }
    f.CB('USDT', 1, 0);
    const gap = (sym, lo, hi) => { f.BN(sym, lo, 1); f.CB(sym, hi, 1); };
    gap('BTC', 50000, 50100); gap('ETH', 1500, 1512); gap('SOL', 1.6381, 1.6784); gap('ADA', .11934, .12045); gap('XRP', .8, .801); gap('LINK', 8, 8.001);
    f.KR('MOG', 6e-8, 1); f.CB('MOG', 5e-8, 1);
    await p.waitForFunction(() => document.querySelectorAll('.gap-row:not(.gap-wait) .gap-where').length === 10, null, { timeout: 20000 }).catch(() => issues.push('the price-gap list never showed five coins'));
    const g = await p.evaluate(() => ({ h: document.getElementById('gapList').offsetHeight, min: parseInt(getComputedStyle(document.getElementById('gapList')).minHeight), over: document.documentElement.scrollWidth - innerWidth,
      rows: [...document.querySelectorAll('.gap-row')].map(r => ({ sym: r.querySelector('.gap-sym').textContent, pct: parseFloat(r.querySelector('.gap-pct').textContent),
        lines: [...r.querySelectorAll('.gap-where')].map(e => e.textContent), cut: [...r.querySelectorAll('.gap-where')].some(e => e.scrollWidth > e.clientWidth + 1 || e.offsetHeight > 24) })) }));
    check(g.rows.map(r => r.sym).join() === 'SOL,ADA,ETH,BTC,XRP', `price-gap rows: ${g.rows.map(r => r.sym)}`);
    check(g.rows.every(r => /^Lowest: Binance /.test(r.lines[0]) && /^Highest: Coinbase /.test(r.lines[1]) && !r.cut), `price-gap lines at 320 px: ${JSON.stringify(g.rows)}`);
    check(g.rows.every(r => { const [a, c] = r.lines.map(l => +l.replace(/^.*\$|,/g, '')); return Math.abs((c / a - 1) * 100 - r.pct) < .02; }), `a gap's percentage doesn't match its two prices: ${JSON.stringify(g.rows)}`);
    check(Math.abs(g.h - g.min) <= 4 && g.over <= 0, `price-gap list: ${g.h} px, ${g.min} px reserved, ${g.over} px of sideways scroll`);
    await ctx.close();
  }
  { // Widgets
    const { ctx, p } = await open('/embed/?layout=grid&coins=BTC,ETH,SOL,TAO&theme=light', 700, ['BN']);
    await p.waitForFunction(() => document.querySelectorAll('[data-wg-spark] polyline').length === 4, null, { timeout: 8000 }).catch(() => issues.push('widget: no 7-day lines'));
    const w = await p.evaluate(() => [...document.querySelectorAll('[data-wg-spark]')].map(e => e.textContent.trim() + ' ' + (e.querySelector('polyline')?.getAttribute('stroke') || 'none') + (e.closest('a').scrollWidth > e.closest('a').clientWidth + 1 ? ' cut' : '')));
    check(w.length === 4 && w.every(x => x === '7d var(--down)'), `widget lines (a coin that fell over 7 days): ${w.join(' | ')}`);
    await ctx.close();
  }
  console.log(`numbers: ISSUES (${issues.length})`, issues.join('\n')); process.exitCode = issues.length ? 1 : 0; await b.close();
})().catch(e => { console.log(`numbers: ISSUES (${issues.length + 1})`, issues.concat(e.message).join('\n')); process.exit(1); });
