/* CryptoPriceTicker.com — Spike check (coin pages): did a jump happen on every exchange, or on one only?
 *
 * Reads the coin's one-minute candles for the last 12 hours from each listed exchange (Binance, Coinbase, Kraken;
 * Kraken keeps 12 hours of minutes), then, minute by minute, compares each exchange's high and low with what the
 * other exchanges reached in the same minute and the minutes either side. A high or low that is the set amount
 * beyond every other exchange AND beyond that exchange's own previous price is a one-exchange spike (a thin book, a
 * fat-finger trade or a bad print). A minute that moved that much where the others moved too is a real move.
 * Loads when the box comes into view; nothing is stored. self.cptSpikes is exposed for tests (tests/spikes.cjs).
 */
(function () {
  "use strict";
  const MIN = 60e3;

  // series: { BN: [[t, o, h, l, c], ...], CB: ..., KR: ... } (finished minutes with trades), th: 0.03 for 3%.
  // → { checked, spikes: [{ t, ex, side, price, gap, others: { ex: [l, h, c] } }], moves: [{ t, move, exs }], top }
  function analyze(series, th) {
    const by = {}, times = new Set();
    for (const ex in series) {
      by[ex] = new Map();
      for (const r of series[ex]) if (r[2] > 0 && r[3] > 0) { by[ex].set(r[0], r); times.add(r[0]); }
    }
    const exs = Object.keys(by), ts = [...times].sort((a, b) => a - b), base = {}, move = {};
    // Pass 1: each exchange's move in each minute, from its own previous close (its open for its first minute).
    for (const ex of exs) {
      base[ex] = new Map(); move[ex] = new Map();
      let last = 0;
      for (const t of ts) {
        const r = by[ex].get(t);
        if (!r) continue;
        const b = last || r[1];
        base[ex].set(t, b); move[ex].set(t, Math.max(r[2] / b - 1, 1 - r[3] / b));
        last = r[4];
      }
    }
    // Clocks and feeds differ by a few seconds, so another exchange counts for the minute before and after too.
    const near = (x, t) => [t - MIN, t, t + MIN].filter(u => by[x].has(u));
    const spikes = [], moves = [];
    let checked = 0, top = null;
    for (const t of ts) {
      const here = exs.filter(ex => by[ex].has(t));
      if (here.length < 2) continue;
      checked++;
      let big = 0;
      const movers = [];
      for (const ex of here) {
        const [, , h, l] = by[ex].get(t), b = base[ex].get(t);
        let hi = 0, lo = Infinity; // the most and least any other exchange traded at around this minute
        for (const x of exs) if (x !== ex) for (const u of near(x, t)) { const r = by[x].get(u); hi = Math.max(hi, r[2]); lo = Math.min(lo, r[3]); }
        // A spike is beyond every other exchange AND beyond this exchange's own previous price, so a market that
        // trades at a steady premium, or catches up after a quiet spell, is not one.
        const up = Math.min(h / hi - 1, h / b - 1), dn = Math.min(1 - l / lo, 1 - l / b);
        const gap = Math.max(up, dn), side = up >= dn ? "high" : "low";
        // ...and the exchange's own close came back to within half the threshold of the others' prices in this minute
        // or the next two, so a jump that holds (the others catching up a few minutes later) is not called a glitch.
        const back = [t, t + MIN, t + 2 * MIN].some(u => { const r = by[ex].get(u); return r && (side === "high" ? r[4] <= hi * (1 + th / 2) : r[4] >= lo * (1 - th / 2)); });
        if (!top || gap > top.gap) top = { t, ex, side, gap };
        if (gap >= th && back) {
          const others = {};
          let also = 0; // how far the other exchanges moved that minute themselves (a wick deeper than a real move)
          for (const x of here) if (x !== ex) { const r = by[x].get(t); others[x] = [r[3], r[2], r[4]]; also = Math.max(also, move[x].get(t)); }
          spikes.push({ t, ex, side, price: side === "high" ? h : l, gap: side === "high" ? h / hi - 1 : 1 - l / lo, others, also: also >= th / 2 ? also : 0 });
        } else if (move[ex].get(t) >= th && exs.some(x => x !== ex && near(x, t).some(u => move[x].get(u) >= th / 2))) {
          movers.push(ex);
          big = Math.max(big, move[ex].get(t));
        }
      }
      if (movers.length) moves.push({ t, move: big, exs: movers });
    }
    return { checked, spikes, moves, top };
  }

  const api = window.CPT;
  const box = document.getElementById("spikesOut"), form = document.getElementById("spikesForm");
  self.cptSpikes = { analyze };
  if (!api || api.MODE !== "coin" || !box) return;
  const { state, esc, tickerOf } = api;
  const c = state.coins.get(state.coinPageSym);
  if (!c) return;
  const NAMES = { BN: "Binance", CB: "Coinbase", KR: "Kraken" }, KR_REST = { BTC: "XBT", DOGE: "XDG" }, SPAN = 720 * MIN;
  const feeds = c.feeds.filter(f => NAMES[f]);
  async function get(url) {
    const ctrl = new AbortController(), tm = setTimeout(() => ctrl.abort(), 12000);
    try { const r = await fetch(url, { signal: ctrl.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
    finally { clearTimeout(tm); }
  }
  // Each returns [[t, o, h, l, c], ...] for minutes from `from` on that had trades.
  const FETCH = {
    async BN(from) {
      const k = await get(`https://data-api.binance.vision/api/v3/klines?symbol=${tickerOf(c, "BN")}USDT&interval=1m&startTime=${from}&limit=720`);
      return k.filter(x => +x[8] > 0).map(x => [+x[0], +x[1], +x[2], +x[3], +x[4]]);
    },
    async CB(from) { // 300 candles a request at most: [time, low, high, open, close, volume], newest first, empty minutes left out
      const parts = [];
      for (let s = from; s < Date.now(); s += 300 * MIN) parts.push(get(`https://api.exchange.coinbase.com/products/${tickerOf(c, "CB")}-USD/candles?granularity=60&start=${new Date(s).toISOString()}&end=${new Date(Math.min(s + 299 * MIN, Date.now())).toISOString()}`));
      return (await Promise.all(parts)).flat().map(x => [x[0] * 1000, +x[3], +x[2], +x[1], +x[4]]);
    },
    async KR(from) { // [time, open, high, low, close, vwap, volume, count]
      const T = tickerOf(c, "KR");
      const j = await get(`https://api.kraken.com/0/public/OHLC?pair=${KR_REST[T] || T}USD&interval=1&since=${from / 1000 - 60}`);
      if (j.error && j.error.length) throw new Error("kraken");
      const key = Object.keys(j.result || {}).find(k => k !== "last");
      return ((j.result || {})[key] || []).filter(x => +x[7] > 0).map(x => [x[0] * 1000, +x[1], +x[2], +x[3], +x[4]]);
    }
  };
  const usd = v => "$" + (v >= 1 ? v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v.toPrecision(4));
  const pct = v => `${(v * 100).toFixed(v < 0.01 ? 2 : 1)}%`;
  const hm = t => new Date(t).toLocaleString([], new Date(t).toDateString() === new Date().toDateString() ? { hour: "numeric", minute: "2-digit" } : { weekday: "short", hour: "numeric", minute: "2-digit" });
  const iso = t => new Date(t).toISOString().slice(0, 16);
  const list = a => a.join(", ").replace(/, ([^,]*)$/, " and $1");
  let data = null, got = [], from = 0, run = 0;

  function draw() {
    const th = (+(document.getElementById("spikesMin") || {}).value || 3) / 100;
    const r = analyze(data, th), names = list(got.map(f => NAMES[f]));
    // "Link to a moment" box (assets/moment.js), when this page has it: open that minute there.
    const at = t => document.getElementById("momentForm") ? ` <a href="#at=${iso(t)}Z">Open this minute</a>` : "";
    if (!r.checked) {
      box.innerHTML = `<p class="tm-msg">— ${esc(names)} had no minutes with trades in common in the last 12 hours, so there was nothing to compare. Try again later.</p>`;
      return;
    }
    const head = `<p class="tm-line">Checked ${r.checked.toLocaleString("en-US")} minutes of ${esc(c.sym)} trading on ${esc(names)}, from ${esc(hm(from))} to now (your time), for jumps of ${pct(th).replace(/\.0%$/, "%")} or more.</p>`;
    const sp = r.spikes.slice(-8).reverse().map(s => `<tr><th scope="row" class="col-left">${esc(hm(s.t))}</th><td>${NAMES[s.ex]}</td>
      <td>${s.side === "high" ? "High" : "Low"} ${usd(s.price)}, ${pct(s.gap)} ${s.side === "high" ? "above" : "below"} the others${s.also ? ` (they ${s.side === "high" ? "rose" : "fell"} too, by up to ${pct(s.also)})` : ""}${at(s.t)}</td>
      <td class="col-left">${Object.entries(s.others).map(([x, [l, h, cl]]) => `${NAMES[x]} ${usd(l)} to ${usd(h)}, closed ${usd(cl)}`).join("<br>")}</td></tr>`).join("");
    const spikes = r.spikes.length
      ? `<p class="tm-line"><strong>${r.spikes.length === 1 ? "1 spike" : `${r.spikes.length} spikes`} on one exchange only</strong>: that exchange traded beyond every other exchange's price for the minute and then came back, so it was most likely a thin order book, a fat-finger trade or a bad print rather than the market.${r.spikes.length > 8 ? " The 8 most recent:" : ""}</p>
        <div class="depth-scroll"><table class="history-table depth-table"><thead><tr><th scope="col" class="col-left">Minute</th><th scope="col">Exchange</th><th scope="col">Spike</th><th scope="col" class="col-left">Other exchanges that minute</th></tr></thead><tbody>${sp}</tbody></table></div>`
      : `<p class="tm-line">No spike of that size on just one exchange.${r.top && r.top.gap > 0 ? ` The furthest any exchange went beyond the others was ${pct(r.top.gap)} (${esc(NAMES[r.top.ex])}'s ${r.top.side} at ${esc(hm(r.top.t))}).` : ""}</p>`;
    const mv = r.moves.slice(-5).reverse().map(m => `${esc(hm(m.t))} (${pct(m.move)}, ${esc(list(m.exs.map(x => NAMES[x])))})`);
    const moves = `<p class="tm-line">${mv.length ? `Real moves of that size, seen on more than one exchange: ${mv.join("; ")}${r.moves.length > 5 ? `, and ${r.moves.length - 5} more` : ""}.` : `No minute moved that much on several exchanges either.`}</p>`;
    box.innerHTML = head + spikes + moves + `<p class="disclaimer">One-minute candles as each exchange publishes them, in US dollars (Binance in USDT). Compared with the other exchanges in the same minute and the minutes either side.${got.includes("KR") ? " Kraken keeps minute prices for 12 hours." : ""}</p>`;
  }

  async function load() {
    const id = ++run;
    if (feeds.length < 2) {
      box.innerHTML = `<p class="tm-msg">— ${esc(c.sym)} trades on ${feeds.length ? NAMES[feeds[0]] : "no exchange this site reads"} only here, so there is no second exchange to compare a spike with.</p>`;
      return;
    }
    from = Math.floor((Date.now() - SPAN) / MIN) * MIN;
    box.innerHTML = `<p class="tm-msg">Reading ${esc(c.sym)}'s minute prices for the last 12 hours from ${esc(list(feeds.map(f => NAMES[f])))}…</p>`;
    const res = await Promise.all(feeds.map(f => FETCH[f](from).catch(() => null)));
    if (id !== run) return;
    const done = Date.now() - MIN; // the running minute is not finished
    data = {}; got = [];
    feeds.forEach((f, i) => { if (res[i] && res[i].length) { data[f] = res[i].filter(r => r[0] >= from && r[0] <= done); got.push(f); } });
    if (got.length < 2) {
      box.innerHTML = `<p class="tm-msg">— Couldn't read minute prices from at least two exchanges just now${got.length ? ` (only ${NAMES[got[0]]} answered)` : ""}. Press Check again in a minute.</p>`;
      return;
    }
    draw();
  }
  if (form) form.addEventListener("submit", e => { e.preventDefault(); load(); });
  const sel = document.getElementById("spikesMin");
  if (sel) sel.addEventListener("change", () => { if (data) draw(); });
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: "300px" });
    io.observe(box);
  } else load();
})();
