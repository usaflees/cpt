/* CryptoPriceTicker.com — live market heatmap (/heatmap/ only).
 *
 * A squarified treemap: area = market cap, colour = 24h change. Uses the prices, formatting and coin list of assets/app.js
 * (window.CPT), which calls window.CPT_HEAT after each batch of ticks; everything here was part of app.js until 28 Dec 2026
 * and moved out so that other pages don't download it. Its styles are in assets/heatmap.css.
 */
(function () {
  "use strict";
  const api = window.CPT;
  if (!api || api.MODE !== "heatmap") return;
  const { state, esc, hrefAttr, coinUrl, fmtPrice, fmtChange, fmtCompact, logoImg, HAS_LOGO, recomputeRanks, deferRender } = api;
  const $ = id => document.getElementById(id);

  const SECTOR_LABELS = { L1: "Layer 1", L2: "Layer 2", DePIN: "DePIN", AI: "AI", DeFi: "DeFi", RWA: "Real-world assets", Privacy: "Privacy", Gaming: "Gaming", Meme: "Memecoins", Stable: "Stablecoins" };
  const params = new URLSearchParams(location.search);
  const hm = { group: params.get("group") === "sector", balanced: params.get("size") !== "cap", stables: false, tiles: new Map(), laidOut: 0, colors: api.store.get("cpt_hmcolor") === "blue" ? "blue" : "green" };
  // "Balanced" sizes boxes by √market cap: still ordered by size, but Bitcoin no longer hides small coins.
  const hmWeight = c => (hm.balanced ? Math.sqrt(c.mcap) : c.mcap);
  const phone = () => window.innerWidth < 640;
  const HM_MIN_GROUP = 2200, minFlat = () => (phone() ? 2800 : 2500); // px², so that every box holds its ticker and its change
  function syncHeatmapUrl() {
    const q = new URLSearchParams();
    if (hm.group) q.set("group", "sector");
    if (!hm.balanced) q.set("size", "cap");
    history.replaceState(null, "", q.toString() ? `?${q}` : location.pathname);
  }

  // Bruls/Huizing/van Wijk squarify: values must already sum to w*h.
  function squarify(items, x, y, w, h) {
    const out = [];
    const worst = (row, side) => {
      const sum = row.reduce((t, r) => t + r.v, 0);
      const max = Math.max(...row.map(r => r.v)), min = Math.min(...row.map(r => r.v));
      return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
    };
    let rest = items.filter(r => r.v > 0);
    while (rest.length) {
      const side = Math.min(w, h);
      let row = [rest[0]], best = worst(row, side), i = 1;
      for (; i < rest.length; i++) {
        const next = worst(row.concat(rest[i]), side);
        if (next > best) break;
        row = row.concat(rest[i]);
        best = next;
      }
      rest = rest.slice(i);
      const sum = row.reduce((t, r) => t + r.v, 0);
      if (w >= h) {
        const rw = sum / h;
        let yy = y;
        row.forEach(r => { const rh = r.v / rw; out.push({ ...r, x, y: yy, w: rw, h: rh }); yy += rh; });
        x += rw; w -= rw;
      } else {
        const rh = sum / w;
        let xx = x;
        row.forEach(r => { const rw = r.v / rh; out.push({ ...r, x: xx, y, w: rw, h: rh }); xx += rw; });
        y += rh; h -= rh;
      }
    }
    return out;
  }
  const scaleTo = (items, area) => { const sum = items.reduce((t, r) => t + r.v, 0) || 1; return items.map(r => ({ ...r, v: (r.v / sum) * area })); };

  // Fixed dark palette (white text stays readable on every theme): down ← grey → up, full strength at ±8%. The square root
  // makes small moves visible; the legend's gradients in heatmap.css use the same curve. The second pair is for people who
  // can't tell red from green, and is remembered.
  const PALETTES = { green: [[0, 128, 118], [170, 20, 20]], blue: [[37, 99, 235], [180, 83, 9]] };
  function heatColor(c) {
    if (!c.live) return "rgb(55,65,81)";
    const t = Math.max(-1, Math.min(1, c.change24h / 8));
    const from = [55, 65, 81], to = PALETTES[hm.colors][t >= 0 ? 0 : 1];
    const k = Math.sqrt(Math.abs(t));
    return `rgb(${from.map((f, i) => Math.round(f + (to[i] - f) * k)).join(",")})`;
  }

  function heatmapCoins() {
    const max = phone() ? 30 : 80; // the rest are in the list
    return recomputeRanks().filter(c => c.mcap > 0 && (hm.stables || !c.sectors.includes("Stable"))).slice(0, max);
  }

  const change = c => (c.live ? `${c.change24h >= 0 ? "+" : "−"}${Math.abs(c.change24h).toFixed(1)}%` : "—");

  function renderHeatmap() {
    const box = $("heatmap");
    if (!box) return;
    const W = box.clientWidth, H = box.clientHeight;
    const coins = heatmapCoins();
    // Balanced sizing gives every tile at least HM_MIN_* px² so it stays a usable tap target (WCAG 2.5.8);
    // "true market cap" sizing stays literal.
    const wt = new Map(coins.map(c => [c, hmWeight(c)]));
    if (hm.balanced) for (let k = 0; k < 4; k++) {
      const floor = (hm.group ? HM_MIN_GROUP : minFlat()) * [...wt.values()].reduce((t, v) => t + v, 0) / (W * H);
      wt.forEach((v, c) => { if (v < floor) wt.set(c, floor); });
    }
    let rects = [];
    const groupsHtml = [];
    if (hm.group) {
      const groups = new Map();
      coins.forEach(c => { const k = c.sectors[0] || "Other"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); });
      const gItems = Array.from(groups, ([k, list]) => ({ k, list, v: list.reduce((t, c) => t + wt.get(c), 0) })).sort((a, b) => b.v - a.v);
      squarify(scaleTo(gItems, W * H), 0, 0, W, H).forEach(g => {
        const head = g.h > 44 && g.w > 48 ? 18 : 0;
        groupsHtml.push(`<div class="hm-group" style="left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px">${head ? `<span class="hm-group-label">${esc(SECTOR_LABELS[g.k] || g.k)}</span>` : ""}</div>`);
        const inner = g.list.map(c => ({ c, v: wt.get(c) }));
        rects = rects.concat(squarify(scaleTo(inner, (g.w - 2) * (g.h - head - 2)), g.x + 1, g.y + head + 1, g.w - 2, g.h - head - 2));
      });
    } else {
      rects = squarify(scaleTo(coins.map(c => ({ c, v: wt.get(c) })), W * H), 0, 0, W, H);
    }
    hm.tiles.clear();
    box.innerHTML = groupsHtml.join("") + rects.map(r => {
      const c = r.c, s = esc(c.sym);
      const side = Math.min(r.w, r.h);
      const fs = Math.max(8, Math.min(30, side / 3.6, (r.w - 4) / (c.sym.length * 0.72)));
      const show = r.w > 26 && r.h > 16;
      return `<a class="hm-tile" id="hm-${s}" ${hrefAttr(coinUrl(c.sym))} style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;font-size:${fs.toFixed(1)}px;background:${heatColor(c)}">` +
        (r.h > fs * 4.6 + 12 && r.w > 80 && HAS_LOGO.has(c.sym) ? logoImg(c.sym, Math.round(fs * 1.15), "hm-logo") : "") +
        (show ? `<span class="hm-sym">${s}</span>` : "") +
        (r.h >= 26 && r.w >= 31 ? `<span class="hm-chg">${change(c)}</span>` : "") +
        (r.h > 70 && r.w > 80 ? `<span class="hm-price">${fmtPrice(c.price, "USD")}</span>` : "") + `</a>`;
    }).join("");
    rects.forEach(r => { const el = $(`hm-${r.c.sym}`); if (el) { hm.tiles.set(r.c.sym, el); labelTile(el, r.c); } });
    hm.laidOut = Date.now();
    heatmapSummary(coins);
  }

  // The accessible name starts with the box's visible text (voice control users say what they see).
  function labelTile(el, c) {
    const visible = Array.from(el.children, x => x.textContent).join(" ");
    const label = `${visible || c.sym}: ${c.name}, ${fmtPrice(c.price, "USD")}, ${c.live ? fmtChange(c) + " in 24 hours" : "connecting"}, market cap ${fmtCompact(c.mcap, "USD")}`;
    el.setAttribute("aria-label", label);
    el.title = label;
  }

  // Every coin of the map and the ones too small for it, biggest move first. Built when opened, then every 10 s unless
  // someone is reading a row or has paused the prices.
  const listBox = $("hmList");
  const listed = () => recomputeRanks().filter(c => c.mcap > 0 && c.hasPage && (hm.stables || !c.sectors.includes("Stable")));
  function renderList(force) {
    if (!listBox || !listBox.open || !force && ($("hmRows").matches(":hover, :focus-within") || api.still() || Date.now() - hm.listed < 1e4)) return;
    hm.listed = Date.now();
    const rows = listed().sort((a, b) => (b.live ? Math.abs(b.change24h) : -1) - (a.live ? Math.abs(a.change24h) : -1));
    $("hmRows").innerHTML = rows.map(c => `<tr><td class="col-left"><a ${hrefAttr(coinUrl(c.sym))}>${esc(c.name)}</a> <span class="muted">${esc(c.sym)}</span></td><td>${c.live ? `<span class="chg-pill ${c.change24h > 0 ? "chg-up" : c.change24h < 0 ? "chg-down" : ""}">${fmtChange(c)}</span>` : "—"}</td><td>${fmtPrice(c.price, "USD")}</td></tr>`).join("");
  }
  if (listBox) listBox.addEventListener("toggle", () => renderList(true));

  function heatmapSummary() { // of every coin in the list, not only the boxes that fit this screen
    const live = listed().filter(c => c.live);
    if (!live.length || Date.now() - hm.summed < 5e3) return; // its links must hold still under a finger
    hm.summed = Date.now();
    const up = live.filter(c => c.change24h >= 0).length;
    const cap = live.reduce((t, c) => t + c.mcap, 0);
    const weighted = live.reduce((t, c) => t + c.change24h * c.mcap, 0) / (cap || 1);
    const best = live.reduce((a, b) => (b.change24h > a.change24h ? b : a));
    const worst = live.reduce((a, b) => (b.change24h < a.change24h ? b : a));
    $("hmSummary").innerHTML = `<strong>${up} of ${live.length}</strong> coins are up over 24 hours · market-cap-weighted move <strong class="${weighted >= 0 ? "chg-up" : "chg-down"}">${weighted >= 0 ? "+" : "−"}${Math.abs(weighted).toFixed(2)}%</strong> · best <a ${hrefAttr(coinUrl(best.sym))}>${esc(best.sym)} ${fmtChange(best)}</a> · worst <a ${hrefAttr(coinUrl(worst.sym))}>${esc(worst.sym)} ${fmtChange(worst)}</a>`;
  }

  function updateHeatmap(dirty) {
    // Areas drift slowly with price, so re-lay out at most every 20 s; recolour on every flush.
    if (Date.now() - hm.laidOut > 20000 && !$("heatmap").matches(":hover, :focus-within")) return renderHeatmap(); // no tile moves away under a finger
    dirty.forEach(sym => {
      const el = hm.tiles.get(sym), c = state.coins.get(sym);
      if (!el || !c) return;
      el.style.background = heatColor(c);
      const chg = el.querySelector(".hm-chg"), price = el.querySelector(".hm-price");
      if (chg) chg.textContent = change(c);
      if (price) price.textContent = fmtPrice(c.price, "USD");
      labelTile(el, c);
    });
    if (dirty.length) { heatmapSummary(heatmapCoins()); renderList(); }
  }

  // The three controls: group by sector or one map, balanced or true sizes, stablecoins in or out.
  const press = (action, on) => document.querySelectorAll(`[data-action=${action}]`).forEach(b => b.setAttribute("aria-pressed", String(on(b))));
  const showControls = () => {
    press("hm-group", b => (b.dataset.group === "sector") === hm.group);
    press("hm-size", b => (b.dataset.size === "balanced") === hm.balanced);
    press("hm-stables", () => hm.stables);
    press("hm-colors", () => hm.colors === "blue");
    document.querySelector(".hm-scale").classList.toggle("is-blue", hm.colors === "blue");
  };
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-action^=hm-]");
    if (!el) return;
    if (el.dataset.action === "hm-group") hm.group = el.dataset.group === "sector";
    else if (el.dataset.action === "hm-size") hm.balanced = el.dataset.size === "balanced";
    else if (el.dataset.action === "hm-colors") { hm.colors = hm.colors === "blue" ? "green" : "blue"; api.store.set("cpt_hmcolor", hm.colors); }
    else hm.stables = !hm.stables;
    showControls();
    syncHeatmapUrl();
    renderList(true);
    deferRender(renderHeatmap);
  });

  // app.js calls this with the coins that changed, or with nothing after its first full price load.
  window.CPT_HEAT = dirty => (dirty ? updateHeatmap(dirty) : renderHeatmap());
  showControls();
  renderHeatmap();
  let t;
  window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(renderHeatmap, 150); });
})();
