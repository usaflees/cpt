// The site's chrome in one place: the icon helper, the header with its menu, and the list of features that the home
// page's tools section and the coin pages' tool bar are built from. scripts/build-coin-pages.mjs writes the header
// into every page, hand-written ones included, so a menu can't differ from page to page. On coin pages "Alerts" and
// "Tools" go to that coin's own alert box and tools; everywhere else they go to the home page's.
// Rules (docs/knowledge/DECISIONS.md, 28 Dec 2026): five places, in the same order everywhere (Prices, Watchlist,
// Alerts, Tools, Menu); every icon has a visible label; one icon, one meaning (the bell is price alerts only).
import { readFileSync } from "node:fs";

export const ico = name => `<svg class="ico" aria-hidden="true"><use href="/assets/icons.svg#${name}"/></svg>`;

// Pages of the site, in menu order: [path, icon, menu label, tools-section line].
const PAGES = [
  ["/heatmap/", "heatmap", "Market heatmap", "See the whole market. Tap a box to open it."],
  ["/market/", "report", "Weekly report", "Every Monday: what rose, fell and led."],
  ["/compare/", "compare", "Compare coins", "Pick two coins to see which did better."],
  ["/race/", "race", "Coin Race", "Pick up to six coins and watch who gains."],
  ["/convert/", "convert", "Converter", "Type an amount in any coin or currency."],
  ["/widgets/", "widget", "Free website widget", "Pick coins, copy the HTML to your site."]
];
// On the home page itself.
const HERE = [
  ["#gaps-h", "gap", "Exchange price gaps", "Where one coin costs more than elsewhere."],
  ["#liqBox", "bolt", "Live liquidations", "Futures bets closed by force, live."],
  ["#bell-brief", "landmark", "Bell Brief", "US releases that can move crypto."],
  ["#flash-h", "flash", "Unusual moves", "Sharp moves and new 24-hour highs or lows."],
  ["#claim", "check", "Fact-check a claim", "Type a claim: True, False or Depends."],
  ["#prices", "search", "Search in plain words", "Type “AI coins up 5% today” in the box."]
];
// On every coin page: [anchor, icon, tool-bar label, tools-section name, tools-section line].
const COIN = [
  ["price-alert", "bell", "Price alert", "Price alert", "Type a price and get told when it's hit."],
  ["ex-h", "exchange", "Exchange prices", "Exchange prices", "One coin on Coinbase, Binance and Kraken."],
  ["spikes-h", "spike", "Spike check", "Spike check", "Did a jump happen on every exchange?"],
  ["flow-h", "flow", "Buyers vs sellers", "Buyers vs sellers", "Above 50% means buyers took more."],
  ["depth-h", "cost", "Big-order cost", "Big-order cost", "Type an order size to see its real price."],
  ["walls-h", "walls", "Order book", "Order book walls", "Where the biggest orders are waiting."],
  ["moves-h", "calendar", "Busy hours", "Busy hours", "The hours when a coin usually moves most."],
  ["moment-h", "clock", "Price at a minute", "Price at any minute", "Pick a past minute to see each price."],
  ["tm-h", "back", "What if I’d bought", "What if I’d bought", "Pick an amount and a past date."],
  ["claim-h", "check", "Fact-check", null],
  ["conv-h", "convert", "Converter", null]
];

const themes = buttons => `<div class="theme-switcher" role="group" aria-label="Colour theme">${buttons}</div>`;
const item = (href, icon, label) => `<a class="menu-item" href="${href}">${ico(icon)}${label}</a>`;
const act = (attrs, icon, label) => `<button type="button" class="menu-item" ${attrs}>${ico(icon)}${label}</button>`;

const FEEDS = `
      <details class="pop live-pop">
        <summary aria-label="Live feed status"><span class="pulse-dot" aria-hidden="true"></span><span>Live</span></summary>
        <div class="pop-panel" role="group" aria-label="Exchange feeds">
          <p class="pop-title">Streaming from the exchanges</p>
          <p><span class="feed-badge" id="badgeCB">CB: INIT</span> Coinbase</p>
          <p><span class="feed-badge" id="badgeBN">BN: INIT</span> Binance</p>
          <p><span class="feed-badge" id="badgeKR">KR: INIT</span> Kraken</p>
          <button type="button" class="action-btn" data-action="still">${ico("pause")}Pause live prices</button>
          <p class="pop-note" id="stillNote" hidden></p>{NOTE}
        </div>
      </details>`;
const HOME_NOTE = `
          <p class="pop-note"><strong id="tickCounter">0</strong> price updates • <strong id="assetCountTop">0</strong> coins • your watchlist stays in your browser</p>`;
const CURRENCY = `
      <select class="cur-select" aria-label="Show prices in"><option value="USD">$ USD</option><option value="EUR">€ EUR</option><option value="GBP">£ GBP</option><option value="CAD">C$ CAD</option><option value="AUD">A$ AUD</option><option value="JPY">¥ JPY</option><option value="INR">₹ INR</option><option value="BRL">R$ BRL</option><option value="KRW">₩ KRW</option><option value="BTC">₿ BTC</option><option value="ETH">Ξ ETH</option><option value="SOL">◎ SOL</option></select>`;
const HOME_SEARCH = `<div class="search-box">
      <span class="search-icon" aria-hidden="true">${ico("search")}</span>
      <input type="search" id="searchInput" placeholder="Search coins" aria-label="Search coins by name, ticker or sector, or filter them in plain words" autocomplete="off" />
      <kbd class="search-kbd" aria-hidden="true">/</kbd>
    </div>`;
const SEARCH = `<div class="search-box quick-search">
      <span class="search-icon" aria-hidden="true">${ico("search")}</span>
      <input type="search" id="quickSearch" placeholder="Search coins" aria-label="Search coins" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="quickResults" />
      <kbd class="search-kbd" aria-hidden="true">/</kbd>
      <ul class="quick-results" id="quickResults" role="listbox" aria-label="Matching coins" hidden></ul>
    </div>`;

// page: "home" (own search, table settings, saved data), "coin" (own alert box and tools), "bare" (the 404 page: no
// scripts, so no search or theme) or neither.
// feeds, currency: the page streams prices. "Pause live prices" (assets/app.js) is in the Live panel and in the menu.
export function siteHeader({ page = "", feeds = false, currency = false, themeButtons }) {
  const home = page === "home", coin = page === "coin", bare = page === "bare";
  const own = home ? `
          <p class="menu-title">Your data, saved in this browser</p>
          <div class="menu-grid">
            ${act('id="syncBtn"', "copy", "Copy to another device")}
            ${act('id="backupExport"', "download", "Back up to a file")}
            ${act('id="backupImport"', "upload", "Restore a backup")}
            ${act('data-action="csv"', "table", "Download table (CSV)")}
          </div>
          <p class="menu-title">Price table</p>
          <div class="menu-grid">
            ${act('id="densityBtn" data-action="density" aria-pressed="false"', "rows", "Compact rows")}
            ${act('id="tvBtn"', "tv", "Market TV (full screen)")}
          </div>
          <fieldset class="col-picks"><legend>Columns</legend>
            <label><input type="checkbox" data-col="c7" checked /> 7-day change</label>
            <label><input type="checkbox" data-col="spark" checked /> 7-day chart</label>
            <label><input type="checkbox" data-col="mcap" checked /> Market cap</label>
            <label><input type="checkbox" data-col="vol" checked /> Volume</label>
          </fieldset>` : "";
  return `<header class="topbar">
    <a class="topbar-brand" href="/" aria-label="CryptoPriceTicker home"><img class="brand-logo" src="/brand/mark.svg" width="34" height="34" alt="" /><span class="brand-word">CryptoPriceTicker</span></a>
    <nav class="mainnav" aria-label="Main">
      <a href="${home ? '#prices" aria-current="page" data-action="nav-prices' : "/"}">${ico("prices")}<span>Prices</span></a>
      <a href="${home ? '#watchlist" data-action="nav-watch' : "/#watchlist"}">${ico("star")}<span>Watchlist</span></a>
      <a href="${coin ? '#price-alert" data-action="show-alert' : home ? "#alerts" : "/#alerts"}">${ico("bell")}<span>Alerts</span></a>
      <a href="${home || coin ? "" : "/"}#tools">${ico("tools")}<span>Tools</span></a>
      <details class="pop menu-pop">
        <summary>${ico("menu")}<span>Menu</span></summary>
        <div class="pop-panel menu-list">
          <p class="menu-title">Go to</p>
          <div class="menu-grid">
            ${PAGES.map(([href, icon, label]) => item(href, icon, label)).join("\n            ")}
            ${item("/about/", "info", "About and data")}
            ${item(home ? "#faq" : "/#faq", "help", "Help and questions")}
          </div>${feeds || page === "race" ? `
          <p class="menu-title">Live prices</p>
          ${act('data-action="still"', "pause", "Pause live prices")}` : ""}${own}${bare ? "" : `
          <p class="menu-title">Theme</p>
          ${themes(themeButtons)}`}
        </div>
      </details>
    </nav>
${bare ? "" : `    ${home ? HOME_SEARCH : SEARCH}
`}${feeds || currency ? `    <div class="topbar-actions">${feeds ? FEEDS.replace("{NOTE}", home ? HOME_NOTE : "") : ""}${currency ? CURRENCY : ""}
    </div>
` : ""}  </header>`;
}

// The footer of every page: the tools, then what there is to know about the site.
const LISTS = JSON.parse(readFileSync(new URL("../../content/sectors.json", import.meta.url), "utf8")).map(x => [`/sector/${x.slug}/`, x.name.replace("&", "&amp;")]);
const FOOT = [["Tools", PAGES.map(([href, , label]) => [href, label])], ["Coin lists", LISTS],
  ["Site", [["/about/", "About and data"], ["/trust/", "Trust and safety"], ["/accessibility/", "Accessibility"], ["/brand/", "Brand kit"], ["https://github.com/usaflees/cpt", "Public source code"]]]];
export const siteFooter = (home = false) => `<footer class="container site-footer">
    <p><img class="footer-mark" src="/brand/mark.svg" width="18" height="18" alt="" />${home ? "CryptoPriceTicker.com" : `<a href="/">CryptoPriceTicker.com</a>`}: live crypto prices from Coinbase, Binance and Kraken. No login, no ads.</p>
    <nav class="foot-cols" aria-label="Footer">${FOOT.map(([title, links]) => `
      <div><p class="menu-title">${title}</p><ul>${links.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join("")}${title === "Site" ? `<li><button type="button" class="link-btn" data-consent-open>Cookie settings</button></li>` : ""}</ul></div>`).join("")}
    </nav>
    <p class="disclaimer">Not financial advice. Prices come from the exchanges' public feeds and may be delayed or wrong.</p>
  </footer>`;

// Coin pages: links to the page's own tools, all visible at once, on phones too. #price-alert opens the alert box
// (assets/app.js initCoinPage).
export const coinToolBar = sym => `<nav class="tool-nav" id="tools" aria-labelledby="tools-h">
      <h2 id="tools-h">${sym} tools <span class="muted">· tap one to go to it</span></h2>
      <div class="tool-grid">${COIN.map(([id, icon, label]) =>
    `<a href="#${id}"${id === "price-alert" ? ' data-action="show-alert"' : ""}>${ico(icon)}<span>${label}</span></a>`).join("")}<a href="/#tools">${ico("tools")}<span>All site tools</span></a></div>
    </nav>`;

// Home: every feature once, with its icon, its name and how to use it (index.html, tools block).
export function toolsSection() {
  const card = (href, icon, name, text) => `<li><a class="feat" href="${href}"><span class="feat-ico">${ico(icon)}</span><strong>${name}</strong><span class="feat-txt">${text}</span></a></li>`;
  const group = (title, note, cards) => `<h3>${title} <span class="muted">${note}</span></h3>
        <ul class="feat-grid">
          ${cards.join("\n          ")}
        </ul>`;
  const btn = (attrs, icon, name, text) => `<li><button type="button" class="feat" ${attrs}><span class="feat-ico">${ico(icon)}</span><strong>${name}</strong><span class="feat-txt">${text}</span></button></li>`;
  return `<section class="feats" id="tools" aria-labelledby="feats-h">
        <h2 id="feats-h">Free crypto tools and how to use them</h2>
        ${group("Market pages", "also in the menu", PAGES.map(([href, icon, label, text]) => card(href, icon, label, text)))}
        <p class="feat-lists"><span class="muted">Coin lists:</span> ${LISTS.map(([href, name]) => `<a href="${href}">${name}</a>`).join(" ")}</p>
        ${group("Live on this page", "scroll up, or tap one", [...HERE.map(([href, icon, label, text]) => card(href, icon, label, text)),
    btn('data-action="pip"', "popout", "Pop-out ticker", "Live prices on top of your other windows.")])}
        ${group("On every coin's page", "tap one to see it on Bitcoin's", COIN.filter(x => x[3]).map(([id, icon, , name, text]) => card(`/coin/btc/#${id}`, icon, name, text)))}
      </section>`;
}
