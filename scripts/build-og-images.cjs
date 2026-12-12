#!/usr/bin/env node
// Renders a 1200×630 social-share image per coin into og/<sym>.jpg (used by the coin pages'
// og:image), one per sector hub (og/sector-<slug>.jpg) and one per comparison page (og/compare-<a>-vs-<b>.jpg).
// Images contain no prices, so they only need rebuilding when coins, sectors or pairs are added or renamed.
//
//   node scripts/build-og-images.cjs          (needs Playwright + Chromium installed)
//   node scripts/build-og-images.cjs --pages  (only the sector and comparison images; coin images stay as they are)
// Then run node scripts/build-coin-pages.mjs so the pages point at the new images.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const args = process.argv.slice(2);
for (const a of args) if (a !== "--pages") { console.error(`Unknown argument ${a} (see the header of this file)`); process.exit(1); }
const PAGES_ONLY = args.includes("--pages");
const sandbox = {};
vm.runInNewContext(fs.readFileSync(path.join(ROOT, "assets/coins.js"), "utf8"), sandbox);
const coins = sandbox.CPT_COINS;
const sectors = JSON.parse(fs.readFileSync(path.join(ROOT, "content/sectors.json"), "utf8"));
const bySym = new Map(coins.map(c => [c.sym, c]));
const pairs = (JSON.parse(fs.readFileSync(path.join(ROOT, "content/compare-pairs.json"), "utf8")).pairs || []).map(([a, b]) => [bySym.get(a), bySym.get(b)]).filter(([a, b]) => a && b);
const SECTOR_NAMES = { L1: "Layer 1", L2: "Layer 2", DePIN: "DePIN", AI: "AI", DeFi: "DeFi", RWA: "Real-world assets", Privacy: "Privacy", Gaming: "Gaming", Meme: "Memecoin", Stable: "Stablecoin" };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const logo = fs.readFileSync(path.join(ROOT, "brand/mark-glow.svg"), "utf8").replace("<svg ", '<svg width="68" height="68" ');

// The coin's own logo (coin-icons/, scripts/build-coin-icons.mjs) as a data URI, or null.
const logoOf = c => {
  const f = path.join(ROOT, "coin-icons", c.sym.toLowerCase() + ".svg");
  return c.logo && fs.existsSync(f) ? "data:image/svg+xml;base64," + fs.readFileSync(f).toString("base64") : null;
};

// Site palette (see /brand/, Dec 12): navy ground, bright orange primary, sky blue accent.
const FRAME = `width:1200px;height:630px;box-sizing:border-box;padding:70px 76px;position:relative;overflow:hidden;
  background:radial-gradient(760px 460px at 92% -8%,rgba(255,122,26,.36),transparent 62%),radial-gradient(620px 420px at -6% 112%,rgba(14,165,233,.24),transparent 60%),
  linear-gradient(rgba(92,200,255,.06) 1px,transparent 1px) 0 0/48px 48px,linear-gradient(90deg,rgba(92,200,255,.06) 1px,transparent 1px) 0 0/48px 48px,#060a13;
  font-family:'DejaVu Sans',Arial,sans-serif;color:#f3f7fc`;
const footer = right => `<div style="position:absolute;left:76px;right:76px;bottom:54px;display:flex;align-items:center;justify-content:space-between">
    <div style="display:flex;align-items:center;gap:16px">${logo}<span style="font-size:32px;font-weight:800">CryptoPriceTicker<span style="color:#ffc63a">.com</span></span></div>
    <span style="font-size:24px;color:#93a3ba;font-family:'DejaVu Sans Mono',monospace">${right}</span>
  </div>`;
// The coin's logo in the neon ring, `d` pixels across.
const ring = (c, d) => `<div style="width:${d}px;height:${d}px;border-radius:50%;padding:${Math.max(3, Math.round(d / 28))}px;box-sizing:border-box;flex-shrink:0;
      background:linear-gradient(45deg,#ff7a1a,#ffb020 50%,#38b6ff);box-shadow:0 0 ${Math.round(d / 4)}px rgba(255,122,26,.55)">
      <div style="width:100%;height:100%;border-radius:50%;background:radial-gradient(circle at 50% 35%,#142036,#0a1120 70%);display:flex;align-items:center;justify-content:center;
        font-family:'DejaVu Sans Mono',monospace;font-weight:800;font-size:${Math.round(d * (c.sym.length > 4 ? 0.22 : 0.29))}px;color:#ffc63a">${logoOf(c) ? `<img src="${logoOf(c)}" width="${Math.round(d * 0.61)}" height="${Math.round(d * 0.61)}" style="filter:drop-shadow(0 0 2px rgba(255,255,255,.5))">` : esc(c.sym.slice(0, 6))}</div>
    </div>`;
const shortName = c => c.name.replace(/\s*\(formerly [^)]+\)/, "");

// Sector hub: the sector's name, how many coins it lists, and the logos of its largest coins.
const sectorCard = (x, members) => `<!DOCTYPE html><html><body style="margin:0"><div style="${FRAME}">
  <div style="font-size:30px;color:#5cc8ff;font-family:'DejaVu Sans Mono',monospace;letter-spacing:1px">SECTOR · ${members.length} COINS</div>
  <div style="font-size:${x.h1.length > 34 ? 56 : 66}px;font-weight:800;letter-spacing:-1.5px;line-height:1.08;margin-top:18px;max-width:1040px">${esc(x.h1.replace(/: live prices$/, ""))}</div>
  <div style="font-size:34px;font-weight:700;margin-top:22px;color:#b9c6d8">Live prices, 24h moves and weekly performance</div>
  <div style="display:flex;gap:18px;margin-top:46px">${members.slice(0, 8).map(c => ring(c, 104)).join("")}</div>
  ${footer("Coinbase · Binance · Kraken")}
</div></body></html>`;

// Comparison page: the two coins side by side.
const compareCard = (a, b) => `<!DOCTYPE html><html><body style="margin:0"><div style="${FRAME}">
  <div style="display:flex;align-items:center;justify-content:center;gap:56px;margin-top:4px">
    ${ring(a, 172)}<span style="font-size:60px;font-weight:800;color:#ffc63a;font-family:'DejaVu Sans Mono',monospace">vs</span>${ring(b, 172)}
  </div>
  <div style="text-align:center;font-size:${(shortName(a) + shortName(b)).length > 30 ? 48 : 60}px;font-weight:800;letter-spacing:-1.5px;margin-top:34px">${esc(shortName(a))} vs ${esc(shortName(b))}</div>
  <div style="text-align:center;font-size:32px;font-weight:700;margin-top:16px;color:#b9c6d8">${esc(a.sym)} and ${esc(b.sym)} side by side: returns, swings and range</div>
  ${footer("Live from the exchanges")}
</div></body></html>`;

const card = c => `<!DOCTYPE html><html><body style="margin:0">
<div style="width:1200px;height:630px;box-sizing:border-box;padding:70px 76px;position:relative;overflow:hidden;
  background:radial-gradient(760px 460px at 92% -8%,rgba(255,122,26,.36),transparent 62%),radial-gradient(620px 420px at -6% 112%,rgba(14,165,233,.24),transparent 60%),
  linear-gradient(rgba(92,200,255,.06) 1px,transparent 1px) 0 0/48px 48px,linear-gradient(90deg,rgba(92,200,255,.06) 1px,transparent 1px) 0 0/48px 48px,#060a13;
  font-family:'DejaVu Sans',Arial,sans-serif;color:#f3f7fc">
  <div style="display:flex;align-items:center;gap:30px">
    <div style="width:138px;height:138px;border-radius:50%;padding:5px;box-sizing:border-box;flex-shrink:0;
      background:linear-gradient(45deg,#ff7a1a,#ffb020 50%,#38b6ff);box-shadow:0 0 34px rgba(255,122,26,.55)">
      <div style="width:100%;height:100%;border-radius:50%;background:radial-gradient(circle at 50% 35%,#142036,#0a1120 70%);display:flex;align-items:center;justify-content:center;
        font-family:'DejaVu Sans Mono',monospace;font-weight:800;font-size:${c.sym.length > 4 ? 30 : 40}px;color:#ffc63a;text-shadow:0 0 18px rgba(255,198,58,.55)">${logoOf(c) ? `<img src="${logoOf(c)}" width="84" height="84" style="filter:drop-shadow(0 0 2px rgba(255,255,255,.5))">` : esc(c.sym.slice(0, 6))}</div>
    </div>
    <div>
      <div style="font-size:${c.name.length > 26 ? 44 : 62}px;font-weight:800;letter-spacing:-1.5px;line-height:1.05;max-width:880px">${esc(c.name.replace(/\s*\(formerly [^)]+\)/, ""))}</div>
      <div style="font-size:34px;color:#93a3ba;font-family:'DejaVu Sans Mono',monospace;margin-top:10px">${esc(c.sym)} · <span style="color:#5cc8ff">live price</span></div>
    </div>
  </div>
  <div style="font-size:38px;font-weight:700;margin-top:64px;line-height:1.3">Live price, 7-day trend, 52-week range<br>and price history, straight from the exchanges.</div>
  <div style="display:flex;gap:12px;margin-top:30px">${c.sectors.map(s => `<span style="font-size:24px;font-weight:700;padding:8px 18px;border-radius:999px;background:rgba(20,32,54,.85);border:2px solid rgba(255,122,26,.6);color:#f3f7fc">${esc(SECTOR_NAMES[s] || s)}</span>`).join("")}</div>
  <div style="position:absolute;left:76px;right:76px;bottom:54px;display:flex;align-items:center;justify-content:space-between">
    <div style="display:flex;align-items:center;gap:16px">${logo}<span style="font-size:32px;font-weight:800">CryptoPriceTicker<span style="color:#ffc63a">.com</span></span></div>
    <span style="font-size:24px;color:#93a3ba;font-family:'DejaVu Sans Mono',monospace">Coinbase · Binance · Kraken</span>
  </div>
</div></body></html>`;

(async () => {
  const outDir = path.join(ROOT, "og");
  fs.mkdirSync(outDir, { recursive: true });
  const keep = new Set([...coins.map(c => c.sym.toLowerCase() + ".jpg"), "heatmap.jpg", // heatmap.jpg is made separately
    ...sectors.map(x => `sector-${x.slug}.jpg`), ...pairs.map(([a, b]) => `compare-${a.sym.toLowerCase()}-vs-${b.sym.toLowerCase()}.jpg`)]);
  for (const f of fs.readdirSync(outDir)) if (!keep.has(f)) fs.unlinkSync(path.join(outDir, f));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const shot = async (html, file) => {
    await page.setContent(html);
    await page.screenshot({ path: path.join(outDir, file), type: "jpeg", quality: 82, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  };
  if (!PAGES_ONLY) for (const c of coins) await shot(card(c), c.sym.toLowerCase() + ".jpg");
  // Same order as the sector pages (scripts/build-coin-pages.mjs byCap): largest market cap first.
  const byCap = [...coins].sort((a, b) => b.supply * b.price - a.supply * a.price);
  for (const x of sectors) await shot(sectorCard(x, byCap.filter(c => c.sectors.some(k => x.keys.includes(k)))), `sector-${x.slug}.jpg`);
  for (const [a, b] of pairs) await shot(compareCard(a, b), `compare-${a.sym.toLowerCase()}-vs-${b.sym.toLowerCase()}.jpg`);
  await browser.close();
  console.log(`Rendered ${PAGES_ONLY ? 0 : coins.length} coin, ${sectors.length} sector and ${pairs.length} comparison images into og/`);
})();
