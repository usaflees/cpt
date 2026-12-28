// Accessibility scan (axe-core) of every page type in all three themes, at desktop width and at 375 px (a phone). Needs axe-core:
//   npm i --no-save --prefix /tmp/cpt-axe axe-core@4.10.2 && AXE=/tmp/cpt-axe/node_modules/axe-core/axe.min.js node tests/axe.cjs
const fs = require('node:fs');
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8788';
let src = process.env.AXE;
try { src = src || require.resolve('axe-core/axe.min.js'); } catch (_) {}
if (!src || !fs.existsSync(src)) { console.log('axe: skipped (axe-core not installed; see the header of tests/axe.cjs)'); process.exit(0); }
const axe = fs.readFileSync(src, 'utf8');
const PAGES = ['/', '/coin/btc/', '/coin/shib/', '/sector/ai/', '/heatmap/', '/convert/', '/widgets/', '/about/', '/brand/', '/accessibility/', '/trust/', '/race/', '/race/?c=btc,eth&from=now', '/market/', '/compare/', '/compare/btc-vs-eth/', '/nope', '/embed/?coins=BTC&layout=single', '/embed/?coins=BTC,ETH,SOL&layout=grid'];
const SIZES = [{ name: 'desktop', width: 1280, height: 720 }, { name: '375 px', width: 375, height: 812 }], AT_ONCE = 4;
(async () => {
  const jobs = SIZES.flatMap(size => ['kali', 'light', 'parrot'].flatMap(theme => PAGES.map(path => ({ size, theme, path }))));
  const b = await chromium.launch(); let bad = 0;
  const scan = async ({ size, theme, path }) => {
    const ctx = await b.newContext({ bypassCSP: true, viewport: { width: size.width, height: size.height } });
    try {
      const p = await ctx.newPage();
      await p.routeWebSocket(/^wss:\/\/ws\.kraken\.com\//, () => {}); // Kraken limits connections per address; the page crawl needs them
      await p.addInitScript(t => { try { localStorage.setItem('cpt_theme', t); } catch (_) {} }, theme);
      await p.goto(BASE + path);
      if (size.width === 375) await p.evaluate(() => document.querySelectorAll('details.fold').forEach(d => { d.open = true; })); // phones: what is inside the closed boxes too
      await p.waitForTimeout(3500);
      await p.addScriptTag({ content: axe });
      const v = await p.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map(x => `${x.impact} ${x.id} (${x.nodes.length}): ${x.nodes[0].target}`));
      if (v.length) { bad += v.length; console.log(`${theme} ${size.name} ${path}:\n  ` + v.join('\n  ')); }
    } finally { await ctx.close(); }
  };
  const worker = async () => { for (let j; (j = jobs.shift());) await scan(j); };
  try { await Promise.all(Array.from({ length: AT_ONCE }, worker)); } finally { await b.close(); }
  console.log(`axe: ${bad} violation(s) across ${PAGES.length} pages x 3 themes x ${SIZES.length} widths`);
  process.exitCode = bad ? 1 : 0;
})();
