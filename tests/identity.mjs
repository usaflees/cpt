#!/usr/bin/env node
// Checks scripts/coin-identity-watch.mjs against tests/fixtures/identity: one coin of each kind of finding, and two
// that match, then the same coins with supply overrides. No network. Prints "identity test: N passed" or the first mismatch.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const fx = f => `tests/fixtures/identity/${f}`;
const tmp = mkdtempSync(join(tmpdir(), "identity-"));
const noOverrides = join(tmp, "none.json");
const watch = overrides => JSON.parse(execFileSync("node", ["scripts/coin-identity-watch.mjs", "--from", fx("quotes.json"), "--map", fx("map.json"),
  "--registry", fx("registry.json"), "--overrides", overrides, "--json"], { cwd: root, encoding: "utf8" }));
const out = watch(noOverrides);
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

// Overrides: a fresh one that matches the registry explains CCC's supply gap; an old one is due; one the registry
// doesn't match (AAA) is listed.
const fresh = join(tmp, "fresh.json");
writeFileSync(fresh, JSON.stringify({ coins: { CCC: { supply: 20, checked: new Date().toISOString().slice(0, 10), sources: [] } } }));
const ex = watch(fresh);
check(!ex.findings.some(f => f.sym === "CCC") && ex.explained.join() === "CCC", `a fresh override should explain CCC, got ${JSON.stringify(ex.findings.filter(f => f.sym === "CCC"))}`);
const old = watch(fx("overrides.json"));
const kinds = sym => old.findings.filter(f => f.sym === sym).map(f => f.kind).sort().join();
check(kinds("CCC") === "override due,supply", `an old override should be due and leave CCC's gap listed, got ${kinds("CCC")}`);
check(kinds("AAA") === "override", `AAA's registry supply doesn't match its override, got ${kinds("AAA")}`);
rmSync(tmp, { recursive: true, force: true });
console.log(`identity test: ${passed} passed`);
