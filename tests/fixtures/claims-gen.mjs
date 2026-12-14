#!/usr/bin/env node
// Writes the Claim Check test fixtures (run by hand after changing a template; tests/claims.mjs reads the output):
//   tests/fixtures/claim-closes.json  synthetic daily closes for five coins, shaped like content/daily-closes.json.
//                                     Made-up test numbers, not market data: each series is built so a known claim
//                                     is true, false or depends on the start date.
//   tests/fixtures/claims.json        claim phrasings with what the parser must read from each, and for some the
//                                     verdict against the synthetic closes.
// Usage: node tests/fixtures/claims-gen.mjs   (no options)
// Every expected value here is written by hand into a template, never copied from the parser's own output.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
if (process.argv.length > 2) { console.error("Usage: node tests/fixtures/claims-gen.mjs   (no options)"); process.exit(1); }
const dir = fileURLToPath(new URL("./", import.meta.url));
const DAY = 86400e3, LATEST = "2026-12-06";
const ms = d => Date.parse(d + "T00:00:00Z"), iso = t => new Date(t).toISOString().slice(0, 10);

// ---------- Synthetic closes ----------
// Each series: [first, [date, value] knots]; linear between knots, flat after the last; null on the listed gaps.
function series(first, knots, gaps = []) {
  const closes = [];
  for (let t = ms(first); t <= ms(LATEST); t += DAY) {
    const d = iso(t);
    if (gaps.includes(d)) { closes.push(null); continue; }
    let v = knots[0][1];
    for (let i = 0; i < knots.length; i++) {
      const [d1, v1] = knots[i], next = knots[i + 1];
      if (d >= d1) v = next && d < next[0] ? v1 + (next[1] - v1) * (t - ms(d1)) / (ms(next[0]) - ms(d1)) : v1;
    }
    closes.push(+v.toPrecision(10));
  }
  return closes;
}
const S = {
  // BTC: 50 through 2024, doubles to 100 over 2025, then +50% to 150 by 6 Dec 2026 (smooth, so short claims hold).
  BTC: { source: "Binance", first: "2024-12-01", closes: series("2024-12-01", [["2024-12-01", 50], ["2024-12-31", 50], ["2025-12-31", 100], ["2026-12-06", 150]]) },
  // SOL: about 20, but five days at 10 around New Year: "up 300% this year" is exactly true from the 31 Dec close
  // and about +100% from any other start nearby (the cherry-pick case).
  SOL: { source: "Binance", first: "2025-06-01", closes: series("2025-06-01", [["2025-06-01", 20], ["2025-12-28", 20], ["2025-12-29", 10], ["2026-01-02", 10], ["2026-01-03", 20], ["2026-12-06", 40]]) },
  // ETH: flat 100, a 40% fall in March 2026 (low 60 on 1 Apr), back to 100 by 1 Jun, flat since.
  ETH: { source: "Kraken", first: "2025-01-01", closes: series("2025-01-01", [["2025-01-01", 100], ["2026-03-01", 100], ["2026-04-01", 60], ["2026-06-01", 100]]) },
  // DOGE: flat 0.2 with two missing days.
  DOGE: { source: "Coinbase", first: "2025-01-01", closes: series("2025-01-01", [["2025-01-01", 0.2]], ["2026-11-01", "2026-06-15"]) },
  // PEPE: only since 1 Oct 2026 (too short for "this year").
  PEPE: { source: "Binance", first: "2026-10-01", closes: series("2026-10-01", [["2026-10-01", 0.00001], ["2026-12-06", 0.000012]]) }
};
writeFileSync(dir + "claim-closes.json", `{\n "note": "Synthetic test series for tests/claims.mjs and tests/mcp.mjs (made by tests/fixtures/claims-gen.mjs); not market data.",\n "updated": "${LATEST}",\n "coins": {\n${Object.entries(S).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n }\n}\n`);

// ---------- Claims ----------
const out = [];
const add = (claim, expect, extra = {}) => out.push({ claim, ...extra, expect });
// A small seeded generator, so the sample of combinations is the same on every run.
let seed = 20261213;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = a => a[Math.floor(rnd() * a.length)];

const COINS = [["BTC", "BTC"], ["Bitcoin", "BTC"], ["bitcoin", "BTC"], ["$BTC", "BTC"], ["btc", "BTC"], ["SOL", "SOL"], ["Solana", "SOL"], ["solana", "SOL"], ["$sol", "SOL"],
  ["ETH", "ETH"], ["Ethereum", "ETH"], ["ether", "ETH"], ["XRP", "XRP"], ["Ripple", "XRP"], ["Bitcoin Cash", "BCH"], ["BCH", "BCH"], ["Toncoin", "GRAM"], ["Chainlink", "LINK"],
  ["LINK", "LINK"], ["Dogecoin", "DOGE"], ["doge", "DOGE"], ["Shiba Inu", "SHIB"], ["NEAR Protocol", "NEAR"], ["NEAR", "NEAR"], ["Ethereum Classic", "ETC"], ["Avalanche", "AVAX"], ["Polkadot", "DOT"], ["Cardano", "ADA"]];
const UP = ["is up {q}{n}%", "rose {q}{n}%", "has gained {q}{n}%", "climbed {q}{n}%", "is up {q}{n} percent", "pumped {q}{n}%", "went up {q}{n}%", "increased by {q}{n}%", "rallied {q}{n}%", "surged {q}{n}%", "gained {q}{n} per cent", "is higher by {q}{n}%", "has risen {q}{n}%", "soared {q}{n}%"];
const DOWN = ["is down {q}{n}%", "fell {q}{n}%", "dropped {q}{n}%", "lost {q}{n}%", "crashed {q}{n}%", "declined {q}{n}%", "has fallen {q}{n}%", "tanked {q}{n}%", "slid {q}{n}%", "is lower by {q}{n}%", "plunged {q}{n}%", "dumped {q}{n}%"];
const QUAL = [["", "about"], ["more than ", "at_least"], ["over ", "at_least"], ["at least ", "at_least"], ["less than ", "at_most"], ["under ", "at_most"], ["almost ", "about"], ["about ", "about"], ["roughly ", "about"], ["nearly ", "about"], ["around ", "about"], ["no more than ", "at_most"]];
const PERIODS = [
  ["this year", { type: "ytd" }], ["so far this year", { type: "ytd" }], ["YTD", { type: "ytd" }], ["year to date", { type: "ytd" }], ["since the start of the year", { type: "ytd" }],
  ["in 2025", { type: "year", year: 2025 }], ["during 2025", { type: "year", year: 2025 }], ["last year", { type: "year", rel: -1 }],
  ["this month", { type: "mtd" }], ["last month", { type: "month", rel: -1 }],
  ["in the past 30 days", { type: "days", n: 30 }], ["over the last 90 days", { type: "days", n: 90 }], ["in the last 7 days", { type: "days", n: 7 }], ["this week", { type: "days", n: 7 }],
  ["in 24 hours", { type: "days", n: 1 }], ["in the past 6 months", { type: "months", n: 6 }], ["over the past year", { type: "months", n: 12 }], ["in the last 12 months", { type: "months", n: 12 }],
  ["over the past 2 years", { type: "months", n: 24 }], ["in the past 3 weeks", { type: "days", n: 21 }], ["over 60 days", { type: "days", n: 60 }], ["in the past quarter", { type: "months", n: 3 }],
  ["since March", { type: "sinceMonth", month: 3, year: null }], ["since March 2026", { type: "sinceMonth", month: 3, year: 2026 }], ["since 12 March 2026", { type: "since", date: [2026, 3, 12], year: 2026 }],
  ["since Mar 12", { type: "since", date: [null, 3, 12], year: null }], ["since 2026-01-15", { type: "since", date: [2026, 1, 15], year: 2026 }], ["since 2025", { type: "sinceYear", year: 2025 }],
  ["in March", { type: "month", month: 3, year: null }], ["in June 2026", { type: "month", month: 6, year: 2026 }],
  ["from Jan 5 to Mar 5", { type: "range", from: { date: [null, 1, 5], year: null }, to: { date: [null, 3, 5], year: null } }],
  ["between 1 Feb 2026 and 1 Apr 2026", { type: "range", from: { date: [2026, 2, 1], year: 2026 }, to: { date: [2026, 4, 1], year: 2026 } }],
  ["over the last year", { type: "months", n: 12 }], ["in the past month", { type: "months", n: 1 }], ["since Oct 1st, 2026", { type: "since", date: [2026, 10, 1], year: 2026 }], ["1y", { type: "months", n: 12 }]
];
const SIZES = [5, 10, 12.5, 20, 25, 30, 40, 50, 60, 75, 80, 90];
const UPSIZES = [...SIZES, 100, 150, 200, 300, 500, 1000];
// 1. Plain changes: coin + verb + qualifier + size + period, in three word orders.
for (let i = 0; i < 220; i++) {
  const [cw, sym] = pick(COINS), up = rnd() < 0.55, [qw, cmp] = pick(QUAL), [pw, period] = pick(PERIODS);
  const n = pick(up ? UPSIZES : SIZES), verb = pick(up ? UP : DOWN).replace("{q}", qw).replace("{n}", String(n));
  const order = Math.floor(rnd() * 3);
  const claim = order === 0 ? `${cw} ${verb} ${pw}` : order === 1 ? `${pw[0].toUpperCase() + pw.slice(1)}, ${cw} ${verb}` : `${cw} ${verb} ${pw}!`;
  add(claim, { ok: true, coin: sym, kind: "change", direction: up ? "up" : "down", change_pct: n, comparator: cmp, period });
}
// 2. Signs, multiples and words.
const MULT = [["doubled", 100], ["tripled", 200], ["quadrupled", 300], ["10x'd", 900], ["did a 5x", 400], ["went 2x", 100], ["is a 3x", 200]];
for (let i = 0; i < 30; i++) {
  const [cw, sym] = pick(COINS), [mw, ch] = pick(MULT), [pw, period] = pick(PERIODS);
  add(`${cw} ${mw} ${pw}`, { ok: true, coin: sym, kind: "change", direction: "up", change_pct: ch, comparator: "about", period });
}
for (let i = 0; i < 20; i++) {
  const [cw, sym] = pick(COINS), [pw, period] = pick(PERIODS), n = pick(SIZES), up = rnd() < 0.5;
  add(`${cw} ${up ? "+" : "-"}${n}% ${pw}`, { ok: true, coin: sym, kind: "change", direction: up ? "up" : "down", change_pct: n, comparator: "about", period });
}
for (let i = 0; i < 6; i++) {
  const [cw, sym] = pick(COINS), [pw, period] = pick(PERIODS);
  add(`${cw} halved ${pw}`, { ok: true, coin: sym, kind: "change", direction: "down", change_pct: 50, comparator: "about", period });
}
// 3. "Never fell" (largest fall between daily closes within the period).
const NEVER = [["never fell {n}%", "below"], ["never dropped {n}%", "below"], ["hasn't dropped more than {n}%", "at_most"], ["never lost more than {n}%", "at_most"], ["did not fall {n}%", "below"], ["never had a {n}% drop", "below"], ["has not fallen {n}%", "below"]];
for (let i = 0; i < 30; i++) {
  const [cw, sym] = pick(COINS), [nw, cmp] = pick(NEVER), n = pick([10, 20, 30, 40, 50, 60]), [pw, period] = pick(PERIODS.filter(p => !/^1y$/.test(p[0])));
  add(`${cw} ${nw.replace("{n}", n)} ${pw}`, { ok: true, coin: sym, kind: "never_fell", direction: "down", change_pct: n, comparator: cmp, period });
}
// 4. On a coin page the coin may be left out.
for (const [claim, period, dir, n, cmp] of [["up 50% this year", { type: "ytd" }, "up", 50, "about"], ["It fell 20% in the last 30 days", { type: "days", n: 30 }, "down", 20, "about"], ["Price doubled since 2025", { type: "sinceYear", year: 2025 }, "up", 100, "about"], ["down more than 10% this month", { type: "mtd" }, "down", 10, "at_least"], ["gained over 300% YTD", { type: "ytd" }, "up", 300, "at_least"]])
  add(claim, { ok: true, coin: "SOL", coin_from: "page", kind: "change", direction: dir, change_pct: n, comparator: cmp, period }, { page: "SOL" });

// 4b. Hand-written phrasings that the templates don't produce.
for (const [claim, coin, kind, direction, change_pct, comparator, period] of [
  ["$S is up 20% this year", "S", "change", "up", 20, "about", { type: "ytd" }],
  ["BTC up 10% in 2mo", "BTC", "change", "up", 10, "about", { type: "months", n: 2 }],
  ["ETH: +15% over the past 2 weeks", "ETH", "change", "up", 15, "about", { type: "days", n: 14 }],
  ["Solana has more than tripled since 2025", "SOL", "change", "up", 200, "at_least", { type: "sinceYear", year: 2025 }],
  ["BTC dropped by just under 20% last month", "BTC", "change", "down", 20, "about", { type: "month", rel: -1 }],
  ["XRP gained 1,000% in 2024", "XRP", "change", "up", 1000, "about", { type: "year", year: 2024 }],
  ["The price of Bitcoin went up by 12.5% in the past 30 days", "BTC", "change", "up", 12.5, "about", { type: "days", n: 30 }],
  ["ETH lost half its value in 2025", "ETH", "change", "down", 50, "about", { type: "year", year: 2025 }],
  ["BTC 30d: -8%", "BTC", "change", "down", 8, "about", { type: "days", n: 30 }],
  ["Since Jan 1st, Dogecoin is down about 10%", "DOGE", "change", "down", 10, "about", { type: "ytd" }],
  ["Is it true that Cardano rose 40% in the last 6 months?", "ADA", "change", "up", 40, "about", { type: "months", n: 6 }],
  ["Litecoin is up ~25% since 1 Sep 2026", "LTC", "change", "up", 25, "about", { type: "since", date: [2026, 9, 1], year: 2026 }],
  ["AVAX fell more than 50% from Jan 1, 2026 to Jun 30, 2026", "AVAX", "change", "down", 50, "at_least", { type: "range", from: { date: [2026, 1, 1], year: 2026 }, to: { date: [2026, 6, 30], year: 2026 } }],
  ["Polkadot has gained no less than 5% this month", "DOT", "change", "up", 5, "at_least", { type: "mtd" }],
  ["Monero went up 3x over the past year", "XMR", "change", "up", 200, "about", { type: "months", n: 12 }]
]) add(claim, { ok: true, coin, kind, direction, change_pct, comparator, period });

// 5. Claims the check must refuse (Can't check), with a word from the reason.
const REFUSE = [
  ["BTC never fell 50% after a halving", "event"], ["Bitcoin is up 80% since the halving", "event"], ["ETH is down 40% from its all-time high", "event"], ["SOL rose 1000% since launch", "event"],
  ["BTC is up 30% since the ETF approval", "event"], ["ETH fell 60% from the top", "event"], ["DOGE is up 50% since the election", "event"], ["BTC rose 200% this cycle", "event"],
  ["ETH outperformed BTC this year", "more than one coin"], ["SOL beat ETH by 50% this year", "more than one coin"], ["ETH is down 30% against BTC this year", "more than one coin"], ["BTC and ETH both rose 20% this month", "more than one coin"],
  ["Bitcoin is up 20% in euros this year", "other than the US dollar"], ["ETH fell 10% vs the dollar index", "other than the US dollar"], ["SOL is up 40% in GBP since March", "other than the US dollar"],
  ["BTC hit $100k this year", "price level"], ["ETH is above $5,000", "price level"], ["SOL dropped below 100 dollars in June", "price level"],
  ["BTC is not up 50% this year", "negative claim"], ["SOL didn't rise 20% last month", "negative claim"], ["ETH isn't down 10% this week", "negative claim"],
  ["BTC is up 20% today", "shorter than a day"], ["ETH fell 5% in the last hour", "shorter than a day"], ["SOL rose 3% yesterday", "shorter than a day"],
  ["BTC is up 50%", "no period"], ["Solana crashed 40%", "no period"], ["ETH rallied 25 percent", "no period"],
  ["BTC is up this year", "no size"], ["Ethereum fell a lot in March", "no size"], ["SOL mooned since 2025", "no size"],
  ["BTC 50% this year", "up or down"], ["ETH 30% since March 2026", "up or down"],
  ["up 50% this year", "doesn't name a coin"], ["the price doubled in 2025", "doesn't name a coin"], ["Cardona is up 20% this year", "doesn't name a coin"],
  ["BTC rose 20% this year after falling 10% last year", "more than one change"], ["ETH fell 30% then rose 40% in 2025", "more than one change"],
  ["SOL is up 50% since 03/04/2026", "day-first or month-first"], ["BTC rose 10% since 31 February 2026", "isn't a real date"], ["ETH is up 20% in 2031", "hasn't happened yet"],
  ["BTC fell 120% this year", "can't fall 100%"], ["SOL is up 5 percentage points this year", "percentage points"], ["ETH did a 0.5x this year", "multiple of 1 or less"],
  ["BTC fell 3x this year", "multiple"], ["ETH is up 20% since the dip", "since"], ["BTC rose 15% since forever", "since"],
  ["BTC rose 3% in 5m", "no period"], ["S is up 20% this year", "doesn't name a coin"], ["Uniswap is up 10% this year vs Ethereum", "more than one coin"],
  ["BTC/ETH fell 10% this year", "more than one coin"],
  // Review 14 Dec: each of these used to read wrongly and could return True.
  ["BTC down +50% this year", "opposite ways"], ["BTC fell +50% this year", "opposite ways"], ["SOL rose 45-50% from 2025-06-01 to 2025-12-29", "range like"],
  ["BTC is 50% higher than at the start of March 2026", "month and year"], ["BTC is up 50% from March 2026", "month and year"], ["BTC went up 50% after March 2026", "month and year"],
  ["ETH didn't fall less than 50% in 2026", "at least it"], ["SOL is up 40% in sats this year", "other than the US dollar"], ["", "empty"], ["x".repeat(301), "longer than"]
];
for (const [claim, reason] of REFUSE) add(claim, { ok: false, reason });

// 6. Verdicts against the synthetic closes (see the series above), reasoned by hand.
const V = [
  // BTC: Dec 31 2025 = 100, Dec 6 2026 = 150 (+50%); 2025: 50 -> 100 (+100%); smooth, so nearby starts barely differ.
  ["BTC is up 50% this year", "true"], ["Bitcoin rose about 50% YTD", "true"], ["BTC is up 300% this year", "false"], ["BTC is down 10% this year", "false"],
  ["Bitcoin doubled in 2025", "true"], ["BTC tripled in 2025", "false"], ["BTC is up more than 49% this year", "depends"], ["BTC is up less than 40% this year", "false"],
  ["BTC never fell 10% this year", "true"], ["BTC is up between 45% and 55% this year", "true"], ["BTC rose 5% in 2030", "cant_check"], ["BTC is up 200% since 2024", "cant_check"],
  // SOL: Dec 31 2025 close is 10 (five low days), end 40: +300% from that close, about +100% from other starts.
  ["SOL is up 300% this year", "depends"], ["Solana is up 100% this year", "depends"], ["SOL is up 1000% this year", "false"], ["SOL fell 20% this year", "false"],
  // ETH: 100 flat, 40% fall to 60 on 1 Apr 2026, back to 100 by 1 Jun 2026, flat since.
  ["ETH never fell 50% this year", "true"], ["ETH never fell 30% this year", "false"], ["Ethereum never dropped more than 45% this year", "true"], ["ETH has not fallen 41% this year", "true"], ["ETH fell 40% in March 2026", "depends"], ["SOL went up 50% from 2025-06-01 to 2025-12-29 then fell", "false"],
  ["ETH fell about 40% from Mar 1 to Apr 1", "depends"], ["BTC rose more than 5% between 1 Feb 2026 and 1 Apr 2026", "true"], ["ETH is up 0% this year", "true"], ["ETH rose 60% in the past 6 months", "false"], ["ETH rose 66.7% from 1 Apr 2026 to 1 Jun 2026", "depends"],
  // DOGE: flat 0.2, no close stored for 1 Nov 2026.
  ["DOGE is up 10% this year", "false"], ["DOGE rose 5% since 1 Nov 2026", "cant_check"], ["DOGE is down 50% this month", "false"],
  // PEPE: history only since 1 Oct 2026. XRP: no stored closes at all.
  ["PEPE is up 20% this year", "cant_check"], ["PEPE rose more than 10% since 2026-10-01", "true"], ["PEPE rose 20% since 2026-10-01", "depends"], ["XRP is up 10% this year", "cant_check"]
];
for (const [claim, verdict] of V) add(claim, null, { verdict });

writeFileSync(dir + "claims.json", JSON.stringify(out, null, 1).replace(/\n {2,}(?=[\]}0-9"-])/g, " ").replace(/\[\n /g, "[").replace(/\n \]/g, "]") + "\n");
console.log(`claims: ${out.length} written (${out.filter(c => c.verdict).length} with verdicts)`);
