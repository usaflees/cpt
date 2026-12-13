#!/usr/bin/env node
// Outreach scan: finds recent public questions that one of the site's free tools answers, and every public mention
// of the site, on Hacker News (Algolia API), Stack Exchange (Stack Overflow, Bitcoin, Ethereum, Web Apps) and GitHub
// issues. It only reads public APIs and prints a ranked list for a person to look at. It never posts, votes, signs in
// or contacts anyone: Hacker News, Reddit and Stack Exchange ban automated and undisclosed promotional posts, and
// Google treats automated link building as link spam. The owner reads each thread and, where the tool truly helps,
// answers in their own words and says they run the site.
//
//   node scripts/outreach-scan.mjs                     last 30 days, ranked list (one line per thread)
//   node scripts/outreach-scan.mjs --days 90           look further back
//   node scripts/outreach-scan.mjs --markdown          Markdown (the weekly workflow writes it to the run summary)
//   node scripts/outreach-scan.mjs --json              JSON (for a routine that drafts replies for the owner)
//   node scripts/outreach-scan.mjs --fixtures <dir>    read hn.json, se.json and gh.json from <dir> instead of the
//                                                      network (each holds { "<query>": <API response> })
//
// No keys or tokens: Stack Exchange allows 300 anonymous requests a day, GitHub's anonymous search 10 a minute
// (the scan waits between GitHub calls), Hacker News has no stated limit for this volume.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

// What people ask for → the page that answers it. Keep queries specific: a broad query brings noise, not chances.
const NEEDS = [
  { q: "crypto price widget", page: "/widgets/", tool: "free price widgets for a site or blog" },
  { q: "crypto ticker website embed", page: "/widgets/", tool: "embeddable live ticker" },
  { q: "crypto price OBS overlay", page: "/widgets/", tool: "transparent stream overlay for OBS/Streamlabs" },
  { q: "crypto heatmap", page: "/heatmap/", tool: "market heatmap" },
  { q: "crypto converter", page: "/convert/", tool: "converter for coins and 20 currencies" },
  { q: "crypto portfolio tracker without account", page: "/", tool: "no-login watchlist and holdings, stored on the device" },
  { q: "crypto liquidations live", page: "/coin/btc/", tool: "live liquidation tape on coin pages" },
  { q: "crypto price exchange difference", page: "/coin/btc/", tool: "exchange price gaps on coin pages" },
];
const BRAND = ["cryptopriceticker"];
const SE_SITES = ["stackoverflow", "bitcoin", "ethereum", "webapps"];

const args = process.argv.slice(2);
const usage = () => { console.error("Usage: see the header of scripts/outreach-scan.mjs"); process.exit(2); };
let days = 30, format = "text", fixtures = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--days" && /^\d+$/.test(args[i + 1] || "")) days = Math.min(365, Number(args[++i]));
  else if (args[i] === "--markdown") format = "markdown";
  else if (args[i] === "--json") format = "json";
  else if (args[i] === "--fixtures" && args[i + 1]) fixtures = args[++i];
  else { console.error(`Unknown argument: ${args[i]}`); usage(); }
}
const since = Date.now() - days * 86400000;
const UA = "cryptopriceticker-outreach-scan (+https://cryptopriceticker.com/about/)";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fx = name => fixtures && existsSync(join(fixtures, name)) ? JSON.parse(readFileSync(join(fixtures, name), "utf8")) : {};
const FX = { hn: fx("hn.json"), se: fx("se.json"), gh: fx("gh.json") };
const failures = [];
async function getJSON(source, query, url) {
  if (fixtures) return FX[source][query] ?? null;
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) { failures.push(`${source} "${query}": HTTP ${res.status}`); return null; }
    return await res.json();
  } catch (e) { failures.push(`${source} "${query}": ${e.cause?.code || e.name}`); return null; }
}
const strip = s => String(s || "").replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

const found = [];
const add = item => { if (item.url && item.time >= since) found.push(item); };

for (const need of [...NEEDS, ...BRAND.map(q => ({ q, brand: true }))]) {
  const q = encodeURIComponent(need.brand ? `"${need.q}"` : need.q);
  const ts = Math.floor(since / 1000);
  // Hacker News: stories and comments, newest first.
  const hn = await getJSON("hn", need.q, `https://hn.algolia.com/api/v1/search_by_date?query=${q}&tags=(story,comment)&numericFilters=created_at_i>${ts}&hitsPerPage=20`);
  for (const h of hn?.hits || []) add({
    source: "Hacker News", need, time: (h.created_at_i || 0) * 1000,
    // A comment is judged by its own words (the story title is context only).
    title: strip(h.title || h.comment_text).slice(0, 140), text: strip(`${h.title || h.story_title || ""} ${h.comment_text || ""} ${h.url || ""}`),
    url: `https://news.ycombinator.com/item?id=${h.objectID}`,
    open: !h.title,   // a comment asking for something is a reply chance; a story is more often a launch
    engagement: (h.points || 0) + (h.num_comments || 0),
  });
  // Stack Exchange: unanswered questions are the clearest chance.
  for (const site of SE_SITES) {
    const se = await getJSON("se", `${site}:${need.q}`, `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=creation&q=${q}&site=${site}&fromdate=${ts}&pagesize=20&filter=withbody`);
    for (const it of se?.items || []) add({
      source: `Stack Exchange (${site})`, need, time: it.creation_date * 1000, title: strip(it.title), text: strip(`${it.title} ${it.body || ""}`), url: it.link,
      open: !it.is_answered, engagement: (it.score || 0) + (it.answer_count || 0) + Math.log10(1 + (it.view_count || 0)),
    });
    if (se?.backoff) await sleep(se.backoff * 1000);
  }
  // GitHub: open issues that ask for a widget, ticker or price source.
  const day = new Date(since).toISOString().slice(0, 10);
  // Titles only for needs: body text matches every long checklist issue that happens to name a widget.
  const gq = encodeURIComponent(`${need.brand ? `"${need.q}" in:title,body` : `${need.q} in:title`} is:issue created:>${day}`);
  const gh = await getJSON("gh", need.q, `https://api.github.com/search/issues?q=${gq}&sort=created&order=desc&per_page=20`);
  for (const it of gh?.items || []) add({
    source: "GitHub", need, time: Date.parse(it.created_at), title: strip(it.title), text: strip(`${it.title} ${it.body || ""}`), url: it.html_url,
    open: it.state === "open", engagement: (it.comments || 0) + (it.reactions?.total_count || 0),
  });
  if (!fixtures) await sleep(7000);   // GitHub's anonymous search allows 10 requests a minute
}

// Rank: a mention of the site always comes first; then threads whose title has every word of the need, still open,
// recent and with some activity. Duplicates (the same URL from two queries) keep the best score.
const words = s => s.toLowerCase().match(/[a-z0-9]+/g) || [];
const score = it => {
  if (it.need.brand) return 1000 - (Date.now() - it.time) / 86400000;
  const t = new Set(words(it.title));
  const hit = words(it.need.q).filter(w => t.has(w)).length / words(it.need.q).length;
  const age = (Date.now() - it.time) / 86400000;
  return hit * 50 + (it.open ? 20 : 0) + Math.min(15, it.engagement * 2) + Math.max(0, 15 - age / 2);
};
// A mention must name the site (search engines also match split words); a chance needs two thirds of the need's
// words in its title. Filter first, then keep the best copy of each URL, so a thread found by two queries survives.
const named = it => /cryptopriceticker/i.test(it.text || "");
const onTopic = it => { const t = new Set(words(it.title)), w = words(it.need.q); return w.filter(x => t.has(x)).length / w.length >= 2 / 3; };
const best = new Map();
for (const it of found) {
  if (!(it.need.brand ? named(it) : onTopic(it))) continue;
  it.score = Math.round(score(it));
  if (!best.has(it.url) || best.get(it.url).score < it.score) best.set(it.url, it);
}
const ranked = [...best.values()].sort((a, b) => b.score - a.score).slice(0, 40);
const mentions = ranked.filter(it => it.need.brand), chances = ranked.filter(it => !it.need.brand);
const date = t => new Date(t).toISOString().slice(0, 10);

if (format === "json") {
  console.log(JSON.stringify({ days, mentions: mentions.map(o), chances: chances.map(o), failures }, null, 2));
} else if (format === "markdown") {
  console.log(`### Outreach scan, last ${days} days\n`);
  console.log(`Read each thread first. Answer only where the tool really helps, in your own words, and say you run the site. Never post from a script.\n`);
  console.log(`**Mentions of the site (${mentions.length})**\n`);
  for (const it of mentions) console.log(`- ${date(it.time)} · ${it.source} · [${md(it.title)}](${it.url})`);
  console.log(`\n**Questions a page answers (${chances.length})**\n`);
  for (const it of chances) console.log(`- ${it.score} · ${date(it.time)} · ${it.source}${it.open ? " · open" : ""} · [${md(it.title)}](${it.url}) → ${it.need.page} (${it.need.tool})`);
  if (failures.length) console.log(`\nSources that failed: ${failures.join("; ")}`);
} else {
  for (const it of mentions) console.log(`- mention · ${date(it.time)} · ${it.source} · ${it.title} · ${it.url}`);
  for (const it of chances) console.log(`- ${it.score} · ${date(it.time)} · ${it.source}${it.open ? " · open" : ""} · ${it.title} · ${it.url} → ${it.need.page}`);
  for (const f of failures) console.log(`! ${f}`);
}
console.error(`outreach-scan: ${mentions.length} mention(s), ${chances.length} question(s) worth a look, ${failures.length} source failure(s), last ${days} days`);

function o(it) { return { score: it.score, date: date(it.time), source: it.source, open: it.open, title: it.title, url: it.url, page: it.need.page || null, tool: it.need.tool || null, query: it.need.q }; }
function md(s) { return s.replace(/[[\]()|<>]/g, " "); }
