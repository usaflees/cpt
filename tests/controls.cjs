// Part of the QA suite (see tests/README.md). What you can press looks like it: buttons, chips, segments and fields have an
// outline of 3:1 or more against the ground they stand on in all three themes; prices, stats and tags have none; the chosen
// option carries a ring; no screen of a coin page shows two filled buttons; fields are 44 px high with 16 px text; the star
// answers 8 px outside itself, and a tap elsewhere on a home row opens the coin.
// Usage: node tests/controls.cjs [base-url]
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://localhost:8788';
const issues = []; const check = (ok, msg) => { if (!ok) issues.push(msg); };
const PAGES = ['/', '/coin/btc/', '/compare/btc-vs-eth/', '/convert/', '/heatmap/', '/race/', '/widgets/', '/market/', '/sector/ai/'];

// Runs in the page: every rule on one page in one theme.
const audit = theme => {
  document.documentElement.dataset.theme = theme;
  const out = [], cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
  const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const ground = el => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3] > 250) return c; } return [255, 255, 255]; };
  const seen = el => el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 0;
  const name = el => `${el.tagName.toLowerCase()}.${el.className || el.id} "${(el.textContent || el.placeholder || '').trim().slice(0, 24)}"`;
  const all = sel => [...document.querySelectorAll(sel)].filter(seen);
  for (const el of all('.action-btn, .chip, .seg, .form-input, .form-select, .bag-input, .tm-form input, .tm-form select, .sync-input, .conv-field, .search-box input, .cur-select, .race-add, .tool-grid a')) {
    const s = getComputedStyle(el), r = Math.min(ratio(rgb(s.borderTopColor), ground(el.parentElement)), 21);
    if (parseFloat(s.borderTopWidth) < 1 || r < 3) out.push(`outline ${r.toFixed(2)}:1 on ${name(el)}`);
  }
  for (const el of all('.stat, .metric-box, .tag-badge, .ex-strip')) {
    const c = rgb(getComputedStyle(el).borderTopColor);
    if (c[3] && parseFloat(getComputedStyle(el).borderTopWidth) > 0) out.push(`an outline on read-only ${name(el)}`);
  }
  for (const el of all('.action-btn[aria-pressed="true"], .chip[aria-pressed="true"], .seg [aria-pressed="true"]'))
    if (!/inset/.test(getComputedStyle(el).boxShadow)) out.push(`no ring on the chosen ${name(el)}`);
  for (const el of all('input:not([type=checkbox], [type=radio], .bag-cell input), select, textarea')) {
    const s = getComputedStyle(el);
    if (!el.matches('.cur-select, .search-box input') && el.offsetHeight < 44) out.push(`${name(el)} is ${el.offsetHeight} px high`);
    if (innerWidth < 640 && !el.matches('select') && parseFloat(s.fontSize) < 16) out.push(`${name(el)} has ${s.fontSize} text: an iPhone zooms in on tap`);
  }
  return [...new Set(out)];
};

(async () => {
  const b = await chromium.launch();
  for (const path of PAGES) {
    const p = await b.newPage({ viewport: { width: 375, height: 800 }, locale: 'en-US' });
    p.on('pageerror', e => issues.push(`${path}: pageerror: ${e.message}`));
    await p.goto(B + path); await p.waitForTimeout(1500);
    for (const theme of ['light', 'kali', 'parrot']) for (const x of await p.evaluate(audit, theme)) issues.push(`${path} ${theme}: ${x}`);
    if (path === '/coin/btc/') {
      const two = await p.evaluate(async () => { const bad = [];
        for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60));
          const on = [...document.querySelectorAll('.btn-accent')].filter(e => { const r = e.getBoundingClientRect(); return e.checkVisibility({ visibilityProperty: true }) && r.width && r.bottom > 0 && r.top < innerHeight; });
          if (on.length > 1) bad.push(`${y} px: ${on.map(e => e.textContent.trim()).join(' + ')}`); } return bad; });
      check(!two.length, `two filled buttons on one screen of ${path}: ${two.join('; ')}`);
    }
    await p.close();
  }
  { // Home rows on a small phone
    const ctx = await b.newContext({ viewport: { width: 320, height: 800 }, hasTouch: true, isMobile: true, locale: 'en-US' }), p = await ctx.newPage();
    await p.goto(B + '/'); await p.waitForFunction(() => document.querySelectorAll('#tableBody tr[data-sym]').length >= 25);
    const no = p.locator('.consent-bar [data-consent="denied"]'); if (await no.isVisible().catch(() => false)) await no.click();
    const star = p.locator('#row-ETH .star-btn'); await star.scrollIntoViewIfNeeded();
    const s = await star.boundingBox(); await p.touchscreen.tap(s.x + s.width / 2, s.y - 6); await p.waitForTimeout(500);
    check(await star.getAttribute('aria-pressed') === 'true' && new URL(p.url()).pathname === '/', `a tap 6 px above the star did not star the coin (${p.url()})`);
    const price = await p.locator('#price-ETH').boundingBox();
    await Promise.all([p.waitForURL('**/coin/eth/', { timeout: 8000 }).catch(() => issues.push('a tap on the price did not open the coin')), p.touchscreen.tap(price.x + price.width / 2, price.y + price.height / 2)]);
    await ctx.close();
  }
  await b.close();
  console.log(`controls: ISSUES (${issues.length})`, issues.slice(0, 40).join('\n'));
  process.exit(issues.length ? 1 : 0);
})().catch(e => { console.log(`controls: ISSUES (${issues.length + 1})`, issues.concat(e.message).join('\n')); process.exit(1); });
