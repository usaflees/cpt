/* CryptoPriceTicker.com — home page extras: exchange price gaps, Market TV and the sync link.
 *
 * Reads the live prices assets/app.js streams (window.CPT; app.js calls window.CPT_HOME(dirty) on each flush).
 *
 *   Exchange price gaps  the same coin's latest price on Coinbase, Binance and Kraken, widest gap first. Only
 *                        quotes from the last 60 s count. Binance trades against USDT, so its prices are
 *                        converted at Coinbase's live USDT-USD price; without it the gap shows "—". Gaps ignore
 *                        fees and transfer times; the section says so.
 *   Market TV            /?tv=1 or the menu button: the watchlist as large live tiles for a spare screen. Keeps
 *                        the screen awake while visible (Screen Wake Lock), Esc or "Exit" returns to the page.
 *   Sync link            copies the watchlist and holdings to another device: /#w=BTC,ETH&b=BTC:0.5:40000
 *                        (coin:quantity:average buy price). Browsers never send the part after "#" to a server.
 */
(function () {
  "use strict";
  const api = window.CPT;
  if (!api || api.MODE !== "home") return;
  const { state, fmtPrice, esc, coinUrl, hrefAttr, getRate, currSymbol, store, renamed, showToast } = api;
  // Five significant digits, so the two prices give the percentage shown beside them.
  const gapPrice = usd => { const r = getRate(); if (!r) return "—"; const v = usd / r; return v >= 100 ? fmtPrice(usd) : currSymbol() + v.toFixed(Math.min(14, 4 - Math.floor(Math.log10(v)))); };
  const $ = id => document.getElementById(id);
  const EX = { CB: "Coinbase", BN: "Binance", KR: "Kraken" };
  const FRESH_MS = 60e3;
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------- Exchange price gaps ---------------- */
  const gapList = $("gapList");
  // An exchange that quotes a very small price with one or two digits moves in steps of several percent: that is
  // rounding, not a gap, so its quote is left out until it has shown three digits.
  const digits = {};
  const coarse = (id, p) => p < 1e-4 && (digits[id] = Math.max(digits[id] || 0, p.toExponential().replace(/e.*|\D/g, "").length)) < 3;
  function usdQuotes(c, now) {
    const usdt = state.coins.get("USDT");
    const usdtUsd = usdt && usdt.exAt && now - (usdt.exAt.CB || 0) < 10 * 60e3 ? usdt.exPrices.CB : null;
    const out = [];
    for (const ex of ["CB", "BN", "KR"]) {
      const p = c.exPrices[ex], at = c.exAt && c.exAt[ex];
      if (!(p > 0) || !at || now - at > FRESH_MS || coarse(c.sym + ex, p)) continue;
      if (ex === "BN") { if (usdtUsd > 0) out.push([ex, p * usdtUsd]); } else out.push([ex, p]);
    }
    return out;
  }
  function drawGaps() {
    // Don't rebuild under keyboard focus (it would drop focus and a screen reader's place).
    if (document.hidden || gapList.contains(document.activeElement)) return false;
    const now = Date.now();
    const rows = [];
    state.coins.forEach(c => {
      if (c.sectors.includes("Stable") || !c.hasPage) return;
      const q = usdQuotes(c, now);
      if (q.length < 2) return;
      q.sort((a, b) => a[1] - b[1]);
      const lo = q[0], hi = q[q.length - 1];
      rows.push({ c, lo, hi, pct: (hi[1] / lo[1] - 1) * 100 });
    });
    rows.sort((a, b) => b.pct - a.pct);
    const top = rows.slice(0, 5);
    if (!top.length) return false; // keep the placeholders until two exchanges have reported
    const max = Math.max(top[0].pct, 0.05);
    gapList.innerHTML = top.map(r => `<li class="gap-row">
        <a class="gap-sym" ${hrefAttr(coinUrl(r.c.sym))}>${esc(r.c.sym)}</a>
        <span class="gap-mid"><span class="gap-bar" style="width:${Math.max(2, (r.pct / max) * 100).toFixed(1)}%"></span>
          <span class="gap-where">Lowest: ${EX[r.lo[0]]} ${gapPrice(r.lo[1])}</span><span class="gap-where">Highest: ${EX[r.hi[0]]} ${gapPrice(r.hi[1])}</span></span>
        <span class="gap-pct">${r.pct.toFixed(2)}%</span>
      </li>`).join("");
    const t = $("gapTime");
    if (t) t.textContent = new Date().toLocaleTimeString();
    return true;
  }
  // Every 10 s, so a row doesn't move away from a finger; every 2 s until the first list is there.
  const loopGaps = () => setTimeout(loopGaps, drawGaps() === false ? 2000 : 10000);
  if (gapList) setTimeout(loopGaps, 1500);

  /* ---------------- Market TV ---------------- */
  let tv = null, wake = null, tvQueued = false;
  function tvCoins() {
    const w = Array.from(state.watchlist).filter(s => state.coins.has(s));
    const order = state.order.filter(s => w.includes(s)).concat(w.filter(s => !state.order.includes(s)));
    const list = order.length ? order : ["BTC", "ETH", "SOL"];
    return list.slice(0, 9).map(s => state.coins.get(s));
  }
  async function keepAwake() {
    try {
      if (!("wakeLock" in navigator) || document.hidden || !tv) return;
      const lock = await navigator.wakeLock.request("screen");
      if (tv) wake = lock; else lock.release().catch(() => {}); // TV closed while the request was pending
    } catch (_) { wake = null; }
  }
  function tile(c) {
    const s = esc(c.sym);
    return `<a class="tv-tile" ${hrefAttr(coinUrl(c.sym))}><span class="tv-sym">${s}<small>${esc(c.name)}</small></span>
      <span class="tv-price" id="tvp-${s}">${fmtPrice(c.price)}</span><span class="tv-chg" id="tvc-${s}"></span></a>`;
  }
  function drawTv() {
    tvQueued = false;
    if (!tv) return;
    tvCoins().forEach(c => {
      const p = $(`tvp-${c.sym}`), ch = $(`tvc-${c.sym}`);
      if (!p) return;
      p.textContent = fmtPrice(c.price);
      ch.textContent = c.live ? `${c.change24h >= 0 ? "▲ +" : "▼ −"}${Math.abs(c.change24h).toFixed(2)}%` : "—";
      ch.className = "tv-chg " + (!c.live ? "" : c.change24h >= 0 ? "txt-up" : "txt-down");
    });
    const movers = Array.from(state.coins.values()).filter(c => c.live && c.hasPage && !c.sectors.includes("Stable"))
      .sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h)).slice(0, 12);
    const tape = $("tvTape");
    if (tape && movers.length) tape.textContent = movers.map(c => `${c.sym} ${c.change24h >= 0 ? "+" : "−"}${Math.abs(c.change24h).toFixed(1)}%`).join("   ·   ");
  }
  function clock() { const el = $("tvClock"); if (el) el.textContent = new Date().toLocaleTimeString(); }
  let clockTimer = 0;
  function openTv(fromClick) {
    if (tv) return;
    tv = document.createElement("div");
    tv.className = "tv-board";
    tv.id = "tvBoard";
    tv.setAttribute("role", "region");
    tv.setAttribute("aria-label", "Market TV: live prices for your watchlist");
    const coins = tvCoins();
    tv.innerHTML = `<div class="tv-top"><span class="tv-brand">CryptoPriceTicker · live</span><span class="tv-clock" id="tvClock"></span>
        <button type="button" class="action-btn" id="tvFull">Full screen</button><button type="button" class="action-btn" id="tvExit">Exit TV (Esc)</button></div>
      <div class="tv-grid tv-n${Math.min(coins.length, 9)}">${coins.map(tile).join("")}</div>
      <p class="tv-tape" id="tvTape" aria-hidden="true">Connecting to the exchanges…</p>`;
    document.body.appendChild(tv);
    document.documentElement.classList.add("tv-on");
    document.querySelectorAll("body > :not(.tv-board)").forEach(el => { el.inert = true; }); // Tab stays on the board
    $("tvExit").addEventListener("click", closeTv);
    $("tvFull").addEventListener("click", () => { const r = document.documentElement.requestFullscreen; if (r) document.documentElement.requestFullscreen().catch(() => {}); });
    if (!document.documentElement.requestFullscreen) $("tvFull").hidden = true;
    if (fromClick && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    keepAwake();
    clock(); clockTimer = setInterval(clock, 1000);
    drawTv();
    $("tvExit").focus();
    const u = new URL(location.href); u.searchParams.set("tv", "1"); history.replaceState(null, "", u);
  }
  function closeTv() {
    if (!tv) return;
    tv.remove(); tv = null;
    document.documentElement.classList.remove("tv-on");
    document.querySelectorAll("body > [inert]").forEach(el => { el.inert = false; });
    clearInterval(clockTimer);
    if (wake) { wake.release().catch(() => {}); wake = null; }
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    const u = new URL(location.href); u.searchParams.delete("tv"); history.replaceState(null, "", u.pathname + (u.search || ""));
    const back = document.querySelector(".menu-pop summary"); if (back) back.focus();
  }
  document.addEventListener("keydown", e => { if (e.key === "Escape" && tv) closeTv(); });
  document.addEventListener("visibilitychange", () => { if (tv && !document.hidden) keepAwake(); });
  const btn = $("tvBtn");
  if (btn) btn.addEventListener("click", () => { const m = btn.closest("details"); if (m) m.open = false; openTv(true); });
  if (new URLSearchParams(location.search).get("tv") === "1") openTv(false);

  /* ---------------- Sync link ---------------- */
  // Links made before 28 Dec 2026 carry the same w= and b= after "?"; they keep working.
  function readSync() {
    const q = [location.hash.slice(1), location.search].map(s => new URLSearchParams(s)).find(u => u.has("w") && u.has("b"));
    if (!q) return;
    history.replaceState(null, "", location.pathname); // keep the private link out of the address bar
    // Chrome answers a question from a background tab with "Cancel" without showing it, so wait until the tab is seen.
    if (document.hidden) document.addEventListener("visibilitychange", () => applySync(q), { once: true }); else applySync(q);
  }
  function applySync(q) {
    const w = q.get("w").split(",").map(s => renamed(s.trim().toUpperCase())).filter(s => state.coins.has(s));
    const b = {}, cost = {};
    q.get("b").split(",").forEach(entry => {
      const [sym, qty, buy] = entry.split(":");
      const s = renamed(sym.trim().toUpperCase());
      if (state.coins.has(s) && parseFloat(qty) > 0) b[s] = parseFloat(qty);
      if (b[s] && parseFloat(buy) > 0) cost[s] = parseFloat(buy);
    });
    const saved = store.json("cpt_watch", []).length || Object.keys(state.bag).length;
    if (saved && !confirm(`Replace the watchlist and holdings saved in this browser with the ones in this link (watchlist: ${w.length}, holdings: ${Object.keys(b).length})?`)) {
      return showToast("Nothing changed: your saved watchlist and holdings are still here.");
    }
    state.watchlist = new Set(w);
    state.bag = b;
    state.cost = cost;
    store.set("cpt_watch", w);
    store.set("cpt_bag", b);
    store.set("cpt_cost", cost);
    api.render();
    showToast("💾 Watchlist and bag loaded from your sync link.");
  }
  readSync();
  addEventListener("hashchange", readSync); // a new link pasted while the page is open changes only the hash
  const syncBtn = $("syncBtn");
  if (syncBtn) syncBtn.addEventListener("click", () => {
    if (!$("syncModal")) document.body.insertAdjacentHTML("beforeend", `<div class="modal-backdrop" id="syncModal" role="dialog" aria-modal="true" aria-labelledby="syncTitle">
        <div class="modal-card">
          <div class="modal-head"><h2 id="syncTitle">Copy my list to another device</h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
          <p style="color:var(--text-secondary);font-size:.7813rem">Open this link on another device to copy your watchlist, bag quantities and buy prices there. They sit after the # sign, which browsers don't send to any website. Anyone with the link can see them, so keep it private.</p>
          <input type="text" class="sync-input" id="syncUrlInput" readonly aria-label="Sync link" />
          <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="action-btn btn-accent" data-action="copy" data-target="syncUrlInput" data-msg="Link copied.">Copy the link</button></div>
        </div>
      </div>`);
    const bag = Object.entries(state.bag).map(([k, v]) => `${k}:${v}${state.cost[k] ? ":" + state.cost[k] : ""}`);
    $("syncUrlInput").value = `${location.origin}/#w=${encodeURIComponent(Array.from(state.watchlist).join(","))}&b=${encodeURIComponent(bag.join(","))}`;
    api.openModal("syncModal");
  });

  // Live updates from app.js: TV tiles at most twice a second.
  window.CPT_HOME = () => { if (tv && !tvQueued) { tvQueued = true; setTimeout(drawTv, reduce ? 1000 : 500); } };
})();
