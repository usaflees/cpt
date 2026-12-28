#!/usr/bin/env node
// /mcp usage report: how often each method, tool and prompt was called, from the counts functions/mcp.js writes to
// Workers Analytics Engine (dataset cpt_mcp_usage, binding MCP_USAGE). It reports; it never changes a file.
//
//   node scripts/mcp-usage.mjs --print-query [--days N]   the SQL for the Analytics Engine SQL API (default 7 days)
//   node scripts/mcp-usage.mjs --from rows.json            report from the saved result (the API's "data" array)
//   node scripts/mcp-usage.mjs --from rows.json --json     the same report as JSON (for a routine or a diff)
//
// Getting the rows: POST the printed SQL as text to /accounts/<account id>/analytics_engine/sql through the Cloudflare
// connector, or with an API token that has Account Analytics: Read, and save the result in /tmp, never in the repo
// (CLAUDE.md: no analytics in this public repo). No token is read or stored by this script.
//
// Each data point is one answered request and holds only: method, tool or prompt name (or the resource kind),
// protocol version, and whether the answer was an error. Analytics Engine samples at high volume; the query weights
// each row by _sample_interval, so totals stay right. Data points are kept for three months.
// Requests refused before they reach a method (rate limit 429, header mismatch 400, too large 413, invalid JSON)
// and notifications are not counted, so error totals cover answered requests only.
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const known = new Set(["--print-query", "--days", "--from", "--json"]);
for (const a of args) if (a.startsWith("--") && !known.has(a)) { console.error(`mcp-usage: unknown flag ${a}`); process.exit(2); }
const val = f => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const days = val("--days") === undefined ? 7 : Number(val("--days"));
if (!Number.isInteger(days) || days < 1 || days > 90) { console.error("mcp-usage: --days takes a whole number from 1 to 90"); process.exit(2); }

if (args.includes("--print-query")) {
  console.log(`SELECT blob1 AS method, blob2 AS name, blob3 AS era, SUM(_sample_interval * double1) AS calls, SUM(_sample_interval * double2) AS errors FROM cpt_mcp_usage WHERE timestamp > NOW() - INTERVAL '${days}' DAY GROUP BY method, name, era ORDER BY calls DESC FORMAT JSON`);
  process.exit(0);
}
const from = val("--from");
if (!from) { console.error("mcp-usage: give --print-query or --from rows.json (see the header)"); process.exit(2); }
const parsed = JSON.parse(readFileSync(from, "utf8"));
const rows = (Array.isArray(parsed) ? parsed : parsed.data || []).map(r => ({ method: String(r.method || ""), name: String(r.name || ""), era: String(r.era || ""), calls: Math.round(Number(r.calls) || 0), errors: Math.round(Number(r.errors) || 0) }));
const sum = (list, k) => list.reduce((a, r) => a + r[k], 0);
const by = (key, list = rows) => { const m = new Map(); for (const r of list) { const k = key(r); const o = m.get(k) || { calls: 0, errors: 0 }; o.calls += r.calls; o.errors += r.errors; m.set(k, o); } return [...m].sort((a, b) => b[1].calls - a[1].calls); };
const report = {
  requests: sum(rows, "calls"), errors: sum(rows, "errors"),
  methods: Object.fromEntries(by(r => r.method)),
  tools: Object.fromEntries(by(r => r.name, rows.filter(r => r.method === "tools/call"))),
  prompts: Object.fromEntries(by(r => r.name, rows.filter(r => r.method === "prompts/get"))),
  eras: Object.fromEntries(by(r => r.era))
};
if (args.includes("--json")) { console.log(JSON.stringify(report, null, 2)); process.exit(0); }
console.log(`/mcp usage: ${report.requests} answered requests, ${report.errors} errors`);
for (const [title, obj] of [["Methods", report.methods], ["Tool calls", report.tools], ["Prompts", report.prompts], ["Protocol", report.eras]]) {
  console.log(`\n${title}`);
  for (const [k, v] of Object.entries(obj)) console.log(`  ${k || "(none)"}: ${v.calls}${v.errors ? ` (${v.errors} errors)` : ""}`);
}
