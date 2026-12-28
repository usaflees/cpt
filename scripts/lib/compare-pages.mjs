// Coin comparison pages, called from scripts/build-coin-pages.mjs:
//   compare/index.html           hub listing every pair
//   compare/<a>-vs-<b>/index.html one page per pair in content/compare-pairs.json
// Every figure comes from assets/coins.js and content/coin-stats.json (weekly data refresh),
// so the pages are rebuilt with the rest of the site. The "What is the difference" section is hand-written
// (content/compare-notes.json, checked against content/coin-profiles.json); a pair without notes just skips it.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from "node:fs";
import { ROOT } from "./registry.mjs";

const MAX_PAIRS = 20; // docs/STRATEGY.md B6: curated, high-demand pairs only

// Validated pair list: [{ a, b, slug }] with coin objects. Unknown or duplicate pairs stop the build.
export function loadComparePairs(coins) {
  const path = ROOT + "content/compare-pairs.json";
  if (!existsSync(path)) return [];
  const raw = JSON.parse(readFileSync(path, "utf8")).pairs || [];
  if (raw.length > MAX_PAIRS) throw new Error(`content/compare-pairs.json: ${raw.length} pairs (max ${MAX_PAIRS})`);
  const bySym = new Map(coins.map(c => [c.sym, c]));
  const seen = new Set();
  return raw.map(([x, y]) => {
    const a = bySym.get(x), b = bySym.get(y);
    if (!a || !b || x === y) throw new Error(`content/compare-pairs.json: unknown or invalid pair ${x}/${y}`);
    const key = [x, y].sort().join("/");
    if (seen.has(key)) throw new Error(`content/compare-pairs.json: duplicate pair ${x}/${y}`);
    seen.add(key);
    return { a, b, slug: `${x.toLowerCase()}-vs-${y.toLowerCase()}` };
  });
}

// { <slug>: [paragraphs] } plus the date they were checked. A note for a pair that no longer exists stops the build.
function loadCompareNotes(pairs) {
  const path = ROOT + "content/compare-notes.json";
  if (!existsSync(path)) return { pairs: {} };
  const notes = JSON.parse(readFileSync(path, "utf8"));
  const stray = Object.keys(notes.pairs).filter(s => !pairs.some(p => p.slug === s));
  if (stray.length) throw new Error(`content/compare-notes.json: no such pair: ${stray.join(", ")}`);
  return notes;
}

// h: helpers and data from build-coin-pages.mjs (one source for formatting and the page chrome).
export function comparePages(pairs, h) {
  const { SITE, coins, stats, rankOf, updated, esc, usd, compact, pctText, pctClass, longDate, shortName, avatarHtml, topbar, corrWord, firstFit, sectorNames, profiles, later } = h;
  const notes = loadCompareNotes(pairs);
  const date = later(updated, notes.checked); // when any comparison page last changed, for dateModified and the sitemap
  const pageUrl = p => `${SITE}/compare/${p.slug}/`;
  const hubUrl = `${SITE}/compare/`;
  const mcap = c => c.price * c.supply * 1e6;
  const isStable = c => c.sectors.includes("Stable");
  const monthName = ym => new Date(ym + "-01T00:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const sig = v => v.toLocaleString("en-US", { maximumSignificantDigits: v >= 1000 ? 7 : 4 });
  const pts = v => Math.abs(v).toFixed(1);
  const times = v => (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString("en-US"));
  const rose = v => (v >= 0 ? "rose" : "fell");
  // "1 BTC = 34.4 ETH": always state the dearer coin in units of the cheaper one.
  const ratio = (a, pa, b, pb) => (pa >= pb ? `1 ${esc(a.sym)} = ${sig(pa / pb)} ${esc(b.sym)}` : `1 ${esc(b.sym)} = ${sig(pb / pa)} ${esc(a.sym)}`);
  const asOfOf = (sa, sb) => [sa?.asOf, sb?.asOf].filter(Boolean).sort()[0] || updated;

  function summary(a, b, sa, sb) {
    const na = esc(shortName(a)), nb = esc(shortName(b));
    const out = [];
    const ma = mcap(a), mb = mcap(b);
    const big = ma >= mb ? [na, ma, nb, mb] : [nb, mb, na, ma];
    out.push(`${big[0]}'s market cap of about ${compact(big[1])} is ${times(big[1] / big[3])} times ${big[2]}'s (${compact(big[3])}); they rank #${rankOf.get(a.sym)} and #${rankOf.get(b.sym)} of the ${coins.length} coins tracked here.`);
    if (!sa || !sb) return out.join(" ");
    if (isStable(a) && isStable(b)) {
      const band = s => (((s.high52w - s.low52w) / s.low52w) * 100).toFixed(2);
      out.push(`Both are US-dollar stablecoins. Over the past year ${na} closed between ${usd(sa.low52w)} and ${usd(sa.high52w)} per day (a ${band(sa)}% range) and ${nb} between ${usd(sb.low52w)} and ${usd(sb.high52w)} (${band(sb)}%).`);
      out.push(`Their largest falls between daily closes within the year were ${pts(sa.maxDrawdown1y)}% and ${pts(sb.maxDrawdown1y)}%.`);
      return out.join(" ");
    }
    if (sa.change1y != null && sb.change1y != null) {
      const gap = sa.change1y - sb.change1y;
      out.push(`Over the past year ${na} ${rose(sa.change1y)} ${pts(sa.change1y)}% and ${nb} ${rose(sb.change1y)} ${pts(sb.change1y)}%, a gap of ${pts(gap)} percentage points in ${gap >= 0 ? na : nb}'s favor.`);
    }
    if (sa.change30d != null && sb.change30d != null)
      out.push(`In the 30 days to ${longDate(asOfOf(sa, sb))} ${na} ${rose(sa.change30d)} ${pts(sa.change30d)}% and ${nb} ${rose(sb.change30d)} ${pts(sb.change30d)}%.`);
    // Two short paragraphs: size and returns first, then risk (volatility, falls, distance from the high, correlation).
    const risk = [];
    const [hi, lo] = sa.volatility30d >= sb.volatility30d ? [[na, sa], [nb, sb]] : [[nb, sb], [na, sa]];
    risk.push(`${hi[0]} was the more volatile of the two over the last 30 days (${hi[1].volatility30d}% annualized against ${lo[1].volatility30d}%).`);
    if (typeof sa.maxDrawdown1y === "number" && typeof sb.maxDrawdown1y === "number")
      risk.push(`Within the year, ${na}'s largest fall between daily closes was ${pts(sa.maxDrawdown1y)}% and ${nb}'s was ${pts(sb.maxDrawdown1y)}%.`);
    const fromHigh = s => ((s.close - s.high52w) / s.high52w) * 100;
    risk.push(`On ${longDate(asOfOf(sa, sb))} ${na} was ${pts(fromHigh(sa))}% below its 52-week high and ${nb} ${pts(fromHigh(sb))}% below its own.`);
    const months = commonMonths(sa, sb).filter(m => m.ca != null && m.cb != null && m.month < asOfOf(sa, sb).slice(0, 7));
    if (months.length >= 3) {
      const wins = months.filter(m => m.ca > m.cb).length;
      out.push(`In ${wins} of the last ${months.length} complete months, ${na} did better than ${nb}.`);
      const worst = k => months.reduce((w, m) => (m[k] < w[k] ? m : w));
      const wa = worst("ca"), wb = worst("cb");
      risk.push(`Of the last ${months.length} complete months, ${na}'s worst was ${monthName(wa.month)} (${pctText(wa.ca)}) and ${nb}'s was ${monthName(wb.month)} (${pctText(wb.cb)}).`);
    }
    const corr = (c, s) => (c.sym === "BTC" ? null : typeof s.corrBtc90d === "number" ? s.corrBtc90d : null);
    if (a.sym === "BTC" || b.sym === "BTC") {
      const [o, so] = a.sym === "BTC" ? [b, sb] : [a, sa];
      const r = corr(o, so);
      if (r !== null) risk.push(`Over the last 90 days the daily moves of ${esc(shortName(o))} and Bitcoin had a correlation of ${r.toFixed(2)} (${corrWord(r)}; 1 would mean moving in lockstep).`);
    } else {
      const ra = corr(a, sa), rb = corr(b, sb);
      if (ra !== null && rb !== null) risk.push(`Measured against Bitcoin's daily moves over 90 days, ${na} had a correlation of ${ra.toFixed(2)} and ${nb} ${rb.toFixed(2)}.`);
    }
    return out.join(" ") + (risk.length ? `</p>\n      <p class="prose">${risk.join(" ")}` : "");
  }

  function commonMonths(sa, sb) {
    const mb = new Map((sb?.monthly || []).map(m => [m.month, m]));
    return (sa?.monthly || []).filter(m => mb.has(m.month)).map(m => ({ month: m.month, a: m.close, b: mb.get(m.month).close, ca: m.change, cb: mb.get(m.month).change }));
  }

  const chrome = ({ title, description, canonical, jsonLd, body, og }) => `<!DOCTYPE html>
<!-- Generated by scripts/build-coin-pages.mjs (scripts/lib/compare-pages.mjs) from content/compare-pairs.json — edit those, not this file. -->
<html lang="en" data-theme="kali">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${canonical}" />
  <link rel="preload" href="/assets/app.css" as="style" />
  <meta name="theme-color" content="#0b0f17" media="(prefers-color-scheme: dark)" />
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
  <meta name="color-scheme" content="dark light" />
  <link rel="icon" href="/favicon.ico" sizes="32x32" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="CryptoPriceTicker.com" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${canonical}" />
  ${og ? h.ogImage(og) : `<meta property="og:image" content="${SITE}/og-image.jpg" />`}
  <meta name="twitter:card" content="summary_large_image" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <script src="/assets/theme-init.js"></script>
  <link rel="stylesheet" href="/assets/app.css" />
  <script src="/assets/coins.js" defer></script>
  <script src="/assets/app.js" defer></script>
  <script src="/assets/consent.js" defer></script>
</head>
<body data-page="compare">
  <a class="skip-link" href="#main">Skip to content</a>
  ${topbar(false)}

  <main class="container" id="main">
${body}
  </main>

  <footer class="container site-footer" style="padding-top:0">
    <span><img class="footer-mark" src="/brand/mark.svg" width="18" height="18" alt="" /><a href="/">CryptoPriceTicker.com</a> — live multi-exchange crypto prices. No login, no ads. <a href="https://github.com/usaflees/cpt">Public source code</a>, hosted on Cloudflare Pages. <a href="/heatmap/">Heatmap</a> · <a href="/market/">Weekly report</a> · <a href="/compare/">Compare coins</a> · <a href="/convert/">Converter</a> · <a href="/widgets/">Free widgets</a> · <a href="/about/">About &amp; methodology</a> · <a href="/brand/">Brand kit</a> · <a href="/accessibility/">Accessibility</a> · <a href="/trust/">Trust &amp; safety</a> · <button type="button" class="link-btn" data-consent-open>Cookie settings</button></span>
    <p class="disclaimer">Not financial advice. Prices come from public exchange data and may be delayed or inaccurate.</p>
  </footer>
</body>
</html>
`;

  const pairLinks = list => list.map(p => `<a href="/compare/${p.slug}/">${esc(p.a.sym)} vs ${esc(p.b.sym)} <span>${esc(shortName(p.a))} vs ${esc(shortName(p.b))}</span></a>`).join("\n          ");

  // What sets the two apart, in words, with each one's launch, network and supply rule from the coin profiles.
  function differenceSection(p) {
    const text = notes.pairs[p.slug];
    if (!text) return "";
    const fact = c => {
      const x = profiles.coins[c.sym];
      return x ? `\n        <li><strong>${esc(shortName(c))}.</strong> ${[["Launch", x.launched], ["Network", x.network], ["Supply", x.supply]].filter(f => f[1]).map(([k, v]) => `${k}: ${esc(v)}.`).join(" ")}</li>` : "";
    };
    const link = c => `<a href="/coin/${c.sym.toLowerCase()}/#about">${esc(shortName(c))}</a>`;
    return `
    <section class="page-section prose" aria-labelledby="diff-h">
      <h2 id="diff-h">What is the difference between ${esc(shortName(p.a))} and ${esc(shortName(p.b))}?</h2>
      ${text.map(t => `<p>${esc(t)}</p>`).join("\n      ")}
      <ul class="brand-rules">${fact(p.a)}${fact(p.b)}
      </ul>
      <p class="disclaimer">Checked on ${longDate(notes.checked)}. The sources are on the ${link(p.a)} and ${link(p.b)} pages.</p>
    </section>
`;
  }

  function pairPage(p) {
    const { a, b } = p;
    const sa = stats[a.sym], sb = stats[b.sym];
    const na = shortName(a), nb = shortName(b);
    const A = esc(a.sym), B = esc(b.sym);
    // Keyword research (1 Dec 2026): people type the pair, then "chart", "price", "which is better". "Chart" waits for
    // an overlay chart on these pages; a stablecoin pair is searched by ticker and is about the peg.
    const stablePair = isStable(a) && isStable(b);
    const title = stablePair ? firstFit([`${a.sym} vs ${b.sym}: ${na} vs ${nb} Peg and Market Cap`, `${a.sym} vs ${b.sym}: Peg and Market Cap Compared`], 60)
      : firstFit([`${na} vs ${nb}: ${a.sym} vs ${b.sym} Price & Performance`, `${na} vs ${nb} (${a.sym} vs ${b.sym}) Compared`, `${a.sym} vs ${b.sym}: Price & Performance Compared`], 60);
    const description = firstFit([
      `${na === a.sym ? na : `${na} (${a.sym})`} vs ${nb === b.sym ? nb : `${nb} (${b.sym})`} side by side: 1-year performance, volatility, market cap, 52-week range and monthly closing prices from daily exchange data.`,
      `${na === a.sym ? na : `${na} (${a.sym})`} vs ${nb === b.sym ? nb : `${nb} (${b.sym})`} side by side: market cap, 1-year performance, volatility, 52-week range and monthly closes from daily exchange data.`,
      `${na} vs ${nb} side by side: market cap, 1-year performance, volatility, 52-week range and monthly closes.`,
      `${a.sym} vs ${b.sym} side by side: market cap, performance, volatility and monthly closes.`
    ], 160);
    const asOf = asOfOf(sa, sb);
    const when = `<time datetime="${asOf}">${longDate(asOf)}</time>`;
    const pa = sa ? sa.close : a.price, pb = sb ? sb.close : b.price;
    const source = sa && sb ? (sa.source === sb.source ? sa.source : `${sa.source} and ${sb.source}`) : "exchange";
    // lead: which side the row favours ("a", "b" or null); x and y are the numbers compared, hi = bigger is better.
    const lead = (x, y, hi = true) => (isStable(a) && isStable(b) || typeof x !== "number" || typeof y !== "number" || x === y ? null : (x > y) === hi ? "a" : "b");
    const cell = (v, on) => (on ? `<td class="cmp-lead">${v}<span class="sr-only"> (leads)</span></td>` : `<td>${v}</td>`);
    const row = (label, fa, fb, l = null) => `<tr><th scope="row" class="col-left">${label}</th>${cell(fa, l === "a")}${cell(fb, l === "b")}</tr>`;
    const group = label => `<tr class="cmp-group"><th scope="colgroup" colspan="3" class="col-left">${label}</th></tr>`;
    const offHigh = s => (s ? (s.close - s.high52w) / s.high52w : null);
    const pill = v => `<span class="chg-pill ${pctClass(v)}">${pctText(v)}</span>`;
    const num = (s, k, f) => (s && typeof s[k] === "number" ? f(s[k]) : "—");
    const supplyText = c => (c.supply >= 1000 ? compact(c.supply * 1e6, "") : (c.supply * 1e6).toLocaleString("en-US", { maximumFractionDigits: 0 })) + " " + esc(c.sym);
    const corrCell = (c, s) => (c.sym === "BTC" ? "1.00 (itself)" : num(s, "corrBtc90d", v => v.toFixed(2)));
    const fromHigh = s => (s ? `${pts(((s.close - s.high52w) / s.high52w) * 100)}%` : "—");
    const sectorText = c => c.sectors.map(k => esc(sectorNames[k] || k)).join(", ");
    const rows = [
      group("Size"),
      row("Price (daily close)", usd(pa), usd(pb)),
      row("Market cap", compact(mcap(a)), compact(mcap(b)), lead(mcap(a), mcap(b))),
      row("Market-cap rank", `#${rankOf.get(a.sym)}`, `#${rankOf.get(b.sym)}`),
      row("Circulating supply", supplyText(a), supplyText(b)),
      group("Returns"),
      row("7 days", pill(sa?.change7d), pill(sb?.change7d), lead(sa?.change7d, sb?.change7d)),
      row("30 days", pill(sa?.change30d), pill(sb?.change30d), lead(sa?.change30d, sb?.change30d)),
      row("90 days", pill(sa?.change90d), pill(sb?.change90d), lead(sa?.change90d, sb?.change90d)),
      row("1 year", pill(sa?.change1y), pill(sb?.change1y), lead(sa?.change1y, sb?.change1y)),
      group("52-week range"),
      row("52-week high", sa ? `${usd(sa.high52w)}<br><span class="muted">${longDate(sa.high52wDate)}</span>` : "—", sb ? `${usd(sb.high52w)}<br><span class="muted">${longDate(sb.high52wDate)}</span>` : "—"),
      row("52-week low", sa ? `${usd(sa.low52w)}<br><span class="muted">${longDate(sa.low52wDate)}</span>` : "—", sb ? `${usd(sb.low52w)}<br><span class="muted">${longDate(sb.low52wDate)}</span>` : "—"),
      row("Below 52-week high", fromHigh(sa), fromHigh(sb), lead(offHigh(sa), offHigh(sb))),
      group("Risk"),
      row("30-day volatility (annualized)", num(sa, "volatility30d", v => v + "%"), num(sb, "volatility30d", v => v + "%"), lead(sa?.volatility30d, sb?.volatility30d, false)),
      row("Largest fall within the year", num(sa, "maxDrawdown1y", v => pts(v) + "%"), num(sb, "maxDrawdown1y", v => pts(v) + "%"), lead(sa?.maxDrawdown1y, sb?.maxDrawdown1y)),
      row("Correlation with BTC (90 days)", corrCell(a, sa), corrCell(b, sb)),
      row("Sector", sectorText(a), sectorText(b))
    ].join("\n            ");
    const months = commonMonths(sa, sb).slice().reverse();
    // A stablecoin that "did better" only drifted further from its peg, so that pair says which close was nearer $1.00.
    const off = v => Math.abs(v - 1);
    const better = m => (stablePair ? (off(m.a) === off(m.b) ? "Tie" : off(m.a) < off(m.b) ? A : B) : m.ca == null || m.cb == null ? "—" : m.ca > m.cb ? A : m.cb > m.ca ? B : "Tie");
    // data-label: on phones each month becomes a small card (month and winner, the two closes, the rate) with these labels.
    const monthRows = months.map(m => `<tr><td class="col-left">${monthName(m.month)}</td><td data-label="${A} close">${usd(m.a)}</td><td data-label="${B} close">${usd(m.b)}</td><td data-label="Rate">${ratio(a, m.a, b, m.b)}</td><td data-label="${stablePair ? "Closer to $1" : "Better"}">${better(m)}</td></tr>`).join("\n          ");
    const others = pairs.filter(o => o !== p && (o.a === a || o.b === a || o.a === b || o.b === b));
    const jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "WebPage", "@id": pageUrl(p), url: pageUrl(p), name: title, description, dateModified: date, isPartOf: { "@id": `${SITE}/#website` },
          about: [{ "@type": "Thing", name: a.name, alternateName: a.sym }, { "@type": "Thing", name: b.name, alternateName: b.sym }] },
        { "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: "Live crypto prices", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Coin comparisons", item: hubUrl },
          { "@type": "ListItem", position: 3, name: `${a.sym} vs ${b.sym}`, item: pageUrl(p) }
        ] }
      ]
    };
    const body = `    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Live crypto prices</a> › <a href="/compare/">Coin comparisons</a> › <span aria-current="page">${A} vs ${B}</span></nav>
    <section class="hero" aria-labelledby="cmp-h">
      <div class="coin-title">${avatarHtml(a, true)}${avatarHtml(b, true)}<h1 id="cmp-h" class="hero-title">${stablePair ? `${A} vs ${B} (${esc(na)} vs ${esc(nb)})` : `${esc(na)} vs ${esc(nb)} (${A} vs ${B})`}</h1></div>
      <p class="hero-facts">As of ${when} (${esc(source)} daily close): ${esc(na)} closed at ${usd(pa)} and ${esc(nb)} at ${usd(pb)}, so ${ratio(a, pa, b, pb)}.</p>
      <p class="hero-actions"><a class="action-btn btn-accent" href="/coin/${a.sym.toLowerCase()}/">⚡ Live ${A} price</a> <a class="action-btn btn-accent" href="/coin/${b.sym.toLowerCase()}/">⚡ Live ${B} price</a> <a class="action-btn" href="/convert/?from=${a.sym.toLowerCase()}&amp;to=${b.sym.toLowerCase()}">🔁 Convert ${A} to ${B}</a></p>
    </section>

${differenceSection(p)}
    <section class="page-section" aria-labelledby="sum-h">
      <h2 id="sum-h">${!sa || !sb || (!stablePair && (sa.change1y == null || sb.change1y == null)) ? `${A} vs ${B}: what the numbers show` : stablePair ? `${A} vs ${B}: which held its peg more closely?` : `Which performed better over 1 year: ${esc(na)} or ${esc(nb)}?`}</h2>
      <p class="prose">${summary(a, b, sa, sb)}</p>
    </section>

    <section class="page-section" aria-labelledby="tbl-h">
      <h2 id="tbl-h">${A} vs ${B} market cap, volatility and 52-week range</h2>
      <div class="table-wrap">
        <table class="history-table compare-table">
          <caption class="sr-only">${esc(na)} and ${esc(nb)} compared: price, market cap, performance, range, volatility and correlation</caption>
          <thead><tr><th scope="col" class="col-left">Measure</th><th scope="col">${na === A ? esc(na) : `${esc(na)} (${A})`}</th><th scope="col">${nb === B ? esc(nb) : `${esc(nb)} (${B})`}</th></tr></thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
      ${isStable(a) && isStable(b) ? "" : `<p class="cmp-key muted"><span class="cmp-swatch" aria-hidden="true"></span> Shaded: the bigger market cap, the better return, the coin nearer its high, the steadier price and the smaller fall.</p>`}
      <p class="disclaimer" style="margin-top:8px">Daily closes (UTC) from ${esc(source)}, as of ${longDate(asOf)}. Market cap uses the snapshot price × circulating supply. Updated weekly.</p>
    </section>
${months.length ? `
    <section class="page-section" aria-labelledby="mon-h">
      <h2 id="mon-h">${A} and ${B} monthly closing prices</h2>
      <div class="table-wrap">
        <table class="history-table month-table">
          <caption class="sr-only">Month-end closing prices of ${esc(na)} and ${esc(nb)} in USD, the exchange rate between them, and which ${stablePair ? "closed nearer $1.00" : "did better that month"}</caption>
          <thead><tr><th scope="col" class="col-left">Month</th><th scope="col">${A} close</th><th scope="col">${B} close</th><th scope="col">Rate</th><th scope="col">${stablePair ? "Closer to $1.00" : "Better month"}</th></tr></thead>
          <tbody>
          ${monthRows}
          </tbody>
        </table>
      </div>
      <p class="disclaimer" style="margin-top:8px">${stablePair ? "“Closer to $1.00” compares the two month-end closes before rounding; the latest month may still be running." : `“Better month” compares each coin's change over that calendar month; the latest month may still be running.`}</p>
    </section>
` : ""}
    <nav class="page-section" aria-labelledby="more-h">
      <h2 id="more-h">More comparisons</h2>
      <div class="related-list pair-links">
          ${pairLinks(others.length ? others : pairs.filter(o => o !== p).slice(0, 6))}
      </div>
      <p style="margin-top:10px"><a href="/compare/">All ${pairs.length} coin comparisons →</a></p>
    </nav>`;
    return chrome({ title, description, canonical: pageUrl(p), jsonLd, body, og: `og/compare-${p.slug}.jpg` });
  }

  function hubPage() {
    const title = "Crypto Comparisons: Coin vs Coin Performance Side by Side";
    const description = `${pairs.length} crypto comparisons, from ${pairs.some(p => p.slug === "usdt-vs-usdc") ? "Bitcoin vs Ethereum to USDT vs USDC" : "Bitcoin vs Ethereum and more"}: 1-year performance, volatility, market cap and monthly closes from daily exchange data.`;
    const asOf = Object.values(stats).map(s => s.asOf).filter(Boolean).sort().pop() || updated;
    // Complete months in which each coin of the pair rose more than the other (as on the pair page).
    const betterMonths = p => {
      const sa = stats[p.a.sym], sb = stats[p.b.sym];
      if (isStable(p.a) && isStable(p.b)) return "—";
      const ms = commonMonths(sa, sb).filter(m => m.ca != null && m.cb != null && m.month < asOfOf(sa, sb).slice(0, 7));
      return ms.length >= 3 ? `${esc(p.a.sym)} ${ms.filter(m => m.ca > m.cb).length} · ${esc(p.b.sym)} ${ms.filter(m => m.cb > m.ca).length}` : "—";
    };
    const rows = pairs.map(p => {
      const sa = stats[p.a.sym], sb = stats[p.b.sym];
      return `<tr>
            <td class="col-left"><a href="/compare/${p.slug}/">${esc(shortName(p.a))} vs ${esc(shortName(p.b))}</a></td>
            <td>${esc(p.a.sym)} <span class="chg-pill ${pctClass(sa?.change1y)}">${pctText(sa?.change1y)}</span></td>
            <td>${esc(p.b.sym)} <span class="chg-pill ${pctClass(sb?.change1y)}">${pctText(sb?.change1y)}</span></td>
            <td class="hide-mobile">${times(Math.max(mcap(p.a), mcap(p.b)) / Math.min(mcap(p.a), mcap(p.b)))}×</td>
            <td class="hide-mobile">${betterMonths(p)}</td>
          </tr>`;
    }).join("\n          ");
    // Widest and narrowest 1-year gap between the two coins of a pair (stablecoin pairs excluded).
    const gaps = pairs.filter(p => !isStable(p.a) && stats[p.a.sym]?.change1y != null && stats[p.b.sym]?.change1y != null)
      .map(p => { const ca = stats[p.a.sym].change1y, cb = stats[p.b.sym].change1y; return { p, gap: Math.abs(ca - cb), lead: ca >= cb ? p.a : p.b }; })
      .sort((x, y) => y.gap - x.gap);
    const gapText = g => `${esc(shortName(g.p.a))} vs ${esc(shortName(g.p.b))} (${pts(g.gap)} points, in ${esc(shortName(g.lead))}'s favor)`;
    const withBtc = gaps.filter(g => g.p.a.sym === "BTC" || g.p.b.sym === "BTC"), btcAhead = withBtc.filter(g => g.lead.sym === "BTC").length;
    const btcText = !withBtc.length ? "" : btcAhead === withBtc.length ? `Bitcoin did better than the other coin in all ${withBtc.length} pairs that include it.` : `Bitcoin did better in ${btcAhead} of the ${withBtc.length} pairs that include it.`;
    const hubSummary = gaps.length >= 2 ? `<p class="prose">Over the past year, the widest performance gap among these pairs was ${gapText(gaps[0])} and the narrowest was ${gapText(gaps[gaps.length - 1])}. ${btcText}</p>` : "";
    const jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "CollectionPage", "@id": hubUrl, url: hubUrl, name: title, description, dateModified: date, isPartOf: { "@id": `${SITE}/#website` } },
        { "@type": "BreadcrumbList", itemListElement: [
          { "@type": "ListItem", position: 1, name: "Live crypto prices", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Coin comparisons", item: hubUrl }
        ] }
      ]
    };
    const body = `    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Live crypto prices</a> › <span aria-current="page">Coin comparisons</span></nav>
    <section class="hero" aria-labelledby="hub-h">
      <h1 id="hub-h" class="hero-title">Crypto comparisons: coin vs coin, side by side</h1>
      <p class="hero-sub">Each page puts two coins next to each other using the same daily exchange closes as their price pages: market cap, performance over 7 days to 1 year, 52-week range, volatility, largest fall and month-by-month closes.</p>
    </section>

    <section class="page-section" aria-labelledby="list-h">
      <h2 id="list-h">All ${pairs.length} coin vs coin comparisons</h2>
      ${hubSummary}
      <div class="table-wrap">
        <table class="history-table pairs-table">
          <caption class="sr-only">Coin comparisons with each coin's 1-year change, how many times larger the bigger market cap is, and in how many complete months each coin did better</caption>
          <thead><tr><th scope="col" class="col-left">Comparison</th><th scope="col" colspan="2">1-year change</th><th scope="col" class="hide-mobile">Market-cap multiple</th><th scope="col" class="hide-mobile">Better months</th></tr></thead>
          <tbody>
          ${rows}
          </tbody>
        </table>
      </div>
      <p class="disclaimer" style="margin-top:8px">Daily closes (UTC) as of ${longDate(asOf)}; updated weekly.</p>
    </section>`;
    return chrome({ title, description, canonical: hubUrl, jsonLd, body });
  }

  return {
    date,
    // Writes compare/ and removes pages for pairs no longer listed. Returns the sitemap URLs.
    write() {
      const dir = ROOT + "compare/";
      if (!pairs.length) { rmSync(dir, { recursive: true, force: true }); return []; }
      mkdirSync(dir, { recursive: true });
      const keep = new Set(pairs.map(p => p.slug));
      for (const d of readdirSync(dir, { withFileTypes: true })) if (d.isDirectory() && !keep.has(d.name)) rmSync(dir + d.name, { recursive: true, force: true });
      writeFileSync(dir + "index.html", hubPage());
      for (const p of pairs) {
        mkdirSync(dir + p.slug, { recursive: true });
        writeFileSync(`${dir}${p.slug}/index.html`, pairPage(p));
      }
      return [hubUrl, ...pairs.map(pageUrl)];
    },
    // _redirects rules: the reversed order (/compare/eth-vs-btc/) goes to the canonical page.
    redirects: () => pairs.flatMap(p => {
      const rev = `/compare/${p.b.sym.toLowerCase()}-vs-${p.a.sym.toLowerCase()}`;
      return [`${rev} /compare/${p.slug}/ 301`, `${rev}/ /compare/${p.slug}/ 301`];
    })
  };
}

// "Compare BTC" links for a coin page's related section ("" when the coin is in no pair).
export function compareLinksHtml(pairs, sym, esc, shortName) {
  const mine = pairs.filter(p => p.a.sym === sym || p.b.sym === sym);
  if (!mine.length) return "";
  return `
      <h3>Compare ${esc(sym)}</h3>
      <div class="related-list">
          ${mine.map(p => { const o = p.a.sym === sym ? p.b : p.a; return `<a href="/compare/${p.slug}/">vs ${esc(o.sym)} <span>${esc(shortName(o))}</span></a>`; }).join("\n          ")}
      </div>`;
}
