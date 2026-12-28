// Part of the QA suite (see tests/README.md). Usage: node tests/search.cjs [base-url] [screenshot-dir]
const OUT = process.argv[3] || require('node:path').join(require('node:os').tmpdir(), 'cpt-qa');
require('node:fs').mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://localhost:8788';
(async () => { const b = await chromium.launch(); const issues = [];
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } }); const p = await ctx.newPage();
  // Chrome logs this when a cross-document view transition is skipped because the test navigates instantly; not a page error.
  const BENIGN = /Transition was (aborted because of invalid state|skipped)/;
  p.on('pageerror', e => { if (!BENIGN.test(e.message)) issues.push(e.message); }); p.on('console', m => m.type() === 'error' && !BENIGN.test(m.text()) && issues.push(m.text()));
  for (const u of ['/coin/btc/', '/heatmap/', '/convert/', '/sector/ai/', '/widgets/', '/about/']) {
    await p.goto(B + u); await p.waitForTimeout(800);
    await p.keyboard.press('/'); const focused = await p.evaluate(() => document.activeElement.id);
    await p.keyboard.type('sol'); await p.waitForTimeout(150);
    const opts = await p.$$eval('#quickResults li', l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim()).slice(0, 3));
    await p.keyboard.press('ArrowDown'); const act = await p.getAttribute('#quickSearch', 'aria-activedescendant');
    // Wait for the navigation itself: on a real network (and with prerendering) it can commit after the key press returns.
    await p.keyboard.press('ArrowUp'); await Promise.all([p.waitForURL('**/coin/sol/', { timeout: 15000 }).catch(() => issues.push(`${u}: Enter did not open /coin/sol/`)), p.keyboard.press('Enter')]);
    console.log(u, '| "/" focuses', focused, '| results', opts.join(' / '), '| active after ↓', act, '| Enter ->', new URL(p.url()).pathname);
  }
  await p.goto(B + '/coin/eth/'); await p.fill('#quickSearch', 'ton'); await p.waitForTimeout(150);
  console.log('legacy "ton":', await p.$$eval('#quickResults li', l => l[0]?.textContent.replace(/\s+/g, ' ').trim()));
  await p.fill('#quickSearch', 'zzzz'); await p.waitForTimeout(150); console.log('no match:', await p.textContent('#quickResults'));
  await p.fill('#quickSearch', 'bit'); await p.waitForTimeout(150); await p.screenshot({ path: OUT + '/qs-desktop.png', clip: { x: 0, y: 0, width: 1366, height: 460 } });
  await p.keyboard.press('Escape'); console.log('Esc closes:', await p.$eval('#quickResults', e => e.hidden));
  // home Enter
  await p.goto(B + '/'); await p.waitForTimeout(1500); await p.fill('#searchInput', 'kaspa'); await Promise.all([p.waitForURL('**/coin/kas/', { timeout: 15000 }).catch(() => issues.push('home: Enter did not open /coin/kas/')), p.press('#searchInput', 'Enter')]); console.log('home Enter "kaspa" ->', new URL(p.url()).pathname);
  // theme: light system, fresh storage
  const lc = await b.newContext({ colorScheme: 'light' }); const lp = await lc.newPage(); await lp.goto(B + '/coin/btc/'); await lp.waitForTimeout(1000);
  // Three themes since Nov 28: light (default on light devices), kali (dark devices, widgets), parrot. Old names map on load.
  const theme = async (pg, label, want) => { const got = await pg.getAttribute('html', 'data-theme'); console.log(label + ':', got); if (got !== want) issues.push(`${label}: theme ${got}, expected ${want}`); };
  await theme(lp, 'light OS first visit', 'light'); console.log('saved:', await lp.evaluate(() => localStorage.getItem('cpt_theme')));
  await lp.goto(B + '/embed/?coins=BTC&layout=single'); await lp.waitForTimeout(500); await theme(lp, 'embed on light OS', 'kali');
  await lp.goto(B + '/embed/?coins=BTC&layout=single&theme=green'); await lp.waitForTimeout(500); await theme(lp, 'old embed code theme=green', 'parrot');
  const dc = await b.newContext({ colorScheme: 'dark' }); const dp = await dc.newPage(); await dp.goto(B + '/'); await dp.waitForTimeout(800); await theme(dp, 'dark OS first visit', 'kali');
  await dp.evaluate(() => localStorage.setItem('cpt_theme', 'oled')); await dp.reload(); await dp.waitForTimeout(500); await theme(dp, 'saved old theme oled', 'kali');
  await lp.goto(B + '/'); await lp.waitForTimeout(800); await lp.click('summary[aria-label=Menu]'); await lp.click('[data-theme-val=parrot]'); await lp.reload(); await lp.waitForTimeout(500); await theme(lp, 'explicit choice persists over OS', 'parrot');
  await lp.goto(B + '/embed/?coins=BTC&layout=single'); await lp.waitForTimeout(500); await theme(lp, 'embed ignores the saved site theme', 'kali');
  await lp.goto(B + '/embed/?coins=BTC&layout=single&theme=auto'); await lp.waitForTimeout(500); await theme(lp, 'embed theme=auto on light OS', 'light');
  await dp.goto(B + '/embed/?coins=BTC&layout=single&theme=auto'); await dp.waitForTimeout(500); await theme(dp, 'embed theme=auto on dark OS', 'kali');
  // notifications
  const nc = await b.newContext({ permissions: ['notifications'] }); const np = await nc.newPage();
  await np.addInitScript(() => { window.__notes = []; const N = window.Notification; window.Notification = function (t, o) { window.__notes.push(t + ' | ' + o.body); }; window.Notification.permission = 'granted'; window.Notification.requestPermission = N.requestPermission.bind(N); Object.defineProperty(navigator, 'serviceWorker', { value: undefined }); });
  await np.goto(B + '/coin/btc/'); await np.waitForFunction(() => !document.getElementById('cpPrice').classList.contains('is-stale'), null, { timeout: 20000 });
  await np.click('#price-alert > summary');
  // Alerts follow the leading exchange, so try just above, then just below, its price. The price on screen can come from
  // another exchange tens of dollars away, a gap the market may not cross in 80 s (failed that way on 28 Dec 2026).
  const nowPrice = () => np.evaluate(() => { const c = window.CPT.state.coins.get('BTC'); return c.leadPrice || c.price; });
  for (const delta of [0.01, -0.01, 0.01, -0.01]) {
    await np.fill('#cp-alert', ((await nowPrice()) + delta).toFixed(2)); await np.click('[data-action=save-alert]');
    if (await np.waitForFunction(() => window.__notes.length > 0, null, { timeout: 20000 }).then(() => true, () => false)) break;
  }
  const notes = await np.evaluate(() => window.__notes);
  console.log('notification fired:', notes);
  if (!notes.length) issues.push('alert notification never fired (price did not cross either way in 80 s, or alerts are broken)');
  // mobile look
  const mc = await b.newContext({ viewport: { width: 375, height: 812 } }); const mp = await mc.newPage(); await mp.goto(B + '/coin/btc/'); await mp.waitForTimeout(800);
  await mp.fill('#quickSearch', 'pe'); await mp.waitForTimeout(150); await mp.screenshot({ path: OUT + '/qs-mobile.png', clip: { x: 0, y: 0, width: 375, height: 520 } });
  console.log('mobile overflow', await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  console.log('ISSUES (' + issues.length + ')', issues.join('\n')); process.exitCode = issues.length ? 1 : 0; await b.close(); })();
