/* CryptoPriceTicker.com — Link to a moment (coin pages). A UTC minute → each exchange's one-minute candle, and a
 * link (/coin/btc/#at=2026-11-27T14:32Z) that opens the page on the same answer. The fragment never reaches the
 * server, so there are no new pages to index. Kraken keeps minute candles for ~12 hours only. Nothing loads until
 * Show or a #at= link; a minute with no trades shows "—", never a filled-in price.
 */
(function () {
  "use strict";
  const api = window.CPT;
  const form = document.getElementById("momentForm");
  if (!api || api.MODE !== "coin" || !form) return;
  const c = api.state.coins.get(api.state.coinPageSym);
  if (!c) return;
  const $ = id => document.getElementById(id);
  const out = $("momentOut"), input = $("momentAt"), share = $("momentShare"), urlBox = $("momentUrl");
  const MIN = 60e3, KRAKEN_SPAN = 715 * MIN /* Kraken returns 720 rows, the newest unfinished */, EARLIEST = Date.parse("2015-01-01T00:00:00Z");
  const NAMES = { BN: "Binance", CB: "Coinbase", KR: "Kraken" };
  const KR_REST = { BTC: "XBT", DOGE: "XDG" }; // Kraken REST names that differ from the ticker
  const feeds = c.feeds.filter(f => NAMES[f]);
  const esc = api.esc;
  let run = 0; // drops answers from an older request when the visitor asks again

  // "2026-11-27T14:32Z", "2026-11-27T14:32" or with seconds → the minute's start in ms (UTC), or NaN.
  function parse(s) {
    const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?Z?$/.exec(String(s || "").trim());
    if (!m) return NaN;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    const d = new Date(t); // rejects 2026-02-30 and 25:00, which Date.UTC would roll over
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && d.getUTCHours() === +m[4] ? t : NaN;
  }
  const isoMin = t => new Date(t).toISOString().slice(0, 16); // 2026-11-27T14:32
  const utcText = t => new Date(t).toLocaleString("en-US", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }) + " UTC";
  const localText = t => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
  // Prices as traded, in US dollars: cents from $1, four significant figures below.
  const usd = v => !(v > 0) ? "—" : "$" + (v >= 1 ? v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v.toPrecision(4));
  const vol = v => !(v >= 0) ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: v >= 100 ? 0 : 4 });

  async function getJson(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); }
  // Each returns { o, h, l, c, v } for the minute starting at t, null for a minute with no trades, or throws.
  const FETCH = {
    async BN(t) {
      const k = await getJson(`https://data-api.binance.vision/api/v3/klines?symbol=${(c.tickers.BN || c.sym)}USDT&interval=1m&startTime=${t}&endTime=${t + MIN - 1}&limit=1`);
      const x = k.find(r => r[0] === t);
      return x && +x[8] > 0 ? { o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5] } : null;
    },
    async CB(t) {
      const k = await getJson(`https://api.exchange.coinbase.com/products/${(c.tickers.CB || c.sym)}-USD/candles?granularity=60&start=${new Date(t).toISOString()}&end=${new Date(t + MIN).toISOString()}`);
      const x = Array.isArray(k) && k.find(r => r[0] * 1000 === t); // [time, low, high, open, close, volume]
      return x ? { o: +x[3], h: +x[2], l: +x[1], c: +x[4], v: +x[5] } : null;
    },
    async KR(t) {
      if (Date.now() - t > KRAKEN_SPAN) return "old";
      const r = await getJson(`https://api.kraken.com/0/public/OHLC?pair=${KR_REST[c.tickers.KR || c.sym] || c.tickers.KR || c.sym}USD&interval=1&since=${t / 1000 - 60}`);
      if (r.error && r.error.length) throw new Error(r.error[0]);
      const key = Object.keys(r.result || {}).find(k => k !== "last");
      const x = ((r.result || {})[key] || []).find(row => row[0] * 1000 === t); // [time, open, high, low, close, vwap, volume, count]
      return x && +x[7] > 0 ? { o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[6] } : null;
    }
  };

  function show(html) { out.innerHTML = html; }
  function setShare(t) {
    const link = `${location.origin}${location.pathname}#at=${isoMin(t)}Z`;
    urlBox.value = link;
    share.hidden = false;
    // Keep the address bar on the same link without adding a history step or firing hashchange.
    try { history.replaceState(history.state, "", `#at=${isoMin(t)}Z`); } catch (_) { /* file:// or a sandbox */ }
  }

  async function lookup(t) {
    const id = ++run;
    share.hidden = true;
    if (isNaN(t)) return show(`<p class="tm-msg">— That isn't a time this box can read. Use a date and a minute, like 2026-11-27 14:32 (UTC).</p>`);
    if (t < EARLIEST) return show(`<p class="tm-msg">— Pick a minute from January 2015 on.</p>`);
    if (t + MIN > Date.now()) return show(`<p class="tm-msg">— That minute hasn't finished yet. Pick one in the past.</p>`);
    if (!feeds.length) return show(`<p class="tm-msg">— No minute prices for ${esc(c.sym)} from Binance, Coinbase or Kraken.</p>`);
    show(`<p class="tm-msg">Fetching ${esc(c.sym)}'s ${esc(utcText(t))} candle from ${feeds.map(f => NAMES[f]).join(", ")}…</p>`);
    const res = await Promise.all(feeds.map(f => FETCH[f](t).then(v => v, () => "error")));
    if (id !== run) return;
    const rows = feeds.map((f, i) => {
      const r = res[i], name = NAMES[f] + (f === "BN" ? " (USDT)" : "");
      if (r === "old") return `<tr><th scope="row">${name}</th><td colspan="5">— Kraken keeps minute prices for the last 12 hours only</td></tr>`;
      if (r === "error") return `<tr><th scope="row">${name}</th><td colspan="5">— didn't answer; try again in a minute</td></tr>`;
      if (!r) return `<tr><th scope="row">${name}</th><td colspan="5">— no trades in that minute</td></tr>`;
      return `<tr><th scope="row">${name}</th><td>${usd(r.o)}</td><td>${usd(r.h)}</td><td>${usd(r.l)}</td><td>${usd(r.c)}</td><td>${vol(r.v)}</td></tr>`;
    }).join("");
    const closes = res.filter(r => r && typeof r === "object").map(r => r.c);
    let gap = "";
    if (closes.length > 1) {
      const lo = Math.min(...closes), hi = Math.max(...closes), pct = (hi / lo - 1) * 100;
      gap = `<p class="tm-line">The exchanges' closing prices for that minute were ${pct < 0.005 ? "the same to the cent" : `${pct.toFixed(2)}% apart (${usd(lo)} to ${usd(hi)})`}.</p>`;
    }
    show(`<p class="tm-line">${esc(c.sym)} in the minute from ${esc(utcText(t))} (${esc(localText(t))} your time):</p>
      <div class="depth-scroll"><table class="history-table depth-table">
        <thead><tr><th scope="col">Exchange</th><th scope="col">Open</th><th scope="col">High</th><th scope="col">Low</th><th scope="col">Close</th><th scope="col">Volume (${esc(c.sym)})</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      ${gap}
      <p class="disclaimer">One-minute candles as each exchange publishes them, in US dollars (Binance in USDT, treated as dollars). Past prices only.</p>`);
    if (closes.length) setShare(t);
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    lookup(parse(input.value));
  });

  // #at=2026-11-27T14:32Z: fill the box, show the answer and bring the box into view.
  let landing = [], held = false;
  ["wheel", "touchstart", "keydown", "pointerdown"].forEach(e => addEventListener(e, () => { held = true; }, { passive: true }));
  function fromHash() {
    const m = /^#at=([^&]+)/.exec(location.hash);
    if (!m) return;
    let s;
    try { s = decodeURIComponent(m[1]); } catch (_) { s = ""; }
    const t = parse(s);
    if (!isNaN(t)) input.value = isoMin(t);
    lookup(t);
    // Boxes above still grow after the first scroll (chart, tables), so land again until the visitor scrolls.
    const box = $("moment");
    if (!box) return;
    landing.forEach(clearTimeout);
    held = false;
    const go = () => held || box.scrollIntoView({ block: "start" });
    landing = [0, 500, 1500, 3000].map(ms => setTimeout(go, ms));
  }
  window.addEventListener("hashchange", fromHash);
  fromHash();
})();
