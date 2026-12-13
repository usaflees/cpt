#!/usr/bin/env node
// Checks the spend guard Worker (scripts/spend-guard) with a fake analytics answer and a fake KV: the billing cycle,
// the three levels, and that guard.mjs fails open. No network. Prints "spend-guard test: N passed" or the first failure.
import { cycleOf, assess, usageFrom, INCLUDED } from "../scripts/spend-guard/core.mjs";
import { spendLevel, extrasAllowed, KEY } from "../scripts/spend-guard/guard.mjs";
import { run } from "../scripts/spend-guard/index.mjs";

let passed = 0;
const check = (ok, msg) => { if (!ok) { console.error(`spend-guard test FAILED: ${msg}`); process.exit(1); } passed++; };
const kv = (init = {}) => { const m = new Map(Object.entries(init)); return { map: m,
  get: async (k, o) => { const v = m.get(k); if (v == null) return null; return (o === "json" || o?.type === "json") ? JSON.parse(v) : v; },
  put: async (k, v) => { m.set(k, v); } }; };
const answer = ({ requests = 0, cpuUs = 0, pages = 0, kvRead = 0, kvWrite = 0, rows = 0 } = {}) => ({ data: { viewer: { accounts: [{
  workers: [{ sum: { requests, cpuTimeUs: cpuUs } }], pages: [{ sum: { requests: pages } }],
  kv: [{ dimensions: { actionType: "read" }, sum: { requests: kvRead } }, { dimensions: { actionType: "write" }, sum: { requests: kvWrite } }],
  d1: [{ sum: { rowsRead: rows, rowsWritten: 0 } }] }] } } });

// Billing cycle
let c = cycleOf(new Date("2026-12-06T12:00:00Z"), 2);
check(c.start.toISOString() === "2026-12-02T00:00:00.000Z" && c.end.toISOString() === "2027-01-02T00:00:00.000Z", `cycle from the 2nd: ${c.start.toISOString()}`);
c = cycleOf(new Date("2027-01-01T23:00:00Z"), 2);
check(c.start.toISOString() === "2026-12-02T00:00:00.000Z", `Jan 1 is still in the Dec 2 cycle: ${c.start.toISOString()}`);
c = cycleOf(new Date("2027-03-15T00:00:00Z"), 31);
check(c.start.toISOString() === "2027-02-28T00:00:00.000Z" && c.end.toISOString() === "2027-03-31T00:00:00.000Z", `a cycle on the 31st renews on Feb 28, then Mar 31: ${c.start.toISOString()} to ${c.end.toISOString()}`);
c = cycleOf(new Date("2027-03-30T00:00:00Z"), 31);
check(c.start.toISOString() === "2027-02-28T00:00:00.000Z", "Mar 30 is still in the cycle that renewed Feb 28");

// Usage parsing: Workers + Pages requests add up; CPU in ms
const u = usageFrom(answer({ requests: 145, cpuUs: 280801, pages: 354, kvRead: 159, kvWrite: 6, rows: 104 }));
check(u.requests === 499 && Math.round(u.cpuMs) === 281 && u.kvReads === 159 && u.kvWrites === 6 && u.d1RowsRead === 104, `parsed ${JSON.stringify(u)}`);
let threw = false; try { usageFrom({ errors: [{ message: "not authorized" }] }); } catch { threw = true; }
check(threw, "a GraphQL error is thrown, not read as zero use");

// Levels
const cyc = cycleOf(new Date("2026-12-17T00:00:00Z"), 2);   // half way through the cycle
const at = new Date("2026-12-17T00:00:00Z");
check(assess(u, at, cyc).level === "ok", "this week's real usage is ok");
check(assess({ requests: INCLUDED.requests * 0.72 }, at, cyc).level === "save", "72% of requests is save");
check(assess({ kvWrites: INCLUDED.kvWrites * 0.95 }, at, cyc).level === "stop", "95% of KV writes is stop");
const pace = assess({ cpuMs: INCLUDED.cpuMs * 0.6 }, at, cyc);
check(pace.level === "save" && /pace/.test(pace.reason), `60% of CPU at half time is on pace for 120%: ${pace.reason}`);
check(assess({ cpuMs: INCLUDED.cpuMs * 0.06 }, new Date("2026-12-03T00:00:00Z"), cyc).level === "ok", "no pace verdict on day one");

// Worker run: writes the verdict; guard reads it
const store = kv();
const fakeFetch = async (url, init) => { check(/graphql$/.test(url) && JSON.parse(init.body).variables.a === "acct", "query goes to GraphQL with the account id"); return { ok: true, json: async () => answer({ requests: 9_500_000 }) }; };
const v = await run({ BELL: store, CF_ACCOUNT_ID: "acct", CF_ANALYTICS_TOKEN: "t", CYCLE_DAY: "2" }, at, fakeFetch);
check(v.level === "stop" && JSON.parse(store.map.get(KEY)).level === "stop", "run writes a stop verdict at 95% of requests");
check(await spendLevel({ BELL: store }, at.getTime() + 60_000) === "stop" && !(await extrasAllowed({ BELL: store }, at.getTime() + 60_000)), "guard reads stop and blocks extras");
check(await spendLevel({ BELL: store }, at.getTime() + 7 * 3600_000) === "ok", "a verdict older than 6 hours counts as ok");
check(await spendLevel({ BELL: kv() }) === "ok", "no verdict counts as ok");
check(await spendLevel({ BELL: { get: async () => { throw new Error("kv down"); } } }) === "ok", "a KV error counts as ok");
threw = false; try { await run({ BELL: kv() }, at, fakeFetch); } catch (e) { threw = /secrets/.test(e.message); }
check(threw, "missing secrets stop the run with a clear message");
console.log(`spend-guard test: ${passed} passed`);
