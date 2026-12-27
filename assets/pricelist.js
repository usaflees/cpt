/* CryptoPriceTicker.com — Price at any moment, list mode (coin pages, in the Time Machine box). Up to 50 pasted lines
 * (a date, or a date and time, then an optional amount) → each one's price from the chosen exchange: a time uses its
 * one-minute candle, a date its UTC day's close. Local times follow the browser's time-zone rules (a time skipped by
 * a clock change shows "—", a repeated one is marked). The CSV is made on the device. self.cptPriceList: for tests.
 */
(function () {
  "use strict";
  const MIN = 60e3, DAY = 86400e3, MAX = 50, EARLIEST = Date.UTC(2015, 0, 1);
  const KR_MIN_SPAN = 715 * MIN, KR_DAY_SPAN = 719 * DAY; // Kraken returns its newest 720 candles only
  const RE = /^(\d{4})[-/](\d\d?)[-/](\d\d?)(?:[T ]+(\d\d?):(\d\d)(?::(\d\d)(?:\.\d+)?)?\s*(Z|UTC|GMT|[+-]\d\d:?\d\d)?)?(?:(\s*[,;\t]\s*|\s+)(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d*\.?\d+))?\s*$/i;

  // One pasted line → { t, kind: "minute" | "day", amount, note } or { err } (t: the minute's or UTC day's start).
  function parseLine(line, zone) {
    const m = RE.exec(String(line).trim());
    if (!m && /\$/.test(line)) return { err: "write the amount in coins, not dollars" };
    if (!m) return { err: "can't read this line; write it like 2025-11-27 14:32, 0.5" };
    const [y, mo, d] = [+m[1], +m[2], +m[3]];
    const day = Date.UTC(y, mo - 1, d), dd = new Date(day);
    if (dd.getUTCMonth() !== mo - 1 || dd.getUTCDate() !== d) return { err: "that date doesn't exist" };
    const amount = m[9] != null ? +m[9].replace(/,/g, "") : null;
    // "2025-11-27 1432" or "2025-11-27 9.30" is more likely a mistyped time than an amount: ask for a comma.
    if (m[4] == null && m[9] != null && !/[,;\t]/.test(m[8])) return { err: "put a comma between the date and the amount, or a colon in the time (14:32)" };
    if (m[4] == null) return { t: day, kind: "day", amount, note: "" };
    const h = +m[4], mi = +m[5], s = +(m[6] || 0);
    if (h > 23 || mi > 59 || s > 59) return { err: "that time doesn't exist" };
    let t, note = "";
    if (m[7]) { // the line names its own offset: it wins over the zone setting
      const oh = /^[+-]/.test(m[7]) ? +m[7].slice(1, 3) : 0, om = /^[+-]/.test(m[7]) ? +m[7].slice(-2) : 0;
      if (oh > 14 || om > 59) return { err: "that time-zone offset doesn't exist" };
      const off = (m[7][0] === "-" ? -1 : 1) * (oh * 60 + om) * MIN;
      t = Date.UTC(y, mo - 1, d, h, mi, s) - off;
    } else if (zone === "utc") {
      t = Date.UTC(y, mo - 1, d, h, mi, s);
    } else {
      t = new Date(y, mo - 1, d, h, mi, s).getTime();
      const same = x => { const z = new Date(x); return z.getFullYear() === y && z.getMonth() === mo - 1 && z.getDate() === d && z.getHours() === h && z.getMinutes() === mi; };
      if (!same(t)) return { err: "that time didn't happen in your time zone: the clocks went forward" };
      if (same(t + 1800e3) || same(t + 3600e3)) note = "clocks went back that night: the first of the two times is used";
    }
    return { t: Math.floor(t / MIN) * MIN, kind: "minute", amount, note };
  }

  const csvCell = v => { const s = v == null ? "" : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const toCsv = rows => rows.map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  self.cptPriceList = { parseLine, toCsv };

  const api = window.CPT;
  const form = document.getElementById("plistForm");
  if (!api || api.MODE !== "coin" || !form) return;
  const c = api.state.coins.get(api.state.coinPageSym);
  if (!c) return;
  const $ = id => document.getElementById(id);
  const out = $("plistOut"), lines = $("plistLines"), zoneSel = $("plistZone"), exSel = $("plistEx"), save = $("plistSave");
  const NAMES = { BN: "Binance", CB: "Coinbase", KR: "Kraken" };
  const KR_REST = { BTC: "XBT", DOGE: "XDG" };
  const esc = api.esc;
  let run = 0, csv = null, csvEx = "";
  const cache = new Map(), krAll = new Map();
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) zoneSel.options[0].textContent = `Your time zone (${tz})`;
  } catch (_) { /* old browser: the plain label stays */ }

  async function getJson(url) { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return r.json(); }
  // { o, h, l, c } for the candle starting at t (span MIN or DAY), null when the exchange has none, "old" past Kraken's reach.
  const FETCH = {
    async BN(t, span) {
      const k = await getJson(`https://data-api.binance.vision/api/v3/klines?symbol=${c.tickers.BN || c.sym}USDT&interval=${span === MIN ? "1m" : "1d"}&startTime=${t}&endTime=${t + span - 1}&limit=1`);
      const x = k.find(r => r[0] === t);
      return x && +x[8] > 0 ? { o: +x[1], h: +x[2], l: +x[3], c: +x[4] } : null;
    },
    async CB(t, span) {
      const k = await getJson(`https://api.exchange.coinbase.com/products/${c.tickers.CB || c.sym}-USD/candles?granularity=${span / 1000}&start=${new Date(t).toISOString()}&end=${new Date(t + span).toISOString()}`);
      const x = Array.isArray(k) && k.find(r => r[0] * 1000 === t); // [time, low, high, open, close, volume]
      return x ? { o: +x[3], h: +x[2], l: +x[1], c: +x[4] } : null;
    },
    async KR(t, span) {
      if (Date.now() - t > (span === MIN ? KR_MIN_SPAN : KR_DAY_SPAN)) return "old";
      // One request per interval covers every line: Kraken returns its newest 720 candles whatever "since" says.
      let all = krAll.get(span);
      if (!all || all.at + MIN < Date.now()) {
        const p = getJson(`https://api.kraken.com/0/public/OHLC?pair=${KR_REST[c.tickers.KR || c.sym] || c.tickers.KR || c.sym}USD&interval=${span / MIN}`).then(r => {
          if (r.error && r.error.length) throw new Error(r.error[0]);
          const key = Object.keys(r.result || {}).find(k => k !== "last");
          return (r.result || {})[key] || [];
        });
        krAll.set(span, all = { at: Date.now(), p: p.catch(e => { krAll.delete(span); throw e; }) });
      }
      const x = (await all.p).find(row => row[0] * 1000 === t); // [time, open, high, low, close, vwap, volume, count]
      return x && +x[7] > 0 ? { o: +x[1], h: +x[2], l: +x[3], c: +x[4] } : null;
    }
  };
  function candle(ex, t, span) {
    const key = `${ex}${span}:${t}`;
    // A candle that closed in the last 5 minutes may not be published yet: don't keep an empty answer for it.
    if (!cache.has(key)) cache.set(key, FETCH[ex](t, span).then(r => { if (!r && t + span + 300e3 > Date.now()) cache.delete(key); return r; }, e => { cache.delete(key); throw e; }));
    return cache.get(key);
  }

  const usd = v => !(v > 0) ? "—" : "$" + (v >= 1 ? v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v.toPrecision(4));
  const when = (t, kind) => kind === "day" ? new Date(t).toISOString().slice(0, 10) + " (UTC day)" : new Date(t).toISOString().slice(0, 16).replace("T", " ") + " UTC";

  async function lookup(p, ex) {
    if (p.err) return { err: p.err };
    const span = p.kind === "day" ? DAY : MIN;
    if (p.t < EARLIEST) return { err: "pick a date from January 2015 on" };
    if (p.t + span > Date.now()) return { err: p.kind === "day" ? "that day hasn't closed yet" : "that minute hasn't finished yet" };
    let r;
    try { r = await candle(ex, p.t, span); } catch (_) { return { err: `${NAMES[ex]} didn't answer; try again in a minute` }; }
    if (r === "old") return { err: span === MIN ? "Kraken keeps minute prices for the last 12 hours only; pick Coinbase or Binance" : "Kraken keeps daily prices for about the last two years only" };
    if (!r) return { err: `no ${NAMES[ex]} ${c.sym} trades in that ${p.kind}` };
    return r;
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const id = ++run, ex = exSel.value, zone = zoneSel.value;
    const raw = lines.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    save.hidden = true; csv = null; csvEx = ex;
    if (!raw.length) return void (out.innerHTML = `<p class="tm-msg">Paste one date or date and time per line.</p>`);
    if (!FETCH[ex]) return void (out.innerHTML = `<p class="tm-msg">— Pick an exchange.</p>`);
    const list = raw.slice(0, MAX).map(s => ({ s, p: parseLine(s, zone) }));
    out.innerHTML = `<p class="tm-msg">Fetching ${list.length} ${c.sym} price${list.length > 1 ? "s" : ""} from ${NAMES[ex]}…</p>`;
    const res = new Array(list.length);
    let next = 0;
    const worker = async () => { while (next < list.length && id === run) { const i = next++; res[i] = await lookup(list[i].p, ex); } };
    await Promise.all([worker(), worker(), worker()]); // three at a time keeps inside the exchanges' rate limits
    if (id !== run) return;
    const pair = `${c.sym}-${ex === "BN" ? "USDT" : "USD"}`;
    const rows = [], csvRows = [["line", "time_utc", "exchange", "pair", "candle", "open", "high", "low", "close", "amount", "value_usd", "note"]];
    let found = 0;
    list.forEach(({ s, p }, i) => {
      const r = res[i], ok = !r.err, val = ok && p.amount > 0 ? p.amount * r.c : null;
      if (ok) found++;
      const note = ok ? p.note : "— " + r.err;
      rows.push(`<tr><td class="col-left">${esc(s)}</td><td>${p.err ? "—" : esc(when(p.t, p.kind))}</td><td>${ok ? usd(r.c) : "—"}</td><td>${val != null ? usd(val) : "—"}</td><td class="col-left">${esc(note)}</td></tr>`);
      csvRows.push([s, p.err ? "" : new Date(p.t).toISOString(), NAMES[ex], pair, p.err ? "" : p.kind === "day" ? "1d" : "1m",
        ok ? r.o : "", ok ? r.h : "", ok ? r.l : "", ok ? r.c : "", p.amount ?? "", val != null ? +val.toFixed(8) : "", note]);
    });
    out.innerHTML = `<p class="tm-line">${found} of ${list.length} line${list.length > 1 ? "s" : ""} priced from ${NAMES[ex]} (${esc(pair)})${raw.length > MAX ? `; only the first ${MAX} lines were read` : ""}.</p>
      <div class="depth-scroll"><table class="history-table depth-table plist-table">
        <thead><tr><th scope="col">Your line</th><th scope="col">Time used</th><th scope="col">Price</th><th scope="col">Value</th><th scope="col">Note</th></tr></thead>
        <tbody>${rows.join("")}</tbody></table></div>
      <p class="disclaimer">A time uses its one-minute candle's close, a date alone the UTC day's close, as ${NAMES[ex]} publishes them${ex === "BN" ? " in USDT, treated as US dollars" : ""}. The CSV adds open, high and low. Check your tax rules for which price to use; this isn't tax advice.</p>`;
    if (found) { csv = toCsv(csvRows); save.hidden = false; }
  });

  $("plistCsv").addEventListener("click", () => {
    if (!csv) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `${c.sym.toLowerCase()}-prices-${NAMES[csvEx].toLowerCase()}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
})();
