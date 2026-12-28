// Part of the QA suite (see tests/README.md). Usage: node tests/next-steps.cjs [base-url]
// The next step on every page works: any two coins race, "Set BTC alert" opens the alert box, "See these coins live"
// lands on the filtered list, the comparison chart ends where the table says, and the footer lists the coin lists.
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://localhost:8788';
// Chrome reports a page-to-page transition that automated clicks skipped as an error; it is not one of the page's.
const VT_SKIP = /Transition was (aborted because of invalid state|skipped)/;
const issues = [], seen = [], check = (ok, m) => { if (!ok) issues.push(m); };
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'en-US' })).newPage();
  await p.routeWebSocket(/^wss:\/\/ws\.kraken\.com\//, () => {}); p.on('pageerror', e => { if (!VT_SKIP.test(e.message)) issues.push(`pageerror: ${e.message}`); });
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  // Any two coins, not only the 20 fixed pairs
  await p.goto(B + '/compare/', { waitUntil: 'load' });
  check(await wide() <= 0, '/compare/ scrolls sideways');
  await p.selectOption('.cmp-form select >> nth=0', 'sui'); await p.selectOption('.cmp-form select >> nth=1', 'apt');
  await Promise.all([p.waitForURL(/\/race\//), p.click('.cmp-form button')]);
  await p.waitForFunction(() => document.querySelectorAll('#raceLanes > *').length === 2, null, { timeout: 15000 }).catch(() => {});
  const lanes = await p.$$eval('#raceLanes > *', l => l.map(e => e.textContent.replace(/\s+/g, ' ')).join(' | '));
  check(/SUI/.test(lanes) && /APT/.test(lanes), `Sui and Aptos did not race: ${lanes}`); seen.push(new URL(p.url()).search);
  // The same coin twice still gives a race
  await p.goto(B + '/race/?c=btc&c=btc', { waitUntil: 'load' }); await p.waitForTimeout(800);
  check(await p.$$eval('#raceLanes > *', l => l.length) === 2, 'one coin picked twice does not race');
  // The chart ends where the table's 1-year row says
  await p.goto(B + '/compare/btc-vs-eth/', { waitUntil: 'load' });
  const c = await p.evaluate(() => {
    const row = [...document.querySelectorAll('.compare-table tr')].find(r => r.querySelector('th')?.textContent === '1 year');
    const box = document.querySelector('.cmp-plot').getBoundingClientRect();
    return { keys: [...document.querySelectorAll('.cmp-keys strong')].map(e => e.textContent), row: [...row.querySelectorAll('.chg-pill')].map(e => e.textContent), h: box.height, w: box.width,
      points: [...document.querySelectorAll('.cmp-plot [class^=line]')].map(e => e.getAttribute('d').split('L').length) };
  });
  check(c.keys.join() === c.row.join(), `chart ${c.keys} but table ${c.row}`);
  check(c.h > 150 && c.w > 200 && c.points.every(n => n > 50 && n < 56), `chart size or points: ${JSON.stringify(c)}`);
  check(await wide() <= 0, 'the comparison page scrolls sideways'); seen.push(`chart ${c.keys}`);
  // Alert links open the box on the coin's page
  for (const from of ['/compare/btc-vs-eth/', '/sector/ai/', '/market/', '/convert/']) {
    await p.goto(B + from, { waitUntil: 'load' });
    const link = p.locator('main a[href$="#price-alert"]').first(), name = (await link.textContent()).trim();
    check(/^Set [A-Z0-9]+ alert$/.test(name), `${from}: alert link reads "${name}"`);
    await Promise.all([p.waitForURL(/#price-alert$/), link.click()]); await p.waitForTimeout(900);
    const r = await p.evaluate(() => { const d = document.getElementById('price-alert'), y = d.getBoundingClientRect().top; return { open: d.open, y: Math.round(y) }; });
    check(r.open && r.y > -60 && r.y < 500, `${from}: ${name} did not open the alert box: ${JSON.stringify(r)}`);
  }
  // A sector's live list
  await p.goto(B + '/sector/ai/', { waitUntil: 'load' });
  const live = p.locator('.hero-actions a').first(), want = +/\d+/.exec(await live.textContent())[0];
  await Promise.all([p.waitForURL(/sector=AI/), live.click()]); await p.waitForTimeout(1500);
  const s = await p.evaluate(() => ({ rows: document.querySelectorAll('#tableBody tr[data-sym]').length, y: Math.round(document.getElementById('prices').getBoundingClientRect().top), on: document.querySelector('.chip.active').textContent.trim() }));
  check(s.rows === want && /^AI/.test(s.on), `the button says ${want} coins, the list has ${s.rows} (${s.on})`);
  check(s.y > 0 && s.y < 420, `the filtered list starts at ${s.y} px, off the first screen`); seen.push(`sector list at ${s.y} px`);
  // Coin lists in every footer
  for (const u of ['/', '/coin/btc/', '/trust/', '/heatmap/']) { await p.goto(B + u, { waitUntil: 'domcontentloaded' }); check(await p.$$eval('.site-footer a[href^="/sector/"]', l => l.length) >= 8, `${u}: no coin lists in the footer`); }
  console.log(`next steps: ISSUES (${issues.length})`, issues.join('\n'), '|', seen.join(' | '));
  process.exitCode = issues.length ? 1 : 0; await b.close();
})().catch(e => { console.log(`next steps: ISSUES (${issues.length + 1})`, issues.concat(e.message).join('\n')); process.exit(1); });
