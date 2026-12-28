/* CryptoPriceTicker.com — Claim Check core: reads a claim about a coin's past performance ("SOL is up 300% this
 * year", "BTC never fell 30% in the last 90 days") and checks it against stored daily closes.
 *
 * One file for both places that answer, so they can't disagree: the box on coin pages and the home page
 * (assets/claim-box.js loads this file) and the /mcp tool check_price_claim (functions/mcp.js imports it).
 * Pure functions: no DOM, no network, no clock. "Now" is the date the caller passes, or the newest stored close. No model reads the claim:
 * a fixed parser does, and tests/claims.mjs runs a few hundred phrasings through it (tests/fixtures/claims.json).
 *
 * Verdicts: true, false, depends (the claim holds for some start dates within 15 days either side of the one it
 * names and not for others: the cherry-pick check), cant_check (anything the parser or the data can't settle:
 * events such as halvings, two coins, other currencies, too little history). A claim that doesn't hold on its own
 * dates is never true.
 *
 * Data shape (content/daily-closes.json, written by scripts/fetch-coin-stats.mjs):
 *   { source: "Binance", first: "2024-12-07", closes: [close of first, close of the next UTC day, ...] }
 * A missing day is null. Binance closes are USDT pairs, Kraken and Coinbase closes USD pairs.
 */
(function (root) {
  "use strict";
  const DAY = 86400e3;
  const MAX_LEN = 300;
  const WINDOW = 15; // the cherry-pick check: start dates this many days either side (less for short periods)
  const QUOTE = { Binance: "USDT", Kraken: "USD", Coinbase: "USD" };

  // ---------- Dates (UTC, ISO yyyy-mm-dd) ----------
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const ms = d => Date.parse(d + "T00:00:00Z");
  const addDays = (d, n) => iso(ms(d) + n * DAY);
  const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
  const lastOfMonth = (y, m) => iso(Date.UTC(y, m, 0)); // m is 1-12: day 0 of the next month
  const validDate = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
  const shiftMonths = (d, n) => { // same day n months earlier or later, clamped to the month's last day
    const [y, m, dd] = d.split("-").map(Number);
    const t = new Date(Date.UTC(y, m - 1 + n, 1));
    const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
    return iso(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(dd, last)));
  };
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
  const monthNum = w => MONTHS.indexOf(w.slice(0, 3)) + 1;
  const nice = d => new Date(ms(d)).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

  // ---------- Coins ----------
  // Lower-case symbols and names that are also everyday words: they count only when written in capitals, with a
  // $ in front, or (names) with a capital first letter.
  const WORDS = new Set(["near", "flow", "dash", "beam", "super", "rose", "link", "dot", "uni", "sky", "ray", "gala", "sand", "mana", "comp", "cake", "flux", "turbo", "aster", "virtual", "render", "atom", "vet", "rune", "algo", "zen", "hype", "gram", "etc", "apt", "world", "sonic", "stellar", "quant", "oasis", "helium", "cosmos", "immutable", "optimism", "compound", "mantle", "stacks", "polygon", "curve", "golem", "metis", "sei", "ton", "maker", "s", "op", "ar", "sc", "zk"]);
  // Other names people use. Toncoin became Gram, Maker became Sky, MATIC became POL.
  const ALIASES = { ripple: "XRP", ether: "ETH", toncoin: "GRAM", ton: "GRAM", maker: "SKY", mkr: "SKY", matic: "POL", "binance coin": "BNB", shiba: "SHIB", "fetch.ai": "FET", "lido": "LDO", "axie": "AXS", "akash": "AKT", "aerodrome": "AERO", "phala": "PHA", "pancakeswap": "CAKE", "thorchain": "RUNE", "avalanche": "AVAX", "bitcoin cash": "BCH", "ethereum classic": "ETC" };
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function findCoins(text, coins) {
    const known = new Map(coins.map(c => [c.sym, c]));
    const terms = []; // [lower-case term, sym, needs a capital]
    for (const c of coins) {
      const base = c.name.replace(/\s*\(.*\)\s*/, "").trim();
      terms.push([base.toLowerCase(), c.sym, WORDS.has(base.toLowerCase())]);
      if (c.sym.length >= 3) terms.push([c.sym.toLowerCase(), c.sym, WORDS.has(c.sym.toLowerCase())]);
    }
    for (const [a, sym] of Object.entries(ALIASES)) if (known.has(sym)) terms.push([a, sym, WORDS.has(a)]);
    terms.sort((a, b) => b[0].length - a[0].length); // longest first: "Bitcoin Cash" before "Bitcoin"
    const hits = [], taken = [];
    const free = (s, e) => !taken.some(([a, b]) => s < b && e > a);
    const take = (s, e, sym) => { taken.push([s, e]); hits.push({ sym, at: s, end: e }); };
    // $sol, $BTC: always a coin.
    for (const m of text.matchAll(/\$([A-Za-z0-9]{1,10})\b/g)) { const sym = m[1].toUpperCase(); if (known.has(sym)) take(m.index, m.index + m[0].length, sym); }
    // BTC, SOL, OP: symbols in capitals (case-sensitive). A one-letter symbol (S) counts only as $S.
    for (const m of text.matchAll(/\b[A-Z0-9]{1,10}\b/g)) if (known.has(m[0]) && /[A-Z]/.test(m[0]) && m[0].length > 1 && free(m.index, m.index + m[0].length)) take(m.index, m.index + m[0].length, m[0]);
    const lower = text.toLowerCase();
    for (const [term, sym, capital] of terms) {
      const re = new RegExp(`(^|[^a-z0-9$])(${escRe(term)})(?![a-z0-9])`, "g");
      for (const m of lower.matchAll(re)) {
        const s = m.index + m[1].length, e = s + term.length;
        if (!free(s, e)) continue;
        const raw = text.slice(s, e);
        if (term === sym.toLowerCase() && raw === raw.toUpperCase() && raw.length < 2) continue;
        if (capital && raw === term && !(raw.toUpperCase() === raw)) continue; // an everyday word in lower case
        take(s, e, sym);
      }
    }
    return hits.sort((a, b) => a.at - b.at);
  }

  // ---------- Parser ----------
  // Every check that can't be settled names the reason in plain words (shown to the visitor and to AI apps).
  const UP = /\b(up|rose|risen|rises|rise|rising|gain(?:ed|s)?|climb(?:ed|s)?|rall(?:ied|ies|y)|surg(?:ed|es)|soar(?:ed|s)?|jump(?:ed|s)?|pump(?:ed|s)?|increas(?:ed|es)|gr(?:ew|own)|appreciated|higher|went up|spiked|moon(?:ed)?|skyrocketed|returned|added|grown)\b/;
  const DOWN = /\b(down|fell|fallen|falls?|dropp?(?:ed|s)?|lost|loses?|declin(?:ed|es)?|crash(?:ed|es)?|dump(?:ed|s)?|slid|slump(?:ed|s)?|sank|sunk|tank(?:ed|s)?|plung(?:ed|es)|plummet(?:ed|s)?|lower|decreas(?:ed|es)|shed|bled|correct(?:ed|s)?|retrac(?:ed|es)|collapsed|went down)\b/;
  const NEG = /\b(not|never|no|isn't|isnt|wasn't|hasn't|hasnt|haven't|didn't|didnt|doesn't|won't|without)\b|n't\b/;
  const EVENTS = /\b(halving|halvening|etf|election|merge|fork|launch|listing|listed|inception|ico|genesis|ath|all[- ]time|ever|top|peak|bottom|crash of|cycle|bull run|bear market|ftx|covid|fomc|fed|cpi|approval|upgrade|airdrop|unlock)\b/;
  const CURRENCY = /\b(eur|euros?|gbp|pounds?|yen|jpy|cad|aud|chf|inr|rupees?|krw|lira|in (?:sats|satoshis?)|against|versus|vs\.?|relative to|compared (?:to|with)|outperform(?:ed|s)?|underperform(?:ed|s)?|beat|ratio)\b/;
  // Words right before the number (anchored at its end): "up more than 50%", "fell by under 10%".
  const QUAL_UP = /(\b(?:more than|over|above|at least|upwards of|north of|in excess of|no less than|better than)|>=?)\s*$/;
  const QUAL_DOWN = /(\b(?:less than|under|below|at most|no more than|fewer than|not more than|up to)|<=?)\s*$/;
  const QUAL_ABOUT = /(\b(?:almost|nearly|close to|about|around|roughly|approximately|approx|some|circa|exactly|just over|just under)|~)\s*$/;
  const WORD_X = { doubled: 2, tripled: 3, trebled: 3, quadrupled: 4, quintupled: 5, "doubled up": 2 };
  const WORD_NUM = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, eighteen: 18, thirty: 30, ninety: 90, hundred: 100, a: 1, one: 1 };

  function parsePeriod(t) {
    // t is lower case with the coin and the change taken out. Returns { spec } or { reason } or {}.
    const ev = EVENTS.exec(t);
    if (ev) return { reason: `it is measured from an event ("${ev[0]}"), and this check has no dated list of events; give a date instead` };
    if (/\b(today|yesterday|this morning|tonight|right now|hourly|intraday|in an hour|last hour)\b/.test(t)) return { reason: "it is about a period shorter than a day, and this check uses daily closes" };
    let m;
    const num = w => (/^\d+$/.test(w) ? +w : WORD_NUM[w]);
    const N = "(\\d{1,4}|a|one|two|three|four|five|six|seven|eight|nine|ten|twelve|eighteen|thirty|ninety)";
    const UNIT = "(days?|weeks?|months?|years?|yrs?|d|w|y|mo)"; // a bare "m" could be minutes: not read
    // from <date> to <date>, between <date> and <date>
    const DATE = `(\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}/\\d{1,2}/\\d{2,4}|${MONTH_RE}\\.?\\s+\\d{1,2}(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}\\.?(?:,?\\s+\\d{4})?)`;
    if ((m = new RegExp(`\\b(?:from|between)\\s+${DATE}\\s+(?:to|and|until|till|through|-)\\s+${DATE}`).exec(t))) {
      const both = splitDates(m[0]);
      if (both.some(x => x.reason)) return both.find(x => x.reason);
      return { spec: { type: "range", from: both[0], to: both[1] } };
    }
    if (/\b(ytd|year[- ]to[- ]date|this year|so far this year|since the (?:start|beginning) of (?:the|this) year|since new year'?s?|since jan(?:uary)? 1(?:st)?\b(?!,?\s*\d{4}))/.test(t)) return { spec: { type: "ytd" } };
    if (/\b(mtd|month[- ]to[- ]date|this month|so far this month|since the (?:start|beginning) of (?:the|this) month)\b/.test(t)) return { spec: { type: "mtd" } };
    if (/\blast year\b/.test(t) && !/\b(past|last) year\b.*\b(past|last)\b/.test(t) && !/\b(in|over|during)\s+the\s+last\s+year\b/.test(t)) return { spec: { type: "year", rel: -1 } };
    if (/\blast month\b/.test(t) && !/\b(in|over|during)\s+the\s+last\s+month\b/.test(t)) return { spec: { type: "month", rel: -1 } };
    if (/\b(this|past|last) week\b|\bweek over week\b|\bwow\b|\bin a week\b|\b7d\b/.test(t)) return { spec: { type: "days", n: 7 } };
    if (/\b(24 ?h(?:ours?|rs?)?|a day|one day|past day|last day|1d)\b/.test(t)) return { spec: { type: "days", n: 1 } };
    if (/\b(yoy|year over year|year-over-year|12 months|twelve months|1y|past year|last year|a year|one year|over the year|in the last year|in a year)\b/.test(t)) return { spec: { type: "months", n: 12 } };
    if ((m = new RegExp(`\\b(?:in|over|during|for|within|across)?\\s*(?:the\\s+)?(?:past|last|previous|prior)?\\s*${N}[- ]?${UNIT}\\b`).exec(t)) && (/\b(past|last|previous|prior|in|over|during|for|within|across)\b/.test(m[0]) || /^\d+(?:[dwy]|mo)$/.test(m[0].trim()) || /-/.test(m[0]))) {
      const n = num(m[1]), u = m[2][0];
      if (!n) return {};
      if (u === "d") return { spec: { type: "days", n } };
      if (u === "w") return { spec: { type: "days", n: n * 7 } };
      if (u === "m") return { spec: { type: "months", n } };
      return { spec: { type: "months", n: n * 12 } };
    }
    if (/\b(past|last) (month|quarter)\b/.test(t)) return { spec: { type: "months", n: /quarter/.test(t) ? 3 : 1 } };
    // since <date>, since <month>, since <year>
    if ((m = new RegExp(`\\bsince\\s+(?:the\\s+)?${DATE}`).exec(t))) { const d = parseDate(m[1]); return d.reason ? d : { spec: { type: "since", date: d.date, year: d.year } }; }
    if ((m = new RegExp(`\\bsince\\s+(?:the\\s+start\\s+of\\s+|early\\s+)?${MONTH_RE}\\.?(?:\\s+(\\d{4}))?\\b`).exec(t))) return { spec: { type: "sinceMonth", month: monthNum(m[1]), year: m[2] ? +m[2] : null } };
    if ((m = /\bsince\s+(?:the\s+start\s+of\s+|early\s+)?(20\d\d|19\d\d)\b/.exec(t))) return { spec: { type: "sinceYear", year: +m[1] } };
    if ((m = new RegExp(`\\b(?:in|during|for|over|throughout)\\s+(?:the\\s+month\\s+of\\s+)?${MONTH_RE}\\.?(?:\\s+(\\d{4}))?\\b`).exec(t))) return { spec: { type: "month", month: monthNum(m[1]), year: m[2] ? +m[2] : null } };
    if (new RegExp(`${MONTH_RE}\\.?,?\\s+(?:of\\s+)?(20\\d\\d|19\\d\\d)\\b`).test(t)) return { reason: "a start given as a month and year (\"March 2026\") isn't read here; write it like \"since 1 Mar 2026\"" };
    if ((m = /\b(?:in|during|for|over|throughout)\s+(?:the\s+(?:whole\s+)?(?:year\s+(?:of\s+)?)?)?(20\d\d|19\d\d)\b/.exec(t)) || (m = /^\s*(20\d\d|19\d\d)\b/.exec(t)) || (m = /\b(20\d\d|19\d\d)\s*$/.exec(t))) return { spec: { type: "year", year: +m[1] } };
    if (/\bsince\b/.test(t)) return { reason: "the start after \"since\" isn't a date this check reads; write it like \"since 12 Mar 2026\"" };
    return {};
  }
  function splitDates(s) {
    const re = new RegExp(`(\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}/\\d{1,2}/\\d{2,4}|${MONTH_RE}\\.?\\s+\\d{1,2}(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}\\.?(?:,?\\s+\\d{4})?)`, "g");
    const found = [...s.matchAll(re)].map(x => parseDate(x[0]));
    if (found.length !== 2) return [{ reason: "the dates of the period aren't clear" }];
    if (found.some(x => x.reason)) return found;
    return found.map(x => ({ date: x.date, year: x.year }));
  }
  // A single date. Without a year, the newest such date up to the latest close is meant (resolved later).
  function parseDate(s) {
    let m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) return validDate(+m[1], +m[2], +m[3]) ? { date: [+m[1], +m[2], +m[3]], year: +m[1] } : { reason: `"${s}" isn't a real date` };
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s))) {
      const y = +m[3] < 100 ? 2000 + +m[3] : +m[3], a = +m[1], b = +m[2];
      if (a <= 12 && b <= 12 && a !== b) return { reason: `"${s}" could be read day-first or month-first; write it like "12 Mar 2026"` };
      const [mo, d] = a > 12 ? [b, a] : [a, b];
      return validDate(y, mo, d) ? { date: [y, mo, d], year: y } : { reason: `"${s}" isn't a real date` };
    }
    if ((m = new RegExp(`^${MONTH_RE}\\.?\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?$`).exec(s)) || (m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}\\.?(?:,?\\s+(\\d{4}))?$`).exec(s))) {
      const monthFirst = /^[a-z]/.test(s);
      const mo = monthNum(monthFirst ? m[1] : m[2]), d = +(monthFirst ? m[2] : m[1]), y = m[3] ? +m[3] : null;
      if (!validDate(y || 2024, mo, d)) return { reason: `"${s}" isn't a real date` };
      return { date: [y, mo, d], year: y };
    }
    return { reason: `"${s}" isn't a date this check reads` };
  }

  function parseChange(t) {
    // t is lower case with the coin taken out. Returns { change, mult, unit, sign, at, end, qualWords } or { reason } or {}.
    const PCT = /([+\-−]?)\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(%|percent\b|per cent\b|pct\b|percentage points?\b)/g;
    const pcts = [...t.matchAll(PCT)];
    const xs = [...t.matchAll(/(?:^|[^a-z0-9.])(\d+(?:\.\d+)?)\s*(?:x\b|×|-?fold\b|times\b)|\bx(\d+(?:\.\d+)?)\b/g)];
    const words = [...t.matchAll(/\b(doubled|tripled|trebled|quadrupled|quintupled|halved|lost half(?: (?:of )?its value)?|cut in half)\b/g)];
    const total = pcts.length + xs.length + words.length;
    if (total === 0) return {};
    if (total > 1) {
      if (pcts.length === 2 && /\bbetween\b/.test(t.slice(0, pcts[0].index + 1).slice(-40)) && xs.length + words.length === 0) {
        const a = parseFloat(pcts[0][2].replace(/,/g, "")), b = parseFloat(pcts[1][2].replace(/,/g, ""));
        return { range: [Math.min(a, b), Math.max(a, b)], at: pcts[0].index, end: pcts[1].index + pcts[1][0].length, sign: pcts[0][1] || pcts[1][1] };
      }
      return { reason: "it gives more than one change; this check reads one change over one period" };
    }
    if (pcts.length) {
      const p = pcts[0];
      // "45-50%" is a range, not minus 50%.
      if (p[1] === "-" && /\d\s*$/.test(t.slice(0, p.index))) return { reason: "it gives a range like \"45-50%\"; write \"between 45% and 50%\"" };
      if (/point/.test(p[3])) return { reason: "it is about percentage points, which aren't a price change" };
      return { change: parseFloat(p[2].replace(/,/g, "")), sign: p[1].replace("−", "-"), at: p.index, end: p.index + p[0].length };
    }
    if (xs.length) {
      const x = xs[0], k = parseFloat(x[1] || x[2]);
      if (!(k > 1)) return { reason: "a multiple of 1 or less isn't a rise; give a percentage" };
      return { change: Math.round((k - 1) * 1e4) / 100, mult: k, sign: "+", at: x.index, end: x.index + x[0].length };
    }
    const w = words[0][1];
    if (/halved|half/.test(w)) return { change: 50, sign: "-", word: w, at: words[0].index, end: words[0].index + w.length };
    return { change: (WORD_X[w] - 1) * 100, mult: WORD_X[w], sign: "+", word: w, at: words[0].index, end: words[0].index + w.length };
  }

  /**
   * Reads a claim. coins: [{ sym, name }]; defaultSym: the coin to assume when the claim names none (coin pages).
   * Returns { ok, understood: { coin, coin_from, kind, direction, change_pct, comparator, period }, reason }.
   * ok is false when something is missing or unsupported; understood then holds what was read.
   */
  function parseClaim(input, coins, defaultSym) {
    const understood = { coin: null, coin_from: null, kind: null, direction: null, change_pct: null, comparator: null, period: null };
    const fail = reason => ({ ok: false, understood, reason });
    let text = String(input == null ? "" : input).replace(/[−–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
    if (!text) return fail("the claim is empty");
    if (text.length > MAX_LEN) return fail(`the claim is longer than ${MAX_LEN} characters`);
    const hits = findCoins(text, coins || []);
    const syms = [...new Set(hits.map(h => h.sym))];
    if (syms.length > 1) { understood.coin = syms.join(", "); return fail(`it names more than one coin (${syms.join(" and ")}); this check reads one coin's change in US dollars`); }
    if (syms.length === 1) { understood.coin = syms[0]; understood.coin_from = "claim"; }
    else if (defaultSym) { understood.coin = String(defaultSym).toUpperCase(); understood.coin_from = "page"; }
    // Lower case, coins blanked out (so "1INCH" or "$S" can't read as a number or a word).
    let t = text.toLowerCase();
    for (const h of hits) t = t.slice(0, h.at) + " ".repeat(h.end - h.at) + t.slice(h.end);
    t = t.replace(/[,;!]+(?=\s|$)/g, " ").replace(/\s+/g, " ");
    const cur = CURRENCY.exec(t);
    if (cur) return fail(`it compares with something other than the US dollar ("${cur[0].trim()}")`);
    if (/\$\s?\d|\b\d+(?:\.\d+)?\s?(?:k|m|usd|dollars?)\b|\busd ?\d/.test(t) && !/%|percent|per cent/.test(t)) return fail("it is about a price level; this check reads changes over a period (\"up 40% this year\")");
    const ch = parseChange(t);
    if (ch.reason) return fail(ch.reason);
    // The period is read with the change taken out, so "up 30% in 90 days" reads 90 days, not 30.
    const rest = ch.at !== undefined ? t.slice(0, ch.at) + " " + t.slice(ch.end) : t;
    const before = ch.at !== undefined ? t.slice(Math.max(0, ch.at - 32), ch.at) : "";
    const per = parsePeriod(rest);
    if (per.spec) understood.period = per.spec;
    const neg = NEG.exec(t.replace(/\b(?:no|not) (?:more|less|fewer) than\b/g, m => " ".repeat(m.length)));
    const down = DOWN.exec(t), up = UP.exec(t);
    // Direction: the sign, then the verb nearest before the number, then any verb.
    // The verb nearest before the number counts; with none before it, the nearest after it.
    let verbDir = null;
    if (up || down) {
      const verbs = [...t.matchAll(new RegExp(UP.source, "g"))].map(v => ({ d: "up", i: v.index }))
        .concat([...t.matchAll(new RegExp(DOWN.source, "g"))].map(v => ({ d: "down", i: v.index }))).sort((a, b) => a.i - b.i);
      const at = ch.at ?? 0, end = ch.end ?? 0;
      const pre = verbs.filter(v => v.i < at), post = verbs.filter(v => v.i >= end);
      verbDir = pre.length ? pre[pre.length - 1].d : post.length ? post[0].d : verbs[0].d;
    }
    let dir = null;
    if (ch.sign === "-" && !ch.mult) dir = "down";
    else if (ch.sign === "+" && !ch.word && !ch.mult) dir = "up";
    else if (ch.word && /halved|half/.test(ch.word)) dir = "down";
    else if (ch.mult) dir = down && !up ? "down" : "up";
    if (dir && ch.sign && !ch.mult && !ch.word && verbDir && verbDir !== dir) return fail("its sign and its wording point opposite ways (\"down +50%\")");
    if (!dir && verbDir) dir = verbDir;
    if (ch.mult && dir === "down") return fail("a fall can't be a multiple; give a percentage");
    // Drawdown claims: "never fell 50%", "hasn't dropped more than 30%", "no 20% drop". "isn't down 10%" is not one
    // (it denies the net change), so "down" alone doesn't count here.
    const neverFell = neg && /\b(fell|fallen|falls?|drop(?:ped|s)?|lost|lose|loses|declined?|drawdown|dip(?:ped)?|correction|crash(?:ed)?|tank(?:ed)?|plung(?:ed|e)|sank|sunk|slid)\b/.test(t.slice(neg.index)) && !up;
    if (neg && /\b(?:less than|fewer than|under|below)\b/.test(t.slice(neg.index))) return fail("it denies a fall of less than an amount, which means a fall of at least it; write what you think happened instead");
    if (neg && !neverFell) return fail("it is a negative claim (\"not up\", \"didn't rise\"); write what you think happened instead");
    understood.kind = neverFell ? "never_fell" : "change";
    understood.direction = neverFell ? "down" : dir;
    if (ch.range) { understood.change_pct = ch.range; understood.comparator = "between"; }
    else if (ch.change !== undefined) {
      understood.change_pct = ch.change;
      const q = before.replace(/[+\-]\s*$/, "");
      understood.comparator = QUAL_ABOUT.test(q) ? "about" : /\b(?:no|not) (?:less|fewer) than\s*$/.test(q) ? "at_least" : QUAL_DOWN.test(q) ? "at_most" : QUAL_UP.test(q) ? "at_least" : "about";
      if (/\b(more than|over)\s+(doubled|tripled|quadrupled)\b/.test(t)) understood.comparator = "at_least";
      if (neverFell) understood.comparator = /\b(more than|over|beyond)\s*$/.test(q) ? "at_most" : "below";
    }
    if (neverFell && ch.range) return fail("a range doesn't fit a \"never fell\" claim");
    if (!understood.coin) return fail("it doesn't name a coin this site tracks (try \"BTC\" or \"Solana\")");
    if (coins && coins.length && !coins.some(c => c.sym === understood.coin)) return fail(`${understood.coin} isn't a coin this site tracks`);
    if (understood.change_pct === null) return fail("it has no size of change (\"up 40%\", \"doubled\", \"fell 30%\")");
    if (!understood.direction) return fail("it doesn't say whether the price went up or down");
    if (per.reason) return fail(per.reason);
    if (!understood.period) return fail("it has no period (\"this year\", \"in the past 90 days\", \"since 12 Mar 2026\")");
    if (understood.direction === "down" && understood.kind === "change" && !Array.isArray(understood.change_pct) && understood.change_pct >= 100) return fail("a price can't fall 100% or more");
    return { ok: true, understood, reason: null };
  }

  // ---------- Periods against the stored history ----------
  // Periods end at the newest stored close, but "last year", "this month" and dates without a year are read from today:
  // the closes are up to nine days old, so around a new year or month the two differ. Returns { start, end, label } or { reason }.
  function resolvePeriod(spec, latest, today = latest) {
    if (today < latest) today = latest;
    const [ly, lm] = today.split("-").map(Number);
    const out = (start, end, label) => (start >= latest ? { reason: `the stored closes run to ${nice(latest)}, so this period isn't covered yet` } : start >= end ? { reason: "the period ends before it starts or has no length" } : end > latest ? { reason: `the period ends after the newest stored close (${nice(latest)})` } : { start, end, label });
    const yearOf = (y, mo, d) => (y !== null ? y : iso(Date.UTC(ly, mo - 1, d)) <= today ? ly : ly - 1);
    switch (spec.type) {
      case "ytd": return out(`${ly - 1}-12-31`, latest, `${ly} so far`);
      case "mtd": return out(lastOfMonth(ly, lm - 1), latest, `${nice(today).slice(0, 3)} ${ly} so far`);
      case "year": {
        const y = spec.rel ? ly + spec.rel : spec.year;
        if (y > ly) return { reason: `${y} hasn't happened yet` };
        if (y === ly) return out(`${y - 1}-12-31`, latest, `${y} so far`);
        return out(`${y - 1}-12-31`, `${y}-12-31`, `${y}`);
      }
      case "month": {
        let y, mo;
        if (spec.rel) { mo = lm - 1 || 12; y = lm === 1 ? ly - 1 : ly; }
        else { mo = spec.month; y = spec.year !== null ? spec.year : mo <= lm ? ly : ly - 1; }
        if (y > ly || (y === ly && mo > lm)) return { reason: "that month hasn't happened yet" };
        const name = new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
        if (y === ly && mo === lm) return out(lastOfMonth(y, mo - 1), latest, `${name} so far`);
        return out(lastOfMonth(y, mo - 1), lastOfMonth(y, mo), name);
      }
      case "days": return out(addDays(latest, -spec.n), latest, `the ${spec.n === 1 ? "last day" : `last ${spec.n} days`}`);
      case "months": return out(shiftMonths(latest, -spec.n), latest, spec.n % 12 === 0 ? `the last ${spec.n === 12 ? "year" : spec.n / 12 + " years"}` : `the last ${spec.n === 1 ? "month" : spec.n + " months"}`);
      case "since": {
        const [y0, mo, d] = spec.date, y = yearOf(y0, mo, d);
        return out(iso(Date.UTC(y, mo - 1, d)), latest, `since ${nice(iso(Date.UTC(y, mo - 1, d)))}`);
      }
      case "sinceMonth": {
        const y = spec.year !== null ? spec.year : spec.month <= lm ? ly : ly - 1;
        const name = new Date(Date.UTC(y, spec.month - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
        return out(lastOfMonth(y, spec.month - 1), latest, `since the start of ${name}`);
      }
      case "sinceYear": return spec.year > ly ? { reason: `${spec.year} hasn't happened yet` } : out(`${spec.year - 1}-12-31`, latest, `since the start of ${spec.year}`);
      case "range": {
        const [fy, fm, fd] = spec.from.date, [ty, tm, td] = spec.to.date;
        const y2 = ty !== null ? ty : fy !== null ? fy : yearOf(null, tm, td);
        const y1 = fy !== null ? fy : iso(Date.UTC(y2, fm - 1, fd)) <= iso(Date.UTC(y2, tm - 1, td)) ? y2 : y2 - 1;
        const a = iso(Date.UTC(y1, fm - 1, fd)), b = iso(Date.UTC(y2, tm - 1, td));
        return out(a, b, `${nice(a)} to ${nice(b)}`);
      }
    }
    return { reason: "the period isn't one this check reads" };
  }

  // ---------- Evaluation ----------
  const lastDate = s => { let i = s.closes.length - 1; while (i >= 0 && !(s.closes[i] > 0)) i--; return i < 0 ? null : addDays(s.first, i); };
  const closeOn = (s, d) => { const i = daysBetween(s.first, d); const v = i >= 0 && i < s.closes.length ? s.closes[i] : null; return v > 0 ? v : null; };
  const pct = (a, b) => ((b - a) / a) * 100;
  const r2 = x => Math.round(x * 100) / 100;
  // Largest fall from a daily close to a later, lower one between two dates (inclusive), as a positive percent.
  function maxFall(s, a, b) {
    let peak = null, worst = 0, from = a, to = a, pk = a;
    for (let d = a; d <= b; d = addDays(d, 1)) {
      const v = closeOn(s, d);
      if (v === null) continue;
      if (peak === null || v >= peak) { peak = v; pk = d; } // the latest day at the high
      const f = (peak - v) / peak * 100;
      if (f > worst) { worst = f; from = pk; to = d; }
    }
    return { pct: worst, from, to };
  }
  const TOL = x => Math.max(1, Math.abs(x) * 0.1); // "about": within a tenth of the figure, at least 1 point
  // Does a measured change (or largest fall) satisfy the claim?
  function holds(u, value) {
    if (u.kind === "never_fell") return u.comparator === "at_most" ? value <= u.change_pct : value < u.change_pct;
    const signed = u.direction === "down" ? -value : value; // the size of the move in the claimed direction
    if (signed < 0 || (signed === 0 && u.change_pct > 0)) return false; // moved the other way
    if (u.comparator === "between") return signed >= u.change_pct[0] && signed <= u.change_pct[1];
    if (u.comparator === "at_least") return signed >= u.change_pct;
    if (u.comparator === "at_most") return signed <= u.change_pct;
    return Math.abs(signed - u.change_pct) <= TOL(u.change_pct);
  }
  const fmtPct = x => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(Math.abs(x) >= 1000 ? 0 : 1) + "%";
  const fmtUsd = v => "$" + (v >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v >= 1 ? v.toLocaleString("en-US", { maximumFractionDigits: 4 }) : String(+v.toPrecision(4)));
  function claimText(u) {
    const size = Array.isArray(u.change_pct) ? `${u.change_pct[0]}–${u.change_pct[1]}%` : `${u.change_pct}%`;
    if (u.kind === "never_fell") return `never fell ${u.comparator === "at_most" ? "more than " : ""}${size}`;
    const q = { at_least: "at least ", at_most: "at most ", about: "about ", between: "between " }[u.comparator] || "";
    return `${u.direction} ${q}${size}`;
  }

  /**
   * Checks a parsed claim against one coin's stored closes. series: { source, first, closes } or null.
   * Returns the answer both the page and /mcp show: verdict, the closes and dates used, and the cherry-pick range.
   */
  function evaluate(parsed, series, name, today) {
    const u = parsed.understood;
    const base = { verdict: "cant_check", verdict_text: "Can't check", understood: { ...u, claim: parsed.ok ? claimText(u) : null }, reason: parsed.reason, basis: null, start_dates: null, summary: "" };
    const cant = reason => ({ ...base, reason, summary: `Can't check: ${reason}.` });
    if (!parsed.ok) return cant(parsed.reason);
    if (!series || !Array.isArray(series.closes) || !series.closes.length) return cant(`no daily closes are stored for ${u.coin} yet`);
    const latest = lastDate(series);
    if (!latest) return cant(`no daily closes are stored for ${u.coin} yet`);
    const p = resolvePeriod(u.period, latest, today);
    if (p.reason) return cant(p.reason);
    base.understood.period = { ...u.period, label: p.label, start: p.start, end: p.end };
    const first = series.first;
    if (p.start < first) return cant(`the stored ${series.source} history for ${u.coin} starts on ${nice(first)}, after the start of the period (${nice(p.start)})`);
    const a = closeOn(series, p.start), b = closeOn(series, p.end);
    if (a === null || b === null) return cant(`no ${series.source} close is stored for ${nice(a === null ? p.start : p.end)}`);
    const measure = s => (u.kind === "never_fell" ? maxFall(series, s, p.end).pct : pct(closeOn(series, s), b));
    const value = measure(p.start);
    const exact = holds(u, value);
    // The cherry-pick check: the same claim from every start date within WINDOW days either side (half the period
    // when that is shorter), up to the day before the end.
    const len = daysBetween(p.start, p.end), w = Math.min(WINDOW, Math.floor(len / 2));
    const rows = [];
    for (let k = -w; k <= w; k++) {
      const s = addDays(p.start, k);
      if (s < first || s >= p.end || closeOn(series, s) === null) continue;
      const v = measure(s);
      rows.push({ date: s, value: v, holds: holds(u, v) });
    }
    const ok = rows.filter(r => r.holds).length;
    const lo = rows.reduce((m, r) => (!m || r.value < m.value ? r : m), null), hi = rows.reduce((m, r) => (!m || r.value > m.value ? r : m), null);
    const verdict = exact ? (ok === rows.length ? "true" : "depends") : ok ? "depends" : "false";
    const quote = QUOTE[series.source] || "USD";
    const fall = u.kind === "never_fell" ? maxFall(series, p.start, p.end) : null;
    const res = {
      ...base,
      verdict, verdict_text: { true: "True", false: "False", depends: "Depends on the start date" }[verdict], reason: null,
      basis: {
        exchange: series.source, pair: `${u.coin}/${quote}`, closes: "daily closes (UTC)",
        start: { date: p.start, close: a }, end: { date: p.end, close: b },
        change_pct: r2(pct(a, b)),
        largest_fall: fall && { pct: r2(fall.pct), from: fall.from, to: fall.to, from_close: closeOn(series, fall.from), to_close: closeOn(series, fall.to) }
      },
      start_dates: w ? { days_either_side: w, from: rows.length ? rows[0].date : null, to: rows.length ? rows[rows.length - 1].date : null, count: rows.length, holds: ok, min: lo && { date: lo.date, pct: r2(lo.value) }, max: hi && { date: hi.date, pct: r2(hi.value) } } : null
    };
    const who = name || u.coin, on = `${series.source} ${u.coin}/${quote} daily closes, UTC`;
    const metric = u.kind === "never_fell"
      ? (fall.pct > 0 ? `${who}'s largest fall from one daily close to a later one in that time was ${fall.pct.toFixed(1)}%, from ${fmtUsd(closeOn(series, fall.from))} on ${nice(fall.from)} to ${fmtUsd(closeOn(series, fall.to))} on ${nice(fall.to)} (${on}).` : `${who} never closed below an earlier close in that time (${on}).`)
      : `${who} closed at ${fmtUsd(a)} on ${nice(p.start)} and ${fmtUsd(b)} on ${nice(p.end)}, ${fmtPct(pct(a, b))} (${on}).`;
    const show = x => (u.kind === "never_fell" ? x.toFixed(1) + "%" : fmtPct(x));
    const range = w && rows.length > 1 ? ` Starting on any day from ${nice(rows[0].date)} to ${nice(rows[rows.length - 1].date)} instead, the ${u.kind === "never_fell" ? "largest fall" : "change"} ranged from ${show(lo.value)} to ${show(hi.value)}, and the claim holds for ${ok} of those ${rows.length} start dates.` : "";
    res.summary = `${res.verdict_text}: "${claimText(u)}" over ${p.label}. ${metric}${range}`;
    return res;
  }

  /** Parse and evaluate in one call. getSeries(sym) returns that coin's stored closes or null; today is "YYYY-MM-DD" (UTC). */
  function checkClaim(text, coins, defaultSym, getSeries, today) {
    const parsed = parseClaim(text, coins, defaultSym);
    const coin = parsed.understood.coin && (coins || []).find(c => c.sym === parsed.understood.coin);
    const series = parsed.ok ? getSeries(parsed.understood.coin) : null;
    return evaluate(parsed, series, coin && coin.name, today);
  }

  root.CPTClaim = { parseClaim, resolvePeriod, evaluate, checkClaim, holds, maxFall, closeOn, lastDate, nice, fmtPct, fmtUsd, WINDOW };
})(typeof globalThis !== "undefined" ? globalThis : this);
