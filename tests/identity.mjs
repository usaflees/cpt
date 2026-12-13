#!/usr/bin/env node
// Checks scripts/coin-identity-watch.mjs against tests/fixtures/identity: one coin of each kind of finding, and two
// that match. No network. Prints "identity test: N passed" or the first mismatch.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const fx = f => `tests/fixtures/identity/${f}`;
const out = JSON.parse(execFileSync("node", ["scripts/coin-identity-watch.mjs", "--from", fx("quotes.json"), "--map", fx("map.json"), "--registry", fx("registry.json"), "--json"], { cwd: root, encoding: "utf8" }));
const want = { DDD: "ticker", BBB: "price scale", EEE: "inactive", HHH: "inactive", CCC: "supply", FFF: "unmapped", GGG: "no quote" };
let passed = 0;
const check = (ok, msg) => { if (!ok) { console.error(`identity test FAILED: ${msg}`); process.exit(1); } passed++; };
check(out.coins === 8 && out.checked === 6, `expected 8 coins and 6 checked, got ${out.coins} and ${out.checked}`);
const got = Object.fromEntries(out.findings.map(f => [f.sym, f.kind]));
for (const [sym, kind] of Object.entries(want)) check(got[sym] === kind, `${sym} should be "${kind}", got "${got[sym]}"`);
check(!got.AAA, "AAA moved 15% in price and 2% in supply: not a finding");
check(out.findings.length === Object.keys(want).length, `expected ${Object.keys(want).length} findings, got ${out.findings.length}`);
const ids = execFileSync("node", ["scripts/coin-identity-watch.mjs", "--print-ids", "--map", fx("map.json"), "--registry", fx("registry.json")], { cwd: root, encoding: "utf8" }).trim();
check(ids === "1,2,3,4,5,99,8", `--print-ids gave ${ids}`);
console.log(`identity test: ${passed} passed`);
