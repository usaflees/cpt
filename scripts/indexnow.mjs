#!/usr/bin/env node
// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver, …) which pages changed.
// Google does not use IndexNow; it reads sitemap.xml and updates.xml (pinged through WebSub below).
//
//   node scripts/indexnow.mjs <git-ref>      pages whose content changed since <git-ref>, plus deleted pages
//   node scripts/indexnow.mjs <git-ref> --dry   list them without sending
//   node scripts/indexnow.mjs --all          every URL in sitemap.xml (only after big changes)
//
// IndexNow asks sites not to resubmit unchanged URLs, so prefer the <git-ref> form. "Changed" ignores
// asset version stamps (?v=…) and the inlined theme script: a CSS/JS release alone sends nothing.
// Runs automatically after every push to main (.github/workflows/site-checks.yml, job "indexnow") and after the
// weekly data refresh (data-refresh.yml, job "publish").
//
// With <git-ref>, it also tells Google's WebSub hub when market/feed.xml or updates.xml changed (each feed names
// that hub), so feed readers and Google's feed fetcher get the new weekly report and the changed pages without
// waiting to poll (Google reads updates.xml as a sitemap). A failed hub ping is
// reported but doesn't fail the run: IndexNow's answer decides the exit code, as before.
import { readFileSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { ROOT } from "./lib/registry.mjs";
import { WEBSUB_HUB } from "./lib/market-report.mjs";

const SITE = "https://cryptopriceticker.com";
const keyFile = readdirSync(ROOT).find(f => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error("IndexNow key file (<32 hex chars>.txt) not found in the repo root");
const key = keyFile.slice(0, -4);

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const arg = args.filter(a => a !== "--dry")[0];
if (!arg || args.length > (dry ? 2 : 1) || (arg.startsWith("--") && arg !== "--all")) {
  console.error("usage: node scripts/indexnow.mjs <git-ref> [--dry] | --all"); process.exit(1);
}
const git = cmd => execSync(cmd, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 });
// Same normalisation as the sitemap lastmod logic in build-coin-pages.mjs: the header and menu are not page content.
const norm = html => html.replace(/<header class="topbar">[\s\S]*?<\/header>/, "").replace(/\?v=[0-9a-f]+/g, "").replace(/<script>\/\*theme\*\/[\s\S]*?<\/script>/g, "");
let urls;
if (arg === "--all") {
  urls = [...readFileSync(ROOT + "sitemap.xml", "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
} else {
  const rows = git(`git diff --name-status --no-renames ${arg} HEAD`).split("\n").filter(Boolean).map(l => l.split("\t"));
  urls = rows.filter(([, f]) => /(^|\/)index\.html$/.test(f) && !f.startsWith("embed/") && !f.startsWith("docs/"))
    .filter(([st, f]) => st !== "M" || norm(git(`git show ${arg}:${f}`)) !== norm(readFileSync(ROOT + f, "utf8")))
    .map(([, f]) => `${SITE}/${f.replace(/index\.html$/, "")}`);
}
// Feeds that changed (added or edited; a deleted feed has nothing to fetch) and still name the hub.
const FEEDS = ["market/feed.xml", "updates.xml"];
const changedFeeds = arg === "--all" ? [] : FEEDS.filter(f => git(`git diff --name-status --no-renames ${arg} HEAD -- ${f}`).split("\n")
  .some(l => /^[AM]\t/.test(l)) && readFileSync(ROOT + f, "utf8").includes(`<link rel="hub" href="${WEBSUB_HUB}"`));

async function pingHub() {
  for (const f of changedFeeds) {
    const feedUrl = `${SITE}/${f}`;
    if (dry) { console.log(`WebSub (dry run): would tell ${WEBSUB_HUB} that ${feedUrl} changed`); continue; }
    try {
      const r = await fetch(WEBSUB_HUB, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ "hub.mode": "publish", "hub.url": feedUrl }), signal: AbortSignal.timeout(20000) });
      console.log(`WebSub: HTTP ${r.status} from the hub for ${feedUrl}${r.ok ? "" : " (not fatal)"}`);
    } catch (e) { console.log(`WebSub: hub not reached for ${feedUrl} (${e.message}); not fatal`); }
  }
}

if (!urls.length) { console.log("IndexNow: nothing changed, nothing sent."); await pingHub(); process.exit(0); }
if (dry) { console.log(`IndexNow (dry run): would send ${urls.length} URL(s)\n` + urls.join("\n")); await pingHub(); process.exit(0); }

// The hub hears of the feed whatever IndexNow answers (even a network error); the workflow's one retry after a
// failure pings again, which the hub takes as one more fetch.
let res;
try {
  res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: "cryptopriceticker.com", key, keyLocation: `${SITE}/${keyFile}`, urlList: urls.slice(0, 10000) })
  });
  console.log(`IndexNow: HTTP ${res.status} for ${urls.length} URL(s)`);
} finally { await pingHub(); }
process.exit(res.ok ? 0 : 1);
