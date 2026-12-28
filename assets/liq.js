/* CryptoPriceTicker.com — "Liquidations, live" (home page).
 *
 * Forced closes of leveraged futures positions, read in the visitor's browser from four exchanges' public streams:
 *   Kraken Futures  trade feed, trades marked "liquidation" (the forced close is the taker: a sell closes a long)
 *   OKX             liquidation-orders channel, all perpetual swaps (size in contracts × contract value from
 *                   OKX's public instrument list, cached for a day)
 *   Bybit           allLiquidation.<coin>USDT for the site's top coins (S = "Buy" means a long was closed)
 *   Binance         !forceOrder@arr (at most the largest forced close per contract per second)
 * Bybit, OKX and Binance turn away visitors in some countries (the United States among them); the section names the
 * exchanges that answered. Everything counts from the moment the section starts, nothing is stored or sent.
 *
 * Rekt scale: log10 of the dollars forced closed within 60 seconds on the exchanges we can see, so $100K is 5.0 and
 * $1M is 6.0, like an earthquake magnitude. It is a floor: exchanges don't publish every liquidation.
 * Starts when the section comes into view and the tab is visible; stops when the tab is hidden. self.cptLiq is for tests.
 */
(function () {
  "use strict";
  const NAME = { KF: "Kraken", OK: "OKX", BY: "Bybit", BN: "Binance" };
  const WINDOW = 60e3, KEEP = 3600e3, CAP = 5000, TAPE = 6, MIN_TAPE = 1000;
  // Contract symbol → coin: drop the quote and any 1000 multiplier (1000PEPEUSDT, SHIB1000USDT), XBT is Bitcoin.
  const base = s => { const b = String(s || "").toUpperCase().replace(/^PF_|^PI_/, "").split(/[-_]/)[0].replace(/(USDT|USDC|USD)$/, "").replace(/^1000+|1000+$/, ""); return b === "XBT" ? "BTC" : b; };
  const ev = (ex, sym, long, usd, t) => (usd > 0 && t > 0 && sym ? [{ ex, sym, long, usd, t }] : []);
  // Each parser returns [{ ex, sym, long (true when a long position was closed), usd, t }].
  const parse = {
    BN: m => { const o = m && m.o; return o ? ev("BN", base(o.s), o.S === "SELL", (+o.z || +o.q) * +o.ap, +o.T) : []; },
    BY: m => (m && Array.isArray(m.data) && /^allLiquidation\./.test(m.topic || "") ? m.data.flatMap(d => ev("BY", base(d.s), d.S === "Buy", +d.v * +d.p, +d.T)) : []),
    OK: (m, ct) => (m && m.arg && m.arg.channel === "liquidation-orders" && Array.isArray(m.data) ? m.data.flatMap(g => {
      const c = ct && ct[g.instId];
      if (!c) return [];
      return (g.details || []).flatMap(d => ev("OK", base(g.instId), d.side === "sell", c[1] ? +d.sz * c[0] : +d.sz * c[0] * +d.bkPx, +d.ts));
    }) : []),
    KF: m => (m && m.feed === "trade" && m.type === "liquidation" ? ev("KF", base(m.product_id), m.side === "sell", +m.qty * +m.price, +m.time) : [])
  };
  const mag = usd => (usd >= 1 ? Math.log10(usd) : null);
  // Largest dollar total inside any 60-second window, from events sorted by time.
  function burst(list) {
    let best = null, sum = 0, i = 0;
    for (let j = 0; j < list.length; j++) {
      sum += list[j].usd;
      while (list[i].t < list[j].t - WINDOW) sum -= list[i++].usd;
      if (!best || sum > best.usd) best = { usd: sum, t: list[j].t };
    }
    return best;
  }
  self.cptLiq = { parse, base, mag, burst };

  const api = window.CPT;
  const box = document.getElementById("liqBox");
  if (!api || api.MODE !== "home" || !box || !("WebSocket" in window)) return;
  const { state, esc, coinUrl, hrefAttr } = api;
  const $ = id => document.getElementById(id);
  const reg = window.CPT_COINS || [];
  // Exchange tickers that differ from the site's symbol (GRAM trades as TON) map back to the site's coin.
  const ALIAS = {};
  reg.forEach(c => [c.formerly, ...Object.values(c.tickers || {})].forEach(t => { if (t && t !== c.sym) ALIAS[t] = c.sym; }));
  const top = reg.filter(c => !(c.sectors || []).includes("Stable")).slice(0, 30);
  const exSym = c => (c.tickers && (c.tickers.KR || c.tickers.CB)) || c.sym;
  const BY_SYM = { PEPE: "1000PEPE", SHIB: "SHIB1000", BONK: "1000BONK", FLOKI: "1000FLOKI" };
  const usd = v => (v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${Math.round(v)}`);
  const clock = t => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
  const hm = t => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const fmtMag = v => (v === null ? "—" : v.toFixed(1));

  // list, the running totals and the best minute survive a hidden tab; the streams don't, so a pause is named.
  let list = [], socks, status, timers, since = 0, paused = false, gen = 0, running = false, dirty = false, okCt = null;
  let longs = 0, shorts = 0, best = null;

  // Windows run on arrival time (e.at), so a visitor's clock that is off doesn't drop or misplace events; the
  // exchange's own time (e.t) is shown on the tape. Events more than 10 minutes older than their arrival are replays.
  function add(items) {
    const now = Date.now();
    for (const e of items) {
      e.sym = ALIAS[e.sym] || e.sym;
      if (e.t < now - 600e3) continue;
      e.at = now;
      list.push(e);
      if (e.long) longs += e.usd; else shorts += e.usd;
      dirty = true;
    }
    if (list.length > CAP) list.splice(0, list.length - CAP);
  }

  async function loadCt() {
    try { const c = JSON.parse(localStorage.getItem("cptOkxCt") || "null"); if (c && Date.now() - c.at < 86400e3) return c.m; } catch (_) {}
    const ctrl = new AbortController(), tm = setTimeout(() => ctrl.abort(), 10000);
    try {
      const r = await fetch("https://www.okx.com/api/v5/public/instruments?instType=SWAP", { signal: ctrl.signal });
      const j = await r.json(), m = {};
      for (const x of j.data || []) if (+x.ctVal > 0) m[x.instId] = [+x.ctVal, x.ctType === "inverse" ? 1 : 0];
      if (!Object.keys(m).length) return null;
      try { localStorage.setItem("cptOkxCt", JSON.stringify({ at: Date.now(), m })); } catch (_) {}
      return m;
    } catch (_) { return null; } finally { clearTimeout(tm); }
  }

  const WSS = { KF: "wss://futures.kraken.com/ws/v1", OK: "wss://ws.okx.com:8443/ws/v5/public", BY: "wss://stream.bybit.com/v5/public/linear", BN: "wss://fstream.binance.com/market/ws/!forceOrder@arr" };
  const PING = { KF: [50e3, '{"event":"subscribe","feed":"heartbeat"}'], OK: [25e3, "ping"], BY: [20e3, '{"op":"ping"}'] };
  function open(ex, g, tries) {
    const ws = new WebSocket(WSS[ex]);
    socks[ex] = ws;
    let ok = false;
    ws.onopen = () => {
      if (g !== gen) return ws.close();
      ok = true; status[ex] = "live"; dirty = true;
      if (ex === "KF") top.forEach(c => { const s = exSym(c); ws.send(JSON.stringify({ event: "subscribe", feed: "trade", product_ids: [`PF_${s === "BTC" ? "XBT" : s}USD`] })); });
      if (ex === "OK") ws.send(JSON.stringify({ op: "subscribe", args: [{ channel: "liquidation-orders", instType: "SWAP" }] }));
      if (ex === "BY") top.forEach(c => { const s = exSym(c); ws.send(JSON.stringify({ op: "subscribe", args: [`allLiquidation.${BY_SYM[s] || s}USDT`] })); });
      if (PING[ex]) timers.push(ws.ping = setInterval(() => { if (ws.readyState === 1) ws.send(PING[ex][1]); }, PING[ex][0]));
    };
    ws.onmessage = e => {
      if (g !== gen) return;
      let m; try { m = JSON.parse(e.data); } catch (_) { return; } // OKX answers "pong"
      add(ex === "OK" ? parse.OK(m, okCt) : parse[ex](m));
    };
    ws.onclose = () => {
      if (g !== gen || socks[ex] !== ws) return;
      // A stream that was up reconnects; one that never opened gets two more tries, then counts as not reachable.
      clearInterval(ws.ping);
      if (ok) { status[ex] = "retry"; dirty = true; timers.push(setTimeout(() => g === gen && open(ex, g, 0), 5000)); }
      else if (tries < 2) timers.push(setTimeout(() => g === gen && open(ex, g, tries + 1), 4000 * (tries + 1)));
      else { status[ex] = "off"; dirty = true; }
    };
  }

  // Every second: the figures (the last minute moves on even when nothing new arrives); the tape only on news.
  function render() {
    const now = Date.now();
    while (list.length && list[0].at < now - KEEP) list.shift();
    let minute = 0;
    for (const e of list) if (e.at >= now - WINDOW) minute += e.usd;
    const b = burst(list.map(e => ({ t: e.at, usd: e.usd })));
    if (b && (!best || b.usd > best.usd)) best = b;
    const all = longs + shorts;
    $("liqMag").textContent = fmtMag(mag(minute));
    $("liqMagUsd").textContent = minute ? `${usd(minute)} in the last minute` : "Nothing in the last minute";
    $("liqBest").textContent = best ? fmtMag(mag(best.usd)) : "—";
    $("liqBestUsd").textContent = best ? `${usd(best.usd)} at ${hm(best.t)}` : "None yet";
    $("liqLong").textContent = all ? usd(longs) : "—";
    $("liqShort").textContent = all ? usd(shorts) : "—";
    const bar = $("liqSplit");
    bar.style.setProperty("--long", all ? `${Math.round(longs / all * 100)}%` : "50%");
    bar.classList.toggle("is-empty", !all);
    bar.setAttribute("aria-label", all ? `${Math.round(longs / all * 100)}% of the dollars closed were longs` : "No forced closes yet");
    tick();
    if (!dirty || $("liqTape").matches(":hover, :focus-within")) return; // no row moves away under a finger
    dirty = false;
    const rows = list.filter(e => e.usd >= MIN_TAPE).slice(-TAPE).reverse();
    $("liqTape").innerHTML = rows.length ? rows.map(e => {
      const name = state.coins.has(e.sym) ? `<a class="liq-sym" ${hrefAttr(esc(coinUrl(e.sym)))}>${esc(e.sym)}</a>` : `<span class="liq-sym">${esc(e.sym)}</span>`;
      const size = e.usd >= 1e6 ? " liq-huge" : e.usd >= 1e5 ? " liq-big" : "";
      return `<li class="liq-row ${e.long ? "liq-l" : "liq-s"}${size}">${name}<span class="liq-what">${e.long ? "Long closed" : "Short closed"} <span class="muted">on ${NAME[e.ex]}</span></span><span class="liq-usd">${usd(e.usd)}</span><time class="liq-t" datetime="${new Date(e.t).toISOString()}">${esc(clock(e.t))}</time></li>`;
    }).join("") : `<li class="liq-row liq-wait">${Object.values(status).some(s => s === "live") ? "Watching. No forced close of $1K or more yet." : "Connecting to the exchanges…"}</li>`;
  }
  function tick() {
    const live = Object.keys(status).filter(ex => status[ex] === "live" || status[ex] === "retry").map(ex => NAME[ex]);
    const off = Object.keys(status).filter(ex => status[ex] === "off").map(ex => NAME[ex]);
    const join = a => (a.length > 1 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a[0] || "");
    $("liqFeeds").textContent = (live.length ? `Streaming from ${join(live)}, counting since ${hm(since)}${paused ? " (paused while this tab was hidden)" : ""}.` : "Connecting…") +
      (off.length ? ` ${join(off)} didn't answer (some exchanges block some countries).` : "");
  }

  async function start() {
    if (running) return;
    running = true;
    const g = ++gen;
    socks = {}; status = { KF: "wait", OK: "wait", BY: "wait", BN: "wait" }; timers = []; dirty = true;
    if (since) paused = true; else since = Date.now();
    box.classList.add("is-live");
    ["KF", "BY", "BN"].forEach(ex => open(ex, g, 0));
    const t0 = Date.now(); // paused prices: the first figures still come in
    timers.push(setInterval(() => { if (!api.still() || Date.now() - t0 < 8e3) render(); }, 1000));
    render();
    okCt = okCt || await loadCt();
    if (g !== gen) return;
    if (okCt) open("OK", g, 0); else { status.OK = "off"; dirty = true; }
  }
  function stop() {
    running = false;
    gen++; // late timers and socket events from this run now do nothing
    (timers || []).forEach(t => { clearInterval(t); clearTimeout(t); });
    Object.values(socks || {}).forEach(ws => { try { ws.close(); } catch (_) {} });
  }
  let seen = false;
  // Paused prices: a box that has its figures keeps them, and starts again on "Resume".
  const back = () => { if (seen && !document.hidden && !(api.still() && since)) start(); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else back(); });
  document.addEventListener("cpt-still", back);
  const go = () => { seen = true; if (!document.hidden) start(); };
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: "200px" });
    io.observe(box);
  } else go();
})();
