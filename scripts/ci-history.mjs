#!/usr/bin/env node
// Every failed check of the last days, with its reason, including those GitHub's list of failed runs leaves out: a run
// that a re-run turned green, one that a newer push cancelled after a check had failed, and a job stopped at its time
// limit (GitHub calls that cancelled). Read it before re-running a red check: one listed here twice has a cause to fix.
//
//   node scripts/ci-history.mjs             the last 30 days
//   node scripts/ci-history.mjs --days 60   further back (GitHub keeps logs for 90 days)
//
// Why it exists: the home-table filter check failed eight times from 27 Nov to 21 Dec 2026 and four of those were re-run
// until green. The cause was a real fault visitors saw (a coin's 24 h change flipping between exchanges), fixed on 28 Dec.
// Reads GitHub through `gh api`; changes nothing.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO = "usaflees/cpt";
const gh = path => execFileSync("gh", ["api", `repos/${REPO}/${path}`], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });

// A job's log → [{ check, why }]: one entry per "FAIL" line of tests/run.sh, else the job's last error lines.
export function reasons(log) {
  const lines = log.split("\n").map(l => l.replace(/^\uFEFF?\S+Z /, "").trimEnd()), out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith("FAIL  ")) continue;
    const detail = [];
    for (let j = i + 1; j < lines.length && /^ {6}/.test(lines[j]); j++) detail.push(lines[j].trim());
    // "ISSUES (2) …" may hold the first problem itself or stand alone with the problems on the next lines.
    const at = detail.findIndex(d => /ISSUES \([1-9]/.test(d));
    const why = at >= 0 ? [detail[at].replace(/^.*?ISSUES \(\d+\):?\s*/, ""), ...detail.slice(at + 1)].find(Boolean)
      : detail.find(d => /PROBLEM|serious|critical|moderate|failed |HTTP [45]|console:|Timeout|Error|^site:|^self-test:/.test(d)) || detail.at(-1);
    out.push({ check: lines[i].slice(6), why: why || "" });
  }
  if (out.length) return out;
  const err = lines.filter(l => /^(ERROR|RESULT:|FAIL)|^no hashed asset|^diff --git/.test(l));
  return [{ check: "", why: err[0] || lines.filter(l => l.startsWith("##[error]")).at(-1) || "no reason in the log" }];
}

// A cancelled job: true when a check had already failed in it, or when it ran into the job's time limit.
function stopped(j) {
  try {
    const log = gh(`actions/jobs/${j.id}/logs`);
    if (/^\S+Z FAIL  /m.test(log)) j.found = reasons(log);
    else if (JSON.parse(gh(`check-runs/${j.id}/annotations`)).some(a => /maximum execution time/.test(a.message))) {
      const last = [...log.matchAll(/^\S+Z ok {4}(.*?)(?: — .*)?$/gm)].at(-1);
      j.found = [{ check: `${j.name}: hit the job's time limit`, why: last ? `the check after "${last[1]}" never ended` : "" }];
    }
  } catch { /* cancelled before it wrote a log */ }
  return !!j.found;
}

function main() {
  const args = process.argv.slice(2);
  let days = 30;
  if (args.length) {
    days = args[0] === "--days" && args.length === 2 ? +args[1] : NaN;
    if (!(days > 0)) { console.error("usage: node scripts/ci-history.mjs [--days N]"); process.exit(2); }
  }
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  // Newest first, read until the date is reached: asking GitHub for a date range stops at 1,000 runs without saying so.
  const runs = [];
  for (let page = 1; ; page++) {
    const got = JSON.parse(gh(`actions/runs?per_page=100&page=${page}`)).workflow_runs;
    runs.push(...got.filter(r => r.created_at >= since));
    if (got.length < 100 || got.at(-1).created_at < since) break;
  }
  const tally = new Map(); let failed = 0, hidden = 0;
  for (const r of runs.reverse()) {
    if (r.conclusion !== "failure" && r.conclusion !== "cancelled" && r.run_attempt < 2) continue;
    const jobs = JSON.parse(gh(`actions/runs/${r.id}/jobs?filter=all&per_page=100`)).jobs.filter(j => /failure|timed_out/.test(j.conclusion) || (j.conclusion === "cancelled" && stopped(j)));
    // GitHub can fail a run before any job starts (twice on 9 Nov 2026; one was re-run and passed).
    const first = jobs.length || r.conclusion === "cancelled" ? "" : r.run_attempt > 1 ? JSON.parse(gh(`actions/runs/${r.id}/attempts/1`)).conclusion : r.conclusion;
    if (first === "failure") jobs.push({ name: "no job started" });
    for (const j of jobs) {
      failed++;
      const later = { success: "green after a re-run", cancelled: "run cancelled by a newer push" }[r.conclusion]; if (later) hidden++;
      const step = (j.steps || []).find(s => s.conclusion === "failure")?.name || "";
      let why = [{ check: "", why: "" }];
      if (j.found) why = j.found; else if (j.id) try { why = reasons(gh(`actions/jobs/${j.id}/logs`)); } catch { why = [{ check: "", why: "log no longer available" }]; }
      for (const w of why) {
        const check = w.check || [r.name, step].filter(Boolean).join(": ");
        tally.set(check, (tally.get(check) || 0) + 1);
        console.log(`${r.created_at.slice(0, 16)}  ${r.head_branch}  ${r.head_sha.slice(0, 7)}  ${j.name}${later ? `  [${later}]` : ""}\n    ${check}: ${w.why.slice(0, 220)}`);
      }
    }
  }
  console.log(`\nci-history: ${runs.length} runs since ${since}, ${failed} failed jobs, ${hidden} of them not in GitHub's list of failed runs`);
  for (const [check, n] of [...tally].sort((a, b) => b[1] - a[1])) if (n > 1) console.log(`  ${n}×  ${check}`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
