#!/usr/bin/env node
// Deterministic site checks — the gate every change (human or agent) must pass.
//
//   node scripts/seo-lint.mjs                 check the built site
//   node scripts/seo-lint.mjs --base main     also enforce the agent rules against a git base
//                                             (allowed files, experiment log, per-page cooldown)
//
// Exits 1 on any error; warnings are printed but don't fail.
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { ROOT, loadRegistry, logoTone } from "./lib/registry.mjs";
import { minifyCss } from "./lib/minify-css.mjs";
import { minifyJs } from "./lib/minify-js.mjs";

const SITE = "https://cryptopriceticker.com";
const COOLDOWN_DAYS = 28;
const errors = [], warnings = [];
const err = m => errors.push(m), warn = m => warnings.push(m);
const read = p => readFileSync(join(ROOT, p), "utf8");
const json = p => JSON.parse(read(p));
const decode = s => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'");

// ---------- 1. Pages: titles, descriptions, H1, canonical, JSON-LD ----------
const { coins } = loadRegistry();
const sectorSlugs = JSON.parse(read("content/sectors.json")).map(x => x.slug);
const pages = ["index.html", "convert/index.html", "heatmap/index.html", "market/index.html", "about/index.html", "widgets/index.html", "brand/index.html", "accessibility/index.html", "trust/index.html", "race/index.html", ...sectorSlugs.map(x => `sector/${x}/index.html`),
  "compare/index.html", ...(JSON.parse(read("content/compare-pairs.json")).pairs || []).map(([a, b]) => `compare/${a.toLowerCase()}-vs-${b.toLowerCase()}/index.html`),
  ...coins.map(c => `coin/${c.sym.toLowerCase()}/index.html`)];
const seen = { title: new Map(), description: new Map() };
const CSP = (read("_headers").match(/Content-Security-Policy: ([^\n]*)/) || [])[1] || "";
for (const p of pages) {
  if (!existsSync(join(ROOT, p))) { err(`${p}: missing (run node scripts/build-coin-pages.mjs)`); continue; }
  const h = read(p);
  const title = decode((h.match(/<title>([^<]*)<\/title>/) || [])[1] || "");
  const desc = decode((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "");
  const canon = (h.match(/<link rel="canonical" href="([^"]*)"/) || [])[1];
  const expected = `${SITE}/${p.replace(/index\.html$/, "")}`;
  if (!title) err(`${p}: no <title>`);
  else if (title.length > 70) err(`${p}: title is ${title.length} chars (max 70): ${title}`);
  else if (title.length > 60) warn(`${p}: title is ${title.length} chars (may be truncated): ${title}`);
  if (/\$\s?\d/.test(title)) err(`${p}: title contains a price — prices go stale in search results`);
  if (!desc) err(`${p}: no meta description`);
  else if (desc.length > 160 || desc.length < 70) err(`${p}: description is ${desc.length} chars (want 70–160, DECISIONS 2026-10-30)`);
  for (const [k, v] of [["title", title], ["description", desc]]) {
    if (seen[k].has(v)) err(`${p}: duplicate ${k} (also on ${seen[k].get(v)})`); else seen[k].set(v, p);
  }
  if (canon !== expected) err(`${p}: canonical ${canon} ≠ ${expected}`);
  const h1s = (h.match(/<h1[\s>]/g) || []).length;
  if (h1s !== 1) err(`${p}: ${h1s} <h1> elements (want 1)`);
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch (e) { err(`${p}: invalid JSON-LD (${e.message})`); }
  }
  if (!/<html lang="en"/.test(h)) err(`${p}: missing <html lang>`);
  // Inline scripts run only if the CSP in _headers allows their exact hash (the theme script does).
  for (const m of h.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)) {
    const hash = "'sha256-" + createHash("sha256").update(m[1]).digest("base64") + "'";
    if (!CSP.includes(hash)) err(`${p}: inline <script> not allowed by the CSP in _headers (run node scripts/build-coin-pages.mjs)`);
  }
  if (/\son[a-z]+="/i.test(h)) err(`${p}: inline event handler attribute (blocked by the CSP)`);
}

// ---------- 1b. Credit links we hand out carry rel=nofollow (Google lists links in distributed widgets as link spam) ----------
for (const [tag] of read("widgets/index.html").matchAll(/&lt;a href="https:\/\/cryptopriceticker\.com.*?&gt;/g))
  if (!/rel="[^"]*\bnofollow\b/.test(tag)) err("widgets/index.html: a copy-paste credit link has no rel=nofollow");
for (const [file, name] of [["app", "buildWidgetMarkup"], ["widget", "update"]]) {
  const js = read(`assets/${file}.js`), at = js.indexOf(`function ${name}(`), links = js.slice(at, js.indexOf("\n  }\n", at)).match(/<a \$\{hrefAttr[^>]*>/g) || [];
  if (!links.length || links.some(a => !/rel="[^"]*\bnofollow\b/.test(a))) err(`assets/${file}.js ${name}: every link in a widget needs rel="noopener nofollow"`);
}

// ---------- 2. Internal links resolve ----------
const redirects = existsSync(join(ROOT, "_redirects"))
  ? new Set(read("_redirects").split("\n").filter(l => l.trim() && !l.startsWith("#")).map(l => l.split(/\s+/)[0])) : new Set();
const resolves = href => {
  const path = href.split(/[?#]/)[0];
  if (redirects.has(path)) return true;
  const f = join(ROOT, path);
  if (path.endsWith("/")) return existsSync(join(f, "index.html"));
  return existsSync(f) && statSync(f).isFile();
};
for (const p of [...pages, "404.html", "embed/index.html"]) {
  if (!existsSync(join(ROOT, p))) continue;
  for (const m of read(p).matchAll(/\s(?:href|src)="(\/[^"]*)"/g)) if (!resolves(m[1])) err(`${p}: broken internal link ${m[1]}`);
}

// ---------- 3. Sitemap & robots ----------
const sitemap = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const pageUrls = new Set(pages.map(p => `${SITE}/${p.replace(/index\.html$/, "")}`));
for (const u of pageUrls) if (!sitemap.includes(u)) err(`sitemap.xml: missing ${u}`);
for (const u of sitemap) if (!pageUrls.has(u)) err(`sitemap.xml: lists ${u}, which isn't a known page`);
// sitemap-coins/-sectors/-pages.xml split the same URLs by section (Search Console filters by sitemap).
const sections = ["coins", "sectors", "pages"].flatMap(x => [...read(`sitemap-${x}.xml`).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]));
if (sections.length !== sitemap.length || sections.some(u => !sitemap.includes(u))) err("sitemap-*.xml: the section sitemaps don't list exactly the URLs in sitemap.xml");
if (!/Sitemap: https:\/\/cryptopriceticker\.com\/sitemap\.xml/.test(read("robots.txt"))) err("robots.txt: no Sitemap line");
if (/^Disallow:\s*\/\s*$/m.test(read("robots.txt"))) err("robots.txt: blocks the whole site");
// updates.xml: the Atom change feed search engines read as a sitemap (built by build-coin-pages.mjs). Every entry
// must be a sitemap page with the sitemap's date, the feed must name the WebSub hub and itself, and robots.txt lists it.
{
  const feed = existsSync(join(ROOT, "updates.xml")) ? read("updates.xml") : "";
  if (!feed) err("updates.xml: missing (run node scripts/build-coin-pages.mjs)");
  else {
    if (!feed.includes('<link rel="self" type="application/atom+xml" href="https://cryptopriceticker.com/updates.xml" />') || !/<link rel="hub" href="https:\/\/[^"]+" \/>/.test(feed)) err("updates.xml: must name itself (rel=self) and the WebSub hub");
    const dates = new Map([...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)].map(m => [m[1], m[2]]));
    const entries = [...feed.matchAll(/<entry>[\s\S]*?<link rel="alternate" type="text\/html" href="([^"]+)" \/>\s*<updated>(\d{4}-\d\d-\d\d)T[^<]*<\/updated>[\s\S]*?<\/entry>/g)];
    if (entries.length !== (feed.match(/<entry>/g) || []).length) err("updates.xml: an entry lacks its link or updated date");
    if (!entries.length) err("updates.xml: no entries");
    for (const [, u, d] of entries) if (!dates.has(u)) err(`updates.xml: ${u} isn't in sitemap.xml`); else if (dates.get(u) !== d) err(`updates.xml: ${u} dated ${d}, sitemap.xml says ${dates.get(u)} (rebuild)`);
  }
  if (!/^Sitemap: https:\/\/cryptopriceticker\.com\/updates\.xml$/m.test(read("robots.txt"))) err("robots.txt: no Sitemap line for updates.xml");
}
// Only RFC 9309 directives plus Sitemap: Lighthouse and other validators flag anything else (e.g. Content-Signal).
for (const line of read("robots.txt").split("\n")) {
  const t = line.trim();
  if (t && !t.startsWith("#") && !/^(user-agent|allow|disallow|sitemap):/i.test(t)) err(`robots.txt: unknown directive "${t}"`);
}

// ---------- 3b. Private repository files stay off the public site ----------
// functions/_middleware.js returns 404 for the repo's working files; _routes.json limits it to those paths.
{
  const mw = read("functions/_middleware.js");
  const list = name => [...((mw.match(new RegExp(`const ${name} = \\[([^\\]]*)\\]`)) || [])[1] || "").matchAll(/"([^"]+)"/g)].map(m => m[1].toLowerCase());
  const code = new Set([...list("FOLDERS"), ...list("FILES")]);
  const routes = JSON.parse(read("_routes.json")).include.map(r => r.replace(/\/\*$/, "").toLowerCase());
  const inRoutes = new Set(routes);
  for (const c of code) if (!inRoutes.has(c)) err(`_routes.json: missing ${c}, which functions/_middleware.js blocks`);
  // Routes served by a Function of their own (not blocked): each needs its file in functions/.
  const SERVED = { "/mcp": "functions/mcp.js", "/bell": "functions/bell.js", "/push": "functions/push.js" };
  for (const r of inRoutes) if (!code.has(r) && !(SERVED[r] && existsSync(join(ROOT, SERVED[r])))) err(`functions/_middleware.js: does not block ${r}, which _routes.json routes to it`);
  for (const must of ["/scripts", "/docs", "/content", "/tests", "/.claude", "/claude.md"]) if (!code.has(must)) err(`functions/_middleware.js: ${must} must stay blocked`);
}

// ---------- 3c. GitHub Actions workflows stay locked down (docs/knowledge/ACCESS.md) ----------
// A workflow is code that runs with this repository's token, and a push to main is a deploy. These rules keep
// every workflow read-only except the one job that publishes the weekly data refresh.
{
  const dir = ".github/workflows";
  const WRITERS = { "data-refresh.yml": ["publish"], "bell-brief.yml": ["publish"] };   // file → jobs that may hold a write token
  // file → jobs that may ask for an OIDC token (id-token: write) and no other write permission: it proves the run's
  // repository to an outside service and can't change this repository (DECISIONS 2026-12-07, MCP Registry listing).
  const OIDC = { "mcp-registry.yml": ["publish"] };
  const SECRETS = {                                                                     // file → job → secrets it may read
    "publish-public.yml": { mirror: ["PUBLIC_MIRROR_KEY"] },
    "data-refresh.yml": { similar: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_AI_TOKEN"] }     // DECISIONS 2026-12-06
  };
  for (const f of existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)).filter(n => /\.ya?ml$/.test(n)) : []) {
    const p = `${dir}/${f}`, lines = read(p).split("\n");
    const text = lines.filter(l => !/^\s*#/.test(l)).map(l => l.replace(/\s+#.*$/, "")).join("\n");
    if (!/^permissions: \{\}$/m.test(text)) err(`${p}: needs a top-level "permissions: {}" (each job then asks for what it needs)`);
    if (/pull_request_target|workflow_run|issue_comment|\bissues:|repository_dispatch/.test(text)) err(`${p}: trigger not allowed (it would run with a privileged token on outside input)`);
    // Two exceptions, each read by one job that installs nothing and can't write to this repository: the public
    // mirror's deploy key (DECISIONS 2026-11-23), and a Workers AI token for the "similar projects" embeddings in the
    // weekly refresh (DECISIONS 2026-12-06; the token can run AI models and nothing else).
    const allowed = SECRETS[f] || {};
    const textNoAllowed = text.replace(/\bsecrets\.([A-Z0-9_]+)\b(?![\w.[(])/g, (m, n) => Object.values(allowed).flat().includes(n) ? "" : m);
    // Any other mention of secrets or vars (toJSON(secrets), secrets['X'], secrets.X) is refused.
    if (/\bsecrets\b|\bvars\b/.test(textNoAllowed)) err(`${p}: uses a repository secret or variable; workflows here run without any (decide in DECISIONS.md first)`);
    for (const m of text.matchAll(/^\s*(?:-\s*)?uses:\s*(\S+)/gm)) {
      if (!/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/.test(m[1])) err(`${p}: "${m[1]}" must be pinned to a full commit SHA`);
      else if (!/^actions\//.test(m[1])) err(`${p}: "${m[1]}" is not a GitHub-maintained action (actions/*); add it to seo-lint.mjs if intended`);
    }
    const checkouts = (text.match(/uses:\s*actions\/checkout@/g) || []).length;
    if ((text.match(/persist-credentials: false/g) || []).length !== checkouts) err(`${p}: every actions/checkout needs "persist-credentials: false" (keeps the token out of .git/config)`);
    // Expressions belong in "key: ${{ … }}" lines (if, env, with), never inside a shell script.
    let job = "", inRun = false, runIndent = 0;
    const jobText = {};
    // (A comment line inside a run script counts too: Actions fills in expressions there as well.)
    for (const raw of lines) {
      const indent = raw.search(/\S/);
      if (indent < 0) continue;
      if (inRun && indent <= runIndent) inRun = false;
      if (!inRun && /^\s*#/.test(raw)) continue;
      const l = inRun ? raw : raw.replace(/\s+#.*$/, "");
      const j = l.match(/^  ([\w-]+):\s*$/);
      if (j) job = j[1];
      jobText[job] = (jobText[job] || "") + l + "\n";
      const run = l.match(/^(\s*)(?:-\s*)?run:\s*(.*)$/);
      if (run) {
        runIndent = l.search(/r/);
        inRun = /^[|>][+-]?$/.test(run[2]);
        if (!inRun && run[2].includes("${{")) err(`${p}: expression inside a run command; pass it through env instead: ${l.trim()}`);
        continue;
      }
      if (inRun && l.includes("${{")) err(`${p}: expression inside a run script; pass it through env instead: ${l.trim()}`);
      const oidcOk = /^\s*id-token:\s*write\s*$/.test(l) && (OIDC[f] || []).includes(job);
      if (/:\s*write\b/.test(l) && !oidcOk && !(WRITERS[f] || []).includes(job)) err(`${p}: job "${job || "(workflow)"}" asks for a write permission; only ${JSON.stringify(WRITERS)} may`);
      if (/\bgithub\.token\b|GITHUB_TOKEN/.test(l) && !(WRITERS[f] || []).includes(job)) err(`${p}: job "${job}" reads the token; only the publishing job may`);
      if (/\bsecrets\b/.test(l) && !/\bsecrets\.[A-Z0-9_]+\b/.test(l)) err(`${p}: job "${job}" reads secrets in a form other than secrets.NAME`);
      for (const m of l.matchAll(/\bsecrets\.([A-Z0-9_]+)/g)) if (!((SECRETS[f] || {})[job] || []).includes(m[1])) err(`${p}: job "${job}" reads secrets.${m[1]}; only ${JSON.stringify(SECRETS)} may`);
    }
    // A job that reads a secret installs, downloads and takes in nothing (no packages, no artifacts from other jobs),
    // so no outside code or file can run next to the secret. Other jobs in the same file may.
    for (const job of Object.keys(allowed)) if (/npm |npx |setup-|pip |apt-get|curl |wget |download-artifact|actions\/cache|^\s*(container|services):/m.test(jobText[job] || "")) err(`${p}: job "${job}" reads a secret, so it must install and download nothing`);
    if (/permissions:\s*write-all/.test(text)) err(`${p}: "write-all" is never allowed`);
  }
  if (!/^\*\s+@usaflees\s*$/m.test(existsSync(join(ROOT, ".github/CODEOWNERS")) ? read(".github/CODEOWNERS") : "")) err(".github/CODEOWNERS: must give every file to @usaflees");
}

// ---------- 4. SEO overrides file (the agent's only content lever) ----------
const overrides = existsSync(join(ROOT, "content/seo-overrides.json")) ? json("content/seo-overrides.json") : {};
const LIMITS = { title: [20, 60], description: [70, 160], h1: [5, 80] };
const syms = new Set(coins.map(c => c.sym));
for (const [sym, o] of Object.entries(overrides)) {
  if (!syms.has(sym)) { err(`seo-overrides.json: unknown coin ${sym}`); continue; }
  for (const [k, v] of Object.entries(o)) {
    if (!LIMITS[k]) { err(`seo-overrides.json: ${sym}.${k} is not an allowed field (title, description, h1)`); continue; }
    if (typeof v !== "string") { err(`seo-overrides.json: ${sym}.${k} must be a string`); continue; }
    if (v.length < LIMITS[k][0] || v.length > LIMITS[k][1]) err(`seo-overrides.json: ${sym}.${k} is ${v.length} chars (want ${LIMITS[k].join("–")})`);
    if (/[<>{}`]|https?:|www\.|\bclick here\b/i.test(v)) err(`seo-overrides.json: ${sym}.${k} contains markup, a URL or disallowed text`);
    const coin = coins.find(c => c.sym === sym);
    if (k !== "description" && !v.includes(sym) && !v.toLowerCase().includes(coin.name.split(" (")[0].toLowerCase())) err(`seo-overrides.json: ${sym}.${k} must mention the coin`);
  }
}

// ---------- 5. Experiment log ----------
const experiments = existsSync(join(ROOT, "content/experiments.json")) ? json("content/experiments.json") : [];
const REQUIRED = ["id", "pages", "change", "hypothesis", "metric", "start", "evaluateOn", "status"];
for (const e of experiments) {
  for (const k of REQUIRED) if (!(k in e)) err(`experiments.json: ${e.id || "?"} is missing "${k}"`);
  if (e.start && e.evaluateOn && (Date.parse(e.evaluateOn) - Date.parse(e.start)) / 864e5 < 14) err(`experiments.json: ${e.id} evaluates less than 14 days after it starts`);
  if (!["running", "kept", "reverted", "inconclusive"].includes(e.status)) err(`experiments.json: ${e.id} has unknown status "${e.status}"`);
}

// ---------- 5a. Coin logos: the registry's `logo` and `mono` marks match the files in coin-icons/ ----------
// A single-tone logo without its mark is invisible on one of the themes (see .mono-light / .mono-dark in app.css).
for (const c of coins) {
  const f = join(ROOT, "coin-icons", `${c.sym.toLowerCase()}.svg`);
  if (Boolean(c.logo) !== existsSync(f)) err(`coins.js: ${c.sym} has logo: ${Boolean(c.logo)} but coin-icons/${c.sym.toLowerCase()}.svg ${existsSync(f) ? "exists" : "is missing"}`);
  else if (c.logo && (c.mono || null) !== logoTone(readFileSync(f, "utf8"))) err(`coins.js: ${c.sym} needs mono: ${JSON.stringify(logoTone(readFileSync(f, "utf8")))} (run node scripts/build-coin-icons.mjs --tones)`);
}

// ---------- 5b. Performance budgets (keep today's Lighthouse scores from eroding one PR at a time) ----------
// Raw bytes (Brotli shrinks them ~4-5x). Raising a budget is fine when the feature is worth it:
// change the number here in the same PR and say why.
// app.js 115 → 126 KB, app.css 80 → 86 KB (Nov 24, after merging the backup feed and agent hooks): fiat currencies,
// holdings profit, column choice, watchlist order,
// 7-day movers, exchange gaps and Market TV (their logic is in home-plus.js; app.* holds table code and styles).
// app.css 86 → 87 KB (Nov 24, design review PR 34): coin chart price scale, time labels and readout styles.
// app.css 87 → 88 KB (Nov 24, compare table preview): grouped rows and the shaded leading side.
// app.css 88 → 90 KB (Nov 27): the plain-words filter line above the home table and the big-order cost box (logic in screener.js, which
// loads only when the search box first gets focus, so it is not part of the home page's first load).
// app.css 90 → 91 KB, flow.js 11 → 12.5 KB (Nov 27, review of buyers/sellers, alert landing): reserved heights at phone width, run checks.
// liq.js 12.5 KB, liq.min.css 3.5 KB (Nov 28): live liquidations on the home page; liq.js loads deferred, opens its streams only in view.
// lazy.js 3 KB (Dec 6): loads a coin page's lower boxes (Time Machine, order cost, walls, flow, moves) when scrolled near.
// Nov 28: stylesheets are served minified, so the budgets apply to the .min.css copies (app.css 91 KB raw = 70.3 KB minified);
// comments in the source files cost visitors nothing.
// app.min.css 72 → 74 KB (Nov 29, PR 44): the three theme token sets and phone layouts for the compare and market tables.
// pricelist.js 11.5 KB (Dec 3): price at any moment, list mode inside the Time Machine box; fetches only on Look up; still loaded deferred, not lazily.
// app.min.css 74 → 76 KB (Dec 6): the three Dec 6 coin-page boxes left 45 bytes of room (73,955).
// app.min.css 76 → 80 KB (Dec 17): the owner asked for a stand-out pass (home tools showcase, coin-page tool bar, motion);
// about 5.7 KB minified, under 1.3 KB Brotli. No new request or script.
// spikes.js 12.5 KB (Dec 3; 8.5 KB minified, loaded by lazy.js since Dec 6): spike check on coin pages; reads minute candles when the box comes into view.
// moment.js 8.5 KB (Dec 3; 6.5 KB minified, loaded by lazy.js since Dec 6): "Link to a moment" box on coin pages; fetches only on Show or a #at= link.
// Dec 6: scripts are served minified too (scripts/lib/minify-js.mjs), so the budgets apply to the .min.js copies, each the
// old source budget scaled by its file's minified/source ratio (app.js 126 KB source = 92 KB minified).
// home-plus.js 6.5 → 9 KB (Dec 28): the sync link moved here from app.js (home page only) and asks before replacing saved holdings;
// app.min.js is 1.5 KB smaller after both Dec 28 changes.
// receipts.min.js 7 → 7.6 KB (Dec 28): the home page's Alerts section (coin and price form, list of saved alerts); loads near the section.
// app.min.js 92 → 88 KB, app.min.css 80 → 79 KB (Dec 28): the heatmap moved to heatmap.js and heatmap.css, which only /heatmap/ loads.
// app.min.css 79 → 79.5 KB (Dec 28, one layout): bottom bar, tool tiles in two columns and folded alert settings on phones.
// app.min.css 79.5 → 78 KB (Dec 28): the comparison pages' styles moved to compare.css, which only /compare/ loads.
const BUDGET = { "assets/app.min.js": 88_000, "assets/app.min.css": 78_000, "assets/compare.min.css": 4_300, "assets/heatmap.min.js": 8_600, "assets/heatmap.min.css": 3_400, "assets/coins.min.js": 19_500, "assets/consent.min.js": 4_000, "assets/flash.min.js": 15_000, "assets/bell.min.js": 4_000, "assets/bell.min.css": 5_000, "assets/race.min.js": 7_000, "assets/race.min.css": 4_000, "assets/agent.min.js": 10_500, "assets/ondevice.min.js": 10_500, "assets/chart.min.js": 6_800, "assets/home-plus.min.js": 9_400, "assets/timemachine.min.js": 5_500, "assets/pricelist.min.js": 8_500, "assets/moment.min.js": 6_500, "assets/spikes.min.js": 8_500, "assets/screener.min.js": 17_000, "assets/depth.min.js": 5_500, "assets/flow.min.js": 9_000, "assets/moves.min.js": 5_500, "assets/walls.min.js": 9_400, "assets/liq.min.js": 8_500, "assets/liq.min.css": 3_500, "assets/lazy.min.js": 2_400, "assets/claim.min.js": 26_000, "assets/claim-box.min.js": 4_500, "assets/push.min.js": 5_500, "assets/receipts.min.js": 7_600, "assets/widget.min.js": 8_500 };
for (const [f, max] of Object.entries(BUDGET)) {
  const size = statSync(join(ROOT, f)).size;
  if (size > max) err(`budget: ${f} is ${size} bytes (budget ${max})`);
  else if (size > max * 0.95) warn(`budget: ${f} is ${size} bytes, within 5% of its ${max} budget`);
}
for (const p of pages) {
  if (!existsSync(join(ROOT, p))) continue;
  const size = statSync(join(ROOT, p)).size;
  // The home page carries the top-25 table snapshot (~21 KB raw, ~3 KB Brotli) for crawlers.
  // Dec 28: the market report gained the year-to-date section (two five-row tables, ~3.7 KB raw), so it gets 64 KB.
  // Dec 28, 64 → 66 KB: four tiles and "On this page" links open the report, and past weeks and four rankings fold.
  // Dec 28, 75 → 85 KB: the home page lists every feature with how to use it, and has the Alerts section (~1 KB more gzipped).
  const max = p === "index.html" ? 85_000 : p === "market/index.html" ? 66_000 : 60_000;
  if (size > max) err(`budget: ${p} is ${size} bytes of HTML (budget ${max})`);
}
// Pages link the minified stylesheets the build makes from the source files; a stale copy would ship old styles.
for (const name of ["app", "bell", "race", "liq", "heatmap"]) {
  const min = join(ROOT, `assets/${name}.min.css`);
  if (!existsSync(min) || readFileSync(min, "utf8") !== minifyCss(readFileSync(join(ROOT, `assets/${name}.css`), "utf8")))
    err(`cache: assets/${name}.min.css is missing or older than assets/${name}.css (run node scripts/build-coin-pages.mjs)`);
}
// Scripts too: every assets/*.js except theme-init.js (inlined by the build) has a generated .min.js that pages link.
const minJs = readdirSync(join(ROOT, "assets")).filter(f => f.endsWith(".js") && !f.endsWith(".min.js") && f !== "theme-init.js").map(f => f.slice(0, -3));
for (const name of minJs) {
  const min = join(ROOT, `assets/${name}.min.js`);
  let want = null;
  try { want = minifyJs(readFileSync(join(ROOT, `assets/${name}.js`), "utf8")); } catch (e) { err(`cache: assets/${name}.js does not minify: ${e.message}`); continue; }
  if (!existsSync(min) || readFileSync(min, "utf8") !== want)
    err(`cache: assets/${name}.min.js is missing or older than assets/${name}.js (run node scripts/build-coin-pages.mjs)`);
}
const rawJsRe = new RegExp(`/assets/(${minJs.join("|")})\\.js\\b`);
for (const p of [...pages, "embed/index.html", "404.html", "sw.js"]) {
  if (!existsSync(join(ROOT, p))) continue;
  const rawJs = readFileSync(join(ROOT, p), "utf8").match(rawJsRe);
  if (rawJs) err(`cache: ${p} links ${rawJs[0]} instead of the minified copy (run node scripts/build-coin-pages.mjs)`);
}
for (const p of [...pages, "embed/index.html", "404.html", "sw.js"]) {
  if (!existsSync(join(ROOT, p))) continue;
  const raw = readFileSync(join(ROOT, p), "utf8").match(/\/assets\/(app|bell|race|liq|heatmap|compare)\.css\b/);
  if (raw) err(`cache: ${p} links ${raw[0]} instead of the minified copy (run node scripts/build-coin-pages.mjs)`);
}
// Every /assets/ link carries a real content hash; "?v=undefined" means the file is missing from the build's ASSETS list.
for (const p of pages) {
  if (!existsSync(join(ROOT, p))) continue;
  const bad = readFileSync(join(ROOT, p), "utf8").match(/\/assets\/[\w.-]+\?v=(?![0-9a-f]{10}\b)[^"'\s>]*/);
  if (bad) err(`cache: ${p} links ${bad[0]} (add the file to ASSETS in scripts/build-coin-pages.mjs)`);
}
// Every third-party origin costs a connection, CSP surface and privacy; adding one is a deliberate choice.
const ORIGINS = ["https://api.coinbase.com", "https://api.exchange.coinbase.com", "https://api.kraken.com", "https://cloudflareinsights.com", "https://data-api.binance.vision", "https://static.cloudflareinsights.com",
  "wss://data-stream.binance.vision", "wss://ws-feed.exchange.coinbase.com", "wss://ws.kraken.com",
  // Public liquidation streams for the home page box (assets/liq.js), plus OKX contract sizes
  "wss://futures.kraken.com", "wss://ws.okx.com:8443", "https://www.okx.com", "wss://stream.bybit.com", "wss://fstream.binance.com",
  // Google Tag Manager + GA4, loaded by assets/consent.js after consent defaults are set
  "https://www.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com"];
for (const o of new Set(CSP.match(/(?:https|wss):\/\/[^ ;]+/g) || [])) {
  if (!ORIGINS.includes(o)) err(`budget: CSP allows a new third-party origin ${o} (add it to ORIGINS in seo-lint.mjs if intended)`);
}

// ---------- 6. Agent rules against a git base (used for claude/seo-* branches and the weekly task) ----------
const baseIdx = process.argv.indexOf("--base");
if (baseIdx > 0) {
  const base = process.argv[baseIdx + 1];
  // Compare the working tree (committed + uncommitted) with the point where this branch left the base.
  const fork = execSync(`git merge-base ${base} HEAD`, { cwd: ROOT, encoding: "utf8" }).trim();
  const changed = execSync(`git diff --name-only ${fork}`, { cwd: ROOT, encoding: "utf8" }).trim().split("\n").filter(Boolean);
  const FORBIDDEN = [/^_headers$/, /^_redirects$/, /^\.github\//, /^assets\/app\.(js|css)$/, /^assets\/theme-init\.js$/, /^scripts\//, /^tests\//, /^\.claude\//, /^CLAUDE\.md$/, /^REVIEW\.md$/, /\.mcp\.json$/, /^content\/coin-about\.json$/];
  for (const f of changed) if (FORBIDDEN.some(r => r.test(f))) err(`agent rules: ${f} may not be changed by the automated loop (needs a human-authored PR)`);
  const before = (() => { try { return JSON.parse(execSync(`git show ${fork}:content/seo-overrides.json`, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })); } catch { return {}; } })();
  const touched = Object.keys({ ...before, ...overrides }).filter(s => JSON.stringify(before[s]) !== JSON.stringify(overrides[s]));
  if (touched.length > 2) err(`agent rules: ${touched.length} coins' overrides changed (max 2 per run): ${touched.join(", ")}`);
  const today = Date.now();
  for (const sym of touched) {
    const url = `/coin/${sym.toLowerCase()}/`;
    const exps = experiments.filter(e => e.pages?.includes(url)).sort((a, b) => Date.parse(b.start) - Date.parse(a.start));
    if (!exps.length) { err(`agent rules: override change for ${sym} has no entry in content/experiments.json`); continue; }
    const prior = exps.filter(e => (today - Date.parse(e.start)) / 864e5 > 2);
    if (prior.length && (today - Date.parse(prior[0].start)) / 864e5 < COOLDOWN_DAYS) err(`agent rules: ${sym} was last changed on ${prior[0].start}; cooldown is ${COOLDOWN_DAYS} days`);
  }
}

for (const w of warnings) console.log("warn  " + w);
for (const e of errors) console.log("ERROR " + e);
console.log(`\nseo-lint: ${pages.length} pages, ${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
