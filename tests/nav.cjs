// Part of the QA suite (see tests/README.md). The five places on every page (scripts/lib/nav.mjs): the bar at the bottom of
// a phone screen, the menu, what each place does, the home page's Alerts section and the icon set. Stand-in price feeds.
//   node tests/nav.cjs [base]
const { chromium } = require('playwright');
const { readFileSync } = require('fs');
const { feeds } = require('./fixtures/fake-feeds.cjs');
const B = process.argv[2] || 'http://localhost:8788';
const PLACES = 'Prices,Watchlist,Alerts,Tools,Menu';
const PAGES = ['/', '/coin/btc/', '/heatmap/', '/convert/', '/market/', '/compare/', '/compare/btc-vs-eth/', '/sector/ai/', '/race/', '/widgets/', '/about/', '/trust/', '/brand/', '/accessibility/', '/404.html'];
const symbols = new Set([...readFileSync(__dirname + '/../assets/icons.svg', 'utf8').matchAll(/<symbol id="([a-z]+)"/g)].map(m => m[1]));
(async () => {
  const issues = [], b = await chromium.launch();
  const open = async (w, h, opts = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, ...opts });
    await ctx.addInitScript(() => localStorage.setItem('cpt_consent', 'denied'));
    const f = await feeds(ctx), p = await ctx.newPage();
    p.on('pageerror', e => { if (!/Transition was (aborted because of invalid state|skipped)/.test(e.message)) issues.push('pageerror: ' + e.message); }); // a browser notice, see tests/README.md
    return { ctx, f, p };
  };
  const phone = await open(360, 740, { isMobile: true, hasTouch: true }), p = phone.p;
  const bar = () => p.evaluate(() => { const r = document.querySelector('.mainnav').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight]; });

  // Every page: the same five labelled places at the bottom of the screen, the same menu links, no missing icon, no sideways scroll.
  let links = null;
  for (const path of PAGES) {
    await p.goto(B + path, { waitUntil: 'load' });
    const r = await p.evaluate(() => ({
      places: [...document.querySelectorAll('.mainnav > a, .mainnav summary')].map(x => x.textContent.trim()).join(),
      small: [...document.querySelectorAll('.mainnav > a, .mainnav summary')].filter(x => x.getBoundingClientRect().height < 44).length,
      menu: [...document.querySelectorAll('.menu-list a')].map(a => a.getAttribute('href').replace(/^\/#/, '#')).join(),
      icons: [...new Set([...document.querySelectorAll('.ico use')].map(u => u.getAttribute('href').split('#')[1]))],
      over: document.documentElement.scrollWidth - innerWidth
    }));
    links = links || r.menu;
    if (r.places !== PLACES) issues.push(`${path}: places are ${r.places}`);
    if (r.small) issues.push(`${path}: ${r.small} places are under 44 px high`);
    if (r.menu !== links) issues.push(`${path}: menu links differ from the home page: ${r.menu}`);
    const gone = r.icons.filter(n => !symbols.has(n)); if (gone.length) issues.push(`${path}: icons not in icons.svg: ${gone}`);
    if (r.over > 0) issues.push(`${path}: ${r.over} px of sideways scroll`);
    const [, bottom, h] = await bar(); if (bottom !== h) issues.push(`${path}: the bar ends at ${bottom}, not at the bottom of the screen (${h})`);
  }

  // The bar stays put when the header slides away, and the menu opens inside the screen.
  await p.goto(B + '/', { waitUntil: 'load' });
  for (const y of [300, 700, 1200]) { await p.evaluate(v => scrollTo(0, v), y); await p.waitForTimeout(150); }
  await p.waitForTimeout(350);
  if (!await p.evaluate(() => document.querySelector('.topbar').classList.contains('is-tucked') && document.querySelector('.topbar').getBoundingClientRect().bottom <= 0)) issues.push('home: the header did not slide away');
  { const [, bottom, h] = await bar(); if (bottom !== h) issues.push('home: the bar moved with the header'); }
  await p.click('.menu-pop > summary'); await p.waitForTimeout(500);
  const m = await p.locator('.menu-list').boundingBox(), top = (await bar())[0];
  if (!m || m.y < 0 || m.x < 0 || m.x + m.width > 360 || m.y + m.height > top) issues.push('home: the open menu does not fit above the bar: ' + JSON.stringify(m));
  await p.keyboard.press('Escape');

  // Watchlist shows only starred coins, Prices shows all again; /#watchlist does the same from another page.
  const rows = () => p.evaluate(() => [document.querySelector('.chip.active').dataset.sector, document.querySelectorAll('#tableBody tr[data-sym]').length].join());
  await p.click('.mainnav a[href="#watchlist"]'); await p.waitForTimeout(400);
  // A first visit has no starred coins: the message says how to add one, across the whole table.
  const none = await p.evaluate(() => { const e = document.querySelector('.empty-row'); return e ? [e.textContent, Math.round(e.getBoundingClientRect().width)] : []; });
  if (!/watchlist is empty/.test(none[0]) || none[1] < 280) issues.push('Watchlist on a first visit: ' + none);
  await p.click('.mainnav a[href="#prices"]'); await p.click('.star-btn[data-sym="BTC"]');
  await p.click('.mainnav a[href="#watchlist"]'); await p.waitForTimeout(400);
  if (!/^WATCH,[1-9]$/.test(await rows())) issues.push('Watchlist: ' + await rows());
  await p.click('.mainnav a[href="#prices"]'); await p.waitForTimeout(400);
  if (!/^ALL,\d\d/.test(await rows())) issues.push('Prices: ' + await rows());
  await p.goto(B + '/about/'); await p.click('.mainnav a[href="/#watchlist"]'); await p.waitForFunction(() => document.querySelector('.chip.active')?.dataset.sector === 'WATCH', null, { timeout: 5000 }).catch(async () => issues.push('/#watchlist from another page: ' + await rows()));

  // Back to all coins, then a reload: the address must not bring the Watchlist back.
  if (await p.getAttribute('.mainnav a[href="#watchlist"]', 'aria-current') !== 'page') issues.push('Watchlist is not marked as the current place');
  await p.click('[data-sector="ALL"]'); await p.reload({ waitUntil: 'load' });
  if (!/^ALL/.test(await rows())) issues.push('Prices after a reload: ' + await rows());

  // Typing in the search box far down the page brings the results on screen.
  await p.evaluate(() => scrollTo(0, 5000)); await p.waitForTimeout(300); await p.focus('#searchInput'); await p.keyboard.type('sol'); await p.waitForTimeout(500);
  const hit = await p.evaluate(() => { const r = document.querySelector('#row-SOL')?.getBoundingClientRect(); return r ? [Math.round(r.top), innerHeight] : []; });
  if (!(hit[0] > 40 && hit[0] < hit[1] / 2)) issues.push('search: the first result is off screen: ' + hit);
  await p.fill('#searchInput', ''); await p.waitForTimeout(300);

  // Alerts: pick a coin that isn't the first, save, see it in the list, remove it.
  await p.click('.mainnav a[href="#alerts"]');
  await p.waitForFunction(() => document.querySelectorAll('#alCoin option').length > 100, null, { timeout: 8000 }).catch(() => issues.push('Alerts: the coin list did not fill'));
  await p.selectOption('#alCoin', 'SOL'); await p.fill('#al-alert', '512'); await p.click('#alSave');
  let list = await p.textContent('#alertList');
  if (!/Solana \(SOL\) at \$512/.test(list) || await p.inputValue('#al-alert') !== '') issues.push('Alerts: after saving: ' + list);
  await p.selectOption('#alCoin', 'ETH'); await p.fill('#al-alert', '9000'); await p.press('#al-alert', 'Enter');
  if (await p.evaluate(() => localStorage.getItem('cpt_alerts')) !== '{"SOL":512,"ETH":9000}') issues.push('Alerts: saved with Enter: ' + await p.evaluate(() => localStorage.getItem('cpt_alerts')));
  await p.selectOption('#alCoin', 'SOL');
  if (!/replaces the one at \$512/.test(await p.textContent('#alNow'))) issues.push('Alerts: no note about the alert already set: ' + await p.textContent('#alNow'));
  await p.click('#alertList [data-sym="SOL"]');
  list = await p.textContent('#alertList');
  if (/SOL/.test(list) || !/ETH/.test(list)) issues.push('Alerts: after Remove: ' + list);

  // Coin pages: Alerts opens this coin's box and Tools goes to its tools; both on screen.
  await p.goto(B + '/coin/sol/', { waitUntil: 'load' });
  await p.evaluate(() => scrollTo(0, 4000)); await p.click('.mainnav a[href="#price-alert"]'); await p.waitForTimeout(700);
  if (!await p.evaluate(() => { const d = document.getElementById('price-alert'), y = d.getBoundingClientRect().top; return d.open && y >= 0 && y < innerHeight / 2; })) issues.push('coin page: Alerts did not open the box on screen');
  await p.click('.mainnav a[href="#tools"]'); await p.waitForTimeout(700);
  const t = await p.evaluate(() => { const g = document.querySelector('.tool-grid').getBoundingClientRect(); return [Math.round(g.top), document.querySelector('.topbar').getBoundingClientRect().bottom, document.querySelectorAll('.tool-grid a').length]; });
  if (t[0] < 0 || t[0] > 500 || t[2] !== 12) issues.push('coin page: Tools: ' + t);
  for (const id of await p.evaluate(() => [...document.querySelectorAll('.tool-grid a[href^="#"]')].map(a => a.getAttribute('href').slice(1)))) if (!await p.locator('#' + id).count()) issues.push('coin page: a tool links to a missing #' + id);
  // The first tap on a tool lands on its heading, although the sections above it were not drawn yet.
  for (const id of ['flow-h', 'ex-h', 'walls-h', 'tm-h']) {
    await p.goto(B + '/coin/sol/', { waitUntil: 'load' }); await p.waitForTimeout(300);
    await p.click(`.tool-grid a[href="#${id}"]`); await p.waitForTimeout(700);
    const y = await p.evaluate(i => Math.round(document.getElementById(i).getBoundingClientRect().top), id);
    if (y < 50 || y > 200) issues.push(`coin page: the first tap on #${id} left its heading at ${y} px`);
  }
  // Text at 200%: the five labels stay inside their own columns, and so do the menu items.
  await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await p.waitForTimeout(200);
  const wide = await p.evaluate(() => [...document.querySelectorAll('.mainnav > a, .menu-pop > summary')].filter(x => x.querySelector('span').getBoundingClientRect().width > innerWidth / 5).map(x => x.textContent.trim()));
  if (wide.length) issues.push('200% text: labels wider than their place: ' + wide);
  await p.click('.menu-pop > summary'); await p.waitForTimeout(500);
  const cut = await p.evaluate(() => [...document.querySelectorAll('.menu-list .menu-item')].filter(x => x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().right > innerWidth).map(x => x.textContent.trim()));
  if (cut.length) issues.push('200% text: menu items cut off: ' + cut);
  await phone.ctx.close();

  // The smallest phones: the two-row header slides away whole, and a jump up the page isn't covered by it.
  const small = await open(320, 640, { isMobile: true, hasTouch: true }), s = small.p;
  await s.goto(B + '/', { waitUntil: 'load' });
  for (const y of [300, 900, 2600]) { await s.evaluate(v => scrollTo(0, v), y); await s.waitForTimeout(150); }
  await s.waitForTimeout(350);
  const left = await s.evaluate(() => document.querySelector('.topbar').getBoundingClientRect().bottom); if (left > 0) issues.push(`320 px: ${left} px of the header stays on screen`);
  await s.evaluate(() => scrollTo(0, 1e5)); await s.waitForTimeout(300);
  await s.click('.mainnav a[href="#alerts"]'); await s.waitForTimeout(700);
  const over = await s.evaluate(() => document.querySelector('.topbar').getBoundingClientRect().bottom - document.getElementById('alerts').getBoundingClientRect().top); if (over > 0) issues.push(`320 px: the header covers ${over} px of the Alerts section`);
  await small.ctx.close();

  // Computers: the places sit in the header, and the currency list changes the prices.
  const desk = await open(1280, 800), d = desk.p;
  await d.goto(B + '/', { waitUntil: 'load' });
  if (!await d.evaluate(() => document.querySelector('.mainnav').getBoundingClientRect().bottom < 70)) issues.push('desktop: the places are not in the header');
  await d.waitForFunction(() => window.CPT && document.querySelector('#row-ETH .col-price'));
  await d.selectOption('.cur-select', 'BTC'); await d.waitForTimeout(400);
  const eth = await d.textContent('#row-ETH .col-price'); if (!/₿/.test(eth)) issues.push('currency list: ETH in BTC shows ' + eth);
  await d.reload(); if (await d.inputValue('.cur-select') !== 'BTC') issues.push('currency list: the choice was not kept');
  await b.close();
  if (issues.length) { console.log(issues.join('\n')); console.log(`nav: ${issues.length} problem(s)`); process.exit(1); }
  console.log(`nav: all checks passed on ${PAGES.length} pages`);
})().catch(e => { console.error(e); process.exit(1); });
