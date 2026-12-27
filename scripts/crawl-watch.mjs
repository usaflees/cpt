#!/usr/bin/env node
// Crawler-log pass: what search and AI crawlers actually fetched from the live site, from Cloudflare's request
// analytics, and what to fix. It reports; it never changes a file. Google indexes pages it crawls, so this answers
// "is Googlebot reaching the coin pages yet?" without waiting for a Search Console export, and it turns the old
// addresses crawlers still ask for into redirect lines to paste into the generator.
//
//   node scripts/crawl-watch.mjs --print-query            GraphQL query and variables (one request per crawler)
//   node scripts/crawl-watch.mjs --from rows.json          report from saved rows
//   node scripts/crawl-watch.mjs --from rows.json --json   the same report as JSON (for a routine or a diff)
//
// Getting the rows: in a Claude session, run the printed query through the Cloudflare connector (POST /graphql,
// zone cryptopriceticker.com) once per crawler and save the result as { "<crawler>": [ { "count", "status", "host",
// "path" } ] } in /tmp, never in the repo (CLAUDE.md: no analytics in this public repo). Outside Claude, the same query works with an API token that has Zone Analytics: Read. No token is
// read or stored by this script, and the GitHub workflows never hold one (seo-lint 3c).
//
// Cloudflare matches crawlers by user agent, which anyone can fake, so treat small counts as approximate.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT, loadRegistry } from "./lib/registry.mjs";

const CRAWLERS = {
  Googlebot: "%Googlebot%", Bingbot: "%bingbot%", Applebot: "%Applebot%", "OAI-SearchBot": "%OAI-SearchBot%",
  GPTBot: "%GPTBot%", "ChatGPT-User": "%ChatGPT-User%", ClaudeBot: "%ClaudeBot%", "Claude-SearchBot": "%Claude-SearchBot%",
  PerplexityBot: "%PerplexityBot%",
};
const QUERY = `query($zone: String!, $since: Time!, $until: Time!, $ua: String!) {
  viewer { zones(filter: { zoneTag: $zone }) {
    httpRequestsAdaptiveGroups(limit: 1000, orderBy: [count_DESC],
      filter: { datetime_geq: $since, datetime_lt: $until, userAgent_like: $ua }) {
      count dimensions { clientRequestHTTPHost clientRequestPath edgeResponseStatus } } } } }`;

const args = process.argv.slice(2);
const usage = () => { console.error("Usage: see the header of scripts/crawl-watch.mjs"); process.exit(2); };
let from = null, json = false, printQuery = false;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--from" && args[i + 1]) from = args[++i];
  else if (args[i] === "--json") json = true;
  else if (args[i] === "--print-query") printQuery = true;
  else { console.error(`Unknown argument: ${args[i]}`); usage(); }
}
if (printQuery) {
  const until = new Date(), since = new Date(until - 6 * 86400000);   // the free plan keeps about a week
  console.log(QUERY);
  console.log(JSON.stringify({ variables: { zone: "<zone id of cryptopriceticker.com>", since: since.toISOString(), until: until.toISOString() }, ua: CRAWLERS }, null, 2));
  process.exit(0);
}
if (!from) usage();

// Rows: { crawler: [ { count, status, host, path } ] }; raw GraphQL responses are accepted too.
const raw = JSON.parse(readFileSync(from, "utf8"));
const rowsOf = v => {
  const groups = v?.data?.viewer?.zones?.[0]?.httpRequestsAdaptiveGroups;
  if (groups) return groups.map(g => ({ count: g.count, status: g.dimensions.edgeResponseStatus, host: g.dimensions.clientRequestHTTPHost, path: g.dimensions.clientRequestPath }));
  if (Array.isArray(v)) return v;
  throw new Error("each crawler needs an array of { count, status, host, path } or a GraphQL response");
};
const data = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, rowsOf(v)]));

// What the site serves today: sitemap pages, redirects and coins.
const SITE = "https://cryptopriceticker.com", APEX = "cryptopriceticker.com";
const sitemap = new Set([...readFileSync(join(ROOT, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].slice(SITE.length) || "/"));
const redirects = new Map(readFileSync(join(ROOT, "_redirects"), "utf8").split("\n").filter(l => /^\//.test(l)).map(l => l.trim().split(/\s+/)).map(([a, b]) => [a, b]));
const { coins } = loadRegistry();
const slug = s => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const coinBy = new Map();
for (const c of coins) {
  for (const k of [c.sym, c.formerly, c.name, c.name && c.name.replace(/\s*\(.*\)$/, "")].filter(Boolean)) coinBy.set(slug(k), `/coin/${c.sym.toLowerCase()}/`);
}
const kindOf = p => /^\/(robots\.txt|ads\.txt|sitemap[^/]*|llms\.txt|.*feed\.xml)$/.test(p) ? "crawl file"
  : /\.[a-z0-9]{2,5}$/i.test(p) ? "asset" : "page";
const servedPage = p => sitemap.has(p) || sitemap.has(p.endsWith("/") ? p : p + "/") || existsSync(join(ROOT, p.replace(/^\//, ""), "index.html"));

// A redirect target for an old address. Only the old script's coin pages qualify (/<lang>/currencies/<name>): a coin
// symbol in any other path is too often an ordinary word ("link", "near", "flow"), and these lines get pasted into
// the generator.
function suggest(path) {
  if (redirects.has(path)) return { already: redirects.get(path) };
  if (servedPage(path)) return null;
  const m = path.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?currencies\/([^/]+)\/?$/i);
  const target = m && coinBy.get(slug(m[1]));
  return target && target !== path ? { target } : null;
}

const report = {};
for (const [crawler, rows] of Object.entries(data)) {
  const r = { requests: 0, byStatus: {}, byKind: {}, pagesFetched: new Set(), otherHosts: {}, wasted: [], fixes: [] };
  for (const { count, status, host, path } of rows) {
    r.requests += count;
    const cls = `${String(status)[0]}xx`;
    r.byStatus[cls] = (r.byStatus[cls] || 0) + count;
    const kind = kindOf(path);
    r.byKind[kind] = (r.byKind[kind] || 0) + count;
    if (host !== APEX) { r.otherHosts[host] = (r.otherHosts[host] || 0) + count; continue; }
    if (status === 200 && kind === "page" && servedPage(path)) r.pagesFetched.add(path.endsWith("/") ? path : path + "/");
    if (status >= 400) {
      r.wasted.push({ count, status, path });
      if (kind === "page") { const s = suggest(path); if (s?.target) r.fixes.push(`${path} ${s.target} 301`); }
      // Crawlers guess other sitemap names when they lose track of the real one; point them at it.
      else if (/^\/sitemap(s|_index)?\.(xml|xml\.gz|txt)$/.test(path) && path !== "/sitemap.xml") r.fixes.push(`${path} /sitemap.xml 301`);
    }
  }
  const never = [...sitemap].filter(p => !r.pagesFetched.has(p));
  const fetched = [...sitemap].filter(p => r.pagesFetched.has(p)).length;
  report[crawler] = {
    requests: r.requests, byStatus: r.byStatus, byKind: r.byKind,
    sitemapPagesFetched: fetched, sitemapPages: sitemap.size,
    keyPagesNotFetched: never.filter(p => !p.startsWith("/coin/")).slice(0, 12).concat(never.some(p => p.startsWith("/coin/")) ? [`…and ${never.filter(p => p.startsWith("/coin/")).length} coin pages`] : []),
    otherHosts: r.otherHosts, notFound: r.wasted.sort((a, b) => b.count - a.count).slice(0, 15),
    redirectSuggestions: [...new Set(r.fixes)],
  };
}

if (json) { console.log(JSON.stringify(report, null, 2)); process.exit(0); }
const pct = (a, b) => b ? `${Math.round(100 * a / b)}%` : "—";
for (const [crawler, r] of Object.entries(report)) {
  if (!r.requests) { console.log(`- ${crawler}: no requests`); continue; }
  const st = Object.entries(r.byStatus).map(([k, v]) => `${k} ${v}`).join(", ");
  console.log(`- ${crawler}: ${r.requests} requests (${st}); pages ${r.byKind.page || 0}, assets ${r.byKind.asset || 0}, crawl files ${r.byKind["crawl file"] || 0}; ` +
    `fetched ${r.sitemapPagesFetched} of ${r.sitemapPages} sitemap pages (${pct(r.sitemapPagesFetched, r.sitemapPages)})`);
  const hosts = Object.entries(r.otherHosts);
  if (hosts.length) console.log(`    old hosts (redirected, each a wasted request): ${hosts.map(([h, n]) => `${h} ${n}`).join(", ")}`);
  for (const w of r.notFound) console.log(`    ${w.status} ×${w.count} ${w.path}`);
  for (const f of r.redirectSuggestions) console.log(`    suggested redirect: ${f}`);
}
const g = report.Googlebot;
if (g) console.log(`crawl-watch: Googlebot fetched ${g.sitemapPagesFetched} of ${g.sitemapPages} sitemap pages; ${Object.values(report).reduce((n, r) => n + r.redirectSuggestions.length, 0)} redirect suggestion(s)`);
