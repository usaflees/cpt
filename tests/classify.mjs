#!/usr/bin/env node
// Checks scripts/classify-change.mjs, the gate that lets the weekly data refresh publish on its own: copies the working
// tree to a temporary repository, changes the numbers and dates a refresh changes, rebuilds, and expects "data-only".
// A generated block on the home page that the gate doesn't know fails here, on the pull request that adds it, instead
// of stopping the next refresh (21 Dec 2026: the dated line under the home heading froze the data for two weeks).
// Then a hand edit on top must still be refused. No network. Prints "classify test: N passed" or the first mismatch.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), "classify-"));
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1 << 26 });
const read = f => readFileSync(join(tmp, f), "utf8");
const write = (f, text) => writeFileSync(join(tmp, f), text);
const classify = () => { const r = spawnSync("node", ["scripts/classify-change.mjs", "HEAD"], { cwd: tmp, encoding: "utf8" }); return { code: r.status, out: (r.stdout + r.stderr).trim() }; };
let passed = 0;
const check = (ok, msg) => { if (!ok) { console.error(`classify test FAILED: ${msg}\n(1 problem)`); rmSync(tmp, { recursive: true, force: true }); process.exit(1); } passed++; };

// The working tree as it is now, uncommitted edits included, as the only commit of a new repository.
for (const f of git(root, "ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").filter(Boolean)) {
  if (!existsSync(join(root, f))) continue;
  mkdirSync(dirname(join(tmp, f)), { recursive: true });
  copyFileSync(join(root, f), join(tmp, f));
}
const build = () => execFileSync("node", ["scripts/build-coin-pages.mjs"], { cwd: tmp, stdio: ["ignore", "ignore", "inherit"] });
build();
git(tmp, "init", "-q");
git(tmp, "add", "-A", "-f");
git(tmp, "-c", "user.name=test", "-c", "user.email=test@localhost", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "base");
check(classify().out === "no-changes", `an untouched tree should be "no-changes", got "${classify().out}"`);

// A refresh a week later: every date moves on, last week's risers become fallers, and every other coin's price jumps,
// so the market-cap order (and every list sorted by it) changes too.
const later = d => new Date(Date.parse(d) + 7 * 864e5).toISOString().slice(0, 10);
const stats = JSON.parse(read("content/coin-stats.json"));
stats.updated = later(stats.updated);
for (const s of Object.values(stats.coins)) { s.asOf = later(s.asOf); if (typeof s.change7d === "number") s.change7d = +(-s.change7d + 0.5).toFixed(2); }
write("content/coin-stats.json", JSON.stringify(stats));
const chain = JSON.parse(read("content/onchain.json"));
chain.updated = later(chain.updated);
for (const s of Object.values(chain.coins)) { s.asOf = later(s.asOf); if (s.tvl) s.tvl = Math.round(s.tvl * 1.1); }
write("content/onchain.json", JSON.stringify(chain));
const bell = JSON.parse(read("content/bell.json"));
bell.editions[0].cutoff = new Date(Date.parse(bell.editions[0].cutoff) + 6e4).toISOString();
write("content/bell.json", JSON.stringify(bell));
let n = 0;
write("assets/coins.js", read("assets/coins.js")
  .replace(/(CPT_COINS_UPDATED = ")([\d-]+)"/, (_, a, d) => `${a}${later(d)}"`)
  .replace(/(supply: [^,]+, price: )([^,]+),/g, (_, a, p) => `${a}${n++ % 2 ? p : +(p * 1.7).toPrecision(6)},`));
const block = name => read("index.html").match(new RegExp(`<!-- ${name}:start[\\s\\S]*?<!-- ${name}:end -->`))?.[0];
const before = { fact: block("week-fact"), coins: block("coin-index"), bell: block("bell-brief") };
build();
check(before.fact && block("week-fact") !== before.fact, "the simulated refresh should change the dated line under the home heading");
check(before.coins && block("coin-index") !== before.coins, "the simulated refresh should reorder the home page's coin list");
check(before.bell && block("bell-brief") !== before.bell, "the simulated refresh should change the home page's Bell Brief");
const refresh = classify();
check(refresh.code === 0 && refresh.out === "data-only", `a refresh should be "data-only", got "${refresh.out}". A new generated block or file needs an entry in scripts/classify-change.mjs.`);

// The same refresh with one word of the page's own text changed must go to a person.
const page = read("index.html");
write("index.html", page.replace(/(<h1 id="hero-h"[^>]*>)/, "$1Edited: "));
check(read("index.html") !== page, "home heading not found for the hand edit");
const edited = classify();
check(edited.code === 2 && /^needs-review: index\.html changed outside/.test(edited.out), `a hand edit on the home page should be refused, got "${edited.out}"`);

// The build keeps each block's start-marker line as it finds it, so text added there must be refused too.
for (const [f, name] of [["index.html", "week-fact"], ["index.html", "coin-index"], ["index.html", "bell-brief"], ["race/index.html", "weekly-moves"]]) {
  const was = read(f);
  write(f, was.replace(new RegExp(`(<!-- ${name}:start[^\\n]*-->)`), "$1<b>added</b>"));
  check(read(f) !== was, `${name} marker not found in ${f}`);
  check(classify().code === 2, `text added after the ${name} marker in ${f} should be refused`);
  write(f, was);
}
write("index.html", page);
write("assets/app.js", read("assets/app.js") + "\n// edited\n");
const code = classify();
check(code.code === 2 && /assets\/app\.js is not a data file/.test(code.out), `a script edit should be refused, got "${code.out}"`);

rmSync(tmp, { recursive: true, force: true });
console.log(`classify test: ${passed} passed`);
