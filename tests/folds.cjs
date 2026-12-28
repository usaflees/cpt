// Part of the QA suite (see tests/README.md). Usage: node tests/folds.cjs [base-url]
// Shorter pages: the first price is near the top of a phone's screen, a coin page stays short, closed boxes load nothing,
// and every old link into a box opens it and lands on it. Also the phones' Sort list and the report's closed weeks.
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://localhost:8788';
const issues = [], seen = [], check = (ok, m) => { if (!ok) issues.push(m); };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'en-US' };
(async () => {
  const b = await chromium.launch();
  const page = async (o = PHONE) => { const p = await (await b.newContext(o)).newPage(); await p.routeWebSocket(/^wss:\/\/ws\.kraken\.com\//, () => {}); p.on('pageerror', e => issues.push(`pageerror: ${e.message}`)); return p; };
  const at = (p, id) => p.evaluate(i => { const e = document.getElementById(i), d = e.closest('details'); return { y: Math.round(e.getBoundingClientRect().top), open: !d || d.open }; }, id);
  { // Coin page on a phone: length, and nothing loaded for closed boxes
    const p = await page(), urls = []; p.on('request', r => urls.push(r.url()));
    await p.goto(B + '/coin/btc/', { waitUntil: 'load' }); await p.waitForTimeout(1500);
    const h = await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); } return document.documentElement.scrollHeight; });
    seen.push(`coin page ${h} px`);
    check(h < 7600, `the Bitcoin page is ${h} px long on a phone (was 13,198 before it was folded)`);
    const loaded = urls.filter(u => /\/assets\/(flow|walls|depth|spikes|moves|moment|timemachine|claim-box|claim)\.min\.js/.test(u));
    check(!loaded.length, `closed boxes loaded ${loaded.join(', ')}`);
    // Tapping the same tool twice, with the box closed by hand in between
    for (const go of [1, 2]) {
      await p.click('.mainnav a[href="#tools"]'); await p.waitForTimeout(500);
      await p.click('.tool-grid a[href="#walls-h"]'); await p.waitForTimeout(700);
      const r = await at(p, 'walls-h'); check(r.open && r.y > 0 && r.y < 300, `tap ${go} on Order book: ${JSON.stringify(r)}`);
      await p.click('summary:has(#walls-h)');
    }
  }
  // Old addresses from other pages, shared links and search results
  for (const id of ['spikes', 'flow-h', 'depth-h', 'walls-h', 'moves-h', 'moment-h', 'tm-h', 'claim-h', 'claim', 'plist', 'convert', 'about', 'ex-h']) {
    const p = await page(); await p.goto(`${B}/coin/btc/#${id}`, { waitUntil: 'load' }); await p.waitForTimeout(1600);
    const r = await at(p, id); check(r.open && r.y > -20 && r.y < 320, `/coin/btc/#${id} did not open and land: ${JSON.stringify(r)}`);
    await p.context().close();
  }
  { // Home on a phone: first price, sorting without column headings
    const p = await page(); await p.goto(B + '/', { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelectorAll('#tableBody tr[data-sym]').length >= 25);
    const y = await p.evaluate(() => Math.round(document.querySelector('#tableBody tr').getBoundingClientRect().top + scrollY));
    seen.push(`first price at ${y} px`); check(y < 520, `the first price starts at ${y} px on a phone`);
    await p.selectOption('#phoneSort', 'name+'); await p.waitForTimeout(900);
    const names = await p.$$eval('#tableBody .coin-name', l => l.slice(0, 5).map(e => e.textContent.trim().toLowerCase()));
    check(names.join() === [...names].sort((a, c) => a.localeCompare(c)).join(), `Sort by name: ${names}`);
    await p.selectOption('#phoneSort', 'price-'); await p.waitForTimeout(900);
    check(await p.textContent('#tableBody .coin-sym') === 'BTC', 'Sort by highest price does not start with Bitcoin');
    check(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'home scrolls sideways');
  }
  { // The weekly report: an address of a past week and of a folded ranking
    const p = await page(); await p.goto(B + '/market/', { waitUntil: 'load' });
    const week = await p.evaluate(() => document.querySelector('details[id^="week-"]')?.id);
    if (week) { await p.goto(`${B}/market/#${week}`, { waitUntil: 'load' }); await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(1200); const r = await at(p, week); check(r.open && r.y > -20 && r.y < 320, `/market/#${week}: ${JSON.stringify(r)}`); }
    // A link to a section that is one closed box opens it (stablecoin pages link here)
    await p.goto(`${B}/market/#stablecoin-pegs`, { waitUntil: 'load' }); await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(900);
    check(await p.$eval('#stablecoin-pegs details', d => d.open), '/market/#stablecoin-pegs lands on a closed box');
    seen.push(`report ${await p.evaluate(() => document.documentElement.scrollHeight)} px`);
  }
  { // A wide screen: the figures and converter stand beside the chart
    const p = await page({ viewport: { width: 1366, height: 900 }, locale: 'en-US' }); await p.goto(B + '/coin/btc/', { waitUntil: 'load' }); await p.waitForTimeout(800);
    const [hero, side] = await p.evaluate(() => ['.coin-hero', '.coin-side'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right, r.top].map(Math.round); }));
    check(side[0] >= hero[1] && Math.abs(side[2] - hero[2]) < 40, `the side column is not beside the chart: ${hero} / ${side}`);
  }
  console.log(`folds: ISSUES (${issues.length})`, issues.join('\n'), '|', seen.join(' | '));
  process.exitCode = issues.length ? 1 : 0; await b.close();
})().catch(e => { console.log(`folds: ISSUES (${issues.length + 1})`, issues.concat(e.message).join('\n')); process.exit(1); });
