#!/usr/bin/env node
// Claim Check (assets/claim.js): the parser and the evaluator against tests/fixtures/claims.json (a few hundred
// phrasings, made by tests/fixtures/claims-gen.mjs) and the synthetic closes in tests/fixtures/claim-closes.json.
//   1. Each phrasing reads as its fixture says (coin, up or down, size, comparison, period), or is refused with the
//      fixture's reason (Can't check).
//   2. Each verdict fixture gets its verdict.
//   3. Safety, checked with this file's own arithmetic rather than the module's: no claim is True unless it holds on
//      its own dates and on every start date in the cherry-pick window, none is False if any of them holds, the
//      closes an answer cites are the stored ones, and a True claim turned the other way or made 3x larger is
//      never True. Every phrasing that reads is run against all five synthetic coins.
// Prints "claims test: N passed" or the first failure. No network, no model.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { loadRegistry } from "../scripts/lib/registry.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
createRequire(import.meta.url)(root + "assets/claim.js");
const C = globalThis.CPTClaim;
const coins = loadRegistry().coins.map(c => ({ sym: c.sym, name: c.name }));
const fixtures = JSON.parse(readFileSync(root + "tests/fixtures/claims.json", "utf8"));
const closes = JSON.parse(readFileSync(root + "tests/fixtures/claim-closes.json", "utf8")).coins;
const get = s => closes[s] || null;
let passed = 0;
const check = (ok, msg) => { if (!ok) { console.error(`claims test FAILED: ${msg}`); process.exit(1); } passed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- Reference arithmetic (written separately from assets/claim.js on purpose) ----
const DAY = 86400e3;
const at = (s, d) => { const i = Math.round((Date.parse(d) - Date.parse(s.first)) / DAY); const v = s.closes[i]; return typeof v === "number" && v > 0 ? v : null; };
const plus = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
function fall(s, a, b) { let peak = 0, worst = 0; for (let d = a; d <= b; d = plus(d, 1)) { const v = at(s, d); if (v === null) continue; peak = Math.max(peak, v); worst = Math.max(worst, (peak - v) / peak * 100); } return worst; }
function refHolds(u, s, start, end) {
  if (u.kind === "never_fell") { const f = fall(s, start, end); return u.comparator === "at_most" ? f <= u.change_pct : f < u.change_pct; }
  const a = at(s, start), b = at(s, end), ch = (b - a) / a * 100, size = u.direction === "up" ? ch : -ch;
  if (size < 0 || (size === 0 && !(u.change_pct === 0 || (Array.isArray(u.change_pct) && u.change_pct[0] === 0)))) return false;
  if (u.comparator === "between") return size >= u.change_pct[0] && size <= u.change_pct[1];
  if (u.comparator === "at_least") return size >= u.change_pct;
  if (u.comparator === "at_most") return size <= u.change_pct;
  return Math.abs(size - u.change_pct) <= Math.max(1, u.change_pct / 10);
}
function audit(label, u, s, r) {
  if (r.verdict === "cant_check") { check(typeof r.reason === "string" && r.reason.length > 0 && r.basis === null, `${label}: Can't check needs a reason and no figures`); return; }
  const { start, end } = r.basis;
  check(r.basis.start.close === at(s, start.date) && r.basis.end.close === at(s, end.date), `${label}: cited closes are not the stored ones`);
  check(r.basis.exchange === s.source, `${label}: exchange label`);
  const exact = refHolds(u, s, start.date, end.date);
  const w = r.start_dates ? r.start_dates.days_either_side : 0;
  const days = [];
  for (let k = -w; k <= w; k++) { const d = plus(start.date, k); if (d >= s.first && d < end.date && at(s, d) !== null) days.push(d); }
  const holdCount = days.filter(d => refHolds(u, s, d, end.date)).length;
  if (r.verdict === "true") check(exact && holdCount === days.length, `${label}: True, but the claim fails on its own dates or on a nearby start date`);
  if (r.verdict === "false") check(!exact && holdCount === 0, `${label}: False, but the claim holds on some start date`);
  if (r.verdict === "depends") check(holdCount > 0 && holdCount < days.length + (exact ? 0 : 1), `${label}: Depends, but the start dates all agree`);
  if (r.start_dates) check(r.start_dates.count === days.length && r.start_dates.holds === holdCount, `${label}: cherry-pick count ${r.start_dates.holds}/${r.start_dates.count} vs ${holdCount}/${days.length}`);
}

// ---- 1. Phrasings ----
let read = 0, refused = 0;
for (const f of fixtures.filter(x => x.expect)) {
  const p = C.parseClaim(f.claim, coins, f.page || null);
  if (f.expect.ok) {
    const u = p.understood, e = f.expect;
    check(p.ok, `"${f.claim}" should read, got: ${p.reason}`);
    for (const k of ["coin", "kind", "direction", "change_pct", "comparator", "period", ...(e.coin_from ? ["coin_from"] : [])])
      check(same(u[k], e[k]), `"${f.claim}": ${k} read as ${JSON.stringify(u[k])}, expected ${JSON.stringify(e[k])}`);
    read++;
  } else {
    const r = C.checkClaim(f.claim, coins, f.page || null, get);
    check(r.verdict === "cant_check", `"${f.claim.slice(0, 60)}" must be Can't check, got ${r.verdict}`);
    check(String(r.reason).includes(f.expect.reason), `"${f.claim.slice(0, 60)}": reason "${r.reason}" lacks "${f.expect.reason}"`);
    check(r.summary.startsWith("Can't check:"), `"${f.claim.slice(0, 60)}": summary`);
    refused++;
  }
}

// ---- 2. Verdicts ----
for (const f of fixtures.filter(x => x.verdict)) {
  const r = C.checkClaim(f.claim, coins, f.page || null, get);
  check(r.verdict === f.verdict, `"${f.claim}": verdict ${r.verdict}, expected ${f.verdict} (${r.summary})`);
  const p = C.parseClaim(f.claim, coins, null);
  if (p.ok && closes[p.understood.coin]) audit(f.claim, p.understood, closes[p.understood.coin], r);
}

// ---- 3. Safety on every phrasing that reads, against every synthetic coin ----
let audited = 0, trues = 0;
for (const f of fixtures) {
  const p = C.parseClaim(f.claim, coins, f.page || "BTC");
  if (!p.ok) continue;
  for (const [sym, s] of Object.entries(closes)) {
    const u = { ...p.understood, coin: sym };
    const r = C.evaluate({ ok: true, understood: u, reason: null }, s, sym);
    audit(`"${f.claim}" on ${sym}`, u, s, r);
    audited++;
    if (r.verdict !== "true") continue;
    trues++;
    // A True claim turned the other way, or made three times larger, must not stay True.
    if (u.kind === "change" && u.comparator === "about" && u.change_pct >= 5) {
      const flip = C.evaluate({ ok: true, understood: { ...u, direction: u.direction === "up" ? "down" : "up" }, reason: null }, s, sym);
      check(flip.verdict !== "true", `"${f.claim}" on ${sym}: True both up and down`);
      const big = C.evaluate({ ok: true, understood: { ...u, change_pct: u.change_pct * 3 }, reason: null }, s, sym);
      check(big.verdict !== "true", `"${f.claim}" on ${sym}: True at 3x the size`);
    }
  }
  // No stored closes: always Can't check.
  check(C.evaluate(p, null, "X").verdict === "cant_check", `"${f.claim}": no closes must be Can't check`);
}
// ---- 4. A new year or month before the closes reach it: read from today, never answered with the wrong period ----
const NY = ["2026-12-27", "2027-01-02"], covered = "this period isn't covered yet", after = "after the newest stored close";
for (const [spec, [latest, today], want] of [
  [{ type: "year", rel: -1 }, NY, after], [{ type: "ytd" }, NY, covered], [{ type: "mtd" }, NY, covered],
  [{ type: "year", year: 2027 }, NY, covered], [{ type: "year", year: 2028 }, NY, "hasn't happened yet"], [{ type: "sinceYear", year: 2027 }, NY, covered],
  [{ type: "month", rel: -1 }, NY, after], [{ type: "month", month: 1, year: null }, NY, covered], [{ type: "since", date: [null, 12, 29] }, NY, covered],
  [{ type: "month", rel: -1 }, ["2026-11-29", "2026-12-02"], after],
  [{ type: "month", rel: -1 }, ["2026-12-06", "2026-12-08"], ["2026-10-31", "2026-11-30"]],
  [{ type: "year", rel: -1 }, ["2027-01-03", "2027-01-05"], ["2025-12-31", "2026-12-31"]],
  [{ type: "year", year: 2026 }, ["2027-01-03", "2027-01-05"], ["2025-12-31", "2026-12-31"]],
  [{ type: "ytd" }, ["2027-01-03", "2027-01-05"], ["2026-12-31", "2027-01-03"]],
  [{ type: "since", date: [null, 3, 1] }, NY, ["2026-03-01", "2026-12-27"]],
  [{ type: "days", n: 7 }, NY, ["2026-12-20", "2026-12-27"]],
  [{ type: "year", rel: -1 }, ["2026-12-27"], ["2024-12-31", "2025-12-31"]]
]) {
  const p = C.resolvePeriod(spec, latest, today);
  check(Array.isArray(want) ? p.start === want[0] && p.end === want[1] : String(p.reason).includes(want), `${JSON.stringify(spec)} on ${today || latest} with closes to ${latest}: ${JSON.stringify(p)}`);
}
check(C.checkClaim("BTC fell 44% last year", coins, null, get, "2027-01-02").verdict === "cant_check", "last year, asked in January before the closes reach it, is Can't check");
check(fixtures.length >= 300 && read >= 250 && refused >= 40 && trues >= 20, `fixture coverage: ${fixtures.length} claims, ${read} read, ${refused} refused, ${trues} true answers audited`);
console.log(`claims test: ${passed} passed (${fixtures.length} phrasings: ${read} read, ${refused} refused, ${fixtures.filter(x => x.verdict).length} verdicts; ${audited} answers audited, ${trues} True)`);
