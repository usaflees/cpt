// Part of the QA suite (see tests/README.md). Large text on phones: pages opt in to the phone's text-size
// setting (<meta name="text-scale" content="scale">, Chrome 146+), which raises the root font size. This sets
// the root to 130% and 200% (the WCAG "resize text" bar) at 375 px and checks that text grows with it, that
// nothing sticks out past the right edge (the body clips it, so it would be lost), and that no page scrolls sideways.
// Usage: node tests/textsize.cjs [base-url]
const { chromium } = require('playwright');
const B = process.argv[2] || 'http://localhost:8788';
const PAGES = ['/', '/coin/btc/', '/coin/eth/', '/compare/btc-vs-eth/', '/market/', '/convert/', '/heatmap/', '/sector/ai/', '/about/', '/widgets/'];
const issues = []; const seen = [];
(async () => {
  const br = await chromium.launch();
  for (const theme of ['light', 'kali']) {
    const ctx = await br.newContext({ viewport: { width: 375, height: 812 } });
    await ctx.addInitScript(t => { try { localStorage.setItem('cpt_theme', t); } catch {} }, theme);
    const p = await ctx.newPage();
    await p.routeWebSocket(/^wss:\/\/ws\.kraken\.com\//, () => {}); // Kraken limits connections per address; the page crawl needs them
    p.on('pageerror', e => issues.push(`pageerror: ${e.message}`));
    for (const u of PAGES) {
      await p.goto(B + u); await p.waitForTimeout(500);
      await p.evaluate(() => document.querySelectorAll('main details:not(.fold .fold)').forEach(d => { d.open = true; })); // closed folds are measured open
      const tag = await p.$('meta[name="text-scale"][content="scale"]');
      if (!tag) issues.push(`${u}: no text-scale tag`);
      for (const pct of [130, 200]) {
        await p.evaluate(v => { document.documentElement.style.fontSize = v + '%'; }, pct);
        await p.waitForTimeout(150);
        const r = await p.evaluate(() => {
          const body = parseFloat(getComputedStyle(document.body).fontSize);
          const W = document.documentElement.clientWidth; const out = [];
          const scrolls = el => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const ox = getComputedStyle(a).overflowX; if (ox === 'auto' || ox === 'scroll') return true; } return false; };
          for (const el of document.querySelectorAll('body *')) {
            if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
            const b = el.getBoundingClientRect(); if (!b.width || !b.height || b.right <= W + 1) continue;
            const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.clip === 'rect(0px, 0px, 0px, 0px)' || cs.clipPath !== 'none') continue;
            if (scrolls(el)) continue;
            if (el.closest('.ticker-tape-wrap')) continue; // the price tape is a moving strip meant to run off the screen
            out.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : '')) + ' +' + Math.round(b.right - W));
          }
          return { body, over: document.documentElement.scrollWidth - innerWidth, out: [...new Set(out)].slice(0, 6) };
        });
        const want = 14 * pct / 100;
        if (Math.abs(r.body - want) > 0.6) issues.push(`${theme} ${u} at ${pct}%: body text ${r.body}px, wanted ${want}px (a px size blocks scaling)`);
        if (r.over > 0) issues.push(`${theme} ${u} at ${pct}%: scrolls sideways by ${r.over}px`);
        if (r.out.length) issues.push(`${theme} ${u} at ${pct}%: past the right edge: ${r.out.join(', ')}`);
        if (theme === 'light') seen.push(`${u} ${pct}% ok=${!r.over && !r.out.length}`);
      }
      await p.evaluate(() => { document.documentElement.style.fontSize = ''; });
    }
    await ctx.close();
  }
  console.log('ISSUES (' + issues.length + ')', issues.join('\n'), '|', seen.join(' | ')); process.exitCode = issues.length ? 1 : 0; await br.close();
})();
