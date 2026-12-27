#!/usr/bin/env node
// Decides whether the working tree's changes (vs a git base) are a pure data refresh that the weekly
// task may merge on its own, or something a human must review.
//
//   node scripts/classify-change.mjs main     → prints "data-only" (exit 0) or "needs-review: …" (exit 2)
import { execSync } from "node:child_process";
import vm from "node:vm";
import { ROOT, loadRegistry } from "./lib/registry.mjs";
import { minifyJs } from "./lib/minify-js.mjs";
import { cleanBell, newestCutoff } from "./lib/bell-check.mjs";

const base = process.argv[2] || "main";
const fork = execSync(`git merge-base ${base} HEAD`, { cwd: ROOT, encoding: "utf8" }).trim();
const changed = execSync(`git diff --name-only ${fork}`, { cwd: ROOT, encoding: "utf8" }).trim().split("\n").filter(Boolean);
const untracked = execSync("git ls-files --others --exclude-standard", { cwd: ROOT, encoding: "utf8" }).trim().split("\n").filter(Boolean);
const reasons = [];

const DATA_FILES = [/^assets\/coins\.js$/, /^content\/coin-stats\.json$/, /^content\/daily-closes\.json$/, /^content\/onchain\.json$/, /^content\/bell\.json$/, /^content\/similar-coins\.json$/, /^coin\/[a-z0-9]+\/index\.html$/, /^sector\/[a-z0-9-]+\/index\.html$/, /^compare\/([a-z0-9-]+\/)?index\.html$/, /^convert\/index\.html$/, /^heatmap\/index\.html$/, /^market\/(index\.html|feed\.xml)$/, /^content\/market-reports\.json$/, /^sitemap(-coins|-sectors|-pages)?\.xml$/, /^updates\.xml$/, /^index\.html$/];
// A refresh changes assets/coins.js, and build-coin-pages.mjs then re-stamps its content hash
// (/assets/coins.js?v=…) in every page and in sw.js. A file whose only difference is those hashes
// is part of the data refresh, not a code change.
const unhash = t => t.replace(/\?v=[0-9a-f]+/g, "");
const onlyAssetHashes = f => {
  try {
    const before = execSync(`git show ${fork}:${f}`, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
    const after = execSync(`cat ${JSON.stringify(f)}`, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
    return unhash(before) === unhash(after);
  } catch (_) { return false; }
};
// Hand-written pages with a generated data block (between markers) and their entry in content/page-dates.json:
// data when nothing outside the block changed, and when only those pages' dates moved.
const GENERATED_BLOCKS = { "race/index.html": "weekly-moves" };
const show = f => execSync(`git show ${fork}:${f}`, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
const read = f => execSync(`cat ${JSON.stringify(f)}`, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
// Leaves out a generated block but keeps its marker lines: the build keeps the start line as it finds it, so anything
// added there would survive the publish job's rebuild and has to be refused here.
const stripBlock = (t, name) => t.replace(new RegExp(`(<!-- ${name}:start[^\\n]*\\n)[\\s\\S]*?(<!-- ${name}:end -->)`), "$1$2");
const onlyGeneratedBlock = f => {
  const name = GENERATED_BLOCKS[f];
  if (!name) return false;
  try { return stripBlock(unhash(show(f)), name) === stripBlock(unhash(read(f)), name); } catch (_) { return false; }
};
const onlyGeneratedPageDates = f => {
  if (f !== "content/page-dates.json") return false;
  try {
    const before = JSON.parse(show(f)), after = JSON.parse(read(f));
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    const pages = Object.keys(GENERATED_BLOCKS).map(x => "/" + x.replace(/index\.html$/, ""));
    return [...keys].every(k => JSON.stringify(before[k]) === JSON.stringify(after[k]) || pages.includes(k));
  } catch (_) { return false; }
};
// assets/coins.min.js is what visitors load, so it counts as data only when it is exactly the build's minified copy
// of the new assets/coins.js (which the checks below hold to changed numbers). Any other content is refused.
const isMinifiedRegistry = f => {
  if (f !== "assets/coins.min.js") return false;
  try { return read(f) === minifyJs(read("assets/coins.js")); } catch (_) { return false; }
};
for (const f of [...changed, ...untracked]) if (!DATA_FILES.some(r => r.test(f)) && !onlyAssetHashes(f) && !onlyGeneratedBlock(f) && !onlyGeneratedPageDates(f) && !isMinifiedRegistry(f)) reasons.push(`${f} is not a data file`);

// Bell Brief snapshot (scripts/fetch-bell.mjs): data only when it has exactly the checked shape and is not older.
if (changed.includes("content/bell.json")) {
  try {
    const after = JSON.parse(read("content/bell.json"));
    if (JSON.stringify(cleanBell(after)) !== JSON.stringify(after)) reasons.push("content/bell.json has fields the Bell Brief check does not know");
    let before = null;
    try { before = JSON.parse(show("content/bell.json")); } catch (_) {}
    if (newestCutoff(before) && newestCutoff(after) < newestCutoff(before)) reasons.push("content/bell.json is older than before");
  } catch (e) { reasons.push(`content/bell.json: ${e.message}`); }
}

// Stored daily closes (scripts/fetch-coin-stats.mjs, read by the Claim Check through /mcp): data only in exactly this
// shape, so text from an exchange can't ride along into an answer.
if (changed.includes("content/daily-closes.json") || untracked.includes("content/daily-closes.json")) {
  try {
    const f = JSON.parse(read("content/daily-closes.json"));
    const syms = new Set(loadRegistry().coins.map(c => c.sym));
    const isDate = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
    const bad = Object.keys(f).some(k => !["updated", "coins"].includes(k)) || !isDate(f.updated) || !f.coins || typeof f.coins !== "object" ||
      Object.entries(f.coins).some(([sym, r]) => !syms.has(sym) || !r || Object.keys(r).join() !== "source,first,closes" || !["Binance", "Kraken", "Coinbase"].includes(r.source) || !isDate(r.first) ||
        !Array.isArray(r.closes) || !r.closes.length || r.closes.length > 1000 || r.closes.some(v => v !== null && !(typeof v === "number" && isFinite(v) && v > 0)));
    if (bad) reasons.push("content/daily-closes.json is not in the checked shape");
  } catch (e) { reasons.push(`content/daily-closes.json: ${e.message}`); }
}

// Registry: only supply/price numbers may change — not the coin list, names, sectors, feeds or tickers.
// First as plain text, without running the new file: it ships to every visitor and the build evaluates it, so
// anything beyond changed numbers and the update date (an added line, a string where a number was) is refused
// here. data-refresh.yml's publish job relies on this to re-check a patch made by a job it does not trust.
const NUM = "-?\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?";
const numbersOut = t => t.replace(new RegExp(`supply: ${NUM}, price: ${NUM},`, "g"), "supply: N, price: N,").replace(/^var CPT_COINS_UPDATED = "\d{4}-\d{2}-\d{2}";$/m, "var CPT_COINS_UPDATED = D;");
if (changed.includes("assets/coins.js") && numbersOut(execSync(`git show ${fork}:assets/coins.js`, { cwd: ROOT, encoding: "utf8" })) !== numbersOut(execSync("cat assets/coins.js", { cwd: ROOT, encoding: "utf8" }))) {
  reasons.push("assets/coins.js changed beyond supply and price numbers and the update date");
} else if (changed.includes("assets/coins.js")) {
  const sandbox = {};
  vm.runInNewContext(execSync(`git show ${fork}:assets/coins.js`, { cwd: ROOT, encoding: "utf8" }), sandbox);
  const shape = list => JSON.stringify(list.map(({ supply, price, ...rest }) => rest));
  if (shape(sandbox.CPT_COINS) !== shape(loadRegistry().coins)) reasons.push("coin list, names, sectors, feeds or tickers changed in assets/coins.js");
}

// index.html: only these generated blocks (each rebuilt from refreshed data), the home table snapshot rows and their
// dated caption may differ (data-refresh.yml's publish job then rebuilds and requires the same page).
const HOME_BLOCKS = ["coin-index", "bell-brief", "week-fact"];
if (changed.includes("index.html")) {
  const strip = s => HOME_BLOCKS.reduce(stripBlock, s)
    .replace(/<tbody id="tableBody">[\s\S]*?<\/tbody>/, "").replace(/ Prices shown before live data loads are from [^.<]*\./, "");
  const before = execSync(`git show ${fork}:index.html`, { cwd: ROOT, encoding: "utf8" });
  const after = execSync("cat index.html", { cwd: ROOT, encoding: "utf8" });
  if (unhash(strip(before)) !== unhash(strip(after))) reasons.push("index.html changed outside the generated coin list");
}

if (reasons.length) { console.log("needs-review: " + reasons.join("; ")); process.exit(2); }
console.log(changed.length ? "data-only" : "no-changes");
