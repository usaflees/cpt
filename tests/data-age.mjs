#!/usr/bin/env node
// Checks scripts/lib/data-age.mjs, the stale-data check in scripts/check-live.mjs, on fixtures: no network.
// Prints "data-age test: N passed" or the first mismatch.
import { dataAge, MAX_AGE_DAYS } from "../scripts/lib/data-age.mjs";

const page = d => `<main><p class="disclaimer">As of <time datetime="${d}">some day</time></p><time datetime="2020-01-01">old</time></main>`;
const now = new Date("2027-01-05T12:00:00Z");
const cases = [
  ["same day passes", page("2027-01-05"), false, 0],
  [`${MAX_AGE_DAYS} days passes (refresh started late)`, page("2026-12-27"), false, MAX_AGE_DAYS],
  [`${MAX_AGE_DAYS + 1} days fails`, page("2026-12-26"), true, MAX_AGE_DAYS + 1],
  ["two weeks fails", page("2026-12-22"), true, 14],
  ["no date fails", "<main><p>no date</p></main>", true, null],
  ["empty page fails", "", true, null]
];
let n = 0;
for (const [name, html, stale, days] of cases) {
  const r = dataAge(html, now);
  if (r.stale !== stale || r.days !== days) { console.error(`data-age test: "${name}" gave ${JSON.stringify(r)}`); process.exit(1); }
  n++;
}
console.log(`data-age test: ${n} passed`);
