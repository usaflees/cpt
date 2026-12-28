// Part of the QA suite (see tests/README.md). Usage: node tests/layout-shift.cjs [base-url]
// Layout shift (CLS) on a phone: 375 px wide, with a slow phone's processor and network, because on a fast machine the
// scripts finish before the first paint and a jump never shows. Loads the home page, the five coin pages with the longest
// names, a sector page, a compare page, the weekly report and the heatmap, then scrolls to the end so the boxes that load
// late count too. Fails when a page's shift is above 0.05 twice in a row (Google calls 0.1 "good"), and names what moved.
// Why it exists: shifts of 0.12 to 0.18 stayed on the site for weeks in November 2026 while every check was green.
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8788', MAX = 0.05, AT_ONCE = 3;
(async () => {
  const { loadRegistry } = await import('../scripts/lib/registry.mjs');
  const longest = loadRegistry().coins.sort((a, b) => b.name.length - a.name.length).slice(0, 5).map(c => `/coin/${c.sym.toLowerCase()}/`);
  const queue = ['/', ...longest, '/sector/ai/', '/compare/btc-vs-eth/', '/market/', '/heatmap/'];
  const pages = queue.length, issues = [];
  const browser = await chromium.launch();
  async function measure(path) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    try {
      const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200e3, uploadThroughput: 90e3 });
      // CLS as Chrome defines it: the largest window of shifts less than 1 s apart, at most 5 s long.
      await page.addInitScript(() => {
        window.__cls = { max: 0, sum: 0, start: 0, last: -1e9, moved: [] };
        const name = n => !n ? '(removed)' : n.nodeType !== 1 ? name(n.parentElement) : n.tagName.toLowerCase() + (n.id ? '#' + n.id : n.className && n.className.split ? '.' + n.className.split(' ')[0] : '');
        new PerformanceObserver(list => list.getEntries().forEach(e => {
          if (e.hadRecentInput) return;
          const c = window.__cls;
          if (e.startTime - c.last > 1000 || e.startTime - c.start > 5000) { c.sum = 0; c.start = e.startTime; }
          c.sum += e.value; c.last = e.startTime; c.max = Math.max(c.max, c.sum);
          if (e.value > 0.005) c.moved.push(`${e.value.toFixed(3)} at ${(e.startTime / 1000).toFixed(1)} s: ${(e.sources || []).slice(0, 3).map(s => name(s.node)).join(', ')}`);
        })).observe({ type: 'layout-shift', buffered: true });
      });
      const res = await page.goto(BASE + path, { waitUntil: 'load', timeout: 60000 });
      if (!res || !res.ok()) throw new Error(`HTTP ${res && res.status()}`);
      await page.waitForTimeout(5000);
      const load = await page.evaluate(() => window.__cls.max);
      for (let i = 0; i < 60; i++) { // to the end, which moves down while late boxes grow
        if (await page.evaluate(() => { scrollBy(0, innerHeight); return scrollY + innerHeight >= document.documentElement.scrollHeight - 2; })) break;
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(1500);
      return { load, ...(await page.evaluate(() => ({ all: window.__cls.max, moved: window.__cls.moved }))) };
    } finally { await ctx.close(); }
  }
  const worker = async () => {
    for (let path; (path = queue.shift());) {
      try {
        let r = await measure(path);
        if (r.all > MAX) r = await measure(path); // one slow answer from an exchange must not fail the run
        console.log(`${path}: ${r.load.toFixed(3)} on load, ${r.all.toFixed(3)} with scrolling`);
        if (r.all > MAX) issues.push(`${path}: layout shift ${r.all.toFixed(3)} (limit ${MAX})\n    ` + r.moved.slice(0, 6).join('\n    '));
      } catch (e) { issues.push(`${path}: ${e.message.split('\n')[0]}`); }
    }
  };
  try { await Promise.all(Array.from({ length: AT_ONCE }, worker)); } finally { await browser.close(); }
  console.log(`layout-shift: ${pages} pages at 375 px. ISSUES (${issues.length}):`, issues.join('\n'));
  process.exitCode = issues.length ? 1 : 0;
})();
