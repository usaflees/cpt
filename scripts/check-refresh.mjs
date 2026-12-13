#!/usr/bin/env node
// Guard for the unattended data refresh (.github/workflows/data-refresh.yml): fails when the new
// content/coin-stats.json looks degraded compared with a git base, e.g. because an exchange API
// refused the runner and many coins silently fell back to another exchange or lost their stats.
//
//   node scripts/check-refresh.mjs <git-base>      e.g. origin/main
//
// Exit 0: looks like a normal weekly refresh. Exit 1: don't publish; a human should look.
import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { ROOT, loadRegistry } from "./lib/registry.mjs";

const base = process.argv[2];
if (!base || process.argv.length > 3) { console.error("Usage: node scripts/check-refresh.mjs <git-base>"); process.exit(1); }

const before = JSON.parse(execSync(`git show ${base}:content/coin-stats.json`, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 })).coins;
const after = JSON.parse(readFileSync(ROOT + "content/coin-stats.json", "utf8")).coins;
const problems = [];

const lost = Object.keys(before).filter(s => !after[s]);
if (lost.length > 2) problems.push(`${lost.length} coins lost their stats: ${lost.join(", ")}`);

const moved = Object.keys(before).filter(s => after[s] && after[s].source !== before[s].source);
if (moved.length > 10) problems.push(`${moved.length} coins changed source exchange (an API may be blocked): ${moved.slice(0, 15).join(", ")}`);

const shorter = Object.keys(before).filter(s => after[s] && after[s].historyDays < before[s].historyDays - 30);
if (shorter.length > 10) problems.push(`${shorter.length} coins have over 30 fewer days of history`);

const stale = Object.keys(after).filter(s => after[s].asOf && before[s]?.asOf && after[s].asOf < before[s].asOf);
if (stale.length) problems.push(`${stale.length} coins have older data than before: ${stale.slice(0, 15).join(", ")}`);

// The stats file is written from outside API responses and its values are printed into every coin page:
// allow only numbers, dates and plain exchange names, so nothing in it can ever be markup or script.
// The same holds for content/onchain.json (scripts/fetch-onchain.mjs, DefiLlama figures).
const odd = [];
function walk(v, path) {
  if (typeof v === "string") { if (!/^[A-Za-z0-9 .:+-]{1,32}$/.test(v)) odd.push(path); }
  else if (typeof v === "number") { if (!Number.isFinite(v)) odd.push(path); }
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if (!/^[A-Za-z0-9]+$/.test(k)) odd.push(`${path}.<key>`); else walk(x, `${path}.${k}`); }
  else if (v !== null && typeof v !== "boolean") odd.push(path);
}
walk(JSON.parse(readFileSync(ROOT + "content/coin-stats.json", "utf8")), "stats");
if (existsSync(ROOT + "content/onchain.json")) {
  const chainAfter = JSON.parse(readFileSync(ROOT + "content/onchain.json", "utf8"));
  walk(chainAfter, "onchain");
  let chainBefore = {};
  try { chainBefore = JSON.parse(execSync(`git show ${base}:content/onchain.json`, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })).coins || {}; } catch { /* first run: no file in the base yet */ }
  const chainLost = Object.keys(chainBefore).filter(s => !chainAfter.coins?.[s]);
  if (chainLost.length > 5) problems.push(`${chainLost.length} coins lost their on-chain figures: ${chainLost.slice(0, 15).join(", ")}`);
}
// content/similar-coins.json (scripts/similar-coins.mjs, from Workers AI in the refresh's similar job): only coin
// symbols from the registry, a model id and a hex hash, so nothing in it can become markup.
if (existsSync(ROOT + "content/similar-coins.json")) {
  const syms = new Set(loadRegistry().coins.map(c => c.sym));
  const sim = JSON.parse(readFileSync(ROOT + "content/similar-coins.json", "utf8"));
  const ok = sim && typeof sim === "object" && Object.keys(sim).sort().join() === "coins,inputs,model"
    && /^@cf\/[a-z0-9-]+\/[a-z0-9.-]+$/.test(sim.model) && /^[0-9a-f]{64}$/.test(sim.inputs)
    && sim.coins && typeof sim.coins === "object" && !Array.isArray(sim.coins)
    && Object.entries(sim.coins).every(([k, v]) => syms.has(k) && Array.isArray(v) && v.length <= 10 && v.every(s => syms.has(s) && s !== k));
  if (!ok) problems.push("content/similar-coins.json holds something other than registry symbols, a model id and a hash");
}
if (odd.length) problems.push(`${odd.length} values are not a number, a date or a plain name: ${odd.slice(0, 5).join(", ")}`);

if (problems.length) { console.log("check-refresh: FAILED\n- " + problems.join("\n- ")); process.exit(1); }
console.log(`check-refresh: ok (${Object.keys(after).length} coins; ${moved.length} changed source, ${lost.length} lost)`);
