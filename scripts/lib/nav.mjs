// The site's chrome in one place: the icon helper, the header with its menu, and the list of features that the home
// page's tools section and the coin pages' tool bar are built from. scripts/build-coin-pages.mjs writes the header
// into every page, hand-written ones included, so a menu can't differ from page to page. On coin pages "Alerts" and
// "Tools" go to that coin's own alert box and tools; everywhere else they go to the home page's.
// Rules (docs/knowledge/DECISIONS.md, 28 Dec 2026): five places, in the same order everywhere (Prices, Watchlist,
// Alerts, Tools, Menu); every icon has a visible label; one icon, one meaning (the bell is price alerts only).
export const ico = name => `<svg class="ico" aria-hidden="true"><use href="/assets/icons.svg#${name}"/></svg>`;

// Pages of the site, in menu order: [path, icon, menu label, tools-section line].
const PAGES = [
  ["/heatmap/", "heatmap", "Market heatmap", "The whole market at a glance. Bigger box, bigger coin; green is up. Tap a box to open the coin."],
  ["/market/", "report", "Weekly report", "What rose, what fell and which sectors led, every Monday. Follow it by feed."],
  ["/compare/", "compare", "Compare coins", "Two coins side by side: returns, size and how widely each one swings."],
  ["/race/", "race", "Coin Race", "Pick up to six coins and a start time, then watch who gains most. Share the link."],
  ["/convert/", "convert", "Converter", "Any coin to any coin or 20 currencies. Type on either side."],
  ["/widgets/", "widget", "Website widget", "Put live prices on your own site: pick coins, copy one line of HTML."]
];
// On the home page itself.
const HERE = [
  ["#gaps-h", "gap", "Exchange price gaps", "Where the same coin costs more on one exchange than another, live."],
  ["#liqBox", "bolt", "Live liquidations", "Futures bets closed by force, as exchanges publish them. A higher Rekt score is a bigger minute."],
  ["#bell-brief", "landmark", "Bell Brief", "The official US releases most likely to move crypto, before the NYSE opens and after it closes."],
  ["#flash-h", "flash", "Newsflash", "Sharp moves and new 24-hour highs or lows, listed as they happen."],
  ["#claim", "check", "Fact-check a claim", "Type “SOL is up 300% this year” and get True, False or Depends."],
  ["#prices", "search", "Search in plain words", "Type “AI coins up 5% today” in the search box and the table shows only those."]
];
// On every coin page: [anchor, icon, tool-bar label, tools-section name, tools-section line].
const COIN = [
  ["price-alert", "bell", "Price alert", "Price alert", "Under the coin's price: type a price, save, and get told when it is reached."],
  ["ex-h", "exchange", "Exchange prices", "Exchange prices", "The coin's price on Coinbase, Binance and Kraken, and the gap between them."],
  ["spikes-h", "spike", "Spike check", "Spike check", "Did a sudden jump happen on every exchange, or on just one?"],
  ["flow-h", "flow", "Buyers vs sellers", "Buyers vs sellers", "Live trades, split into bought and sold. Above 50% means buyers took more."],
  ["depth-h", "cost", "Big-order cost", "Big-order cost", "Type an order size to see how far it would push the price (slippage)."],
  ["walls-h", "walls", "Order book", "Order book walls", "Where the biggest buy and sell orders are waiting right now."],
  ["moves-h", "calendar", "Busy hours", "Busy hours", "The hours of the day when the coin usually moves most, in your time zone."],
  ["moment-h", "clock", "Price at a minute", "Price at any minute", "Pick a past date and minute to see what each exchange traded at."],
  ["tm-h", "back", "What if I’d bought", "What if I’d bought", "Pick an amount and a past date to see what it would be worth now."],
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
          <p><span class="feed-badge" id="badgeKR">KR: INIT</span> Kraken</p>{NOTE}
        </div>
      </details>`;
const HOME_NOTE = `
          <p class="pop-note"><strong id="tickCounter">0</strong> price updates • <strong id="assetCountTop">0</strong> coins • data stays in your browser</p>`;
const CURRENCY = `
      <select class="cur-select" aria-label="Show prices in"><option value="USD">$ USD</option><option value="EUR">€ EUR</option><option value="GBP">£ GBP</option><option value="CAD">C$ CAD</option><option value="AUD">A$ AUD</option><option value="JPY">¥ JPY</option><option value="INR">₹ INR</option><option value="BRL">R$ BRL</option><option value="KRW">₩ KRW</option><option value="BTC">₿ BTC</option><option value="ETH">Ξ ETH</option><option value="SOL">◎ SOL</option></select>`;
const HOME_SEARCH = `<div class="search-box">
      <span class="search-icon" aria-hidden="true">${ico("search")}</span>
      <input type="search" id="searchInput" placeholder="Search or filter coins…" aria-label="Search coins by name, ticker or sector, or filter them in plain words" autocomplete="off" />
      <kbd class="search-kbd" aria-hidden="true">/</kbd>
    </div>`;
const SEARCH = `<div class="search-box quick-search">
      <span class="search-icon" aria-hidden="true">${ico("search")}</span>
      <input type="search" id="quickSearch" placeholder="Search coins…" aria-label="Search coins" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="quickResults" />
      <kbd class="search-kbd" aria-hidden="true">/</kbd>
      <ul class="quick-results" id="quickResults" role="listbox" aria-label="Matching coins" hidden></ul>
    </div>`;

// page: "home" (own search, table settings, saved data), "coin" (own alert box and tools), "bare" (the 404 page: no
// scripts, so no search or theme) or neither.
// feeds, currency: the page streams prices.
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
          </div>${own}${bare ? "" : `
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
        <h2 id="feats-h">Free crypto tools, and how to use each one</h2>
        ${group("Market pages", "also in the menu", PAGES.map(([href, icon, label, text]) => card(href, icon, label, text)))}
        ${group("Live on this page", "scroll up, or tap one", [...HERE.map(([href, icon, label, text]) => card(href, icon, label, text)),
    btn('data-action="pip"', "popout", "Pop-out ticker", "A small window of live prices that stays on top of your other windows (Chrome or Edge on a computer).")])}
        ${group("On every coin's page", "tap one to see it on Bitcoin's", COIN.filter(x => x[3]).map(([id, icon, , name, text]) => card(`/coin/btc/#${id}`, icon, name, text)))}
      </section>`;
}
