#!/usr/bin/env node
// Audits the live production site (or any deployment) over HTTP.
//
//   node scripts/check-live.mjs                          checks https://cryptopriceticker.com
//   node scripts/check-live.mjs https://<id>.cryptopriceticker.pages.dev   checks a preview
//
// Exits 1 if anything a visitor or search engine would notice is broken.
import { loadRegistry } from "./lib/registry.mjs";
import { dataAge, MAX_AGE_DAYS } from "./lib/data-age.mjs";

const BASE = (process.argv[2] || "https://cryptopriceticker.com").replace(/\/$/, "");
const IS_PROD = BASE === "https://cryptopriceticker.com";
const problems = [];
const ok = [];

async function check(path, { status = 200, headers = {}, body } = {}) {
  let res;
  try { res = await fetch(BASE + path, { redirect: "manual", headers: { "user-agent": "cryptopriceticker-check/1.0" } }); }
  catch (e) { problems.push(`${path}: request failed (${e.message})`); return null; }
  if (res.status !== status) problems.push(`${path}: HTTP ${res.status} (expected ${status})`);
  for (const [h, re] of Object.entries(headers)) {
    const v = res.headers.get(h) || "";
    if (!re.test(v)) problems.push(`${path}: header ${h} = "${v}" doesn't match ${re}`);
  }
  const text = status === 200 ? await res.text() : "";
  if (body && !body.test(text)) problems.push(`${path}: body doesn't match ${body}`);
  if (res.status === status) ok.push(path);
  return text;
}

const { coins } = loadRegistry();
const sample = [coins[0], ...coins.sort(() => Math.random() - 0.5).slice(0, 5)];
const prodOnly = IS_PROD ? { "x-robots-tag": /^(?!.*noindex)/ } : {};

await check("/", { headers: { "content-security-policy": /default-src 'self'/, ...prodOnly }, body: /<h1/ });
for (const [i, c] of sample.entries()) {
  const html = await check(`/coin/${c.sym.toLowerCase()}/`, { headers: prodOnly, body: new RegExp(`data-sym="${c.sym}"`) });
  // The first coin page also tells how old the published data is (scripts/lib/data-age.mjs). The Bell Brief workflow
  // sets CHECK_LIVE_SKIP_DATA_AGE so stale weekly data doesn't stop its own publish and IndexNow ping.
  if (i === 0 && html !== null && !process.env.CHECK_LIVE_SKIP_DATA_AGE) {
    const a = dataAge(html);
    if (a.stale) problems.push(`/coin/${c.sym.toLowerCase()}/: data dated ${a.date || "nowhere on the page"}${a.days === null ? "" : `, ${a.days} days old`} (more than ${MAX_AGE_DAYS}: the weekly data refresh has not published)`);
    else ok.push("data age");
  }
}
await check("/about/", { headers: prodOnly });
await check("/widgets/", { headers: prodOnly });
await check("/heatmap/", { headers: prodOnly, body: /id="heatmap"/ });
await check("/convert/", { headers: { "content-security-policy": /api\.coinbase\.com/, ...prodOnly }, body: /id="converter"/ });
await check("/sector/ai/", { headers: prodOnly, body: /<table/ });
await check("/sw.js");
await check("/embed/", { headers: { "x-robots-tag": /noindex/ } });
await check("/this-page-does-not-exist", { status: 404 });
await check("/coin/ton/", { status: 301, headers: { location: /\/coin\/gram\/$/ } });
// Old addresses that external sites still link to (docs/BACKLINKS.md).
await check("/en/crypto-news/57007/2-million-eth-stolen-opensea-users-latest-phishing-attack", { status: 301, headers: { location: /\/market\/$/ } });
await check("/crypto-news/54316/bitcoin-price-may-plunge-to-38-000-what-lies-in-store-for-btc-in-coming-week", { status: 301, headers: { location: /\/market\/$/ } });
await check("/ru/crypto-news/58759/bitfury-sets-bitcoin-mining-facility-canada", { status: 301, headers: { location: /\/market\/$/ } });
await check("/market-movers", { status: 301, headers: { location: /\/market\/$/ } });
// The rest of the 2022 site's address shapes (28 Dec 2026): a coin under its old name, the ":lang" pattern rules, and a name that was another coin then.
await check("/en/currencies/synthetix-network-token", { status: 301, headers: { location: /\/coin\/snx\/$/ } });
await check("/en/cryptocurrency-converter", { status: 301, headers: { location: /\/convert\/$/ } });
await check("/en/archive-news/2022-02-11", { status: 301, headers: { location: /\/market\/$/ } });
await check("/en/contact-us/", { status: 301, headers: { location: /\/about\/#contact-h$/ } });
await check("/en/currencies/beam", { status: 404 });
// The last rule in _redirects: Cloudflare Pages drops rules past its limits from the end, so this one fails first.
await check("/coin/abt/arcblock-market-data-price-charts", { status: 301, headers: { location: /\/coin\/abt\/$/ } });
// Sitemap names Bingbot guesses (crawler report, 7 Dec 2026).
for (const p of ["/sitemap_index.xml", "/sitemap.xml.gz", "/sitemaps.xml", "/sitemap.txt"]) await check(p, { status: 301, headers: { location: /\/sitemap\.xml$/ } });
await check("/robots.txt", { body: /Sitemap:/ });
// The change feed that search engines read as a sitemap (robots.txt lists it): served as Atom.
await check("/updates.xml", { headers: { "content-type": /^application\/atom\+xml/ }, body: /<feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom">/ });
// AdSense site verification and seller declaration (no ad code is loaded until the site is approved).
await check("/ads.txt", { body: /^google\.com, pub-3149203932367096, DIRECT, f08c47fec0942fa0\s*$/ });
await check("/", { body: /<meta name="google-adsense-account" content="ca-pub-3149203932367096"/ });
// Search and AI crawlers must get the page, not a block or a Cloudflare challenge (Bot Fight Mode, AI bot
// policies or a WAF rule could quietly stop indexing). The user agent is spoofed from this machine, so a pass
// doesn't prove Cloudflare's IP-verified crawlers get through, but a block or challenge here is always real.
const CRAWLERS = {
  Googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  Bingbot: "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
  "OAI-SearchBot": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot",
  "Claude-SearchBot": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +https://www.anthropic.com)",
  PerplexityBot: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  Slackbot: "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)"
};
for (const [bot, ua] of Object.entries(CRAWLERS)) {
  try {
    const res = await fetch(BASE + "/coin/btc/", { redirect: "manual", headers: { "user-agent": ua } });
    const mitigated = res.headers.get("cf-mitigated");
    if (res.status !== 200 || mitigated) problems.push(`/coin/btc/ as ${bot}: HTTP ${res.status}${mitigated ? `, cf-mitigated: ${mitigated}` : ""} (crawler blocked or challenged)`);
    else ok.push(`/coin/btc/ as ${bot}`);
  } catch (e) { problems.push(`/coin/btc/ as ${bot}: request failed (${e.message})`); }
}
// The repository's working files are not served (functions/_middleware.js + _routes.json); the site still is.
for (const path of ["/scripts/build-coin-pages.mjs", "/docs/STRATEGY.md", "/content/coin-stats.json", "/tests/run.sh", "/.claude/skills/go-live/SKILL.md", "/.github/workflows/site-checks.yml", "/CLAUDE.md", "/README.md", "/REVIEW.md", "/SECURITY.md", "/.gitignore", "/.gitattributes"]) {
  await check(path, { status: 404 });
}
await check("/llms.txt");
// Public MCP server (functions/mcp.js): GET is refused, a JSON-RPC tool call answers from the site's own stats.
await check("/mcp", { status: 405 });
try {
  const r = await fetch(BASE + "/mcp", { method: "POST", headers: { "content-type": "application/json", "user-agent": "cryptopriceticker-check/1.0" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_coin_stats", arguments: { symbol: "BTC" } } }) });
  const j = await r.json();
  if (r.status !== 200 || !(j.result?.structuredContent?.close_usd > 0)) problems.push(`/mcp tools/call get_coin_stats: HTTP ${r.status}, ${JSON.stringify(j).slice(0, 120)}`);
  else ok.push("/mcp tools/call");
} catch (e) { problems.push(`/mcp tools/call: request failed (${e.message})`); }
// The 2026-07-28 protocol era (no handshake, version in _meta and header) and its citation field; the discovery files.
try {
  const meta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28" };
  const call = async (method, params, extra = {}) => {
    const r = await fetch(BASE + "/mcp", { method: "POST", headers: { "content-type": "application/json", "user-agent": "cryptopriceticker-check/1.0", "mcp-protocol-version": "2026-07-28", "mcp-method": method, ...extra }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: meta } }) });
    return { status: r.status, j: await r.json().catch(() => null) };
  };
  const disc = await call("server/discover", {});
  if (disc.status !== 200 || !disc.j?.result?.supportedVersions?.includes("2026-07-28")) problems.push(`/mcp server/discover: HTTP ${disc.status}, ${JSON.stringify(disc.j).slice(0, 120)}`);
  else ok.push("/mcp server/discover");
  const stats = await call("tools/call", { name: "get_coin_stats", arguments: { symbol: "BTC" } }, { "mcp-name": "get_coin_stats" });
  const c = stats.j?.result?.structuredContent?.cite;
  if (stats.status !== 200 || !(c?.url === `https://cryptopriceticker.com/coin/btc/` && c.as_of)) problems.push(`/mcp 2026-07-28 tools/call cite: HTTP ${stats.status}, ${JSON.stringify(c || stats.j).slice(0, 120)}`);
  else ok.push("/mcp 2026-07-28 tools/call with cite");
} catch (e) { problems.push(`/mcp 2026-07-28: request failed (${e.message})`); }
await check("/.well-known/ai-catalog.json", { headers: { "content-type": /^application\/ai-catalog\+json/, "access-control-allow-origin": /^\*$/ }, body: /"url": "https:\/\/cryptopriceticker\.com\/mcp"/ });
for (const path of ["/mcp/server-card", "/.well-known/mcp/server-card.json"]) {
  await check(path, { headers: { "content-type": /^application\/json/, "access-control-allow-origin": /^\*$/ }, body: /"name": "io\.github\.usaflees\/cryptopriceticker"/ });
}
// Bell Brief edition from the Cloudflare cron Worker (functions/bell.js reads KV): 204 until the Worker and the
// BELL binding exist; once they do, JSON whose html is the home page section for the newest edition.
try {
  const r = await fetch(BASE + "/bell", { headers: { "user-agent": "cryptopriceticker-check/1.0" } });
  if (r.status === 204) ok.push("/bell (no Worker edition yet)");
  else {
    const j = r.status === 200 ? await r.json() : null, ed = j?.editions?.[0];
    if (!ed?.cutoff || !String(j.html).includes(`data-cutoff="${ed.cutoff}"`)) problems.push(`/bell: HTTP ${r.status}, not an edition with its html`);
    else ok.push(`/bell (${ed.id})`);
  }
} catch (e) { problems.push(`/bell: request failed (${e.message})`); }
await check("/.well-known/security.txt");
// The pages.dev copy of production must stay out of search results (rule in _headers).
if (IS_PROD) {
  try {
    const r = await fetch("https://cryptopriceticker.pages.dev/", { redirect: "manual", headers: { "user-agent": "cryptopriceticker-check/1.0" } });
    if (!/noindex/.test(r.headers.get("x-robots-tag") || "")) problems.push("cryptopriceticker.pages.dev: no X-Robots-Tag noindex (duplicate of the site can be indexed)");
    else ok.push("pages.dev noindex");
  } catch (e) { problems.push(`cryptopriceticker.pages.dev: request failed (${e.message})`); }
}
await check("/assets/app.min.js");
const sitemap = await check("/sitemap.xml", { body: /<urlset/ });
if (sitemap) {
  const n = (sitemap.match(/<loc>/g) || []).length;
  const expected = (sitemap.match(/\/coin\//g) || []).length === coins.length && (sitemap.match(/\/sector\//g) || []).length >= 1;
  if (!expected) problems.push(`/sitemap.xml: ${n} URLs; expected all ${coins.length} coin pages and the sector pages`);
}

console.log(`${BASE}: ${ok.length} checks passed, ${problems.length} problem(s)`);
for (const p of problems) console.log("PROBLEM " + p);
process.exit(problems.length ? 1 : 0);
