#!/usr/bin/env node
// Generates the static, crawlable parts of the site from assets/coins.js:
//   coin/<sym>/index.html   one page per coin (live data is filled in by assets/app.js)
//   sitemap.xml             home + every coin page
//   updates.xml             Atom feed of pages changed in the last 30 days (read as a sitemap; WebSub)
//   _redirects              old tickers (e.g. /coin/ton/ → /coin/gram/)
//   convert/index.html      the crypto converter page
//   heatmap/index.html      the live market heatmap page
//   market/index.html       the weekly market report, and market/feed.xml (scripts/lib/market-report.mjs)
//   index.html              the "Live price pages" link list between the coin-index markers
//                           and the "Crypto lists by sector" links between the sector-index markers
//   coin-icons/sprite.svg   every coin logo in one file (scripts/lib/sprite.mjs); its ?v= hash is
//                           stamped into assets/app.js (LOGO_SPRITE) and the static coin badges
//
//   node scripts/build-coin-pages.mjs
//
// Output is deterministic (dates come from CPT_COINS_UPDATED), so re-running without
// registry changes produces no diff. Coin pages for removed coins are deleted.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { ROOT, loadRegistry } from "./lib/registry.mjs";
import { loadComparePairs, comparePages, compareLinksHtml } from "./lib/compare-pages.mjs";
import { buildMarketReport, WEBSUB_HUB } from "./lib/market-report.mjs";
import { median } from "./lib/median.mjs";
import { buildSprite } from "./lib/sprite.mjs";
import { esc, usd, pctText, pctClass } from "./lib/format.mjs";
import { minifyCss } from "./lib/minify-css.mjs";
import { minifyJs } from "./lib/minify-js.mjs";
import { bellSection } from "./lib/bell-html.mjs";
import { historySections } from "./lib/history-sections.mjs";
if (process.argv.length > 2) { console.error("Unknown argument(s): " + process.argv.slice(2).join(" ") + "\nUsage: node scripts/build-coin-pages.mjs   (no options; regenerates pages, sitemap, _redirects, hashes)"); process.exit(1); }

const SITE = "https://cryptopriceticker.com";
const EXCHANGES = { CB: "Coinbase", BN: "Binance", KR: "Kraken" };
const PAIR = { CB: t => `${t}-USD`, BN: t => `${t}/USDT`, KR: t => `${t}/USD` };
const SECTOR_NAMES = {
  L1: "Layer 1", L2: "Layer 2", DePIN: "DePIN", AI: "AI", DeFi: "DeFi", RWA: "Real-world assets",
  Privacy: "Privacy", Gaming: "Gaming", Meme: "Memecoin", Stable: "Stablecoin"
};

const { coins, updated: registryUpdated } = loadRegistry();
// One file for every logo (one image request per page instead of one per coin). Stamp its hash into
// app.js before the cache-busting hashes below are computed, so app.js's own ?v= covers the change.
const SPRITE = buildSprite(ROOT, coins);
{
  const appJs = readFileSync(ROOT + "assets/app.js", "utf8");
  const next = appJs.replace(/\/coin-icons\/sprite\.svg\?v=[0-9a-f]+/, SPRITE);
  if (!next.includes(SPRITE)) throw new Error("assets/app.js: LOGO_SPRITE constant not found");
  if (next !== appJs) writeFileSync(ROOT + "assets/app.js", next);
}
const about = JSON.parse(readFileSync(ROOT + "content/coin-about.json", "utf8"));
// Sourced background for every coin: how it works, supply, key dates, sources (content/coin-profiles.json, see its _note).
const profiles = JSON.parse(readFileSync(ROOT + "content/coin-profiles.json", "utf8"));
// Stablecoin hub: who issues each one, since when, and how supply is set (the peg tables above only show prices).
function issuerTable(x, members) {
  if (x.slug !== "stablecoins") return "";
  const rows = members.filter(c => profiles.coins[c.sym]);
  if (rows.length < 2) return "";
  return `
    <section class="page-section" aria-labelledby="issuer-h">
      <h2 id="issuer-h">Who issues each stablecoin</h2>
      <div class="table-wrap" tabindex="0" role="region" aria-labelledby="issuer-cap">
        <table class="history-table">
          <caption id="issuer-cap">Issuer, launch date and supply rule of each stablecoin on this page</caption>
          <thead><tr><th scope="col" class="col-left">Coin</th><th scope="col" class="col-left">Issuer</th><th scope="col" class="col-left">Launched</th><th scope="col" class="col-left">Supply</th></tr></thead>
          <tbody>
            ${rows.map(c => { const p = profiles.coins[c.sym]; return `<tr><td class="col-left"><a href="/coin/${slug(c.sym)}/">${esc(shortName(c))}</a></td><td class="col-left">${esc(p.by)}</td><td class="col-left">${esc(p.launched)}</td><td class="col-left">${esc(p.supply || "—")}</td></tr>`; }).join("\n            ")}
          </tbody>
        </table>
      </div>
      <p class="disclaimer">Each coin page explains how its reserves or collateral work. Background checked ${longDate(profiles.checked)}.</p>
    </section>`;
}
// The coin's own part of its page: what it is, how it works, where new coins come from, dated events and the sources.
function profileHtml(c, name) {
  const p = profiles.coins[c.sym];
  if (!p) return "";
  const s = esc(c.sym);
  const facts = [["Launched", p.launched], ["Built by", p.by], ["Network", p.network], ["Supply rule", p.supply]].filter(f => f[1]);
  const li = items => items.join("\n        ");
  return `
      <h3>How ${name} works</h3>
      <p>${esc(p.text)}</p>
      <ul class="brand-rules">
        ${li(facts.map(([k, v]) => `<li><strong>${k}:</strong> ${esc(v)}</li>`))}
      </ul>${p.supplyText ? `
      <h3>${s} supply and issuance</h3>
      <p>${esc(p.supplyText)}</p>` : ""}${p.events?.length ? `
      <h3>${name} history: key dates</h3>
      <ul class="brand-rules">
        ${li(p.events.map(e => `<li><strong>${esc(e.when)}:</strong> ${esc(e.what)}</li>`))}
      </ul>` : ""}${p.sources?.length ? `
      <h3>Sources</h3>
      <ul class="brand-rules">
        ${li(p.sources.map(x => `<li><a href="${esc(x.url)}" rel="noopener">${esc(x.title)}</a></li>`))}
      </ul>` : ""}
      <p class="disclaimer">Checked against these sources on ${longDate(checkedOn(c))}. <a href="/about/#coin-backgrounds">How these backgrounds are written</a></p>`;
}
// Where a coin's circulating supply comes from: the project's own page (content/supply-overrides.json) or CoinLore.
const supplyChecks = JSON.parse(readFileSync(ROOT + "content/supply-overrides.json", "utf8")).coins;
function supplySource(c) {
  const o = supplyChecks[c.sym];
  if (!o) return `from <a href="https://www.coinlore.com/" rel="noopener">CoinLore</a>, which can lag the project's own count`;
  const host = new URL(o.sources[0]).hostname.replace(/^www\./, "");
  return `${esc(o.how || "from")} <a href="${esc(o.sources[0])}" rel="noopener">${esc(host)}</a>, as of ${longDate(o.asOf)}`;
}
// Verified entity links (Wikidata + English Wikipedia) for the JSON-LD "about" of coin pages; see the file's _note.
// "XRP (XRP)" reads as a typo: when a coin is named exactly like its ticker, show the name once.
// A renamed project reads "Gram (GRAM, formerly Toncoin)", not "Gram (formerly Toncoin) (GRAM)".
const nameSym = (name, sym) => {
  const was = name.match(/^(.*) \(formerly ([^)]+)\)$/);
  return was ? `${was[1]} (${sym}, formerly ${was[2]})` : name === sym ? name : `${name} (${sym})`;
};
// Names people still search for (Google autocomplete, 28 Dec 2026) that the registry name doesn't carry: titles and H1s say both.
const ALSO_KNOWN = { POL: "formerly MATIC", RENDER: "formerly RNDR", S: "formerly Fantom", WLD: "formerly Worldcoin", FET: "Fetch.ai" };
// One line per coin on what it is, for its meta description and key-facts line (content/coin-lines.json, see its _note).
const inShort = JSON.parse(readFileSync(ROOT + "content/coin-lines.json", "utf8")).coins;
for (const [sym, line] of Object.entries(inShort)) if (!coins.some(c => c.sym === sym) || line.length > 90) throw new Error(`content/coin-lines.json: ${sym} is not a tracked coin or its line is over 90 characters`);
const entities = JSON.parse(readFileSync(ROOT + "content/coin-entities.json", "utf8")).coins;
// Per-coin performance figures from scripts/fetch-coin-stats.mjs (optional).
const statsFile = existsSync(ROOT + "content/coin-stats.json") ? JSON.parse(readFileSync(ROOT + "content/coin-stats.json", "utf8")) : { coins: {} };
const stats = statsFile.coins;
// On-chain activity per coin from scripts/fetch-onchain.mjs (DefiLlama; optional, numbers and dates only).
const onchainFile = existsSync(ROOT + "content/onchain.json") ? JSON.parse(readFileSync(ROOT + "content/onchain.json", "utf8")) : { coins: {} };
const updated = [registryUpdated, statsFile.updated].filter(Boolean).sort().pop();
// A coin or sector page also changes when its written part does; each has its own check date.
const later = (...dates) => dates.filter(Boolean).sort().pop();
const checkedOn = c => profiles.coins[c.sym]?.checked || profiles.checked;
const coinDate = c => later(updated, checkedOn(c)), sectorDate = x => later(updated, x.checked);
// Bell Brief editions (scripts/build-bell.mjs), rendered on the home page.
const bellPath = ROOT + "content/bell.json";
const bell = existsSync(bellPath) ? JSON.parse(readFileSync(bellPath, "utf8")) : null;
// Hand- or agent-edited title/description/h1 per coin; validated by scripts/seo-lint.mjs.
const overrides = existsSync(ROOT + "content/seo-overrides.json") ? JSON.parse(readFileSync(ROOT + "content/seo-overrides.json", "utf8")) : {};
const byCap = [...coins].sort((a, b) => b.supply * b.price - a.supply * a.price);
const rankOf = new Map(byCap.map((c, i) => [c.sym, i + 1]));
const comparePairs = loadComparePairs(coins); // content/compare-pairs.json

const slug = sym => sym.toLowerCase();
const url = sym => `${SITE}/coin/${slug(sym)}/`;
const longDate = iso => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
// Sector hubs open with the answer to their own title, dated (SEO plan step 6, Dec 21: pages whose first paragraph
// answers the searcher's question, with a figure and a date, are the ones AI answers cite). Market caps are the
// build snapshot of the same date that the coin pages show.
const sectorLead = (x, members, totalCap) => {
  if (members.length < 3) return "";
  const cap = c => compact(c.price * c.supply * 1e6);
  const [a, b, c] = members;
  return `<p class="hero-fact">As of <time datetime="${updated}">${longDate(updated)}</time>, the largest ${esc(x.listNoun || x.noun)} by market cap are <a href="/coin/${slug(a.sym)}/">${esc(shortName(a))}</a> (${cap(a)}), <a href="/coin/${slug(b.sym)}/">${esc(shortName(b))}</a> (${cap(b)}) and <a href="/coin/${slug(c.sym)}/">${esc(shortName(c))}</a> (${cap(c)}). The ${members.length} tracked here are worth about ${compact(totalCap)} combined.</p>`;
};
// "If I invested $1,000 in <coin> a year ago": the answer in the HTML, from the stored 1-year change (close 365 days
// before asOf to asOf, scripts/fetch-coin-stats.mjs), so it doesn't depend on the Time Machine script (SEO plan, Dec 21).
const yearAgoLine = (st, n) => {
  if (!st || !(st.historyDays >= 365) || typeof st.change1y !== "number" || !st.asOf) return `<p class="tm-year">$1,000 a year ago: — (less than a year of daily closes stored for ${esc(n)}).</p>`;
  const from = new Date(Date.parse(st.asOf + "T00:00:00Z") - 365 * 86400e3).toISOString().slice(0, 10);
  const v = 1000 * (1 + st.change1y / 100);
  return `<p class="tm-year">$1,000 of ${esc(n)} bought at the <time datetime="${from}">${longDate(from)}</time> close was worth ${usd(v)} at the <time datetime="${st.asOf}">${longDate(st.asOf)}</time> close (${pctText(st.change1y)}, ${esc(st.source)} daily closes).</p>`;
};
const list = items => (items.length > 1 ? items.slice(0, -1).join(", ") + " and " + items[items.length - 1] : items[0] || "");

function compact(v, prefix = "$") {
  if (v >= 1e12) return prefix + (v / 1e12).toFixed(2) + "T";
  if (v >= 1e9) return prefix + (v / 1e9).toFixed(2) + "B";
  if (v >= 1e6) return prefix + (v / 1e6).toFixed(2) + "M";
  if (v >= 1e3) return prefix + (v / 1e3).toFixed(1) + "K";
  return prefix + v.toFixed(2);
}

// Converter (filled live by assets/app.js; FIATS must match the list there).
const FIATS = [["USD", "US dollar"], ["EUR", "Euro"], ["GBP", "British pound"], ["CAD", "Canadian dollar"], ["AUD", "Australian dollar"],
  ["JPY", "Japanese yen"], ["INR", "Indian rupee"], ["CHF", "Swiss franc"], ["CNY", "Chinese yuan"], ["KRW", "South Korean won"],
  ["BRL", "Brazilian real"], ["MXN", "Mexican peso"], ["TRY", "Turkish lira"], ["ZAR", "South African rand"], ["NGN", "Nigerian naira"],
  ["PHP", "Philippine peso"], ["SGD", "Singapore dollar"], ["HKD", "Hong Kong dollar"], ["AED", "UAE dirham"], ["PLN", "Polish złoty"]];
const RATE_COINS = ["BTC", "ETH", "SOL"]; // always streamed on coin pages
const num = v => +v.toPrecision(12);
function coinAmount(v, sym) {
  const digits = v >= 100000 ? 0 : v >= 1000 ? 2 : v >= 1 ? 6 : Math.min(10, 5 - Math.floor(Math.log10(v)));
  return v.toLocaleString("en-US", { maximumFractionDigits: digits }) + " " + sym;
}
// lean (coin pages): each select ships with only its selected option, and the full list sits once in a <template>
// that app.js copies in. The same 58 options repeated on 114 coin pages were their largest block of shared text.
function converterHtml(coinList, from, to, seedOut, lean = false) {
  const all = selected => `<optgroup label="Cryptocurrencies">${coinList.map(c => `<option value="${esc(c.sym)}"${c.sym === selected ? " selected" : ""}>${esc(c.sym)} · ${esc(shortName(c))}</option>`).join("")}</optgroup>` +
    `<optgroup label="Currencies">${FIATS.map(([f, n]) => `<option value="${f}"${f === selected ? " selected" : ""}>${f} · ${esc(n)}</option>`).join("")}</optgroup>`;
  const label = code => { const c = coinList.find(x => x.sym === code), f = FIATS.find(x => x[0] === code); return `${esc(code)} · ${esc(c ? shortName(c) : f ? f[1] : code)}`; };
  const options = selected => lean ? `<option value="${esc(selected)}" selected>${label(selected)}</option>` : all(selected);
  return `${lean ? `<template id="cvOpts">${all(null)}</template>
        ` : ""}<div class="converter is-stale" id="converter">
        <div class="conv-side">
          <label class="metric-label" for="cvA">Amount</label>
          <div class="conv-field"><input id="cvA" type="number" inputmode="decimal" step="any" min="0" value="1" />
          <select id="cvFrom"${lean ? ' class="cv-fixed"' : ""} aria-label="Convert from">${options(from)}</select></div>
        </div>
        <button type="button" class="conv-swap" data-action="cv-swap" aria-label="Swap the two currencies">⇄</button>
        <div class="conv-side">
          <label class="metric-label" for="cvB">Converted to</label>
          <div class="conv-field"><input id="cvB" type="number" inputmode="decimal" step="any" min="0" value="${seedOut}" />
          <select id="cvTo"${lean ? ' class="cv-fixed"' : ""} aria-label="Convert to">${options(to)}</select></div>
        </div>
        <p class="conv-rate"><strong id="cvRate" aria-live="polite">1 ${esc(from)} = ${seedOut ? usd(seedOut) : "…"}</strong> <span id="cvInverse"></span></p>
      </div>`;
}
function conversionTables(c) {
  const p = c.price, s = esc(c.sym);
  const amounts = p >= 1000 ? [0.001, 0.01, 0.05, 0.1, 0.5, 1, 5, 10] : p >= 1 ? [1, 5, 10, 25, 50, 100, 500, 1000]
    : p >= 0.01 ? [10, 100, 500, 1000, 5000, 10000, 50000, 100000] : [10000, 100000, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11];
  const dollars = [1, 10, 50, 100, 500, 1000, 5000, 10000];
  const fwd = amounts.map(a => `<tr><td class="col-left">${a.toLocaleString("en-US", { maximumFractionDigits: 3 })} ${s}</td><td data-cv-amt="${a}">${usd(num(a * p))}</td></tr>`).join("\n            ");
  const rev = dollars.map(d => `<tr><td class="col-left" data-cv-label="${d}">${d.toLocaleString("en-US")} USD</td><td data-cv-amt="${d}" data-cv-dir="rev">${coinAmount(d / p, s)}</td></tr>`).join("\n            ");
  return `<div class="conv-tables">
        <table class="history-table conv-table">
          <caption>${s} to <span data-cv-other>USD</span></caption>
          <thead><tr><th scope="col" class="col-left">${s}</th><th scope="col"><span data-cv-other>USD</span></th></tr></thead>
          <tbody>
            ${fwd}
          </tbody>
        </table>
        <table class="history-table conv-table">
          <caption><span data-cv-other>USD</span> to ${s}</caption>
          <thead><tr><th scope="col" class="col-left"><span data-cv-other>USD</span></th><th scope="col">${s}</th></tr></thead>
          <tbody>
            ${rev}
          </tbody>
        </table>
      </div>`;
}

// Coin badge: the coin's logo or its ticker. Badges in tables come from coin-icons/sprite.svg (see
// scripts/lib/sprite.mjs) and load lazily; a coin page's own logo loads eagerly from its ~1 KB file, so a
// first visit doesn't download the whole sprite for one logo.
const avatarHtml = (c, eager = false) => c.logo
  ? `<span class="coin-avatar has-logo" aria-hidden="true"><img${c.mono ? ` class="mono-${c.mono}"` : ""} src="${eager ? `/coin-icons/${slug(c.sym)}.svg` : `${SPRITE}#c-${slug(c.sym)}`}" alt="" width="20" height="20"${eager ? "" : ' loading="lazy"'} decoding="async" /></span>`
  : `<span class="coin-avatar" aria-hidden="true">${esc(c.sym.slice(0, 4))}</span>`;

// Three themes since Nov 28 (theme-init.js maps the old names). The build syncs these buttons into hand-written pages too.
const THEMES = [["light", "Light (brand)"], ["kali", "Kali style (dark blue)"], ["parrot", "Parrot style (dark teal)"]];
// Browser toolbar colour on dark devices: the Kali style background, which those devices get by default.
const DARK_BAR = "#0b0f17";
const themeButtons = THEMES.map(([t, label]) => `<button type="button" class="theme-btn" data-action="theme" data-theme-val="${t}" title="${label}" aria-label="Theme: ${label}"><span class="swatch sw-${t}"></span></button>`).join("");
const currencyButtons = [["USD", "$"], ["BTC", "₿"], ["ETH", "Ξ"], ["SOL", "◎"]]
  .map(([c, s]) => `<button type="button" class="btn-toggle" data-action="curr" data-curr="${c}" aria-label="Prices in ${c}">${s}</button>`).join("");
const fiatSelect = `<select class="fiat-select" aria-label="Prices in another currency"><option value="">Fiat</option><option value="EUR">€ EUR</option><option value="GBP">£ GBP</option><option value="CAD">C$ CAD</option><option value="AUD">A$ AUD</option><option value="JPY">¥ JPY</option><option value="INR">₹ INR</option><option value="BRL">R$ BRL</option><option value="KRW">₩ KRW</option></select>`;

// Sector hubs (content/sectors.json) — a coin's breadcrumb points to the hub of its first sector.
const sectors = JSON.parse(readFileSync(ROOT + "content/sectors.json", "utf8"));
const sectorOf = key => sectors.find(x => x.keys.includes(key));
const sectorUrl = x => `${SITE}/sector/${x.slug}/`;
// og:image tags for a page's own share image (scripts/build-og-images.cjs), or the site-wide one until it is rendered.
const ogImage = file => existsSync(ROOT + file)
  ? `<meta property="og:image" content="${SITE}/${file}" />\n  <meta property="og:image:width" content="1200" />\n  <meta property="og:image:height" content="630" />`
  : `<meta property="og:image" content="${SITE}/og-image.jpg" />`;

// Same header as index.html: brand, link home, live-feed status, currency and menu.
// Coin pages: a bar of links to the page's tools (sticky on wider screens). Every coin page has all of them.
// #price-alert opens the alert box (assets/app.js initCoinPage).
const TOOL_LINKS = [["price-alert", "Price alert"], ["ex-h", "Exchanges"], ["about-h", "About"], ["spikes-h", "Spike check"], ["flow-h", "Buy vs sell"], ["depth-h", "Slippage"], ["walls-h", "Order book"],
  ["moves-h", "By hour"], ["moment-h", "Any minute"], ["tm-h", "What if"], ["claim-h", "Fact-check"], ["conv-h", "Convert"]]
  .map(([id, label]) => `<a href="#${id}"${id === "price-alert" ? ' data-action="show-alert"' : ""}>${label}</a>`).join("");

function topbar(withFeeds, withCurrency = withFeeds) {
  return `<header class="topbar">
    <a class="topbar-brand" href="/" aria-label="CryptoPriceTicker home"><img class="brand-logo" src="/brand/mark.svg" width="34" height="34" alt="" /><span class="brand-word">CryptoPriceTicker</span></a>
    <a class="topbar-link" href="/">← All prices</a>
    <div class="search-box quick-search">
      <span class="search-icon" aria-hidden="true">🔍</span>
      <input type="search" id="quickSearch" placeholder="Search coins…" aria-label="Search coins" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="quickResults" />
      <kbd class="search-kbd" aria-hidden="true">/</kbd>
      <ul class="quick-results" id="quickResults" role="listbox" aria-label="Matching coins" hidden></ul>
    </div>
    <div class="topbar-actions">${withFeeds ? `
      <details class="pop live-pop">
        <summary aria-label="Live feed status"><span class="pulse-dot" aria-hidden="true"></span><span class="hide-mobile">Live</span></summary>
        <div class="pop-panel" role="group" aria-label="Exchange feeds">
          <p class="pop-title">Streaming from the exchanges</p>
          <p><span class="feed-badge" id="badgeCB">CB: INIT</span> Coinbase</p>
          <p><span class="feed-badge" id="badgeBN">BN: INIT</span> Binance</p>
          <p><span class="feed-badge" id="badgeKR">KR: INIT</span> Kraken</p>
        </div>
      </details>
` : ""}${withCurrency ? `
      <div class="btn-group" role="group" aria-label="Price currency">${currencyButtons}</div>
      ${fiatSelect}` : ""}
      <details class="pop menu-pop">
        <summary aria-label="Menu">☰</summary>
        <div class="pop-panel menu-list">
          <p class="pop-title">Theme</p>
          <div class="theme-switcher" role="group" aria-label="Colour theme">${themeButtons}</div>
          <button type="button" class="menu-item" data-action="open-widget">🧩 Get a free website widget</button>
          <a class="menu-item" href="/widgets/">📐 Widget gallery &amp; docs</a>
          <a class="menu-item" href="/#tools">✨ Tools most sites don't have</a>
          <a class="menu-item" href="/heatmap/">🟩 Market heatmap</a>
          <a class="menu-item" href="/market/">📰 Weekly market report</a>
          <a class="menu-item" href="/compare/">⚖️ Compare coins</a>
          <a class="menu-item" href="/race/">🏁 Coin Race</a>
          <a class="menu-item" href="/convert/">🔁 Crypto converter</a>
          <a class="menu-item" href="/about/">ℹ️ About &amp; data sources</a>
        </div>
      </details>
    </div>
  </header>`;
}

const shortName = c => c.name.replace(/\s*\(formerly [^)]+\)/, "");
const firstFit = (options, max) => options.find(o => o.length <= max) || options[options.length - 1];
const monthName = ym => new Date(ym + "-01T00:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

// Plain, data-derived sentences (no generated prose): what the numbers say, with dates. The close and the change over the
// year are in the key-facts line at the top of the page, so they aren't repeated here.
function performanceSummary(c, st) {
  const n = esc(shortName(c));
  const parts = [], more = [];
  const fullYear = st.historyDays >= 365;
  if (c.sectors.includes("Stable")) {
    parts.push(`Over the past ${fullYear ? "year" : st.historyDays + " days"}, ${n} closed between ${usd(st.low52w)} and ${usd(st.high52w)} per day, a range of ${(((st.high52w - st.low52w) / st.low52w) * 100).toFixed(2)}% around its US-dollar peg.`);
  } else {
    parts.push(fullYear
      ? `${n}'s 52-week high is ${usd(st.high52w)}, set on ${longDate(st.high52wDate)}, and its 52-week low is ${usd(st.low52w)}, set on ${longDate(st.low52wDate)} (daily closes).`
      : `In the ${st.historyDays} days of data available on ${st.source}, ${n}'s highest daily close was ${usd(st.high52w)} on ${longDate(st.high52wDate)} and its lowest was ${usd(st.low52w)} on ${longDate(st.low52wDate)}.`);
    const sr = sectorRank(c);
    if (sr) parts.push(`Its change over one year ranks ${ordinal(sr.rank)} of the ${sr.total} <a href="/sector/${sr.hub.slug}/">${esc(sr.hub.noun)}</a> tracked here with a full year of data.`);
    if (typeof st.volatility30d === "number") parts.push(`Its 30-day volatility, a measure of how widely the price swings, was ${st.volatility30d}% when scaled to a full year.`);
    // Second short paragraph: monthly extremes, ties to Bitcoin and the largest fall.
    const ext = monthExtremes(st);
    if (ext) more.push(`In the last 12 months its best full month was ${monthName(ext.best.month)} (${pctText(ext.best.change)}) and its worst was ${monthName(ext.worst.month)} (${pctText(ext.worst.change)}).`);
    if (typeof st.corrBtc90d === "number") more.push(`Over the last 90 days its daily moves ${corrPhrase(st.corrBtc90d)} (correlation ${st.corrBtc90d.toFixed(2)}, where 1 means moving in step).`);
    if (typeof st.maxDrawdown1y === "number" && st.maxDrawdown1y <= -1) more.push(`Its largest fall within the year (drawdown) was ${Math.abs(st.maxDrawdown1y).toFixed(1)}%, from the close on ${longDate(st.maxDrawdownFrom)} to the one on ${longDate(st.maxDrawdownTo)}.`);
    // A new paragraph can't open on a bare "its": name the coin in its first sentence.
    if (more.length) more[0] = more[0].replace(/^Its /, `${n}'s `).replace(/^Over the last 90 days its /, `Over the last 90 days ${n}'s `).replace(/^In the last 12 months its /, `In the last 12 months ${n}'s `);
  }
  return parts.join(" ") + (more.length ? `</p>\n      <p class="prose">${more.join(" ")}` : "");
}

// 1-year rank among coins whose primary sector is the same (needs 3+ coins with a full year of data).
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
function sectorRank(c) {
  const key = c.sectors[0], hub = sectorOf(key);
  if (!hub || c.sectors.includes("Stable")) return null;
  const peers = coins.filter(o => o.sectors[0] === key && stats[o.sym]?.change1y != null && stats[o.sym].historyDays >= 365)
    .sort((a, b) => stats[b.sym].change1y - stats[a.sym].change1y);
  const rank = peers.indexOf(c) + 1;
  return rank && peers.length >= 3 ? { hub, rank, total: peers.length } : null;
}

const corrPhrase = r => (r >= 0.8 ? "were very closely tied to Bitcoin's" : r >= 0.6 ? "were closely tied to Bitcoin's" : r >= 0.3 ? "were loosely tied to Bitcoin's" : r > -0.3 ? "were largely independent of Bitcoin's" : "tended to go the opposite way to Bitcoin's");
// Claim Check box (assets/claim-box.js, assets/claim.js; answers come from /mcp check_price_claim and the stored
// daily closes). The same markup is hand-copied into index.html (home, no data-sym): keep the two alike.
// Every answer row is in the HTML with "—" from the start, so an answer never moves the page.
const claimBox = (ex1, ex2, sym) => `    <section class="page-section tm claim" id="claim" aria-labelledby="claim-h" data-lazy-script="/assets/claim-box.js" data-core="/assets/claim.js"${sym ? ` data-sym="${sym}"` : ""}>
      <h2 id="claim-h">${sym ? `Fact-check a claim about the ${esc(sym)} price` : "Fact-check a crypto price claim"}</h2>
      <form class="tm-form claim-form" id="claimForm">
        <label for="claimText">Claim about a past price move<input id="claimText" type="text" maxlength="300" autocomplete="off" spellcheck="false" placeholder="${esc(ex1)}" required /></label>
        <button type="submit" class="action-btn btn-accent">Check</button>
      </form>
      <div class="claim-out" id="claimOut" aria-live="polite">
        <p class="claim-verdict" id="claimVerdict">—</p>
        <p class="tm-line claim-read" id="claimRead">Try “${esc(ex1)}” or “${esc(ex2)}”. The answer is True, False or Depends on the start date, from stored daily closes (UTC).</p>
        <table class="history-table claim-table"><caption class="sr-only">Closes the answer uses</caption><tbody>
          <tr><th scope="row">Start close</th><td id="claimStart">—</td></tr>
          <tr><th scope="row">End close</th><td id="claimEnd">—</td></tr>
          <tr><th scope="row" id="claimMetricName">Change</th><td id="claimMetric">—</td></tr>
          <tr><th scope="row">Source</th><td id="claimSource">—</td></tr>
        </tbody></table>
        <p class="tm-line claim-range" id="claimRange">Cherry-pick check: the same claim from every start date up to 15 days either side.</p>
      </div>
      <p class="disclaimer">Past daily closes only, read by fixed rules, not AI. Not checked: events such as halvings, price levels, comparisons between coins, other currencies.</p>
    </section>`;

const history = historySections({ byCap, stats, sectors, sectorOf, esc, usd, pctText, pctClass, longDate, shortName, nameSym, slug });

// Best and worst complete calendar month (the month of the latest close is still running).
function monthExtremes(st) {
  const full = (st.monthly || []).filter(m => m.change !== null && m.change !== undefined && m.month < st.asOf.slice(0, 7));
  if (full.length < 3) return null;
  const sorted = full.slice().sort((a, b) => b.change - a.change);
  return { best: sorted[0], worst: sorted[sorted.length - 1] };
}

// Answer-first line under the live price: the page's key, dated facts in plain text, so readers,
// search engines and AI fetchers (which mostly don't run JavaScript) see real numbers first.
function keyFacts(c, st, rank, total) {
  if (!st) return "";
  const when = `<time datetime="${st.asOf}">${longDate(st.asOf)}</time>`;
  const said = [`${esc(shortName(c))} closed at ${usd(st.close)} on ${when} (${esc(st.source)} daily close).`];
  const span = st.historyDays >= 365 ? "year" : `${st.historyDays} days`;
  if (c.sectors.includes("Stable")) {
    said.push(`Over the past ${span} its farthest daily close from $1.00 was ${(Math.max(Math.abs(st.low52w - 1), Math.abs(st.high52w - 1)) * 100).toFixed(2)}% away.`);
  } else {
    const fromHigh = ((st.close - st.high52w) / st.high52w) * 100;
    const high = `${st.historyDays >= 365 ? "52-week" : `${st.historyDays}-day`} high`;
    said.push(`That is ${[
      st.change1y !== null && `${Math.abs(st.change1y).toFixed(1)}% ${st.change1y >= 0 ? "higher" : "lower"} than a year earlier`,
      Math.abs(fromHigh) < 0.5 ? `at its ${high}` : `${Math.abs(fromHigh).toFixed(1)}% below its ${high} of ${usd(st.high52w)}`
    ].filter(Boolean).join(" and ")}.`);
  }
  said.push(`It ranks #${rank} by market cap of the ${total} coins tracked here.`);
  if (inShort[c.sym]) said.push(`<strong>${esc(c.sym)} in short:</strong> ${esc(inShort[c.sym])}`);
  return `<p class="hero-facts">${said.join(" ")}</p>`;
}

function statsSection(c, st) {
  if (!st) return "";
  const s = esc(c.sym);
  const cell = (label, v) => `<div class="metric-box"><div class="metric-label">${label}</div><div class="metric-val"><span class="chg-pill ${pctClass(v)}">${pctText(v)}</span></div></div>`;
  const rows = st.monthly.slice().reverse().map(m =>
    `<tr><td class="col-left">${monthName(m.month)}</td><td>${usd(m.close)}</td><td><span class="chg-pill ${pctClass(m.change)}">${pctText(m.change)}</span></td></tr>`).join("\n          ");
  return `
    <section class="page-section" aria-labelledby="perf-h">
      <h2 id="perf-h">${c.sectors.includes("Stable") ? `${s} peg and 52-week price range` : `${s} price performance and 52-week range`}</h2>
      <p class="prose">${performanceSummary(c, st)}</p>
      <div class="stat-grid">
        ${cell("7 days", st.change7d)}
        ${cell("30 days", st.change30d)}
        ${cell("90 days", st.change90d)}
        ${cell("1 year", st.change1y)}
        <div class="metric-box"><div class="metric-label">52-week high</div><div class="metric-val">${usd(st.high52w)}</div><div class="metric-label">${longDate(st.high52wDate)}</div></div>
        <div class="metric-box"><div class="metric-label">52-week low</div><div class="metric-val">${usd(st.low52w)}</div><div class="metric-label">${longDate(st.low52wDate)}</div></div>
        ${typeof st.corrBtc90d === "number" && !c.sectors.includes("Stable") ? `<div class="metric-box"><div class="metric-label">Correlation with BTC</div><div class="metric-val">${st.corrBtc90d.toFixed(2)}</div><div class="metric-label">90 days, daily moves</div></div>` : ""}
      </div>
      <h3>${s} monthly returns and closing prices</h3>
      <div class="table-wrap">
        <table class="history-table">
          <caption class="sr-only">${esc(shortName(c))} month-end closing price in USD and monthly change</caption>
          <thead><tr><th scope="col" class="col-left">Month</th><th scope="col">Close (USD)</th><th scope="col">Change</th></tr></thead>
          <tbody>
          ${rows}
          </tbody>
        </table>
      </div>
      <p class="disclaimer" style="margin-top:8px">Daily closes (UTC) from ${st.source}, as of ${longDate(st.asOf)}. Updated weekly.${c.sectors.includes("Stable") ? ` Every stablecoin's 52-week range is compared in the <a href="/market/#stablecoin-pegs">stablecoin peg check</a>.` : st.historyDays >= 365 ? ` See how ${s} ranks against every other coin in the <a href="/market/#year">year rankings</a>.` : ""}</p>
      <p class="disclaimer" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">Quoting these figures? Please link this page and give the date. <textarea class="sync-input cite-text" rows="4" id="citeText" readonly aria-label="Citation for these figures">${esc(`CryptoPriceTicker.com, "${nameSym(shortName(c), c.sym)} price statistics", daily closes to ${longDate(st.asOf)}, ${SITE}/coin/${slug(c.sym)}/`)}</textarea><button type="button" class="action-btn" data-action="copy" data-target="citeText" data-msg="📋 Citation copied.">📋 Copy citation</button></p>
    </section>`;
}

// Where a coin's network goes by another name than the coin.
const NETWORK_LABEL = { BNB: "BNB Chain", OKB: "X Layer", WLD: "World Chain", OP: "OP Mainnet", GRAM: "TON" };
// $48.7 billion, $100.8 million, $512,000: the size of the number, not its last dollar.
function bigUsd(v) {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(v >= 1e11 ? 0 : 1)} billion`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(v >= 1e8 ? 0 : 1)} million`;
  return "$" + Math.round(v).toLocaleString("en-US");
}
const updown = (v, span) => `${v >= 0 ? "up" : "down"} ${Math.abs(v).toFixed(1)}% ${span}`;
const isNum = v => typeof v === "number" && Number.isFinite(v);
const isDay = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

// "On-chain activity": figures DefiLlama measures for the coin's network or app. Nothing renders without fresh
// data (no fake data), and every value is checked to be a number or ISO date here before it reaches the page.
// Below $1 million a network's or app's figures are too small to say anything about the coin (DefiLlama tracks only a
// sliver of some networks, such as Cosmos Hub or Bittensor), so the section is left out rather than shown near zero.
const ONCHAIN_MIN = 1e6;
const big = v => isNum(v) && v >= ONCHAIN_MIN; // each figure shown must clear the same floor
function onchainSection(c, oc) {
  if (!oc || !isDay(oc.asOf) || Date.parse(updated) - Date.parse(oc.asOf) > 35 * 86400e3) return "";
  const hasTvl = big(oc.tvl), hasFees = big(oc.fees30d);
  if (!hasTvl && !(oc.kind === "protocol" && hasFees)) return "";
  const s = esc(c.sym), n = esc(shortName(c)), when = `<time datetime="${oc.asOf}">${longDate(oc.asOf)}</time>`;
  const box = (label, val, sub = "") => `<div class="metric-box"><div class="metric-label">${label}</div><div class="metric-val">${val}</div>${sub ? `<div class="metric-label">${sub}</div>` : ""}</div>`;
  const pill = v => `<span class="chg-pill ${pctClass(v)}">${pctText(v)}</span>`;
  const cells = hasTvl ? [box("Value locked (TVL)", bigUsd(oc.tvl))] : [];
  const said = [];
  let note;
  if (oc.kind === "network") {
    const net = esc(NETWORK_LABEL[c.sym] || shortName(c));
    const moves = [isNum(oc.tvlChange30d) && updown(oc.tvlChange30d, "over 30 days"), isNum(oc.tvlChange1y) && updown(oc.tvlChange1y, "over a year")].filter(Boolean);
    said.push(`As of ${when}, apps on ${/network$/i.test(net) ? net : `the ${net} network`} held ${bigUsd(oc.tvl)} of users' deposits. That figure, called total value locked (TVL), is ${moves.length ? moves.join(" and ") : "measured by DefiLlama"}.`);
    if (isNum(oc.tvlChange30d)) cells.push(box("TVL, 30 days", pill(oc.tvlChange30d)));
    if (isNum(oc.tvlChange1y)) cells.push(box("TVL, 1 year", pill(oc.tvlChange1y)));
    if (isNum(oc.tvlAth) && isDay(oc.tvlAthDate)) {
      const below = ((oc.tvlAth - oc.tvl) / oc.tvlAth) * 100;
      said.push(below < 0.5 ? `The ${bigUsd(oc.tvl)} is the highest DefiLlama has recorded for the network.` : `It is ${below >= 99.5 ? "more than 99" : below.toFixed(0)}% below the highest DefiLlama has recorded, ${bigUsd(oc.tvlAth)} on ${longDate(oc.tvlAthDate)}.`);
      cells.push(box("Record TVL", bigUsd(oc.tvlAth), longDate(oc.tvlAthDate)));
    }
    if (big(oc.stablecoins)) {
      said.push(`${bigUsd(oc.stablecoins)} of dollar stablecoins are held on ${net}.`);
      cells.push(box("Stablecoins on the network", bigUsd(oc.stablecoins)));
    }
    if (big(oc.dex30d)) {
      said.push(`Its decentralized exchanges handled ${bigUsd(oc.dex30d)} of trades in the last 30 days${isNum(oc.dexChange30d) ? `, ${updown(oc.dexChange30d, "on the 30 days before")}` : ""}.`);
      cells.push(box("DEX volume, 30 days", bigUsd(oc.dex30d), isNum(oc.dexChange30d) ? `${pctText(oc.dexChange30d)} on the previous 30` : ""));
    }
    note = `TVL counts tokens that users have deposited in apps on ${net}; it is not ${s}'s market cap.`;
  } else if (oc.kind === "protocol") {
    if (hasTvl) said.push(`As of ${when}, ${n}'s contracts held ${bigUsd(oc.tvl)} of users' deposits (total value locked, or TVL).`);
    if (hasFees) {
      const kept = !big(oc.revenue30d) ? "" : oc.revenue30d >= oc.fees30d ? ", all of which DefiLlama counts as protocol revenue"
        : `, of which ${bigUsd(oc.revenue30d)} (${((oc.revenue30d / oc.fees30d) * 100).toFixed(0)}%) was kept by the protocol as revenue`;
      said.push(hasTvl ? `Over the last 30 days its users paid ${bigUsd(oc.fees30d)} in fees${kept}.`
        : `In the 30 days to ${when}, users of ${n} paid ${bigUsd(oc.fees30d)} in fees${kept}.`);
      cells.push(box("Fees, 30 days", bigUsd(oc.fees30d)));
      if (big(oc.revenue30d)) cells.push(box("Revenue, 30 days", bigUsd(oc.revenue30d)));
    }
    if (big(oc.fees1y)) {
      said.push(`Fees over the past year came to ${bigUsd(oc.fees1y)}.`);
      cells.push(box("Fees, 1 year", bigUsd(oc.fees1y)));
    }
    note = [hasTvl && `TVL counts users' deposits in ${n}'s contracts; it is not ${s}'s market cap.`, hasFees && big(oc.revenue30d) && "Revenue is the part of fees the protocol keeps, as DefiLlama measures it."].filter(Boolean).join(" ");
  } else return "";
  return `
    <section class="page-section" aria-labelledby="chain-h">
      <h2 id="chain-h">${s} on-chain activity</h2>
      <p class="prose">${said.join(" ")}</p>
      <div class="stat-grid">
        ${cells.join("\n        ")}
      </div>
      <p class="disclaimer" style="margin-top:8px">Figures from <a href="https://defillama.com/" rel="noopener">DefiLlama</a>, as of ${longDate(oc.asOf)}. Updated weekly.${note ? ` ${note}` : ""}</p>
    </section>`;
}

// "Similar projects": ranked neighbours from content/similar-coins.json (scripts/similar-coins.mjs, embeddings made
// at build time). No file, or no entry for a coin, means no such list on that page; nothing is guessed in its place.
const similarFile = existsSync(ROOT + "content/similar-coins.json") ? JSON.parse(readFileSync(ROOT + "content/similar-coins.json", "utf8")) : {};
const similarOf = c => (Array.isArray(similarFile.coins?.[c.sym]) ? similarFile.coins[c.sym] : [])
  .map(s => coins.find(o => o.sym === s)).filter(o => o && o !== c);

function relatedCoins(c) {
  const primary = c.sectors[0];
  const same = byCap.filter(o => o.sym !== c.sym && o.sectors.includes(primary)).slice(0, 8);
  // Up to 6, leaving out coins already linked in the sector list, so each list adds new links.
  const similar = similarOf(c).filter(o => !same.includes(o)).slice(0, 6);
  const i = byCap.indexOf(c);
  const nearby = byCap.slice(Math.max(0, i - 3), i + 4).filter(o => o !== c && !similar.includes(o));
  const top = byCap.filter(o => o.sym !== c.sym && !same.includes(o) && !similar.includes(o) && !nearby.includes(o)).slice(0, Math.max(4, 12 - same.length));
  return { primary, same, similar, nearby, top };
}

// Price at any moment, list mode (assets/pricelist.js): inside the Time Machine box, closed until opened. Only for
// coins with a Coinbase, Binance or Kraken feed; Coinbase first, as it prices in US dollars.
function priceList(c) {
  const ex = ["CB", "BN", "KR"].filter(f => c.feeds.includes(f));
  if (!ex.length) return "";
  const s = c.sym;
  return `
      <details class="plist" id="plist">
        <summary>Prices for a list of dates and times (CSV for your records)</summary>
        <form class="tm-form" id="plistForm" data-lazy-skip>
          <label for="plistLines" class="plist-lines">One per line, up to 50: a date, or a date and time, then an optional ${s} amount
            <textarea id="plistLines" rows="6" spellcheck="false" autocomplete="off" placeholder="2025-11-27&#10;2025-11-27 14:32, 0.25&#10;2026-03-14T09:05:00Z"></textarea></label>
          <label for="plistZone">Times are in<select id="plistZone"><option value="local">Your time zone</option><option value="utc">UTC</option></select></label>
          <label for="plistEx">Exchange<select id="plistEx">${ex.map(f => `<option value="${f}">${EXCHANGES[f]}${f === "BN" ? " (USDT)" : ""}</option>`).join("")}</select></label>
          <button type="submit" class="action-btn btn-accent">Look up</button>
        </form>
        <div class="tm-out plist-out" id="plistOut" aria-live="polite"><p class="tm-msg">A time gets its one-minute ${s} price, a date alone the UTC day's close, from the exchange you pick. A time with Z or an offset (+01:00) is read as written. Nothing is sent anywhere but the exchange's public price API.</p></div>
        <p class="plist-save" id="plistSave" hidden><button type="button" class="action-btn" id="plistCsv">⬇ Download CSV</button></p>
      </details>`;
}

function coinPage(c) {
  const s = esc(c.sym);
  const name = esc(c.name);
  const mcap = c.price * c.supply * 1e6;
  const exNames = c.feeds.map(f => EXCHANGES[f]);
  const pairs = c.feeds.map(f => `${EXCHANGES[f]} (${PAIR[f](c.tickers?.[f] || c.sym)})`);
  const { primary, same, similar, nearby, top } = relatedCoins(c);
  const st = stats[c.sym];
  const o = overrides[c.sym] || {};
  const stable = c.sectors.includes("Stable");
  const hub = sectorOf(c.sectors[0]);
  const n = shortName(c);
  // Titles skip the brand suffix: Google shows the site name separately, and ≤60 chars avoids truncation.
  // A renamed project keeps its old name in the title and H1. FET's full name leaves no room for Fetch.ai, the name
  // people type, so its title says "ASI Alliance", the alliance's own short form.
  const full = ALSO_KNOWN[c.sym] ? `${n} (${c.sym}, ${ALSO_KNOWN[c.sym]})` : nameSym(c.name, c.sym);
  const short = c.sym === "FET" ? full.replace(n, "ASI Alliance") : full;
  const title = o.title || firstFit([
    ...(stable ? [`${short} Price Today in USD: Live Chart & Peg`, `${short} Price Today: Live Chart & Peg`] : []),
    `${short} Price Today in USD: Live Chart`,
    ...(short === nameSym(n, c.sym) ? [`${short} Price Today & Live Chart`] : []),
    `${short} Price Today in USD`,
    `${short} Price Today`
  ], 60);
  // Google asks for descriptions that describe the page, not one sentence with the name swapped, so each ends with what
  // is true only of that coin.
  const line = inShort[c.sym] || "";
  const has = stable ? "chart, peg history and supply" : "chart, 52-week range and supply";
  const description = o.description || firstFit([
    `${short} price today in USD, live from ${list(exNames)}: ${has}. ${line}`,
    `${short} price today in USD: live ${has}. ${line}`,
    `${short} price today in USD, with a live chart. ${line}`,
    `${short} price today in USD. ${line}`
  ].map(t => t.trim()), 160);
  const h1 = o.h1 || `${full} price today in USD`;
  const supplyText = c.supply >= 1000 ? compact(c.supply * 1e6, "") : (c.supply * 1e6).toLocaleString("en-US", { maximumFractionDigits: 0 });
  const relatedLinks = arr => arr.map(o => `<a href="/coin/${slug(o.sym)}/">${esc(o.sym)} <span>${esc(o.name)}</span></a>`).join("\n          ");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": url(c.sym),
        url: url(c.sym),
        name: title,
        description,
        dateModified: coinDate(c),
        isPartOf: { "@id": `${SITE}/#website` },
        about: { "@type": "Thing", name: c.name, alternateName: c.sym, ...(entities[c.sym] ? { sameAs: [entities[c.sym].wikidata, entities[c.sym].wikipedia] } : {}) }
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Live crypto prices", item: `${SITE}/` },
          ...(hub ? [{ "@type": "ListItem", position: 2, name: hub.name, item: sectorUrl(hub) }] : []),
          { "@type": "ListItem", position: hub ? 3 : 2, name: nameSym(c.name, c.sym), item: url(c.sym) }
        ]
      }
    ]
  };

  return `<!DOCTYPE html>
<!-- Generated by scripts/build-coin-pages.mjs from assets/coins.js — edit those, not this file. -->
<html lang="en" data-theme="kali">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${url(c.sym)}" />
  <meta name="theme-color" content="${DARK_BAR}" media="(prefers-color-scheme: dark)" />
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
  <meta name="color-scheme" content="dark light" />
  <meta name="cpt-agent" content="/assets/agent.js" />
  <meta name="cpt-ondevice" content="/assets/ondevice.js" />
  <meta name="cpt-push" content="/assets/push.js" />
  <link rel="icon" href="/favicon.ico" sizes="32x32" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <link rel="preload" href="/assets/app.css" as="style" />
  <link rel="preconnect" href="https://data-api.binance.vision" crossorigin />
  <link rel="dns-prefetch" href="https://data-stream.binance.vision" />
  <link rel="dns-prefetch" href="https://ws-feed.exchange.coinbase.com" />
  <link rel="dns-prefetch" href="https://ws.kraken.com" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="CryptoPriceTicker.com" />
  <meta property="og:title" content="${esc(`${full} live price`)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${url(c.sym)}" />
  <meta property="og:image" content="${SITE}${existsSync(`${ROOT}og/${slug(c.sym)}.jpg`) ? `/og/${slug(c.sym)}.jpg` : "/og-image.jpg"}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <script src="/assets/theme-init.js"></script>
  <link rel="stylesheet" href="/assets/app.css" />
  <script src="/assets/coins.js" defer></script>
  <script src="/assets/app.js" defer></script>
  <script src="/assets/chart.js" defer></script>
  <script src="/assets/flash.js" defer></script>
  <script src="/assets/lazy.js" defer></script>
  <script src="/assets/pricelist.js" defer></script>
  <script src="/assets/consent.js" defer></script>
</head>
<body data-page="coin" data-sym="${s}">
  <a class="skip-link" href="#main">Skip to content</a>
  ${topbar(true)}

  <main class="container" id="main">
    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Live crypto prices</a> › ${hub ? `<a href="/sector/${hub.slug}/">${esc(hub.name)}</a> › ` : ""}<span aria-current="page">${esc(n)}</span></nav>

    <section class="coin-hero" aria-labelledby="coin-h">
      <div class="hero-head">
        <div class="coin-title">${avatarHtml(c, true)}<h1 id="coin-h">${esc(h1)}</h1></div>
        <p class="hero-price is-stale" id="cpPrice">${usd(c.price)}</p>
        <div class="hero-meta">
          <span id="cpChange"><span class="chg-pill">—</span></span>
          <span class="tag-badge">#${rankOf.get(c.sym)}</span>
          ${c.sectors.map(x => `<span class="tag-badge">${esc(x)}</span>`).join(" ")}
          <span id="cpSource">Snapshot from ${longDate(updated)} — connecting to live feeds…</span>
        </div>
        <dl class="ex-strip">${["CB", "BN", "KR"].map(f => `<div><dt>${EXCHANGES[f]}</dt><dd id="cpEx-${f}"${c.feeds.includes(f) ? ">—" : ` class="is-unlisted">Not listed`}</dd></div>`).join("")}</dl>
        <details class="alert-box" id="price-alert" data-src="/assets/receipts.js">
          <summary class="action-btn btn-accent"><span aria-hidden="true">🔔</span> <span id="cpAlertBtn">Set a ${s} price alert</span></summary>
          <div class="alert-panel">
            <label for="cp-alert">Alert me when ${s} reaches this price in USD</label>
            <div class="alert-row">
              <input type="number" step="any" min="0" inputmode="decimal" id="cp-alert" class="bag-input" />
              <button type="button" class="action-btn btn-accent" data-action="save-alert" data-sym="${s}" data-input="cp-alert">Save alert</button>
              <button type="button" class="action-btn" data-action="clear-alert" data-sym="${s}" id="cp-clear" hidden>Clear</button>
            </div>
            <p class="push-line" id="cp-push" data-sym="${s}">Kept in this browser. Works while the home page or this coin's page is open.</p>
            <p class="alert-h">How it works</p>
            <ol class="alert-steps">
              <li>Type a price above or below the one now, then tap <strong>Save alert</strong>.</li>
              <li>If your browser asks, allow notifications. You get a beep and a notification when ${s} crosses your price.</li>
              <li>To get it with this site closed too, tap <strong>Also alert me when this site is closed</strong> after you save.</li>
            </ol>
            <p>On an iPhone or iPad, first add this site to your Home Screen and open it from there. In a browser tab you get only the beep and a message on the page.</p>
            <p><button type="button" class="action-btn" id="alertTest">Send me a test alert</button></p>
            <ol class="alert-log" id="alertTestOut" aria-live="polite" hidden></ol>
            <p class="alert-h">Your alert history <span class="muted">· this browser only</span></p>
            <ol class="alert-log" id="alertLog"></ol>
          </div>
        </details>
      </div>
      <div class="hero-chart">
        <div class="seg chart-ranges" role="group" aria-label="Chart range">
          <button type="button" class="seg-btn" data-range="1d" aria-pressed="true">24h</button>
          <button type="button" class="seg-btn" data-range="7d" aria-pressed="false">7d</button>
          <button type="button" class="seg-btn" data-range="30d" aria-pressed="false">30d</button>
          <button type="button" class="seg-btn" data-range="1y" aria-pressed="false">1y</button>
        </div>
        <div class="chart-box" id="cpChart"></div>
        <div class="chart-caption"><span id="cpChartNote">Loading chart…</span><span id="cpChartPair">${s}/USD</span></div>
      </div>
      ${keyFacts(c, st, rankOf.get(c.sym), coins.length)}
      <div class="hero-actions">
        <button type="button" class="action-btn" id="cpFav" data-action="toggle-fav" data-sym="${s}" aria-pressed="false">♡ Add to watchlist</button>
        <button type="button" class="action-btn" data-action="open-widget" data-sym="${s}">🧩 Embed ${s} widget</button>
        <button type="button" class="action-btn" data-action="pip" data-sym="${s}">⧉ Pop out</button>
        <a class="action-btn" href="/">All prices →</a>
      </div>
    </section>

    <div class="stat-grid">
      <div class="metric-box"><div class="metric-label">Market cap</div><div class="metric-val" id="cpMcap">${compact(mcap)}</div></div>
      <div class="metric-box"><div class="metric-label">24h volume (${c.feeds.join("+")})</div><div class="metric-val" id="cpVol">—</div></div>
      <div class="metric-box"><div class="metric-label">Circulating supply</div><div class="metric-val">${supplyText} ${s}</div></div>
      <div class="metric-box">
        <div class="metric-label">24h low / high</div>
        <div class="metric-val" style="font-size:.7188rem"><span id="cpLow">—</span> – <span id="cpHigh">—</span></div>
        <div class="range-track" style="margin-top:5px"><div class="range-fill" id="cpRange" style="width:50%"></div></div>
      </div>
    </div>

    <nav class="tool-nav" id="tools" aria-label="Tools on this page"><span class="tool-nav-label" aria-hidden="true">Jump to</span>${TOOL_LINKS}</nav>

    <section class="flash-box" aria-labelledby="flash-h">
      <h2 id="flash-h">${s} newsflash <span class="muted">· live, from exchange prices</span></h2>
      <p class="flash-market" id="flashMarket"></p>
      <ol class="flash-list" id="flashList" aria-live="polite"><li class="flash-empty">Watching ${s} for sharp moves and new 24-hour highs or lows while this page is open.</li></ol>
      <p class="disclaimer">Computed automatically from live exchange prices: measured moves, not news reports or advice.</p>
    </section>

    ${statsSection(c, st)}${history.coinVsPeers(c)}${onchainSection(c, onchainFile.coins[c.sym])}

    <section class="page-section" aria-labelledby="ex-h">
      <h2 id="ex-h">${esc(n)} price on ${list(exNames)}</h2>
      <div id="coinDetail" style="display:flex;flex-direction:column;gap:12px"></div>
    </section>

    <section class="page-section prose" id="about" aria-labelledby="about-h">
      <h2 id="about-h">What is ${esc(nameSym(n, c.sym))}?</h2>
      <p>${esc(about[c.sym] || "")}</p>${profileHtml(c, esc(n))}
      <h3>Where this ${s} price comes from</h3>
      <p>The price updates live in your browser from ${list(pairs)}. Market cap is that price × about ${supplyText} ${s} in circulation, ${supplySource(c)}.</p>
      ${c.formerly ? `<p>${name} previously traded under the ticker <strong>${esc(c.formerly)}</strong>; old ${esc(c.formerly)} links on this site redirect here.</p>` : ""}
      <p class="disclaimer">Not financial advice. Data comes from third-party exchanges and may be delayed or inaccurate.</p>
    </section>

    <section class="page-section tm" id="spikes" aria-labelledby="spikes-h" data-lazy-script="/assets/spikes.js">
      <h2 id="spikes-h">Did that ${s} spike happen on every exchange?</h2>
${c.feeds.length > 1 ? `      <form class="tm-form" id="spikesForm">
        <label for="spikesMin">Flag jumps of<select id="spikesMin"><option value="1">1% or more</option><option value="2">2% or more</option><option value="3" selected>3% or more</option><option value="5">5% or more</option></select></label>
        <button type="submit" class="action-btn">Check again</button>
      </form>
` : ""}      <div class="tm-out spikes-out" id="spikesOut" aria-live="polite"><p class="tm-msg">${c.feeds.length > 1 ? `Compares ${s}'s price on ${c.feeds.map(f => EXCHANGES[f]).join(", ").replace(/, ([^,]*)$/, " and $1")}, minute by minute, over the last 12 hours. A jump on one exchange only is likely a glitch, not a real move.` : `${s} trades on one exchange this site reads, so there is no second exchange to compare a spike with.`}</p></div>
    </section>

    <section class="page-section tm" aria-labelledby="flow-h" data-lazy-script="/assets/flow.js" data-lazy-hash="#from-alert">
      <h2 id="flow-h">${s} buy and sell pressure: who's buying right now?</h2>
      <div class="tm-out flow-out" id="flowOut"><p class="tm-msg">Live ${s} trades load here.</p></div>
    </section>

    <section class="page-section tm" aria-labelledby="depth-h" data-lazy-script="/assets/depth.js">
      <h2 id="depth-h">${s} slippage: what would a big order cost?</h2>
      <form class="tm-form" id="depthForm">
        <label for="depthAmt">Order size (USD)<input id="depthAmt" type="number" min="1" max="1000000000" step="any" value="10000" inputmode="decimal" /></label>
        <label for="depthSide">Side<select id="depthSide"><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
        <button type="submit" class="action-btn btn-accent">Check order books</button>
      </form>
      <div class="tm-out" id="depthOut" aria-live="polite"><p class="tm-msg">Reads ${c.feeds.map(f => EXCHANGES[f]).join(", ").replace(/, ([^,]*)$/, " and $1")} order books. Exchange fees are not included.</p></div>
    </section>

    <section class="page-section tm" aria-labelledby="walls-h" data-lazy-script="/assets/walls.js">
      <h2 id="walls-h">${s} order book: where are the big orders waiting?</h2>
      <div class="tm-out walls-out" id="wallsOut"><p class="tm-msg">Live ${s} order books load here.</p></div>
    </section>

    <section class="page-section tm" aria-labelledby="moves-h" data-lazy-script="/assets/moves.js">
      <h2 id="moves-h">${s} price by hour: when does it usually move?</h2>
      <div class="tm-out moves-out" id="movesOut"><p class="tm-msg">${s}'s hourly moves load here.</p></div>
    </section>

    <section class="page-section tm" id="moment" aria-labelledby="moment-h" data-lazy-script="/assets/moment.js" data-lazy-hash="#at=">
      <h2 id="moment-h">What did ${s} trade at in a given minute?</h2>
      <form class="tm-form" id="momentForm">
        <label for="momentAt">Minute (UTC)<input id="momentAt" type="datetime-local" min="2015-01-01T00:00" step="60" value="${new Date(Date.parse(updated) - 86400e3).toISOString().slice(0, 10)}T12:00" required /></label>
        <button type="submit" class="action-btn btn-accent">Show</button>
      </form>
      <div class="tm-out" id="momentOut" aria-live="polite"><p class="tm-msg">Pick a minute in UTC to see ${s}'s open, high, low, close and volume on each exchange in that minute. You also get a link to the answer.</p></div>
      <div class="tm-form" id="momentShare" hidden>
        <label for="momentUrl">Link to this moment<input id="momentUrl" type="text" readonly /></label>
        <button type="button" class="action-btn" data-action="copy" data-target="momentUrl" data-msg="🔗 Link to this moment copied.">🔗 Copy link</button>
      </div>
    </section>

    <section class="page-section tm" aria-labelledby="tm-h" data-lazy-script="/assets/timemachine.js">
      <h2 id="tm-h">${stable ? `What would past ${s} purchases be worth now?` : `If you had invested in ${esc(n)}: what would it be worth now?`}</h2>
      ${yearAgoLine(st, n)}
      <form class="tm-form" id="tmForm">
        <label for="tmAmt">Amount (USD)<input id="tmAmt" type="number" min="1" step="any" value="100" inputmode="decimal" /></label>
        <label for="tmDate">Bought on<input id="tmDate" type="date" min="2015-01-01" max="${updated}" value="${new Date(Date.parse(updated) - 365 * 86400e3).toISOString().slice(0, 10)}" /></label>
        <button type="submit" class="action-btn btn-accent">Calculate</button>
      </form>
      <div class="tm-out" id="tmOut" aria-live="polite"><p class="tm-msg">Pick an amount and a past date to see what it would be worth at today's live price. You also see its lowest and highest points along the way.</p></div>${priceList(c)}
    </section>
${stable ? claimBox(`${s} is down 1% this year`, `${s} never fell 2% in the last 90 days`, c.sym) : claimBox(`${s} is up 50% this year`, `${s} never fell 30% in the last 90 days`, c.sym)}

    <section class="page-section" id="convert" aria-labelledby="conv-h">
      <h2 id="conv-h">Convert ${s} to USD</h2>
      ${converterHtml([c, ...RATE_COINS.filter(x => x !== c.sym).map(x => coins.find(o => o.sym === x))], c.sym, "USD", num(c.price), true)}
      ${conversionTables(c)}
      <p class="disclaimer">Uses the live ${s} price above. Currencies other than USD use Coinbase's reference exchange rates. <a href="/convert/?from=${slug(c.sym)}">Convert ${s} to any other coin →</a></p>
    </section>

    <nav class="page-section" aria-labelledby="rel-h">
      <h2 id="rel-h">More ${esc(SECTOR_NAMES[primary] || primary)} prices</h2>
      <div class="related-list">
          ${relatedLinks(same)}
      </div>${similar.length ? `
      <h3>Similar projects</h3>
      <div class="related-list">
          ${relatedLinks(similar)}
      </div>
      <p class="disclaimer">Matched by what each project does, from its description and sectors, not by price. <a href="/about/#similar-projects">How similar projects are picked</a></p>` : ""}
      <h3>Similar market cap</h3>
      <div class="related-list">
          ${relatedLinks(nearby)}
      </div>
      <h3>More top coins</h3>
      <div class="related-list">
          ${relatedLinks(top)}
      </div>${compareLinksHtml(comparePairs, c.sym, esc, shortName)}
    </nav>
  </main>

  <footer class="container site-footer" style="padding-top:0">
    <span><img class="footer-mark" src="/brand/mark.svg" width="18" height="18" alt="" /><a href="/">CryptoPriceTicker.com</a> — live multi-exchange crypto prices. No login, no ads. <a href="https://github.com/usaflees/cpt">Public source code</a>, hosted on Cloudflare Pages. <a href="/heatmap/">Heatmap</a> · <a href="/market/">Weekly report</a> · <a href="/compare/">Compare coins</a> · <a href="/convert/">Converter</a> · <a href="/widgets/">Free widgets</a> · <a href="/about/">About &amp; methodology</a> · <a href="/brand/">Brand kit</a> · <a href="/accessibility/">Accessibility</a> · <a href="/trust/">Trust &amp; safety</a> · <button type="button" class="link-btn" data-consent-open>Cookie settings</button></span>
  </footer>
</body>
</html>
`;
}

// 1. Coin pages (and removal of pages for coins no longer in the registry)
const coinDir = ROOT + "coin/";
mkdirSync(coinDir, { recursive: true });
const keep = new Set(coins.map(c => slug(c.sym)));
for (const d of readdirSync(coinDir)) if (!keep.has(d)) rmSync(coinDir + d, { recursive: true, force: true });
for (const c of coins) {
  mkdirSync(coinDir + slug(c.sym), { recursive: true });
  writeFileSync(`${coinDir}${slug(c.sym)}/index.html`, coinPage(c));
}

// The week's biggest moves from daily closes: real, dated numbers in the static HTML of the live tool pages
// (/heatmap/, /race/), which otherwise only fill in with JavaScript. Stablecoins excluded.
function weeklyMovesHtml(headingId) {
  const moved = byCap.filter(c => !c.sectors.includes("Stable") && typeof stats[c.sym]?.change7d === "number")
    .sort((a, b) => stats[b.sym].change7d - stats[a.sym].change7d);
  if (moved.length < 10) return "";
  const asOf = moved.map(c => stats[c.sym].asOf).sort().pop();
  const row = c => `<tr><td class="col-left"><a href="/coin/${slug(c.sym)}/">${esc(nameSym(c.name, c.sym))}</a></td><td><span class="chg-pill ${pctClass(stats[c.sym].change7d)}">${pctText(stats[c.sym].change7d)}</span></td><td class="hide-mobile">${usd(stats[c.sym].close)}</td></tr>`;
  const table = (cap, list) => `<table class="history-table conv-table sector-table"><caption>${cap}</caption><thead><tr><th scope="col" class="col-left">Coin</th><th scope="col">7 days</th><th scope="col" class="hide-mobile">Close</th></tr></thead><tbody>${list.map(row).join("")}</tbody></table>`;
  const up = moved.filter(c => stats[c.sym].change7d > 0).length;
  return `<section class="page-section" aria-labelledby="${headingId}">
      <h2 id="${headingId}">Biggest moves of the week</h2>
      <p class="prose">From daily closes as of <time datetime="${asOf}">${longDate(asOf)}</time>: ${up} of the ${moved.length} coins tracked here rose over 7 days (stablecoins left out). ${esc(shortName(moved[0]))} gained most (${pctText(stats[moved[0].sym].change7d)}) and ${esc(shortName(moved[moved.length - 1]))} fell most (${pctText(stats[moved[moved.length - 1].sym].change7d)}).</p>
      <div class="conv-tables">${table("Biggest 7-day risers", moved.slice(0, 5))}${table("Biggest 7-day fallers", moved.slice(-5).reverse())}</div>
      <p class="disclaimer">Updated weekly. Live 24-hour moves are on the page above once it connects to the exchanges.</p>
    </section>`;
}

// 1b. Sector hub pages
function sectorPage(x) {
  const members = byCap.filter(c => c.sectors.some(k => x.keys.includes(k)));
  const withStats = members.filter(c => stats[c.sym]);
  const risky = withStats.filter(c => !c.sectors.includes("Stable"));
  // A dollar coin in a sector (DAI in DeFi) is listed but left out of its medians, as on /market/.
  const measured = x.keys.includes("Stable") ? withStats : risky;
  const m30 = median(measured.map(c => stats[c.sym].change30d));
  const m1y = median(measured.map(c => stats[c.sym].change1y));
  const mCorr = median(risky.map(c => stats[c.sym].corrBtc90d));
  const mFall = median(risky.map(c => stats[c.sym].maxDrawdown1y));
  const by30 = withStats.filter(c => stats[c.sym].change30d !== null).sort((a, b) => stats[b.sym].change30d - stats[a.sym].change30d);
  const totalCap = members.reduce((t, c) => t + c.price * c.supply * 1e6, 0);
  const asOf = withStats.map(c => stats[c.sym].asOf).sort().pop();
  const title = x.title;
  // Naming the largest members makes each sector's snippet its own (they were one template apart from the noun).
  const top = k => list(members.slice(0, k).map(shortName));
  // Lead with what people search for (keyword research, 1 Dec 2026): "<sector> list", ranked by market cap. The
  // stablecoin hub is about the peg, not performance.
  const ln = x.listNoun || x.noun;
  const what = x.slug === "stablecoins" ? "who issues each one, how it holds its peg, and how far it moved from $1.00 over the year" : "7-day, 30-day and 1-year returns, and what each coin does";
  const description = firstFit([
    `${members.length} ${ln} ranked by market cap, led by ${top(3)}: ${what}.`,
    `${members.length} ${ln} ranked by market cap, led by ${top(2)}: ${what}.`,
    `${members.length} ${ln} ranked by market cap: ${what}.`
  ], 160);
  // A stablecoin hub is about how well each peg held, not what the coins "gained": widest daily close away from $1.00.
  const allStable = withStats.length >= 2 && withStats.every(c => c.sectors.includes("Stable"));
  const gap = c => { const st = stats[c.sym]; return Math.abs(st.low52w - 1) >= Math.abs(st.high52w - 1) ? { v: st.low52w, d: st.low52wDate } : { v: st.high52w, d: st.high52wDate }; };
  const byGap = allStable ? withStats.filter(c => stats[c.sym].low52w && stats[c.sym].high52w).sort((a, b) => Math.abs(gap(b).v - 1) - Math.abs(gap(a).v - 1)) : [];
  const pegSummary = byGap.length >= 2 ? [
    `Over the past year the widest daily close away from $1.00 was ${esc(shortName(byGap[0]))}'s ${usd(gap(byGap[0]).v)} on ${longDate(gap(byGap[0]).d)}, ${(Math.abs(gap(byGap[0]).v - 1) * 100).toFixed(2)}% off the peg.`,
    `${esc(shortName(byGap[byGap.length - 1]))} held closest: its daily closes never strayed more than ${(Math.abs(gap(byGap[byGap.length - 1]).v - 1) * 100).toFixed(2)}% from $1.00.`,
    `The <a href="/market/#stablecoin-pegs">stablecoin peg check</a> ranks them all.`
  ].join(" ") : "";
  // The hero already gives the count and combined size, so this starts with how the group has done.
  const moved = v => `${v >= 0 ? "gained" : "lost"} ${Math.abs(v).toFixed(1)}%`;
  const btcSt = stats.BTC;
  const btcToo = btcSt && typeof btcSt.change30d === "number" ? ` Bitcoin ${moved(btcSt.change30d)} in the same 30 days${m1y !== null && typeof btcSt.change1y === "number" ? ` and ${moved(btcSt.change1y)} over the year` : ""}.` : "";
  const summary = pegSummary || [
    m30 !== null ? `Over the last 30 days the typical coin on this list (the median) ${moved(m30)}${m1y !== null ? `. Over one year it ${moved(m1y)}` : ""}.${btcToo}` : "",
    by30.length > 1 ? `${esc(shortName(by30[0]))} did best over 30 days (${pctText(stats[by30[0].sym].change30d)}) and ${esc(shortName(by30[by30.length - 1]))} did worst (${pctText(stats[by30[by30.length - 1].sym].change30d)}).` : "",
    risky.length >= 3 && mFall !== null ? `The typical coin's largest fall within the year was ${Math.abs(mFall).toFixed(1)}%.${mCorr !== null ? ` Over the last 90 days its daily moves ${corrPhrase(mCorr)} (median correlation ${mCorr.toFixed(2)}, where 1 means moving in step).` : ""}` : ""
  ].filter(Boolean).join(" ");
  // Phones fit two number columns. Market cap is what the list is ranked by; next to it goes the 1-year return, or the
  // price where the peg is the story. The rest shows from 768 px up.
  const wide = col => ((allStable ? ["price", "cap"] : ["1y", "cap"]).includes(col) ? "" : ' class="hide-mobile"');
  const rows = members.map((c, i) => {
    const st = stats[c.sym] || {};
    return `<tr>
            <td class="col-center muted">${i + 1}</td>
            <td class="col-left"><a class="coin-cell" href="/coin/${slug(c.sym)}/">${avatarHtml(c)}<span class="coin-main"><span class="coin-name">${esc(c.name)}</span><span class="coin-sym-row"><span class="coin-sym">${esc(c.sym)}</span></span></span></a></td>
            <td${wide("price")}>${st.close ? usd(st.close) : usd(c.price)}</td>
            <td${wide("7d")}><span class="chg-pill ${pctClass(st.change7d)}">${pctText(st.change7d)}</span></td>
            <td${wide("30d")}><span class="chg-pill ${pctClass(st.change30d)}">${pctText(st.change30d)}</span></td>
            <td${wide("1y")}><span class="chg-pill ${pctClass(st.change1y)}">${pctText(st.change1y)}</span></td>
            <td${wide("cap")}>${compact(c.price * c.supply * 1e6)}</td>
          </tr>`;
  }).join("\n          ");
  const others = sectors.filter(o => o !== x).map(o => `<a href="/sector/${o.slug}/">${esc(o.name)}</a>`).join("\n        ");
  // Coin by coin: what each one does and its supply rule, from the same checked background as its page (the figures are
  // in the table above). A coin whose main list is another hub gets one line on why it is here too (sectors.json "why").
  const firstSentence = txt => txt.match(/^.*?[.](?=\s+[A-Z]|$)/)?.[0] || txt;
  const coinLines = members.map(c => {
    const link = `<a href="/coin/${slug(c.sym)}/">${esc(nameSym(shortName(c), c.sym))}</a>`;
    const main = sectorOf(c.sectors[0]);
    if (main && main !== x) return `<li>${link}: ${esc(x.why?.[c.sym] || about[c.sym])}. Main list: <a href="/sector/${main.slug}/">${esc(main.name)}</a>.</li>`;
    const rule = profiles.coins[c.sym]?.supply;
    return `<li>${link}: ${esc(firstSentence(about[c.sym] || "").replace(` (${c.sym})`, ""))}${rule ? ` <span class="muted">Supply: ${esc(rule)}.</span>` : ""}</li>`;
  }).join("\n        ");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "CollectionPage", "@id": sectorUrl(x), url: sectorUrl(x), name: title, description, dateModified: sectorDate(x), isPartOf: { "@id": `${SITE}/#website` } },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Live crypto prices", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: x.name, item: sectorUrl(x) }
      ] }
    ]
  };
  return `<!DOCTYPE html>
<!-- Generated by scripts/build-coin-pages.mjs from content/sectors.json — edit those, not this file. -->
<html lang="en" data-theme="kali">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${sectorUrl(x)}" />
  <link rel="preload" href="/assets/app.css" as="style" />
  <meta name="theme-color" content="${DARK_BAR}" media="(prefers-color-scheme: dark)" />
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
  <meta name="color-scheme" content="dark light" />
  <link rel="icon" href="/favicon.ico" sizes="32x32" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="CryptoPriceTicker.com" />
  <meta property="og:title" content="${esc(x.h1)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${sectorUrl(x)}" />
  ${ogImage(`og/sector-${x.slug}.jpg`)}
  <meta name="twitter:card" content="summary_large_image" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <script src="/assets/theme-init.js"></script>
  <link rel="stylesheet" href="/assets/app.css" />
  <script src="/assets/coins.js" defer></script>
  <script src="/assets/app.js" defer></script>
  <script src="/assets/consent.js" defer></script>
</head>
<body data-page="sector">
  <a class="skip-link" href="#main">Skip to content</a>
  ${topbar(false)}

  <main class="container" id="main">
    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Live crypto prices</a> › <span aria-current="page">${esc(x.name)}</span></nav>
    <section class="hero" aria-labelledby="sector-h">
      <h1 id="sector-h" class="hero-title">${esc(x.h1)}</h1>
      ${sectorLead(x, members, totalCap)}
      <p class="hero-sub">${esc(x.intro)}</p>
      <p class="hero-actions"><a class="action-btn btn-accent" href="/?sector=${x.keys[0]}">⚡ Watch these ${members.length} coins live</a></p>
    </section>

    <section class="page-section" aria-labelledby="perf-h">
      <h2 id="perf-h">Top ${esc(x.listNoun || x.noun)} by market cap</h2>
      <p class="prose">${summary}</p>
      <div class="table-wrap" style="margin-top:12px">
        <table class="history-table sector-table">
          <caption class="sr-only">${esc(x.noun[0].toUpperCase() + x.noun.slice(1))} by market cap with daily-close performance</caption>
          <thead><tr><th scope="col" class="col-center">#</th><th scope="col" class="col-left">Coin</th><th scope="col"${wide("price")}>Price</th><th scope="col"${wide("7d")}>7d</th><th scope="col"${wide("30d")}>30d</th><th scope="col"${wide("1y")}>1 year</th><th scope="col"${wide("cap")}>Market cap</th></tr></thead>
          <tbody>
          ${rows}
          </tbody>
        </table>
      </div>
      <p class="disclaimer" style="margin-top:8px">Daily closes (UTC) as of ${asOf ? longDate(asOf) : longDate(updated)}; updated weekly. Tap any coin for its live price.</p>
    </section>

    <section class="page-section prose" aria-labelledby="guide-h">
      <h2 id="guide-h">${esc(x.guideH)}</h2>
      ${x.guide.map(p => `<p>${esc(p)}</p>`).join("\n      ")}
      <h3>How this list is chosen</h3>
      <p>${esc(x.rule)} The list covers only the ${coins.length} coins this site tracks.</p>
    </section>
${history.sectorMonths(x)}

    ${coinLines ? `<section class="page-section prose" aria-labelledby="each-h">
      <h2 id="each-h">What each ${esc(x.each)} does</h2>
      <ul class="brand-rules">
        ${coinLines}
      </ul>
      <p class="disclaimer">Checked on ${longDate(x.checked)}. Each coin page lists the sources, key dates and how the project works.</p>
    </section>` : ""}
${issuerTable(x, members)}

    <nav class="page-section" aria-labelledby="more-h">
      <h2 id="more-h">Other crypto sectors</h2>
      <div class="coin-index">
        ${others}
      </div>
    </nav>
  </main>

  <footer class="container site-footer" style="padding-top:0">
    <span><img class="footer-mark" src="/brand/mark.svg" width="18" height="18" alt="" /><a href="/">CryptoPriceTicker.com</a> — live multi-exchange crypto prices. No login, no ads. <a href="https://github.com/usaflees/cpt">Public source code</a>, hosted on Cloudflare Pages. <a href="/heatmap/">Heatmap</a> · <a href="/market/">Weekly report</a> · <a href="/compare/">Compare coins</a> · <a href="/convert/">Converter</a> · <a href="/widgets/">Free widgets</a> · <a href="/about/">About &amp; methodology</a> · <a href="/brand/">Brand kit</a> · <a href="/accessibility/">Accessibility</a> · <a href="/trust/">Trust &amp; safety</a> · <button type="button" class="link-btn" data-consent-open>Cookie settings</button></span>
    <p class="disclaimer">Not financial advice. Prices come from public exchange data and may be delayed or inaccurate.</p>
  </footer>
</body>
</html>
`;
}
const sectorDir = ROOT + "sector/";
mkdirSync(sectorDir, { recursive: true });
const keepSectors = new Set(sectors.map(x => x.slug));
for (const d of readdirSync(sectorDir)) if (!keepSectors.has(d)) rmSync(sectorDir + d, { recursive: true, force: true });
for (const x of sectors) {
  mkdirSync(sectorDir + x.slug, { recursive: true });
  writeFileSync(`${sectorDir}${x.slug}/index.html`, sectorPage(x));
}

// 1b2. Coin comparison pages (scripts/lib/compare-pages.mjs)
const compare = comparePages(comparePairs, { SITE, coins, stats, rankOf, updated, esc, usd, compact, pctText, pctClass, longDate, shortName, avatarHtml, topbar, corrPhrase, firstFit, ogImage, sectorNames: SECTOR_NAMES, profiles, later });
const compareUrls = compare.write();

// 1c. Converter page
function convertPage() {
  const pageUrl = `${SITE}/convert/`;
  const title = "Crypto Converter & Calculator: Live Rates in 20 Currencies";
  const description = `Crypto converter and calculator: convert ${coins.length} coins to each other or to USD, EUR, GBP, INR, NGN and 15 more currencies at live exchange prices. No sign-up.`;
  const btc = coins.find(c => c.sym === "BTC"), eth = coins.find(c => c.sym === "ETH");
  const pairs = [["BTC", "USD"], ["ETH", "USD"], ["SOL", "USD"], ["XRP", "USD"], ["BTC", "EUR"], ["BTC", "GBP"], ["BTC", "INR"], ["ETH", "BTC"],
    ["SOL", "ETH"], ["USDT", "EUR"], ["DOGE", "USD"], ["USD", "BTC", 100], ["EUR", "ETH", 100]]
    .filter(([a, b]) => [a, b].every(x => FIATS.some(f => f[0] === x) || coins.some(c => c.sym === x)));
  const pairButtons = pairs.map(([a, b, amt]) => `<button type="button" class="chip" data-action="cv-pair" data-from="${a}" data-to="${b}" data-amount="${amt || 1}">${amt ? amt + " " : ""}${a} → ${b}</button>`).join("\n        ");
  const top = byCap.slice(0, 24).map(c => `<a href="/coin/${slug(c.sym)}/#convert">${esc(c.sym)} to USD</a>`).join("\n        ");
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebApplication", "@id": `${pageUrl}#app`, name: "CryptoPriceTicker crypto converter", url: pageUrl, description,
        applicationCategory: "FinanceApplication", operatingSystem: "Any", isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, isPartOf: { "@id": `${SITE}/#website` } },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Live crypto prices", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: "Crypto converter", item: pageUrl }
      ] }
    ]
  };
  return `<!DOCTYPE html>
<!-- Generated by scripts/build-coin-pages.mjs — edit the generator, not this file. -->
<html lang="en" data-theme="kali">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${pageUrl}" />
  <meta name="theme-color" content="${DARK_BAR}" media="(prefers-color-scheme: dark)" />
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
  <meta name="color-scheme" content="dark light" />
  <link rel="icon" href="/favicon.ico" sizes="32x32" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <link rel="preload" href="/assets/app.css" as="style" />
  <link rel="preconnect" href="https://data-api.binance.vision" crossorigin />
  <link rel="dns-prefetch" href="https://data-stream.binance.vision" />
  <link rel="dns-prefetch" href="https://ws-feed.exchange.coinbase.com" />
  <link rel="dns-prefetch" href="https://ws.kraken.com" />
  <link rel="preconnect" href="https://api.coinbase.com" crossorigin />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="CryptoPriceTicker.com" />
  <meta property="og:title" content="Live crypto converter" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${pageUrl}" />
  <meta property="og:image" content="${SITE}/og-image.jpg" />
  <meta name="twitter:card" content="summary_large_image" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <script src="/assets/theme-init.js"></script>
  <link rel="stylesheet" href="/assets/app.css" />
  <script src="/assets/coins.js" defer></script>
  <script src="/assets/app.js" defer></script>
  <script src="/assets/consent.js" defer></script>
</head>
<body data-page="convert">
  <a class="skip-link" href="#main">Skip to content</a>
  ${topbar(true, false)}

  <main class="container" id="main">
    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Live crypto prices</a> › <span aria-current="page">Crypto converter</span></nav>
    <section class="hero" aria-labelledby="conv-h">
      <h1 id="conv-h" class="hero-title">Crypto converter and calculator</h1>
      <p class="hero-sub">Convert between ${coins.length} coins and 20 currencies at the live price from Coinbase, Binance and Kraken. Type in either box. Convert to USDT, Indian rupees or Nigerian naira from the same box.</p>
    </section>

    <section class="page-section conv-page" aria-label="Converter">
      ${converterHtml(byCap, "BTC", "USD", num(btc.price))}
      <p class="pop-title" style="margin-top:14px">Popular conversions</p>
      <div class="chips conv-pairs">
        ${pairButtons}
      </div>
    </section>

    <section class="page-section prose" aria-labelledby="how-h">
      <h2 id="how-h">How is the conversion rate set?</h2>
      <p>Each coin is converted at its latest trade on Coinbase, Binance or Kraken. Converting one coin to another goes through the US dollar, so 1 ETH in BTC is the ETH price divided by the BTC price. At the prices stored on <time datetime="${updated}">${longDate(updated)}</time>, 1 ETH (${usd(eth.price)}) was ${coinAmount(eth.price / btc.price, "BTC")} (${usd(btc.price)} each).</p>
      <p>Currencies other than the US dollar use Coinbase's public reference exchange rates.</p>
      <h3>How often do the rates update?</h3>
      <p>Coin prices update with each new trade while the page is open. Currency rates are fetched when the page loads, and a copy up to 15 minutes old may be reused.</p>
      <h3>How do I convert a coin to USDT?</h3>
      <p>Pick the coin in the first list and USDT in the second. USDT has a market price of its own, usually a fraction of a cent away from $1.00, so the USDT amount can differ slightly from the dollar amount.</p>
      <h3>Why do I receive less when I sell or swap?</h3>
      <p>The result is a market price before costs. Exchanges, banks and payment apps add their own fees and spreads, and a large order can move the price. The slippage box on each coin page shows what a big order would cost on each exchange's order book right now.</p>
      <h3>Does the converter save anything?</h3>
      <p>No. The address bar keeps the pair you picked, so you can bookmark or share it.</p>
      <p class="disclaimer">Not financial advice. Data comes from third-party exchanges and may be delayed or inaccurate.</p>
    </section>

    <nav class="page-section" aria-labelledby="pop-h">
      <h2 id="pop-h">Crypto to USD converters for the 24 largest coins</h2>
      <div class="coin-index">
        ${top}
      </div>
    </nav>
  </main>

  <footer class="container site-footer" style="padding-top:0">
    <span><img class="footer-mark" src="/brand/mark.svg" width="18" height="18" alt="" /><a href="/">CryptoPriceTicker.com</a> — live multi-exchange crypto prices. No login, no ads. <a href="https://github.com/usaflees/cpt">Public source code</a>, hosted on Cloudflare Pages. <a href="/heatmap/">Heatmap</a> · <a href="/market/">Weekly report</a> · <a href="/compare/">Compare coins</a> · <a href="/convert/">Converter</a> · <a href="/widgets/">Free widgets</a> · <a href="/about/">About &amp; methodology</a> · <a href="/brand/">Brand kit</a> · <a href="/accessibility/">Accessibility</a> · <a href="/trust/">Trust &amp; safety</a> · <button type="button" class="link-btn" data-consent-open>Cookie settings</button></span>
  </footer>
</body>
</html>
`;
}
mkdirSync(ROOT + "convert", { recursive: true });
writeFileSync(ROOT + "convert/index.html", convertPage());

// 1d. Heatmap page
function heatmapPage() {
  const pageUrl = `${SITE}/heatmap/`;
  const title = "Crypto Heatmap Today: Live Market Cap Map of Top 100 Coins";
  const description = "Live crypto heatmap of the top 100 coins: each tile sized by market cap and colored by its 24-hour price change. Group by sector. Free, no sign-up.";
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebPage", "@id": pageUrl, url: pageUrl, name: title, description, isPartOf: { "@id": `${SITE}/#website` } },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Live crypto prices", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: "Crypto heatmap", item: pageUrl }
      ] }
    ]
  };
  const sectorLinks = sectors.map(x => `<a href="/sector/${x.slug}/">${esc(x.name)}</a>`).join("\n        ");
  return `<!DOCTYPE html>
<!-- Generated by scripts/build-coin-pages.mjs — edit the generator, not this file. -->
<html lang="en" data-theme="kali">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${pageUrl}" />
  <meta name="theme-color" content="${DARK_BAR}" media="(prefers-color-scheme: dark)" />
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
  <meta name="color-scheme" content="dark light" />
  <link rel="icon" href="/favicon.ico" sizes="32x32" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <link rel="preload" href="/assets/app.css" as="style" />
  <link rel="preconnect" href="https://data-api.binance.vision" crossorigin />
  <link rel="dns-prefetch" href="https://data-stream.binance.vision" />
  <link rel="dns-prefetch" href="https://ws-feed.exchange.coinbase.com" />
  <link rel="dns-prefetch" href="https://ws.kraken.com" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="CryptoPriceTicker.com" />
  <meta property="og:title" content="Live crypto heatmap" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${pageUrl}" />
  <meta property="og:image" content="${SITE}${existsSync(ROOT + "og/heatmap.jpg") ? "/og/heatmap.jpg" : "/og-image.jpg"}" />
  <meta name="twitter:card" content="summary_large_image" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <script src="/assets/theme-init.js"></script>
  <link rel="stylesheet" href="/assets/app.css" />
  <link rel="stylesheet" href="/assets/heatmap.css" />
  <script src="/assets/coins.js" defer></script>
  <script src="/assets/app.js" defer></script>
  <script src="/assets/heatmap.js" defer></script>
  <script src="/assets/consent.js" defer></script>
</head>
<body data-page="heatmap">
  <a class="skip-link" href="#main">Skip to content</a>
  ${topbar(true, false)}

  <main class="container" id="main">
    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Live crypto prices</a> › <span aria-current="page">Crypto heatmap</span></nav>
    <section class="hm-head" aria-labelledby="hm-h">
      <div>
        <h1 id="hm-h" class="hero-title">Crypto heatmap: live market cap map of the top coins</h1>
        <p class="hero-sub">Each box is a coin: bigger means a larger market cap, green is up and red is down over 24 hours. Live from Coinbase, Binance and Kraken.</p>
      </div>
      <div class="hm-controls">
        <div class="seg" role="group" aria-label="Layout">
          <button type="button" class="seg-btn" data-action="hm-group" data-group="all" aria-pressed="true">All coins</button>
          <button type="button" class="seg-btn" data-action="hm-group" data-group="sector" aria-pressed="false">By sector</button>
        </div>
        <div class="seg" role="group" aria-label="Box size">
          <button type="button" class="seg-btn" data-action="hm-size" data-size="balanced" aria-pressed="true">Balanced</button>
          <button type="button" class="seg-btn" data-action="hm-size" data-size="cap" aria-pressed="false">True market cap</button>
        </div>
        <button type="button" class="seg-btn hm-toggle" data-action="hm-stables" aria-pressed="false">Include stablecoins</button>
      </div>
    </section>
    <p class="hm-summary" id="hmSummary" aria-live="polite">Connecting to the exchanges…</p>
    <div class="hm-box" id="heatmap" role="group" aria-label="Crypto heatmap: coins sized by market cap and colored by 24-hour change"></div>
    <div class="hm-legend" aria-hidden="true"><span>−8%</span><span class="hm-scale"></span><span>+8%</span></div>

    ${weeklyMovesHtml("moves-h")}
${history.sectorHeat()}

    <section class="page-section prose" aria-labelledby="read-h">
      <h2 id="read-h">How to read the crypto heat map</h2>
      <p><strong>Size</strong> is market cap: the live price multiplied by the coins in circulation. The map opens in “Balanced” view, where a box's area follows the square root of market cap and has a minimum size. That keeps the order but leaves small coins big enough to read and tap. “True market cap” shows the real proportions, including how much of the market is Bitcoin.</p>
      <p><strong>Color</strong> is the price change over the last 24 hours. It runs from deep red at −8% or worse, through gray, to deep green at +8% or better.</p>
      <p><strong>“By sector”</strong> groups coins by their main category, so you can see when a whole group, such as AI tokens or meme coins, moves together. Stablecoins are hidden at first because they barely move; switch them on to see their share of the market. Tap any box for that coin's live price page.</p>
      <p class="disclaimer">Not financial advice. Prices come from public exchange data and may be delayed or inaccurate.</p>
    </section>

    <nav class="page-section" aria-labelledby="sec-h">
      <h2 id="sec-h">Crypto sector performance</h2>
      <div class="coin-index">
        ${sectorLinks}
      </div>
    </nav>
  </main>

  <footer class="container site-footer" style="padding-top:0">
    <span><img class="footer-mark" src="/brand/mark.svg" width="18" height="18" alt="" /><a href="/">CryptoPriceTicker.com</a> — live multi-exchange crypto prices. No login, no ads. <a href="https://github.com/usaflees/cpt">Public source code</a>, hosted on Cloudflare Pages. <a href="/heatmap/">Heatmap</a> · <a href="/market/">Weekly report</a> · <a href="/compare/">Compare coins</a> · <a href="/convert/">Converter</a> · <a href="/widgets/">Free widgets</a> · <a href="/about/">About &amp; methodology</a> · <a href="/brand/">Brand kit</a> · <a href="/accessibility/">Accessibility</a> · <a href="/trust/">Trust &amp; safety</a> · <button type="button" class="link-btn" data-consent-open>Cookie settings</button></span>
  </footer>
</body>
</html>
`;
}
mkdirSync(ROOT + "heatmap", { recursive: true });
writeFileSync(ROOT + "heatmap/index.html", heatmapPage());

// Hand-written pages don't change with the weekly data, so their sitemap date must not either
// (inflated freshness is a spam signal). content/page-dates.json stores a hash of each page's
// content; the date moves to today only when that hash changes. Asset hashes and the inlined
// theme script are ignored, so a CSS or JS release doesn't count as a content change; so are the site footer,
// the theme buttons and the toolbar colour (shared chrome, not page content).
// /race/ is hand-written; its weekly-moves block is generated between markers (before the page hashes below,
// so its sitemap date changes only when the numbers do).
{
  const racePath = ROOT + "race/index.html", rh = readFileSync(racePath, "utf8");
  const a = rh.indexOf("<!-- weekly-moves:start"), b = rh.indexOf("<!-- weekly-moves:end -->");
  if (a < 0 || b < 0) throw new Error("weekly-moves markers not found in race/index.html");
  writeFileSync(racePath, rh.slice(0, rh.indexOf("\n", a) + 1) + "    " + weeklyMovesHtml("moves-h") + history.monthlyWinners() + "\n    " + rh.slice(b));
}
const STATIC_PAGES = { "/about/": "about/index.html", "/widgets/": "widgets/index.html", "/brand/": "brand/index.html", "/accessibility/": "accessibility/index.html", "/trust/": "trust/index.html", "/race/": "race/index.html" };
const pageDatesPath = ROOT + "content/page-dates.json";
const pageDates = existsSync(pageDatesPath) ? JSON.parse(readFileSync(pageDatesPath, "utf8")) : {};
const today = new Date().toISOString().slice(0, 10);
for (const [path, file] of Object.entries(STATIC_PAGES)) {
  if (!existsSync(ROOT + file)) continue;
  // Asset names and script order are not content: the build links minified copies (.min.css, .min.js) and moves
  // consent.js among the scripts, so both are left out of the hash. The theme buttons, toolbar colour and default
  // theme are chrome the build syncs, so they are left out too, as is the text-scale tag the build adds to every page, and the menu's link to the home tools showcase.
  const norm = readFileSync(ROOT + file, "utf8").replace(/\?v=[0-9a-f]+/g, "").replace(/\.min\.(css|js)/g, ".$1").replace(/\n[ \t]*<script src="\/assets\/consent\.js" defer><\/script>/g, "").replace(/\n[ \t]*<meta name="text-scale"[^>]*>/g, "").replace(/\n[ \t]*<a class="menu-item" href="\/#tools">[^<]*<\/a>/g, "").replace(/<script>\/\*theme\*\/[\s\S]*?<\/script>|<script src="\/assets\/theme-init\.js"><\/script>|<footer[\s\S]*?<\/footer>|<div class="theme-switcher"[\s\S]*?<\/div>|<meta name="theme-color"[^>]*>| data-theme="[a-z]+"/g, "");
  const hash = createHash("sha256").update(norm).digest("hex").slice(0, 16);
  if (!pageDates[path] || pageDates[path].hash !== hash) pageDates[path] = { hash, date: today };
}
writeFileSync(pageDatesPath, JSON.stringify(pageDates, null, 2) + "\n");
const pageDate = path => (pageDates[path] || {}).date || updated;
// The home page changes with each Bell Brief edition (ET date of its cutoff).
const homeDate = [updated, bell?.editions?.[0] ? new Date(bell.editions[0].cutoff).toLocaleDateString("en-CA", { timeZone: "America/New_York" }) : null].filter(Boolean).sort().pop();

// 1e. Weekly market report (/market/ and its Atom feed), from the same daily-close stats
buildMarketReport({ SITE, esc, longDate, list, pctText, pctClass, usd, avatarHtml, topbar, slug, coins, stats, sectors, week: statsFile.updated });

// 2. Sitemap
const textDates = new Map([...coins.map(c => [url(c.sym), coinDate(c)]), ...sectors.map(x => [sectorUrl(x), sectorDate(x)]), ...compareUrls.map(u => [u, compare.date])]);
const lastmodOf = u => STATIC_PAGES[u.slice(SITE.length)] ? pageDate(u.slice(SITE.length)) : u === `${SITE}/` ? homeDate : textDates.get(u) || updated;
const urls = [`${SITE}/`, `${SITE}/heatmap/`, `${SITE}/market/`, `${SITE}/convert/`, `${SITE}/about/`, `${SITE}/widgets/`, `${SITE}/brand/`, `${SITE}/accessibility/`, `${SITE}/trust/`, `${SITE}/race/`, ...sectors.map(sectorUrl), ...compareUrls, ...byCap.map(c => url(c.sym))];
writeFileSync(ROOT + "sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${u}</loc><lastmod>${lastmodOf(u)}</lastmod></url>`).join("\n")}
</urlset>
`);
// Per-section copies for Search Console's Page indexing report (filter by sitemap): submit these three there
// to see how many coin, sector and other pages are indexed. sitemap.xml stays the complete list.
const sitemapOf = list => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${list.map(u => `  <url><loc>${u}</loc><lastmod>${lastmodOf(u)}</lastmod></url>`).join("\n")}
</urlset>
`;
writeFileSync(ROOT + "sitemap-coins.xml", sitemapOf(urls.filter(u => u.includes("/coin/"))));
writeFileSync(ROOT + "sitemap-sectors.xml", sitemapOf(urls.filter(u => u.includes("/sector/"))));
writeFileSync(ROOT + "sitemap-pages.xml", sitemapOf(urls.filter(u => !u.includes("/coin/") && !u.includes("/sector/"))));

// 2b. Site-wide change feed (/updates.xml, Atom). Google and Bing accept an Atom feed as a sitemap and read it more
// often than a full sitemap; the WebSub hub link lets scripts/indexnow.mjs tell Google the moment it changes.
// One entry per sitemap page changed in the 30 days up to the newest change, newest first. Every date comes from
// the sitemap, so the feed changes only when the sitemap does (no inflated freshness).
{
  const feedUrl = `${SITE}/updates.xml`;
  const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const xml = s => esc(s).replace(/'/g, "&#39;");
  const pageMeta = u => {
    const html = readFileSync(ROOT + u.slice(SITE.length + 1) + "index.html", "utf8");
    const title = html.match(/<title>([^<]*)<\/title>/)?.[1], desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1];
    if (!title || !desc) throw new Error(`updates.xml: no title or meta description in ${u}`);
    return { title: unesc(title), desc: unesc(desc) };
  };
  const newest = urls.map(lastmodOf).sort().pop();
  const since = new Date(Date.parse(newest) - 30 * 864e5).toISOString().slice(0, 10);
  const changed = urls.map((u, i) => ({ u, i, d: lastmodOf(u) })).filter(x => x.d >= since).sort((a, b) => b.d.localeCompare(a.d) || a.i - b.i);
  writeFileSync(ROOT + "updates.xml", `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>CryptoPriceTicker.com: recently updated pages</title>
  <subtitle>Coin, sector, comparison and tool pages changed in the last 30 days, newest first.</subtitle>
  <id>${feedUrl}</id>
  <link rel="self" type="application/atom+xml" href="${feedUrl}" />
  <link rel="alternate" type="text/html" href="${SITE}/" />
  <link rel="hub" href="${WEBSUB_HUB}" />
  <updated>${newest}T00:00:00Z</updated>
  <author><name>CryptoPriceTicker.com</name><uri>${SITE}/</uri></author>
  <icon>${SITE}/favicon.svg</icon>
${changed.map(({ u, d }) => { const m = pageMeta(u); return `  <entry>
    <title>${xml(m.title)}</title>
    <id>tag:cryptopriceticker.com,${d}:${u.slice(SITE.length + 1) || "home"}</id>
    <link rel="alternate" type="text/html" href="${u}" />
    <updated>${d}T00:00:00Z</updated>
    <summary type="text">${xml(m.desc)}</summary>
  </entry>`; }).join("\n")}
</feed>
`);
}

// 3. Redirects for renamed tickers (Cloudflare Pages _redirects syntax)
const redirects = coins.filter(c => c.formerly).flatMap(c => [
  `/coin/${slug(c.formerly)} /coin/${slug(c.sym)}/ 301`,
  `/coin/${slug(c.formerly)}/ /coin/${slug(c.sym)}/ 301`
]);
// Guessed addresses (people, AI answers, other sites): the coin's name (/coin/bitcoin/) and the upper-case
// ticker (/coin/BTC/). Pages matches redirect paths case-sensitively; a name that equals any ticker or
// existing path is skipped so no rule can point at itself.
const taken = new Set([...coins.map(c => slug(c.sym)), ...coins.filter(c => c.formerly).map(c => slug(c.formerly))]);
const nameSlug = c => shortName(c).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// Earlier names of renamed projects, so that addresses built from the old name keep working.
const OLD_NAMES = { AERO: ["aerodrome-finance", "aerodrome"], CAKE: ["pancakeswap"], GRAM: ["toncoin"], SKY: ["maker"], S: ["fantom"] };
for (const c of coins) {
  const to = `/coin/${slug(c.sym)}/`;
  for (const ns of [nameSlug(c), ...(OLD_NAMES[c.sym] || [])]) if (ns && !taken.has(ns)) { taken.add(ns); redirects.push(`/coin/${ns} ${to} 301`, `/coin/${ns}/ ${to} 301`); }
  if (c.sym !== slug(c.sym)) redirects.push(`/coin/${c.sym} ${to} 301`, `/coin/${c.sym}/ ${to} 301`);
}
// The previous site's language prefixes (crawlers still ask for its pages under each of them).
const OLD_LANGS = ["de", "es", "et", "fr", "it", "ja", "ko", "pt", "ru", "tr", "zh"];
// The domain's previous site (2020-2022) had coin pages at /en/currencies/<coin-name>, and Googlebot and old links
// still ask for them: send each one we cover to our page for the same coin (the rest stay 404). Its language home
// pages go home, and /rss (asked for daily by feed readers) goes to the site's feed.
const legacy = new Set();
for (const c of coins) for (const s of [nameSlug(c), slug(c.sym), ...(OLD_NAMES[c.sym] || [])]) {
  if (!s || legacy.has(s)) continue;
  legacy.add(s);
  redirects.push(`/en/currencies/${s} /coin/${slug(c.sym)}/ 301`, `/en/currencies/${s}/ /coin/${slug(c.sym)}/ 301`);
}
redirects.push("/en / 301", "/en/ / 301", "/rss /market/feed.xml 301", "/rss/ /market/feed.xml 301");
// Googlebot also asks for the same coin pages under the old site's other languages and with no language at all
// (/zh/currencies/unus-sed-leo, /currencies/raksur; Cloudflare logs Dec 2026): send them to the /en/ form above,
// which goes on to our coin page or a 404 for coins we don't cover. 12 splat rules instead of ~2,700 static ones
// (Pages allows 2,000 static and 100 dynamic). Their language home pages go home.
for (const l of OLD_LANGS) redirects.push(`/${l}/currencies/* /en/currencies/:splat 301`, `/${l} / 301`, `/${l}/ / 301`);
redirects.push("/currencies/* /en/currencies/:splat 301");
// Old addresses that external sites still link to (backlink audit, docs/BACKLINKS.md): the old news articles
// (ground.news article pages link to /en/crypto-news/<id>/<slug>) and the old movers page go to the weekly
// market report; the old ICO page goes home. Cloudflare folds the "//en/..." form those links use into "/en/...".
redirects.push("/market-movers /market/ 301", "/market-movers/ /market/ 301",
  "/en/crypto-news /market/ 301", "/en/crypto-news/ /market/ 301", "/en/crypto-news/* /market/ 301",
  "/icos / 301", "/icos/ / 301",
  // The same old articles without the /en/ prefix or under another language (crawlers fetch both, Cloudflare logs Dec 2026).
  "/crypto-news /market/ 301", "/crypto-news/ /market/ 301", "/crypto-news/* /market/ 301",
  ...OLD_LANGS.map(l => `/${l}/crypto-news/* /market/ 301`));
// Sitemap names crawlers guess when they lose track of the real one (Bingbot asks for these weekly; crawl-watch).
redirects.push(...["/sitemap_index.xml", "/sitemap.xml.gz", "/sitemaps.xml", "/sitemap.txt"].map(p => `${p} /sitemap.xml 301`));
redirects.push(...compare.redirects());
// Deeper coin addresses from the 2022 script (/coin/<ticker>/<name>-price-charts; Bingbot still asks, crawl-watch
// 21 Dec 2026) go to the coin page; an unknown ticker then gets the normal 404. A placeholder needs a non-empty
// segment, so /coin/<ticker>/ itself never matches.
redirects.push("/coin/:sym/:rest /coin/:sym/ 301");
writeFileSync(ROOT + "_redirects", `# Generated by scripts/build-coin-pages.mjs — renamed tickers keep their old links working.
# Docs: https://developers.cloudflare.com/pages/configuration/redirects/
/coin / 301
/coin/ / 301
${redirects.join("\n")}
`);

// 3b. Bell Brief on the home page (content/bell.json, written by scripts/build-bell.mjs twice per trading day; the same
// section comes from the Cloudflare Worker in scripts/bell-worker/ through the /bell endpoint)
const bellHtml = () => `<link rel="stylesheet" href="/assets/bell.css" />\n      ${bellSection(bell)}`;
{
  const path = ROOT + "index.html", h = readFileSync(path, "utf8");
  const a = h.indexOf("<!-- bell-brief:start"), b = h.indexOf("<!-- bell-brief:end -->");
  if (a < 0 || b < 0) throw new Error("bell-brief markers not found in index.html");
  writeFileSync(path, h.slice(0, h.indexOf("\n", a) + 1) + "      " + bellHtml() + "\n      " + h.slice(b));
}

// 4. Coin link list on the home page
const indexPath = ROOT + "index.html";
const html = readFileSync(indexPath, "utf8");
const start = html.indexOf("<!-- coin-index:start");
const end = html.indexOf("<!-- coin-index:end -->");
if (start < 0 || end < 0) throw new Error("coin-index markers not found in index.html");
const startLineEnd = html.indexOf("\n", start) + 1;
const links = byCap.map(c => `          <a href="/coin/${slug(c.sym)}/">${esc(nameSym(c.name, c.sym))}</a>`).join("\n");
writeFileSync(indexPath, html.slice(0, startLineEnd) + links + "\n" + html.slice(end));

// 4a. Claim Check box on the home page, from the same markup as coin pages (no page coin: the claim names it).
{
  const h = readFileSync(indexPath, "utf8");
  const a = h.indexOf("<!-- claim-check:start"), b = h.indexOf("<!-- claim-check:end -->");
  if (a < 0 || b < 0) throw new Error("claim-check markers not found in index.html");
  writeFileSync(indexPath, h.slice(0, h.indexOf("\n", a) + 1) + claimBox("SOL is up 300% this year", "BTC never fell 30% in the last 90 days", null) + "\n      " + h.slice(b));
}

// 4b. Sector hub links on the home page: the home page is the page Google crawls most, and without this list the
// nine hubs were linked only from the heatmap, the weekly report and coin pages (seo-audit: 13–41 inbound links).
{
  const h = readFileSync(indexPath, "utf8");
  const a = h.indexOf("<!-- sector-index:start"), b = h.indexOf("<!-- sector-index:end -->");
  if (a < 0 || b < 0) throw new Error("sector-index markers not found in index.html");
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const hubs = sectors.map(x => `          <a href="/sector/${x.slug}/">${esc(cap(x.listNoun))}</a>`).join("\n");
  writeFileSync(indexPath, h.slice(0, h.indexOf("\n", a) + 1) + hubs + "\n" + h.slice(b));
}

// 4b2. Comparison page links on the home page, for the same reason as 4b: the 20 /compare/ pages were linked only
// from /compare/ and coin pages, which Google rarely fetches (Dec 2026 SEO plan, step 4).
{
  const h = readFileSync(indexPath, "utf8");
  const a = h.indexOf("<!-- compare-index:start"), b = h.indexOf("<!-- compare-index:end -->");
  if (a < 0 || b < 0) throw new Error("compare-index markers not found in index.html");
  const pairs = comparePairs.map(p => `          <a href="/compare/${p.slug}/">${esc(shortName(p.a))} vs ${esc(shortName(p.b))}</a>`).join("\n");
  writeFileSync(indexPath, h.slice(0, h.indexOf("\n", a) + 1) + pairs + (pairs ? "\n" : "") + h.slice(b));
}

// 4c. One dated fact under the home heading (Dec 16 redesign): what the largest coins did over the last full week of
// daily closes, so the first lines of the page carry a real, checkable number. Empty until coin-stats.json has data.
{
  const h = readFileSync(indexPath, "utf8");
  const a = h.indexOf("<!-- week-fact:start"), b = h.indexOf("<!-- week-fact:end -->");
  if (a < 0 || b < 0) throw new Error("week-fact markers not found in index.html");
  const moved = byCap.filter(c => !c.sectors.includes("Stable") && typeof stats[c.sym]?.change7d === "number");
  let fact = "";
  if (moved.length >= 10) {
    const top = moved.slice(0, 10);
    const asOf = top.map(c => stats[c.sym].asOf).sort().pop();
    const fell = top.filter(c => stats[c.sym].change7d < 0).length;
    const best = [...moved].sort((x, y) => stats[y.sym].change7d - stats[x.sym].change7d)[0];
    const rose = stats[best.sym].change7d > 0;
    fact = `        <p class="hero-fact">In the week to <time datetime="${asOf}">${longDate(asOf)}</time>, ${fell === 0 ? "none" : fell === 10 ? "all" : fell} of the 10 largest coins (stablecoins aside) fell. ${rose ? `<a href="/coin/${slug(best.sym)}/">${esc(shortName(best))}</a> did best of the ${moved.length} tracked here, up ${stats[best.sym].change7d.toFixed(2)}%.` : `Every coin tracked here fell.`} <a href="/market/">Weekly report</a></p>\n`;
  }
  writeFileSync(indexPath, h.slice(0, h.indexOf("\n", a) + 1) + fact + "        " + h.slice(b));
}

// 5. Home table snapshot: the top 25 rows as the first HTML, so crawlers and AI answer engines that
// don't run scripts see names, prices, market caps and links. The markup matches the first render of
// rowHtml() in assets/app.js (registry seed price marked is-stale, "—" until live data arrives), so the
// live render replaces it without a visible jump. No data-sym: app.js only wires its own rows.
{
  const h = readFileSync(indexPath, "utf8");
  const top = byCap.slice(0, 25);
  const dash = `<span class="muted">—</span>`;
  const rows = top.map((c, i) => `<tr class="snap-row"><td class="col-center col-star"></td><td class="col-center col-rank">${i + 1}</td>` +
    `<td class="col-left col-coin"><a class="coin-cell" href="/coin/${slug(c.sym)}/">${avatarHtml(c)}<span class="coin-main"><span class="coin-name">${esc(c.name)}</span><span class="coin-sym-row"><span class="coin-sym">${esc(c.sym)}</span><span class="ex-badge">…</span></span></span></a></td>` +
    `<td class="col-price is-stale">${usd(c.price)}</td><td class="col-chg"><span class="chg-pill">—</span></td><td class="hide-mobile">${dash}</td><td class="col-center hide-mobile col-spark"></td>` +
    `<td class="hide-mobile">${compact(c.price * c.supply * 1e6)}</td><td class="hide-tablet muted">—</td><td class="col-bag"></td><td class="col-center col-more"></td></tr>`).join("\n");
  const asOf = longDate(String(registryUpdated || updated).slice(0, 10));
  const next = h
    .replace(/<tbody id="tableBody">[\s\S]*?<\/tbody>/, () => `<tbody id="tableBody">\n${rows}\n          </tbody>`)
    .replace(/(<caption class="sr-only">Live cryptocurrency prices, ranked by market cap\.)[^<]*(<\/caption>)/,
      (_, a, b) => `${a} Prices shown before live data loads are from ${asOf}. Select a column header to sort.${b}`);
  if (!next.includes('class="snap-row"')) throw new Error("index.html: tableBody not found for the home table snapshot");
  writeFileSync(indexPath, next);
}

// ---------- Cache busting: /assets/* URLs carry a content hash (?v=…) ----------
// _headers caches /assets/* for a year as immutable, so every page (generated or hand-written) and
// the service worker must point at the current hash. CI re-runs this script and fails on any diff,
// so an edit to app.css/app.js/coins.js/theme-init.js can't ship without updated links.
// Stylesheets are served minified: assets/<name>.min.css is generated here from assets/<name>.css (the file to
// edit), and every page links the .min.css (scripts/lib/minify-css.mjs; seo-lint checks the copy is current).
const MIN_CSS = { "app.css": "app.min.css", "bell.css": "bell.min.css", "race.css": "race.min.css", "liq.css": "liq.min.css", "heatmap.css": "heatmap.min.css" };
// Scripts likewise (Dec 6): assets/<name>.min.js is generated from assets/<name>.js (the file to edit) by
// scripts/lib/minify-js.mjs, and pages, meta tags, data-lazy-script and sw.js point at the .min.js. theme-init.js
// is not listed: the build inlines it (below).
const JS = ["app", "coins", "consent", "flash", "race", "heatmap", "bell", "agent", "ondevice", "chart", "home-plus", "timemachine", "moment", "pricelist", "spikes", "screener", "depth", "flow", "moves", "walls", "liq", "lazy", "claim", "claim-box", "push", "receipts"];
const MIN = { ...MIN_CSS, ...Object.fromEntries(JS.map(n => [n + ".js", n + ".min.js"])) };
for (const [src, min] of Object.entries(MIN)) {
  const text = readFileSync(ROOT + "assets/" + src, "utf8");
  const out = src.endsWith(".css") ? minifyCss(text) : minifyJs(text);
  if (!existsSync(ROOT + "assets/" + min) || readFileSync(ROOT + "assets/" + min, "utf8") !== out) writeFileSync(ROOT + "assets/" + min, out);
}
const ASSETS = ["theme-init.js", ...Object.values(MIN)];
const ver = Object.fromEntries(ASSETS.map(f => [f, createHash("sha256").update(readFileSync(ROOT + "assets/" + f)).digest("hex").slice(0, 10)]));
const assetRe = new RegExp(String.raw`\/assets\/((?:app|bell|race|liq|heatmap)(?:\.min)?\.css|theme-init\.js|(?:${JS.join("|")})(?:\.min)?\.js)(\?v=[0-9a-f]+)?`, "g");
const htmlFiles = [];
const walk = dir => readdirSync(ROOT + dir, { withFileTypes: true }).forEach(d => {
  if (d.name.startsWith(".") || d.name === "node_modules") return;
  const rel = dir + d.name;
  if (d.isDirectory()) walk(rel + "/"); else if (d.name.endsWith(".html")) htmlFiles.push(rel);
});
walk("");
// The theme script must run before first paint, so it used to be a blocking request on every page.
// It is now inlined (comment lines stripped) and allowed by its hash in the CSP in _headers, which
// this script keeps in sync. assets/theme-init.js stays the one place to edit it.
const themeJs = "/*theme*/" + readFileSync(ROOT + "assets/theme-init.js", "utf8").split("\n").filter(l => !/^\s*\/\//.test(l)).map(l => l.trim()).filter(Boolean).join("\n");
const themeHash = "'sha256-" + createHash("sha256").update(themeJs).digest("base64") + "'";
const themeTag = `<script>${themeJs}</script>`;
const themeRe = /<script>\/\*theme\*\/[\s\S]*?<\/script>|<script src="\/assets\/theme-init\.js(\?v=[0-9a-f]+)?"><\/script>/g;
const switcherRe = /(<div class="theme-switcher" role="group" aria-label="Colour theme">)[\s\S]*?(<\/div>)/g;
const darkColorRe = /<meta name="theme-color" content="#[0-9a-f]{6}" media="\(prefers-color-scheme: dark\)" \/>/g;
const lightColorRe = /<meta name="theme-color" content="#[0-9a-f]{6}" media="\(prefers-color-scheme: light\)" \/>/g;
const LIGHT_BAR = "#ffffff";
// The consent banner is the largest thing a first-time visitor's phone paints, and it waited for every deferred
// script before it (app.js, coins.js, flash.js ...): Lighthouse mobile put the home page's LCP at 4.1 s while
// the heading painted at 1.4 s. consent.js needs nothing from them, so it runs first among the deferred scripts.
function consentFirst(html) {
  const tag = html.match(/\n[ \t]*<script src="\/assets\/consent(?:\.min)?\.js\?v=[0-9a-f]+" defer><\/script>/);
  if (!tag) return html;
  const rest = html.replace(tag[0], "");
  const first = rest.search(/\n[ \t]*<script src="\/assets\/[\w.-]+\?v=[0-9a-f]+" defer><\/script>/);
  return first < 0 || first > tag.index ? html : rest.slice(0, first) + tag[0] + rest.slice(first);
}
// Text size: Chrome 146+ on Android grows the page's text with the phone's own text-size setting when a page
// opts in with <meta name="text-scale" content="scale">. Font sizes are in rem and the root keeps the browser
// default, so everything follows. Widgets (/embed/) live in fixed-size frames on other sites and stay out.
function textScale(f, html) {
  if (f.startsWith("embed/") || /<meta name="text-scale"/.test(html)) return html;
  return html.replace(/(\n([ \t]*)<meta name="viewport"[^>]*>)/, (m, tag, ind) => `${tag}\n${ind}<meta name="text-scale" content="scale" />`);
}
for (const f of [...htmlFiles, "sw.js"]) {
  const before = readFileSync(ROOT + f, "utf8");
  const after = consentFirst(before.replace(assetRe, (_, name) => { const n = MIN[name.replace(".min.", ".")] || name; return `/assets/${n}?v=${ver[n]}`; }).replace(themeRe, () => themeTag)
    .replace(switcherRe, (_, open, close) => open + themeButtons + close)
    .replace(darkColorRe, `<meta name="theme-color" content="${DARK_BAR}" media="(prefers-color-scheme: dark)" />`)
    .replace(lightColorRe, `<meta name="theme-color" content="${LIGHT_BAR}" media="(prefers-color-scheme: light)" />`));
  const scaled = f.endsWith(".html") ? textScale(f, after) : after;
  if (scaled !== before) writeFileSync(ROOT + f, scaled);
}
{
  const headers = readFileSync(ROOT + "_headers", "utf8");
  const next = headers.replace(/script-src 'self'( 'sha256-[A-Za-z0-9+\/=]+')?/, `script-src 'self' ${themeHash}`);
  if (next !== headers) writeFileSync(ROOT + "_headers", next);
}

console.log(`Built ${coins.length} coin pages, ${sectors.length} sector pages, the converter, heatmap and market report, sitemap.xml (${urls.length} URLs), _redirects (${redirects.length} rules) and the home-page coin list.`);
if (!existsSync(ROOT + "og-image.jpg")) console.warn("⚠ og-image.jpg is missing");
