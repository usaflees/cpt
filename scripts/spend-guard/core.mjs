// Spend guard core: no I/O, so tests can run it with plain numbers (tests/spend-guard.mjs). index.mjs fetches the
// usage and writes the verdict; guard.mjs is what other Workers and Pages Functions import to read it.
//
// Included in Workers Paid each billing cycle (developers.cloudflare.com/workers/platform/pricing/, read 2026-12-06).
// Pages Functions requests are billed as Workers requests, so both count against the same 10 million.
export const INCLUDED = {
  requests: 10_000_000,      // Workers + Pages Functions
  cpuMs: 30_000_000,         // Workers CPU; Pages Functions CPU is not in the analytics sum, so it is not counted
  kvReads: 10_000_000,
  kvWrites: 1_000_000,
  kvDeletes: 1_000_000,
  kvLists: 1_000_000,
  d1RowsRead: 25_000_000_000,
  d1RowsWritten: 50_000_000,
};
export const SAVE_AT = 0.7;      // used this share of any allowance: heavy extras should slow down
export const STOP_AT = 0.9;      // used this share: heavy extras stop until the next cycle
export const MIN_ELAPSED = 0.1;  // judge the pace (projected use) only after ~3 days of the cycle

// The billing cycle that contains `at`, renewing on `cycleDay` of each month (UTC midnight). In a month shorter than
// that day, the cycle renews on the month's last day.
export function cycleOf(at, cycleDay = 1) {
  const want = Math.min(Math.max(1, Math.trunc(cycleDay) || 1), 31);
  const renewal = (y, m) => new Date(Date.UTC(y, m, Math.min(want, new Date(Date.UTC(y, m + 1, 0)).getUTCDate())));
  const y = at.getUTCFullYear(), m = at.getUTCMonth();
  const start = at >= renewal(y, m) ? renewal(y, m) : renewal(y, m - 1);
  return { start, end: renewal(start.getUTCFullYear(), start.getUTCMonth() + 1) };
}

// One query for all four datasets. Each allows a 32-day range and 90 days of history (the settings node, read
// 2026-12-06), so a cycle of up to 31 days fits.
export const USAGE_QUERY = `query($a: String!, $since: Time!, $until: Time!, $d0: Date!, $d1: Date!) { viewer { accounts(filter: { accountTag: $a }) {
  workers: workersInvocationsAdaptive(limit: 1000, filter: { datetime_geq: $since, datetime_leq: $until }) { sum { requests cpuTimeUs } }
  pages: pagesFunctionsInvocationsAdaptiveGroups(limit: 1000, filter: { datetime_geq: $since, datetime_leq: $until }) { sum { requests } }
  kv: kvOperationsAdaptiveGroups(limit: 1000, filter: { date_geq: $d0, date_leq: $d1 }) { sum { requests } dimensions { actionType } }
  d1: d1AnalyticsAdaptiveGroups(limit: 1000, filter: { date_geq: $d0, date_leq: $d1 }) { sum { rowsRead rowsWritten } }
} } }`;

export function usageVariables(accountTag, start, at) {
  const day = d => d.toISOString().slice(0, 10);
  return { a: accountTag, since: start.toISOString(), until: at.toISOString(), d0: day(start), d1: day(at) };
}

// GraphQL answer -> { requests, cpuMs, kvReads, kvWrites, kvDeletes, kvLists, d1RowsRead, d1RowsWritten }.
export function usageFrom(response) {
  if (response?.errors?.length) throw new Error(`analytics: ${response.errors.map(e => e.message).join("; ")}`);
  const acc = response?.data?.viewer?.accounts?.[0];
  if (!acc) throw new Error("analytics: no account in the answer (wrong account id, or the token lacks Account Analytics: Read)");
  const total = (rows, f) => (rows || []).reduce((n, r) => n + (Number(f(r)) || 0), 0);
  const kv = type => total((acc.kv || []).filter(r => r.dimensions?.actionType === type), r => r.sum?.requests);
  return {
    requests: total(acc.workers, r => r.sum?.requests) + total(acc.pages, r => r.sum?.requests),
    cpuMs: total(acc.workers, r => r.sum?.cpuTimeUs) / 1000,
    kvReads: kv("read"), kvWrites: kv("write"), kvDeletes: kv("delete"), kvLists: kv("list"),
    d1RowsRead: total(acc.d1, r => r.sum?.rowsRead), d1RowsWritten: total(acc.d1, r => r.sum?.rowsWritten),
  };
}

// Usage -> verdict. level: "ok" | "save" | "stop". The metric closest to its allowance is named in `reason`.
export function assess(usage, at, cycle, included = INCLUDED) {
  const elapsed = Math.min(1, Math.max(0, (at - cycle.start) / (cycle.end - cycle.start)));
  const metrics = Object.entries(included).map(([name, inc]) => {
    const used = usage[name] || 0, pct = used / inc;
    return { name, used: Math.round(used), included: inc, pct: round(pct), projectedPct: elapsed >= MIN_ELAPSED ? round(pct / elapsed) : null };
  });
  const worst = metrics.reduce((a, b) => (b.pct > a.pct ? b : a));
  const fastest = metrics.filter(m => m.projectedPct !== null).reduce((a, b) => (!a || b.projectedPct > a.projectedPct ? b : a), null);
  let level = "ok", reason = `highest use: ${worst.name} at ${pc(worst.pct)} of the allowance`;
  if (worst.pct >= STOP_AT) { level = "stop"; reason = `${worst.name} at ${pc(worst.pct)} of the allowance`; }
  else if (worst.pct >= SAVE_AT) { level = "save"; reason = `${worst.name} at ${pc(worst.pct)} of the allowance`; }
  else if (fastest && fastest.projectedPct >= 1) { level = "save"; reason = `${fastest.name} is on pace for ${pc(fastest.projectedPct)} of the allowance this cycle`; }
  return { level, reason, at: at.toISOString(), cycleStart: cycle.start.toISOString(), cycleEnd: cycle.end.toISOString(), elapsed: round(elapsed), metrics };
}

const round = x => Math.round(x * 10000) / 10000;
const pc = x => `${(x * 100).toFixed(1)}%`;
