// Part of the QA suite (see tests/README.md). Sync link (assets/home-plus.js), with stand-in price feeds: the link's data
// sits after "#" and no request carries it; a first visit loads it at once; a browser with saved holdings is asked first
// and Cancel changes nothing; old links with ?w=&b= still work; a link opened while the page is open works too.
// Usage: node tests/synclink.cjs [base-url]
const { chromium } = require('playwright');
const { feeds } = require('./fixtures/fake-feeds.cjs');
const B = process.argv[2] || 'http://localhost:8788';
const issues = []; const check = (ok, msg) => { if (!ok) issues.push(msg); };
const SEED = { cpt_watch: '["KAS","SOL"]', cpt_bag: '{"BTC":0.137913,"ETH":3}', cpt_cost: '{"BTC":41234.5}' };
(async () => {
  const b = await chromium.launch();
  const open = async (seed, hidden) => {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } }); await feeds(ctx);
    if (hidden) await ctx.addInitScript(() => { window.__hidden = true; Object.defineProperty(document, 'hidden', { get: () => window.__hidden }); });
    const p = await ctx.newPage(); const sent = []; const asked = [];
    p.on('request', r => sent.push(`${r.url()} ${r.headers().referer || ''} ${r.postData() || ''}`));
    p.on('pageerror', e => issues.push(`pageerror: ${e.message}`));
    if (seed) { await p.goto(B + '/about/'); await p.evaluate(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, seed); }
    const answer = yes => p.once('dialog', d => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); });
    const saved = () => p.evaluate(() => ({ watch: localStorage.getItem('cpt_watch'), bag: localStorage.getItem('cpt_bag'), cost: localStorage.getItem('cpt_cost'), url: location.href,
      stars: window.CPT.state.watchlist.size, held: Object.keys(window.CPT.state.bag).length }));
    const go = async url => { await p.goto(url); await p.waitForFunction(() => window.CPT_HOME); await p.waitForTimeout(500); };
    return { ctx, p, sent, asked, answer, saved, go };
  };
  const same = (s, label) => { check(s.watch === SEED.cpt_watch && s.bag === SEED.cpt_bag && s.cost === SEED.cpt_cost && s.stars === 2 && s.held === 2, `${label}: ${JSON.stringify(s)}`); check(s.url === B + '/', `${label}: the link stayed in the address bar (${s.url})`); };

  // Make a link from saved holdings.
  const a = await open(SEED); await a.go(B + '/');
  await a.p.click('.menu-pop summary'); await a.p.click('#syncBtn');
  const link = await a.p.inputValue('#syncUrlInput'); console.log('link:', link.replace(B, ''));
  check(link.startsWith(B + '/#w=') && !link.includes('?'), `the link's data is not after "#": ${link}`);
  check(await a.p.evaluate(() => !!document.activeElement.closest('#syncModal') && document.querySelector('#appShell').inert), 'the sync dialog did not take focus');
  await a.p.keyboard.press('Escape'); check(await a.p.evaluate(() => !document.querySelector('.modal-backdrop.open') && !document.querySelector('#appShell').inert), 'Escape did not close the sync dialog');

  // A new device: loads at once, and nothing that leaves the browser carries the holdings.
  const n = await open(); await n.go(link); await n.p.waitForTimeout(2500); same(await n.saved(), 'new link on a new device'); check(!n.asked.length, 'a first visit was asked before loading');
  const leaky = x => x.sent.filter(r => /0\.137913|41234\.5|[?&#]b=/.test(r)); const leaks = leaky(n); check(!leaks.length, `requests carried the holdings: ${leaks.join(' | ').slice(0, 300)}`);
  check(await n.p.isVisible('#row-BTC') && /2/.test(await n.p.textContent('#watchlistCountVal')), 'the page did not redraw with the loaded list');
  console.log(`new link, new device: ${n.sent.length} requests, ${leaks.length} with holdings`);

  // Saved holdings: Cancel keeps them, OK replaces them. Old links read the same.
  const mine = { cpt_watch: '["DOGE"]', cpt_bag: '{"XRP":500}', cpt_cost: '{}' };
  for (const [kind, url] of [['new', link], ['old', link.replace('#', '?')]]) {
    const s = await open(mine);
    s.answer(false); await s.go(url); let r = await s.saved();
    check(r.watch === mine.cpt_watch && r.bag === mine.cpt_bag && r.url === B + '/', `${kind} link, Cancel: ${JSON.stringify(r)}`);
    s.answer(true); await s.p.goto(B + '/about/'); await s.go(url); same(await s.saved(), `${kind} link, OK`);
    check(s.asked.length === 2 && /watchlist: 2, holdings: 2/.test(s.asked[0]), `${kind} link: questions asked: ${JSON.stringify(s.asked)}`);
    await s.ctx.close();
  }
  // Pasted while the home page is open: only the part after "#" changes, so the page doesn't reload.
  const h = await open(mine); await h.go(B + '/'); h.answer(true); await h.p.evaluate(u => { location.href = u; }, link); await h.p.waitForTimeout(600); same(await h.saved(), 'link opened in the same tab');
  check(!leaky(h).length, 'a link opened in the same tab was sent somewhere');
  // Opened in a background tab: browsers answer "Cancel" there without showing the question, so it waits until the tab is seen.
  const t = await open(mine, true); await t.go(link); let r = await t.saved();
  check(!t.asked.length && r.bag === mine.cpt_bag && r.url === B + '/', `background tab, before it is seen: ${t.asked.length} questions, ${JSON.stringify(r)}`);
  t.answer(true); await t.p.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event('visibilitychange')); }); await t.p.waitForTimeout(300);
  same(await t.saved(), 'background tab, once seen'); check(t.asked.length === 1, `background tab: asked ${t.asked.length} times`);
  // Links that aren't sync links change nothing.
  await h.p.evaluate(() => { location.hash = '#movers'; }); await h.p.waitForTimeout(200); check((await h.saved()).watch === SEED.cpt_watch, 'an ordinary # link changed the list');
  console.log(`ISSUES (${issues.length})`, issues.join('\n')); process.exitCode = issues.length ? 1 : 0; await b.close();
})().catch(e => { console.error(e); process.exit(1); });
