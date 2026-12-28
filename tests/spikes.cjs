// Part of the QA suite (see tests/README.md). Coin pages: spike check (assets/spikes.js).
// Unit checks on made-up minutes: a jump on one exchange only is marked with the other exchanges' prices; a move
// every exchange made is not, even when one exchange's candle lands a minute later; a steady premium on one
// exchange, a quiet market catching up, and a jump under the threshold are not marked. Then in the browser, with the
// exchanges' minute candles replayed: nothing is read before the box comes into view, the replayed one-exchange
// spike is marked with Binance's and Kraken's prices, the market-wide move is listed as a real move, a higher
// threshold redraws without a new request, and there is no sideways scroll at 375 px in each of the three themes.
// Usage: node tests/spikes.cjs [base-url]
const fs = require('node:fs'); const vm = require('node:vm'); const path = require('node:path');
const issues = []; const check = (ok, msg) => { if (!ok) issues.push(msg); };
const SRC = fs.readFileSync(path.join(__dirname, '../assets/spikes.js'), 'utf8');

// 1. The comparison without a browser.
const ctx = { self: {}, window: {}, document: { getElementById: () => null } }; vm.createContext(ctx);
vm.runInContext(SRC, ctx);
const { analyze } = ctx.self.cptSpikes;
const MIN = 60e3, T0 = Date.UTC(2026, 11, 2, 12, 0);
// flat(p, n, edit): n minutes at price p as [t, o, h, l, c], with edit(i, row) changing single minutes.
const flat = (p, n = 30, edit = () => {}) => Array.from({ length: n }, (_, i) => { const r = [T0 + i * MIN, p, p * 1.001, p * 0.999, p]; edit(i, r); return r; });
const spikeAt = (i, h) => (j, r) => { if (j === i) r[2] = h; };
let r = analyze({ BN: flat(100), CB: flat(100, 30, spikeAt(15, 106)), KR: flat(100) }, 0.03);
check(r.spikes.length === 1 && r.spikes[0].ex === 'CB' && r.spikes[0].side === 'high' && r.spikes[0].t === T0 + 15 * MIN, `one-exchange spike: ${JSON.stringify(r.spikes)}`);
check(r.spikes[0] && Math.abs(r.spikes[0].gap - (106 / 100.1 - 1)) < 1e-9 && r.spikes[0].others.BN && r.spikes[0].others.KR && !r.spikes[0].others.CB, `spike gap and other exchanges: ${JSON.stringify(r.spikes[0])}`);
check(r.checked === 30 && r.moves.length === 0, `checked ${r.checked}, moves ${JSON.stringify(r.moves)}`);
check(analyze({ BN: flat(100), CB: flat(100, 30, spikeAt(15, 106)), KR: flat(100) }, 0.07).spikes.length === 0, 'a 6% spike was marked at a 7% threshold');
// A drop on one of two exchanges.
r = analyze({ BN: flat(100, 30, (j, x) => { if (j === 9) x[3] = 94; }), KR: flat(100) }, 0.03);
check(r.spikes.length === 1 && r.spikes[0].ex === 'BN' && r.spikes[0].side === 'low' && r.spikes[0].price === 94, `one-exchange drop: ${JSON.stringify(r.spikes)}`);
// The market moves 5% at minute 15; Coinbase's candle shows it a minute later.
const step = at => (j, x) => { if (j >= at) { x[1] = j === at ? 100 : 105; x[2] = 105.1; x[3] = j === at ? 99.9 : 104.9; x[4] = 105; } };
r = analyze({ BN: flat(100, 30, step(15)), CB: flat(100, 30, step(16)), KR: flat(100, 30, step(15)) }, 0.03);
check(r.spikes.length === 0, `a market-wide move was marked as a spike: ${JSON.stringify(r.spikes)}`);
check(r.moves.length >= 1 && r.moves.some(m => m.t === T0 + 15 * MIN && m.exs.includes('BN') && m.exs.includes('KR')), `market move not listed: ${JSON.stringify(r.moves)}`);
// Kraken trades at a steady 4% premium: not a spike.
r = analyze({ BN: flat(100), CB: flat(100), KR: flat(104) }, 0.03);
check(r.spikes.length === 0, `a steady premium was marked: ${JSON.stringify(r.spikes)}`);
// Kraken is quiet for 20 minutes while the others climb 5%, then trades at the others' price: catching up, not a spike.
const climb = (j, x) => { const p = 100 + Math.min(j, 20) * 0.25; x[1] = p; x[2] = p * 1.001; x[3] = p * 0.999; x[4] = p; };
r = analyze({ BN: flat(100, 30, climb), CB: flat(100, 30, climb), KR: flat(100, 30, climb).filter((x, j) => j < 2 || j > 22) }, 0.03);
check(r.spikes.length === 0, `catching up after a quiet spell was marked: ${JSON.stringify(r.spikes)}`);
// Minutes with only one exchange trading are not judged.
r = analyze({ BN: flat(100, 30, spikeAt(5, 120)), CB: flat(100).filter((x, j) => j !== 5 && j !== 4 && j !== 6) }, 0.03);
check(r.spikes.length === 0 && r.checked === 27, `a minute with one exchange was judged: ${r.checked} ${JSON.stringify(r.spikes)}`);
// Binance jumps 4% and stays there; Coinbase and Kraken trade at the new level three minutes later: not a glitch.
const hold = lag => (j, x) => { if (j >= 15 + lag) { x[1] = j === 15 + lag ? 100 : 104; x[2] = 104.1; x[3] = j === 15 + lag ? 99.9 : 103.9; x[4] = 104; } };
r = analyze({ BN: flat(100, 30, hold(0)), CB: flat(100, 30, hold(3)), KR: flat(100, 30, hold(3)) }, 0.03);
check(r.spikes.length === 0, `a jump that held was marked as a glitch: ${JSON.stringify(r.spikes)}`);
// In a sell-off Binance wicks 6% down and comes back to -2.5% while the others fall 2.5%: marked, saying the others fell too.
const fall = (j, x) => { if (j >= 15) { x[1] = j === 15 ? 100 : 97.5; x[2] = j === 15 ? 100.1 : 97.6; x[3] = 97.4; x[4] = 97.5; } };
r = analyze({ BN: flat(100, 30, (j, x) => { fall(j, x); if (j === 15) x[3] = 94; }), CB: flat(100, 30, fall), KR: flat(100, 30, fall) }, 0.03);
check(r.spikes.length === 1 && r.spikes[0].ex === 'BN' && r.spikes[0].side === 'low' && Math.abs(r.spikes[0].also - 0.026) < 0.001, `wick deeper than a real fall: ${JSON.stringify(r.spikes)}`);
console.log('unit: spike comparison checked');

// 2. The page, with the exchanges' minute candles replayed.
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://localhost:8788';
const seen = [];
// 720 finished minutes ending a minute ago at $60,000; Coinbase spikes to $62,400 (4%) 100 minutes ago; every
// exchange steps up 3.5% 50 minutes ago and stays there.
function replay() {
  const end = Math.floor(Date.now() / MIN) * MIN - MIN, rows = [];
  for (let i = 719; i >= 0; i--) {
    const t = end - i * MIN, p = i < 50 ? 62100 : 60000;
    rows.push({ t, o: i === 50 ? 60000 : p, h: i === 50 ? 62110 : p + 5, l: p - 5, c: i === 50 ? 62100 : p });
  }
  return { rows, spikeT: end - 100 * MIN, moveT: end - 50 * MIN };
}
function routes(page, R, hits) {
  const cb = (t, x) => (t === R.spikeT ? { ...x, h: 62400 } : x);
  page.route(/data-api\.binance\.vision\/api\/v3\/klines\?.*interval=1m/, route => { hits.push('BN');
    route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(R.rows.map(x => [x.t, String(x.o), String(x.h), String(x.l), String(x.c), '10', x.t + MIN - 1, '600000', 50, '5', '300000', '0'])) }); });
  page.route(/api\.exchange\.coinbase\.com\/products\/[^/]+\/candles\?granularity=60/, route => { hits.push('CB');
    const u = new URL(route.request().url()), s = Date.parse(u.searchParams.get('start')), e = Date.parse(u.searchParams.get('end'));
    route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(R.rows.filter(x => x.t >= s && x.t <= e).reverse().map(x => { x = cb(x.t, x); return [x.t / 1000, x.l, x.h, x.o, x.c, 3]; })) }); });
  page.route(/api\.kraken\.com\/0\/public\/OHLC\?.*interval=1(&|$)/, route => { hits.push('KR');
    route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: [], result: { XXBTZUSD: R.rows.map(x => [x.t / 1000, String(x.o), String(x.h), String(x.l), String(x.c), String(x.c), '2', 12]), last: R.rows[R.rows.length - 1].t / 1000 } }) }); });
}
(async () => {
  const br = await chromium.launch();
  const p = await (await br.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  const R = replay(), hits = [];
  p.on('pageerror', e => issues.push(`pageerror: ${e.message}`));
  await routes(p, R, hits);
  await p.goto(B + '/coin/btc/'); await p.waitForTimeout(2500);
  check(hits.length === 0, `minute candles read before the box came into view: ${hits.join(', ')}`);
  await p.locator('#spikesOut').scrollIntoViewIfNeeded();
  await p.waitForFunction(() => /Checked [\d,]+ minutes/.test(document.getElementById('spikesOut').textContent), null, { timeout: 20000 })
    .catch(() => issues.push('spike check never finished in 20 s'));
  const text = () => p.evaluate(() => document.getElementById('spikesOut').textContent.replace(/\s+/g, ' '));
  const t1 = await text();
  const rows = await p.evaluate(() => [...document.querySelectorAll('#spikesOut tbody tr')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
  check(/Checked 7\d\d minutes of BTC trading on Coinbase, Binance and Kraken/.test(t1), `summary: ${t1.slice(0, 200)}`);
  check(/1 spike on one exchange only/.test(t1) && rows.length === 1, `spike line: ${t1.slice(0, 400)}`);
  check(rows[0] && /Coinbase/.test(rows[0]) && /High \$62,400\.00, 4\.0% above the others/.test(rows[0]) && /Binance \$59,995\.00 to \$60,005\.00/.test(rows[0]) && /Kraken/.test(rows[0]), `spike row: ${rows[0]}`);
  check(/Real moves of that size, seen on more than one exchange: [^;]*\(3\.5%, Coinbase, Binance and Kraken\)/.test(t1), `market move: ${t1.slice(-500)}`);
  seen.push(rows[0] || 'no row');
  const before = hits.length;
  await p.selectOption('#spikesMin', '5');
  await p.waitForTimeout(300);
  const t2 = await text();
  check(/No one-exchange spikes of that size\. The furthest any exchange went beyond the others was 4\.0% \(Coinbase's high/.test(t2) && /No minute moved that much/.test(t2), `5% threshold: ${t2.slice(0, 500)}`);
  check(hits.length === before, 'changing the threshold fetched again');
  await p.click('#spikesForm button[type=submit]'); await p.waitForTimeout(800);
  await p.waitForFunction(n => document.querySelectorAll('#spikesOut tbody tr').length === 0 && /Checked/.test(document.getElementById('spikesOut').textContent), null, { timeout: 15000 }).catch(() => {});
  check(hits.length > before, 'Check again did not read the exchanges again');

  for (const theme of ['light', 'kali', 'parrot']) {
    const m = await (await br.newContext({ viewport: { width: 375, height: 812 } })).newPage();
    m.on('pageerror', e => issues.push(`pageerror (${theme}, 375): ${e.message}`));
    await m.addInitScript(t => { try { localStorage.setItem('cpt_theme', t); } catch (_) {} }, theme);
    await routes(m, R, []);
    await m.goto(B + '/coin/btc/'); await m.locator('#spikesOut').scrollIntoViewIfNeeded();
    await m.waitForFunction(() => document.querySelectorAll('#spikesOut tbody tr').length === 1, null, { timeout: 20000 }).catch(() => issues.push(`spike row never showed at 375 px (${theme})`));
    check(await m.getAttribute('html', 'data-theme') === theme, `theme ${theme} not applied`);
    check(await m.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `sideways scroll at 375 px (${theme})`);
    const col = await m.evaluate(() => { const s = getComputedStyle(document.querySelector('#spikesOut .tm-line')); return [s.color, getComputedStyle(document.body).backgroundColor]; });
    check(col[0] !== col[1], `spike text has the page's background colour (${theme}): ${col}`);
    if (theme === 'light') { // the reserved height should hold the no-spike answer, so nothing below it moves
      await m.selectOption('#spikesMin', '5'); await m.waitForTimeout(300);
      const [need, have] = await m.evaluate(() => { const e = document.getElementById('spikesOut'), r = e.cloneNode(true); r.removeAttribute('id');
        r.style.minHeight = '0'; e.after(r); const h = r.offsetHeight; r.remove(); return [h, parseInt(getComputedStyle(e).minHeight)]; });
      check(need <= have + 24 && need >= have - 60, `spike box needs ${need}px at 375 px with no spikes, ${have}px reserved (too little moves the page, too much leaves a gap)`);
      seen.push(`no-spike answer at 375 px: ${need}/${have}px`);
      await m.selectOption('#spikesMin', '3'); await m.waitForTimeout(300);
    }
    await m.screenshot({ path: path.join(process.env.TMPDIR || '/tmp', `cpt-spikes-${theme}-375.png`), fullPage: false });
    await m.context().close();
  }

  console.log('ISSUES (' + issues.length + ')', issues.join('\n'), seen.length ? '| ' + seen.join(' | ') : '');
  process.exitCode = issues.length ? 1 : 0; await br.close();
})().catch(e => { console.error(e); process.exit(1); }); // exit: an open browser would keep a failed check running
