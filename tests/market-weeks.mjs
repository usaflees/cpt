#!/usr/bin/env node
// The weekly report's list of weeks (scripts/lib/market-report.mjs): one report per seven days, whatever day the refresh
// runs on and whether or not one was missed; and a week filled in from the stored daily closes gives the same figures
// as the refresh computes. No network. Prints "market-weeks test: N passed" or the first failure.
import { readFileSync } from "node:fs";
import { ROOT, loadRegistry } from "../scripts/lib/registry.mjs";
import { mergeWeeks, computeWeek, weekFromCloses } from "../scripts/lib/market-report.mjs";

let passed = 0;
const check = (got, want, name) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) { console.error(`market-weeks test FAILED: ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); process.exit(1); }
  passed++;
};
const w = week => ({ week, btc: 1, coins: 110 }), filled = week => ({ week, btc: 2, coins: 110 });
const list = (stored, current, fill = filled) => mergeWeeks(stored.map(w), w(current), fill).map(x => x.week + (x.btc === 2 ? "*" : ""));
check(list(["2026-12-20", "2026-12-13"], "2026-12-27"), ["2026-12-27", "2026-12-20", "2026-12-13"], "an ordinary week");
check(list(["2026-12-27", "2026-12-20"], "2026-12-27"), ["2026-12-27", "2026-12-20"], "a rebuild on the same data changes nothing");
check(list(["2026-12-26", "2026-12-13"], "2026-12-27"), ["2026-12-27", "2026-12-20*", "2026-12-13"], "a run by hand the day before, and a missed week");
check(list(["2026-12-13"], "2026-12-26"), ["2026-12-26", "2026-12-13"], "13 days apart: no room for a whole week between them");
check(list(["2026-11-29"], "2026-12-27"), ["2026-12-27", "2026-12-20*", "2026-12-13*", "2026-12-06*", "2026-11-29"], "several missed weeks");
check(list(["2027-01-03"], "2026-12-27"), ["2027-01-03"], "older figures never replace a newer report");
check(list([], "2026-12-27"), ["2026-12-27"], "the first report");
check(list(["2026-12-06"], "2026-12-27", week => ({ week, btc: null, coins: 0 })), ["2026-12-27", "2026-12-06"], "no closes for the missed week: left out");

const coins = loadRegistry().coins, read = f => JSON.parse(readFileSync(ROOT + f, "utf8"));
const stats = read("content/coin-stats.json").coins, raw = read("content/sectors.json"), sectors = raw.sectors || raw;
const week = stats.BTC.asOf;
const a = computeWeek({ coins, stats, sectors, week }), b = weekFromCloses(coins, sectors, week);
for (const k of Object.keys(a)) check(b[k], a[k], `${k} for ${week}, from the stored closes against the refresh's own figures`);
console.log(`market-weeks test: ${passed} passed`);
