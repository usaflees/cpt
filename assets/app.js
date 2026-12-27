/* CryptoPriceTicker.com — live multi-exchange ticker.
 *
 * One script, three modes (chosen by <body data-page> and ?embed=1):
 *   home   index.html — full table, movers, portfolio, widget builder
 *   coin   /coin/<sym>/ — one coin: live hero, 24h chart, exchange spread, order-book depth
 *   embed  /embed/ (or legacy /?embed=1) — the iframe widget other sites embed
 *   convert /convert/ — converter between any tracked coin and 20 fiat currencies
 *   heatmap /heatmap/ — live treemap of every coin, sized by market cap, coloured by 24h change
 *
 * Needs assets/coins.js (CPT_COINS) loaded first. No dependencies, no inline handlers
 * (everything is wired through data-action attributes so the CSP can forbid inline JS).
 */
(function () {
  "use strict";

  const SITE = "https://cryptopriceticker.com";
  const THEMES = ["light", "kali", "parrot"];
  // Display currencies: USD, the three rate coins, and fiat via Coinbase's public USD exchange rates.
  const DISPLAY_FIATS = ["EUR", "GBP", "CAD", "AUD", "JPY", "INR", "BRL", "KRW"];
  const CURRENCIES = ["USD", "BTC", "ETH", "SOL", ...DISPLAY_FIATS];
  const FIAT_SIGN = { EUR: "€", GBP: "£", CAD: "C$", AUD: "A$", JPY: "¥", INR: "₹", BRL: "R$", KRW: "₩" };
  const FIATS = ["USD", "EUR", "GBP", "CAD", "AUD", "JPY", "INR", "CHF", "CNY", "KRW", "BRL", "MXN", "TRY", "ZAR", "NGN", "PHP", "SGD", "HKD", "AED", "PLN"];
  const FX_URL = "https://api.coinbase.com/v2/exchange-rates?currency=USD";
  const fx = { USD: 1 }; // units of each fiat currency per 1 USD
  const LAYOUTS = ["marquee", "grid", "single"];
  const RATE_COINS = ["BTC", "ETH", "SOL"]; // always streamed so non-USD currencies work
  const BINANCE_REST = "https://data-api.binance.vision/api/v3";
  const BINANCE_WS = "wss://data-stream.binance.vision/stream?streams=";
  const COINBASE_WS = "wss://ws-feed.exchange.coinbase.com";
  const KRAKEN_WS = "wss://ws.kraken.com/v2";
  const STALE_MS = 2 * 3600e3; // Binance's 24h snapshot still lists delisted pairs with frozen prices
  const DEFAULT_WATCHLIST = ["BTC", "ETH", "SOL", "TAO"];
  const DEFAULT_WIDGET_COINS = "BTC,ETH,SOL,TAO,RENDER,XMR,KAS,SUI";

  const params = new URLSearchParams(location.search);
  const PAGE = document.body.dataset.page || "home";
  const IS_EMBED = PAGE === "embed" || params.get("embed") === "1";
  const MODE = IS_EMBED ? "embed" : PAGE;
  const $ = id => document.getElementById(id);

  /* ------------------------------------------------------------------
   * Storage (throws in some third-party iframes and private modes)
   * ------------------------------------------------------------------ */
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (_) { return fallback; }
    },
    json(key, fallback) {
      try { const v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch (_) { return fallback; }
    },
    set(key, value) {
      if (IS_EMBED) return;
      try { localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value)); } catch (_) {}
    }
  };

  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
  const coinUrl = sym => `/coin/${sym.toLowerCase()}/`;
  // Builds the href attribute for links in template HTML. The quote marks are written as \u0022 escapes so this
  // file's source never shows a link attribute wrapped around an unfilled template: crawlers that scan scripts for
  // links (GPTBot, crawler report 7 Dec 2026) requested such a template as a page under /assets/.
  const hrefAttr = url => "href=\u0022" + url + "\u0022";

  /* ------------------------------------------------------------------
   * Coin registry → state
   * ------------------------------------------------------------------ */
  const REGISTRY = window.CPT_COINS || [];
  const RENAMED = {}; // old ticker → current ticker (e.g. TON → GRAM)
  REGISTRY.forEach(c => { if (c.formerly) RENAMED[c.formerly] = c.sym; });
  const renamed = sym => RENAMED[sym] || sym;
  const pip = { win: null, rows: new Map() }; // pop-out ticker window (see openPip); read by flush()
  const HAS_LOGO = new Set(REGISTRY.filter(c => c.logo).map(c => c.sym));
  // Single-tone logos (a white or a black mark) carry a class so app.css can flip them on a
  // background of the same tone: white XRP on the Light theme, black Stellar on the dark ones.
  const MONO = new Map(REGISTRY.filter(c => c.logo && c.mono).map(c => [c.sym, c.mono]));
  // Pages with many logos draw them from one sprite (one request instead of one per coin; the hash is
  // stamped by scripts/build-coin-pages.mjs). Widgets and coin pages show only a few, so they use the
  // per-coin files (~1 KB each) instead of the ~50 KB (compressed) sprite.
  const LOGO_SPRITE = "/coin-icons/sprite.svg?v=e4ff608e95";
  const FEW_LOGOS = IS_EMBED || PAGE === "coin";
  const logoSrc = sym => FEW_LOGOS ? `/coin-icons/${sym.toLowerCase()}.svg` : `${LOGO_SPRITE}#c-${sym.toLowerCase()}`;
  const logoImg = (sym, size, cls, lazy) => {
    const c = [cls, MONO.has(sym) && `mono-${MONO.get(sym)}`].filter(Boolean).join(" ");
    return `<img${c ? ` class="${c}"` : ""} src="${logoSrc(sym)}" alt="" width="${size}" height="${size}"${lazy ? ' loading="lazy"' : ""} decoding="async" />`;
  };

  // Coin badge: the coin's own logo when we host one (/coin-icons/, see scripts/build-coin-icons.mjs),
  // otherwise its ticker. The live ring and the size come from .coin-avatar in app.css.
  function avatar(sym, cls = "", style = "") {
    const logo = HAS_LOGO.has(sym);
    return `<span class="coin-avatar${cls ? " " + cls : ""}${logo ? " has-logo" : ""}" aria-hidden="true"${style ? ` style="${style}"` : ""}>` +
      (logo ? logoImg(sym, 20, "", true) : esc(sym.slice(0, 4))) + `</span>`;
  }

  const state = {
    coins: new Map(),
    currency: "USD",
    theme: "kali",
    compact: store.get("cpt_compact") === "1",
    sector: "ALL",
    search: "",
    sortBy: "rank",
    sortAsc: true,
    moverMode: "gainers",
    moverTf: store.get("cpt_movers_tf", "24h") === "7d" ? "7d" : "24h",
    order: store.json("cpt_order", []), // the visitor's own watchlist order (symbols)
    hiddenCols: new Set(store.json("cpt_cols", [])),
    pinnedSym: renamed(store.get("cpt_pin", "")),
    watchlist: new Set(store.json("cpt_watch", DEFAULT_WATCHLIST).map(renamed)),
    bag: migrateKeys(store.json("cpt_bag", {})),
    cost: migrateKeys(store.json("cpt_cost", {})), // average buy price in USD per coin (optional)
    alerts: migrateKeys(store.json("cpt_alerts", {})),
    tickCount: 0,
    dirty: new Set(),
    activeModalSym: null,
    widgetModalOpen: false,
    coinPageSym: (document.body.dataset.sym || "").toUpperCase(),
    embed: {
      layout: pick(params.get("layout"), LAYOUTS, "marquee"),
      coins: (params.get("coins") || DEFAULT_WIDGET_COINS).split(",").map(s => renamed(s.trim().toUpperCase())).filter(Boolean).slice(0, 24)
    }
  };

  function migrateKeys(obj) {
    const out = {};
    if (obj && typeof obj === "object") for (const [k, v] of Object.entries(obj)) out[renamed(k)] = v;
    return out;
  }

  REGISTRY.forEach((c, idx) => {
    state.coins.set(c.sym, {
      sym: c.sym,
      name: c.name,
      supply: c.supply * 1e6,
      price: c.price,
      change24h: 0,
      low24h: c.price,
      high24h: c.price,
      mcap: c.price * c.supply * 1e6,
      vol24h: 0,
      exVol: { CB: 0, BN: 0, KR: 0 },
      sectors: c.sectors,
      feeds: c.feeds,
      tickers: c.tickers || {},
      logo: Boolean(c.logo),
      history: [],
      rank: idx + 1,
      exPrices: { CB: null, BN: null, KR: null },
      lastSource: "BOOT",
      live: false,
      hasPage: true
    });
  });

  // Exchange ticker → registry symbol, per exchange (most are identical; e.g. CB "TON" → "GRAM").
  const exToSym = { CB: new Map(), BN: new Map(), KR: new Map() };
  const tickerOf = (c, ex) => c.tickers[ex] || c.sym;
  state.coins.forEach(c => c.feeds.forEach(ex => exToSym[ex].set(tickerOf(c, ex), c.sym)));

  /* ------------------------------------------------------------------
   * URL parameters: sync links, legacy widget links, embed config
   * ------------------------------------------------------------------ */
  state.currency = pick((params.get("curr") || (IS_EMBED ? "" : store.get("cpt_curr", ""))).toUpperCase(), CURRENCIES, "USD");
  // First visit follows the device's light/dark setting; widgets are dark unless their embed code says otherwise.
  const prefersLight = () => Boolean(window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches);
  // theme-init.js already chose the theme before first paint (and maps pre-Nov-28 names); read it back.
  // ?theme=auto (widgets): light or Kali to match the visitor's device, and switch live when it changes.
  const autoTheme = (params.get("theme") || "").toLowerCase() === "auto";
  state.theme = pick(document.documentElement.getAttribute("data-theme"), THEMES, IS_EMBED || !prefersLight() ? "kali" : "light");
  if (autoTheme && window.matchMedia) matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => {
    state.theme = prefersLight() ? "light" : "kali";
    document.documentElement.setAttribute("data-theme", state.theme);
  });

  if (MODE === "home") {
    // Deep links (/?coin=BTC, and /?w=BTC from older widgets) go to the coin page and never touch the
    // visitor's own watchlist. Sync links always carry both w= and b= and replace the saved portfolio.
    const deep = renamed((params.get("coin") || (!params.has("b") ? params.get("w") || "" : "")).toUpperCase());
    if (deep && !deep.includes(",") && state.coins.has(deep)) {
      location.replace(coinUrl(deep));
      return;
    }
    if (params.has("w") && params.has("b")) {
      const w = params.get("w").split(",").map(s => renamed(s.trim().toUpperCase())).filter(s => state.coins.has(s));
      const b = {}, cost = {};
      params.get("b").split(",").forEach(pair => {
        const [sym, qty, buy] = pair.split(":");
        const s = renamed((sym || "").trim().toUpperCase());
        if (state.coins.has(s) && parseFloat(qty) > 0) b[s] = parseFloat(qty);
        if (b[s] && parseFloat(buy) > 0) cost[s] = parseFloat(buy);
      });
      state.watchlist = new Set(w);
      state.bag = b;
      state.cost = cost;
      store.set("cpt_watch", w);
      store.set("cpt_bag", b);
      store.set("cpt_cost", cost);
      history.replaceState(null, "", location.pathname); // keep the private link out of the address bar
      setTimeout(() => showToast("💾 Watchlist and bag loaded from your sync link."), 300);
    }
  }

  if (IS_EMBED) {
    document.body.classList.add("is-embed");
    // Stream overlay (OBS and similar browser sources): transparent page, larger type, no hover effects.
    if (params.get("overlay") === "1") document.body.classList.add("is-overlay");
    $("metaRobots")?.setAttribute("content", "noindex, indexifembedded");
  }

  /* ------------------------------------------------------------------
   * Formatting
   * ------------------------------------------------------------------ */
  // USD value of one unit of the display currency; null until a fiat rate loads (prices show "—").
  function getRate(curr = state.currency) {
    if (curr === "USD") return 1;
    if (FIAT_SIGN[curr]) return fx[curr] ? 1 / fx[curr] : null;
    return state.coins.get(curr)?.price || 1;
  }
  const currSymbol = (curr = state.currency) => ({ BTC: "₿", ETH: "Ξ", SOL: "◎", ...FIAT_SIGN }[curr] || "$");

  // Reused formatters: toLocaleString with options builds one per call, which adds up at ~10 ticks/s.
  const NF2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const NF3 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  function fmtPrice(usd, curr) {
    const rate = getRate(curr);
    if (usd === null || usd === undefined || isNaN(usd) || !rate) return "—";
    const val = usd / rate;
    const sym = currSymbol(curr);
    if (val === 0) return sym + "0.00";
    if (val >= 10) return sym + NF2.format(val); // $70.73, not $70.730
    if (val >= 1) return sym + NF3.format(val);
    if (val >= 0.01) return sym + val.toFixed(4);
    if (val >= 0.0001) return sym + val.toFixed(6);
    // Tiny prices keep three significant digits (8 decimals left MOG with one).
    return sym + val.toFixed(val > 0 ? Math.min(20, Math.max(8, 2 - Math.floor(Math.log10(val)))) : 8);
  }

  function fmtCompact(usd, curr) {
    const rate = getRate(curr);
    if (!usd || isNaN(usd) || !rate) return "—";
    const val = usd / rate;
    const sym = currSymbol(curr);
    if (val >= 1e12) return sym + (val / 1e12).toFixed(2) + "T";
    if (val >= 1e9) return sym + (val / 1e9).toFixed(2) + "B";
    if (val >= 1e6) return sym + (val / 1e6).toFixed(2) + "M";
    if (val >= 1e3) return sym + (val / 1e3).toFixed(1) + "K";
    return sym + val.toFixed(2);
  }

  const fmtChange = c => (c.live ? `${c.change24h >= 0 ? "+" : ""}${c.change24h.toFixed(2)}%` : "—");
  const chgClass = c => (!c.live ? "" : c.change24h >= 0 ? "chg-up" : "chg-down");
  const chgPill = (c, style = "") => `<span class="chg-pill ${chgClass(c)}"${style ? ` style="${style}"` : ""}>${fmtChange(c)}</span>`;
  const rangePct = c => Math.max(2, Math.min(98, ((c.price - c.low24h) / ((c.high24h - c.low24h) || 1)) * 100));

  // Tick charts need enough ticks to show a shape (a 2-point line looks like a trend).
  const liveTicks = c => (c.history.length >= 5 ? c.history : []);

  function buildSparkline(history, isUp, w = 88, h = 24, opts = {}) {
    if (!history || history.length < 2) {
      return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="var(--border)" stroke-dasharray="3 3"/></svg>`;
    }
    const min = Math.min(...history);
    const max = Math.max(...history);
    const span = max - min || 1;
    const pts = history.map((v, i) => {
      const x = ((i / (history.length - 1)) * w).toFixed(1);
      const y = (h - 3 - ((v - min) / span) * (h - 6)).toFixed(1);
      return `${x},${y}`;
    }).join(" ");
    const stroke = isUp ? "var(--up)" : "var(--down)";
    const size = opts.fluid ? `preserveAspectRatio="none"` : `width="${w}" height="${h}"`;
    return `<svg ${size} viewBox="0 0 ${w} ${h}" ${opts.label ? `role="img" aria-label="${esc(opts.label)}"` : `aria-hidden="true"`}><polyline fill="none" stroke="${stroke}" stroke-width="${opts.fluid ? 1.5 : 1.75}" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/></svg>`;
  }

  /* ------------------------------------------------------------------
   * Embed widget markup (used by /embed/ and the live preview)
   * ------------------------------------------------------------------ */
  function buildWidgetMarkup(cfg) {
    const picked = cfg.coins.map(s => state.coins.get(s)).filter(Boolean);
    if (!picked.length) picked.push(state.coins.get("BTC"));
    const curr = cfg.curr || state.currency;
    const link = c => (c.hasPage ? SITE + coinUrl(c.sym) : SITE + "/");

    if (cfg.layout === "marquee") {
      const items = picked.map(c => `<a ${hrefAttr(link(c))} target="_blank" rel="noopener" class="tape-item">
          ${HAS_LOGO.has(c.sym) ? logoImg(c.sym, 14, "tape-logo") : ""}<span class="tape-sym">${esc(c.sym)}</span>
          <span class="tape-price" data-wg-price="${esc(c.sym)}">${fmtPrice(c.price, curr)}</span>
          <span data-wg-chg="${esc(c.sym)}">${chgPill(c, "padding:1px 5px;font-size:12px")}</span>
        </a>`).join("");
      return `<div class="embed-marquee-bar">
          <div class="ticker-tape-wrap" style="border:none;flex:1;background:transparent">
            <div class="ticker-tape" style="animation-duration:28s">${items}<span aria-hidden="true" style="display:contents">${items.replace(/<a /g, "<a tabindex=\"-1\" ")}</span></div>
          </div>
          <a ${hrefAttr(SITE + "/")} target="_blank" rel="noopener" class="embed-brand-dock"><img src="/brand/mark.svg" width="14" height="14" alt="" style="border-radius:3px" />CryptoPriceTicker.com</a>
        </div>`;
    }

    if (cfg.layout === "single") {
      const c = picked[0];
      return `<div class="embed-single-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
            <div style="display:flex;align-items:center;gap:10px">
              ${avatar(c.sym, "", "width:34px;height:34px;font-size:12px")}
              <div>
                <div style="display:flex;align-items:center;gap:6px">
                  <strong style="font-size:15px;font-family:var(--font-mono)">${esc(c.sym)}</strong>
                  <span style="color:var(--text-muted);font-size:12px">${esc(c.name)}</span>
                  <span class="tag-badge">#${c.rank}</span>
                </div>
                <div style="display:flex;align-items:baseline;gap:8px;margin-top:2px">
                  <span style="font-family:var(--font-mono);font-size:18px;font-weight:800" data-wg-price="${esc(c.sym)}">${fmtPrice(c.price, curr)}</span>
                  <span data-wg-chg="${esc(c.sym)}">${chgPill(c)}</span>
                </div>
              </div>
            </div>
            <div data-wg-spark="${esc(c.sym)}">${buildSparkline(liveTicks(c), c.change24h >= 0, 120, 34)}</div>
          </div>
          <div class="bento-metrics embed-metrics">
            <div class="metric-box"><div class="metric-label">Market Cap</div><div class="metric-val" style="font-size:12px">${fmtCompact(c.mcap, curr)}</div></div>
            <div class="metric-box"><div class="metric-label">24h Volume</div><div class="metric-val" style="font-size:12px">${fmtCompact(c.vol24h, curr)}</div></div>
            <div class="metric-box"><div class="metric-label">24h Low / High</div><div class="range-track" style="margin-top:5px"><div class="range-fill" style="width:${rangePct(c).toFixed(0)}%"></div></div></div>
          </div>
          <div class="embed-footer-bar" style="border-radius:4px">
            <span class="embed-live"><span class="pulse-dot" aria-hidden="true"></span>Live exchange feed</span>
            <a ${hrefAttr(link(c))} target="_blank" rel="noopener" class="embed-credit"><img src="/brand/mark.svg" width="14" height="14" alt="" />CryptoPriceTicker.com ↗</a>
          </div>
        </div>`;
    }

    const cards = picked.slice(0, 8).map(c => `<a ${hrefAttr(link(c))} target="_blank" rel="noopener" class="embed-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong style="font-family:var(--font-mono);font-size:12.5px;display:inline-flex;align-items:center;gap:6px">${HAS_LOGO.has(c.sym) ? logoImg(c.sym, 14, "tape-logo") : ""}${esc(c.sym)}</strong>
            <span data-wg-chg="${esc(c.sym)}">${chgPill(c, "font-size:12px;padding:1px 5px")}</span>
          </div>
          <div style="font-family:var(--font-mono);font-size:14px;font-weight:800" data-wg-price="${esc(c.sym)}">${fmtPrice(c.price, curr)}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:2px">
            <span style="font-size:12px;color:var(--text-muted)">MCap ${fmtCompact(c.mcap, curr)}</span>
            <span data-wg-spark="${esc(c.sym)}">${buildSparkline(liveTicks(c), c.change24h >= 0, 56, 18)}</span>
          </div>
        </a>`).join("");
    return `<div style="border:1px solid var(--border);border-radius:8px;overflow:hidden;background:var(--bg-primary)">
        <div class="embed-grid-wrap">${cards}</div>
        <div class="embed-footer-bar">
          <span class="embed-live"><span class="pulse-dot" aria-hidden="true"></span>Live multi-exchange prices</span>
          <a ${hrefAttr(SITE + "/")} target="_blank" rel="noopener" class="embed-credit"><img src="/brand/mark.svg" width="14" height="14" alt="" />CryptoPriceTicker.com ↗</a>
        </div>
      </div>`;
  }

  function renderEmbed() {
    const root = $("embedWidgetRoot");
    if (root) root.innerHTML = buildWidgetMarkup({ layout: state.embed.layout, coins: state.embed.coins, curr: state.currency });
  }

  // Patch live values inside a rendered widget (embed page and builder preview).
  function patchWidget(scope, sym, curr) {
    const c = state.coins.get(sym);
    scope.querySelectorAll(`[data-wg-price="${sym}"]`).forEach(el => {
      el.textContent = fmtPrice(c.price, curr);
      flash(el, c.lastDir);
    });
    scope.querySelectorAll(`[data-wg-chg="${sym}"]`).forEach(el => { el.innerHTML = chgPill(c, el.firstElementChild?.getAttribute("style") || ""); });
    scope.querySelectorAll(`[data-wg-spark="${sym}"]`).forEach(el => {
      const svg = el.querySelector("svg");
      el.innerHTML = buildSparkline(liveTicks(c), c.change24h >= 0, +svg.getAttribute("width"), +svg.getAttribute("height"));
    });
  }

  /* ------------------------------------------------------------------
   * Home: ranking, filtering, table
   * ------------------------------------------------------------------ */
  const SECTOR_KEYS = ["L1", "L2", "DePIN", "AI", "DeFi", "Privacy", "Gaming", "Meme", "Stable"];
  const inSector = (c, sector) => c.sectors.includes(sector) || (sector === "DeFi" && c.sectors.includes("RWA"));

  function recomputeRanks() {
    const all = Array.from(state.coins.values()).sort((a, b) => b.mcap - a.mcap);
    all.forEach((c, i) => { c.rank = i + 1; });
    return all;
  }

  function updateCounts(all) {
    const counts = { ALL: all.length, WATCH: 0, BAG: 0 };
    SECTOR_KEYS.forEach(k => { counts[k] = 0; });
    all.forEach(c => {
      if (state.watchlist.has(c.sym)) counts.WATCH++;
      if (state.bag[c.sym] > 0) counts.BAG++;
      SECTOR_KEYS.forEach(k => { if (inSector(c, k)) counts[k]++; });
    });
    Object.entries(counts).forEach(([k, v]) => { const el = $(`cnt-${k}`); if (el) el.textContent = v; });
    $("assetCountTop").textContent = all.length;
  }

  function filteredSorted() {
    const all = recomputeRanks();
    updateCounts(all);
    const q = state.search.trim().toLowerCase(), scr = window.CPT_SCREEN; // scr: plain-words filter (assets/screener.js)
    const list = all.filter(c => {
      if (state.sector === "WATCH" && !state.watchlist.has(c.sym)) return false;
      if (state.sector === "BAG" && !(state.bag[c.sym] > 0)) return false;
      if (SECTOR_KEYS.includes(state.sector) && !inSector(c, state.sector)) return false;
      if (scr) return scr.match(c);
      if (q) return c.sym.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || c.sectors.some(s => s.toLowerCase().includes(q));
      return true;
    });
    const sortBy = scr?.sortBy || state.sortBy, dir = (scr?.sortBy ? scr.asc : state.sortAsc) ? 1 : -1;
    const key = {
      rank: c => c.rank, price: c => c.price, change24h: c => c.change24h, change7d: c => change7d(c) ?? -1e9,
      mcap: c => c.mcap, vol24h: c => c.vol24h, bagVal: c => (state.bag[c.sym] || 0) * c.price
    }[sortBy] || (c => c.rank);
    list.sort((a, b) => (sortBy === "name" ? a.name.localeCompare(b.name) : key(a) - key(b)) * dir);
    if (scr?.limit) list.length = Math.min(list.length, scr.limit);
    // Watchlist in the default sort: the visitor's own order first (▲▼ buttons), the rest by rank.
    if (!scr && state.sector === "WATCH" && state.sortBy === "rank" && state.sortAsc) {
      const pos = s => { const i = state.order.indexOf(s); return i < 0 ? 1e6 : i; };
      list.sort((a, b) => pos(a.sym) - pos(b.sym) || a.rank - b.rank);
    }
    return list;
  }

  function rowHtml(c) {
    const s = esc(c.sym);
    const isFav = state.watchlist.has(c.sym);
    const hasAlert = Boolean(state.alerts[c.sym]);
    const bagUsd = (state.bag[c.sym] || 0) * c.price;
    const ident = `${avatar(c.sym)}
              <span class="coin-main">
                <span class="coin-name">${esc(c.name)}</span>
                <span class="coin-sym-row"><span class="coin-sym">${s}</span><span class="ex-badge" id="src-${s}" title="Exchange that sent the latest price">${c.lastSource === "BOOT" ? "…" : c.lastSource}</span></span>
              </span>`;
    const coinCell = c.hasPage
      ? `<a class="coin-cell" ${hrefAttr(coinUrl(c.sym))}>${ident}</a>`
      : `<button type="button" class="coin-cell" data-action="open-coin" data-sym="${s}">${ident}</button>`;
    return `<tr id="row-${s}" data-sym="${s}" style="--vtn:r-${s}">
          <td class="col-center col-star"><button type="button" class="star-btn${isFav ? " on" : ""}" data-action="toggle-fav" data-sym="${s}" aria-pressed="${isFav}" aria-label="${isFav ? "Remove" : "Add"} ${s} ${isFav ? "from" : "to"} watchlist">${isFav ? "★" : "☆"}</button></td>
          <td class="col-center col-rank">${c.rank}</td>
          <td class="col-left col-coin">${coinCell}</td>
          <td id="price-${s}" class="col-price${c.live ? "" : " is-stale"}">${fmtPrice(c.price)}</td>
          <td id="chg-${s}" class="col-chg">${chgPill(c)}</td>
          <td class="hide-mobile" id="chg7-${s}">${pct7(c)}</td>
          <td class="col-center hide-mobile col-spark" id="spark-${s}">${spark7(c)}</td>
          <td class="hide-mobile" id="mcap-${s}">${fmtCompact(c.mcap)}</td>
          <td class="hide-tablet muted" id="vol-${s}">${fmtCompact(c.vol24h)}</td>
          <td class="col-bag">
            <div class="bag-cell">
              <input type="number" step="any" min="0" class="bag-input" placeholder="0" value="${state.bag[c.sym] || ""}" data-sym="${s}" aria-label="How much ${s} you hold" />
              <span class="bag-val" id="bagval-${s}">${bagUsd > 0 ? fmtPrice(bagUsd) : ""}</span>
              <input type="number" step="any" min="0" class="cost-input" placeholder="avg buy $" value="${state.cost[c.sym] || ""}" data-sym="${s}" aria-label="Your average buy price for ${s}, in US dollars" />
              <span class="${pnlClass(pnlOf(c))}" id="bagpnl-${s}">${pnlText(pnlOf(c))}</span>
            </div>
          </td>
          <td class="col-center col-more">${state.sector === "WATCH" && state.sortBy === "rank" && state.sortAsc ? `<span class="ord-btns"><button type="button" class="ord-btn" data-action="move-fav" data-sym="${s}" data-dir="-1" aria-label="Move ${s} up">▲</button><button type="button" class="ord-btn" data-action="move-fav" data-sym="${s}" data-dir="1" aria-label="Move ${s} down">▼</button></span>` : ""}<button type="button" class="more-btn${hasAlert ? " has-alert" : ""}" data-action="open-coin" data-sym="${s}" aria-label="${s} details: alerts, holdings and exchange prices">⋯</button></td>
        </tr>`;
  }

  // Unrealized profit against the visitor's average buy price (USD); null without both numbers.
  const pnlOf = c => {
    const qty = state.bag[c.sym] || 0, cost = state.cost[c.sym] || 0;
    return qty > 0 && cost > 0 && c.price > 0 ? { usd: qty * (c.price - cost), pct: (c.price / cost - 1) * 100 } : null;
  };
  const pnlText = p => (p && getRate() ? `${p.usd >= 0 ? "+" : "−"}${fmtPrice(Math.abs(p.usd))} (${p.pct >= 0 ? "+" : "−"}${Math.abs(p.pct).toFixed(1)}%)` : "");
  const pnlClass = p => (p ? (p.usd >= 0 ? "bag-pnl txt-up" : "bag-pnl txt-down") : "bag-pnl");

  /* 7-day trend: 4-hour Binance candles, fetched lazily (4 at a time) for rows that scroll into view.
   * Coins without a Binance market fall back to the live ticks collected since the page opened. */
  // Binance's rolling 7-day open (loadOpen7) once loaded, so the column matches 7-day movers; else the first 4-hour candle.
  const change7d = c => (c.open7 > 0 ? ((c.price - c.open7) / c.open7) * 100 : c.spark7 && c.spark7[0] > 0 ? ((c.price - c.spark7[0]) / c.spark7[0]) * 100 : null);
  const pct7 = c => {
    const v = change7d(c);
    return v === null ? `<span class="muted">—</span>` : `<span class="${v >= 0 ? "txt-up" : "txt-down"}">${v >= 0 ? "+" : ""}${v.toFixed(2)}%</span>`;
  };
  const spark7 = c => (c.spark7
    ? buildSparkline(c.spark7.concat(c.price), (change7d(c) || 0) >= 0, 110, 32, { label: `${c.sym} last 7 days` })
    : buildSparkline([], true, 110, 32)); // no 7-day candles (yet): neutral placeholder, never a few live ticks
  let sparkObserver = null;
  const sparkQueue = [];
  let sparkActive = 0;
  function observeSparks() {
    if (!("IntersectionObserver" in window)) return;
    sparkObserver = sparkObserver || new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      sparkObserver.unobserve(e.target);
      queueSpark(e.target.dataset.sym);
    }), { rootMargin: "300px" });
    document.querySelectorAll("#tableBody tr[data-sym]").forEach(tr => {
      const c = state.coins.get(tr.dataset.sym);
      if (c && !c.spark7 && c.feeds.includes("BN")) sparkObserver.observe(tr);
    });
  }
  function queueSpark(sym) {
    const c = state.coins.get(sym);
    if (!c || c.spark7 || c.sparkLoading || !c.feeds.includes("BN")) return;
    c.sparkLoading = true;
    sparkQueue.push(c);
    pumpSparks();
  }
  function pumpSparks() {
    while (sparkActive < 4 && sparkQueue.length) {
      const c = sparkQueue.shift();
      sparkActive++;
      fetch(`${BINANCE_REST}/uiKlines?symbol=${tickerOf(c, "BN")}USDT&interval=4h&limit=43`)
        .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
        .then(k => { c.spark7 = k.slice(0, -1).map(x => +x[4]); c.sparkDrawn = undefined; state.dirty.add(c.sym); state.moversDirty = true; })
        .catch(() => { c.sparkLoading = false; })
        .finally(() => { sparkActive--; pumpSparks(); });
    }
  }

  // The default view lists the top 25 so the page stays short; filters, search and "Show all" list
  // everything. Starred coins outside the top 25 still show (after it, in the same order), so the
  // shorter list never hides what this visitor follows.
  const DEFAULT_ROWS = 25;
  function renderTable() {
    const all = filteredSorted();
    const capped = !state.showAll && state.sector === "ALL" && !state.search.trim() && all.length > DEFAULT_ROWS + 10;
    const list = capped ? all.filter((c, i) => i < DEFAULT_ROWS || state.watchlist.has(c.sym)) : all;
    $("showingCount").textContent = capped ? `${list.length} of ${all.length}` : list.length;
    $("showAllBtn").hidden = !capped;
    if (capped) $("showAllBtn").textContent = `Show all ${all.length} coins`;
    const showBag = state.sector === "BAG";
    $("cryptoTable").classList.toggle("show-bag", showBag);
    $("cryptoTable").classList.toggle("ordering", state.sector === "WATCH" && state.sortBy === "rank" && state.sortAsc);
    $("bagBanner").hidden = !showBag;
    $("tableBody").innerHTML = list.map(rowHtml).join("") ||
      `<tr><td colspan="11" class="col-center empty-row">${state.sector === "WATCH" ? "Your watchlist is empty — tap ☆ next to any coin to add it." : state.sector === "BAG" ? "No holdings yet — switch to All and tap ⋯ on a coin to add how much you hold." : "No coins match your search."}</td></tr>`;
    document.querySelectorAll("th[data-sort]").forEach(th => {
      const col = th.getAttribute("data-sort");
      th.setAttribute("aria-sort", col === state.sortBy ? (state.sortAsc ? "ascending" : "descending") : "none");
    });
    observeSparks();
    updateSummary(true);
    renderTape();
  }

  let lastMovers = 0, lastMood = 0, shownMood = 0.5;
  function updateSummary(force) {
    let mcap = 0, vol = 0, bagTotal = 0, bagPnl = 0, costPnl = 0, invested = 0;
    state.coins.forEach(c => {
      if (c.estimated) return; // "Load more pairs" coins have guessed market caps
      mcap += c.mcap || 0;
      vol += c.vol24h || 0;
    });
    state.coins.forEach(c => {
      const qty = state.bag[c.sym] || 0;
      if (qty > 0) {
        bagTotal += qty * c.price;
        bagPnl += qty * c.price * (c.change24h / 100);
        const p = pnlOf(c);
        if (p) { costPnl += p.usd; invested += qty * state.cost[c.sym]; }
      }
    });
    $("globalMcap").textContent = fmtCompact(mcap);
    $("globalVol").textContent = fmtCompact(vol);
    const btc = state.coins.get("BTC");
    $("btcDom").textContent = btc && mcap ? ((btc.mcap / mcap) * 100).toFixed(1) + "%" : "—";
    $("heroBag").hidden = !(bagTotal > 0);
    $("heroBagVal").textContent = fmtPrice(bagTotal);
    $("bagTotalVal").textContent = fmtPrice(bagTotal);
    const pct = bagTotal > 0 ? (bagPnl / bagTotal) * 100 : 0;
    const sign = bagPnl >= 0 ? "+" : "-";
    const pnlEl = $("bagPnlVal");
    pnlEl.textContent = `${sign}${fmtPrice(Math.abs(bagPnl))} (${sign}${Math.abs(pct).toFixed(2)}%)`;
    pnlEl.style.color = bagPnl >= 0 ? "var(--up)" : "var(--down)";
    const costEl = $("bagCostPnlVal");
    if (costEl) {
      costEl.textContent = invested > 0 ? pnlText({ usd: costPnl, pct: (costPnl / invested) * 100 }) : "—";
      costEl.className = invested > 0 ? (costPnl >= 0 ? "txt-up" : "txt-down") : "";
    }
    $("watchlistCountVal").textContent = `${state.watchlist.size} / ${Object.keys(state.alerts).length}`;

    // Market mood: the hero glow leans green or red with the share of live coins up over 24h
    // (stablecoins excluded). At most every 30 s and only on a real change: it repaints the glow.
    if (Date.now() - lastMood > 30000) {
      const live = Array.from(state.coins.values()).filter(c => c.live && !c.estimated && !c.sectors.includes("Stable"));
      if (live.length >= 20) {
        const mood = live.filter(c => c.change24h >= 0).length / live.length;
        if (Math.abs(mood - shownMood) >= 0.03) { document.documentElement.style.setProperty("--mood", mood.toFixed(2)); shownMood = mood; }
        lastMood = Date.now();
      }
    }

    // Movers cards re-render at most every 3s so they don't jump around under the cursor.
    if (!force && Date.now() - lastMovers < 3000) return;
    lastMovers = Date.now();
    const wk = state.moverTf === "7d";
    const mv = c => (wk ? (c.open7 > 0 ? (c.price / c.open7 - 1) * 100 : null) : c.change24h);
    const movers = Array.from(state.coins.values())
      .filter(c => c.live && c.hasPage && !c.sectors.includes("Stable") && mv(c) !== null)
      .sort((a, b) => (state.moverMode === "gainers" ? mv(b) - mv(a) : mv(a) - mv(b)))
      .slice(0, 6);
    const pill7 = c => { const v = mv(c); return `<span class="chg-pill ${v >= 0 ? "chg-up" : "chg-down"}">${v >= 0 ? "+" : ""}${v.toFixed(2)}%</span>`; };
    $("moversList").innerHTML = movers.length ? movers.map(m => `<a class="mover-card" ${hrefAttr(coinUrl(m.sym))}>
          <span class="mc-head">${avatar(m.sym, "sm")}<span><strong>${esc(m.sym)}</strong><span class="mc-name">${esc(m.name)}</span></span></span>
          <span class="mc-price">${fmtPrice(m.price)}</span>
          ${wk ? pill7(m) : chgPill(m)}
        </a>`).join("") : Array.from({ length: 6 }, () => `<div class="mover-card skeleton" aria-hidden="true"></div>`).join("");
  }

  // The tape repeats the top coins twice for a seamless loop; it is decorative (the table has the same
  // data), so it is hidden from screen readers and its links are skipped by Tab.
  function renderTape() {
    const top = Array.from(state.coins.values()).filter(c => c.hasPage).sort((a, b) => a.rank - b.rank).slice(0, 16);
    const html = top.map(c => `<a class="tape-item" ${hrefAttr(coinUrl(c.sym))} tabindex="-1">
          ${HAS_LOGO.has(c.sym) ? logoImg(c.sym, 14, "tape-logo") : ""}<span class="tape-sym">${esc(c.sym)}</span>
          <span class="tape-price" data-tape="${esc(c.sym)}">${fmtPrice(c.price)}</span>
          <span style="color:${c.change24h >= 0 ? "var(--up)" : "var(--down)"}">${c.live ? (c.change24h >= 0 ? "▲ " : "▼ ") + Math.abs(c.change24h).toFixed(2) + "%" : ""}</span>
        </a>`).join("");
    $("tickerTape").innerHTML = html + html;
    tapeEls.clear();
    document.querySelectorAll("[data-tape]").forEach(el => tapeEls.set(el.dataset.tape, (tapeEls.get(el.dataset.tape) || []).concat(el)));
  }
  const tapeEls = new Map();

  /* ------------------------------------------------------------------
   * Live updates
   * ------------------------------------------------------------------ */
  function applyTick(sym, price, source, o = {}) {
    const c = state.coins.get(sym);
    if (!c || !(price > 0)) return;
    const prev = c.price;
    c.price = price;
    c.lastSource = source;
    c.evAt = o.at; // exchange's time (alert receipts)
    c.exPrices[source] = price;
    (c.exAt || (c.exAt = {}))[source] = Date.now(); // read by assets/agent.js to skip stale quotes
    if (o.change24h !== undefined && isFinite(o.change24h)) c.change24h = o.change24h;
    if (o.high24h > 0) c.high24h = Math.max(o.high24h, price);
    if (o.low24h > 0) c.low24h = Math.min(o.low24h, price);
    if (!c.live) { c.high24h = Math.max(c.high24h, price); c.low24h = Math.min(c.low24h, price); }
    if (price > c.high24h) c.high24h = price;
    if (price < c.low24h) c.low24h = price;
    if (o.quoteVol > 0) {
      // Volume = sum of the tracked exchanges' USD/USDT markets (Coinbase + Binance + Kraken).
      c.exVol[source] = o.quoteVol;
      c.vol24h = c.exVol.CB + c.exVol.BN + c.exVol.KR;
    }
    c.mcap = c.price * c.supply;
    const wasLive = c.live;
    c.live = true;
    if (prev !== price || !wasLive) {
      // The first live price replaces the build-time snapshot: not a move, so nothing flashes.
      if (prev !== price) c.lastDir = wasLive ? (price > prev ? "up" : "down") : null;
      c.history.push(price);
      if (c.history.length > 40) c.history.shift();
      state.tickCount++;
      state.dirty.add(sym);
      if (MODE !== "embed" && wasLive) checkAlert(c, prev, price);
    }
  }

  // Restart the flash by switching to the other copy of the animation (see .alt in app.css):
  // no forced layout, so a burst of ticks stays cheap.
  // Rolling digits: only the digits that changed slide to their new value (odometer style). The
  // element's text stays exactly the formatted price (tests, screen readers, copy-paste); the old
  // digit exists only as a short-lived ::after while it slides out. Same restart trick as flash().
  const ROLL = !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  function rollTo(el, str, dir) {
    const cells = el.querySelectorAll(".dg > i");
    if (!ROLL || !dir || cells.length !== [...str].length || el.textContent.length !== str.length) {
      el.innerHTML = [...str].map(ch => `<span class="dg${/\d/.test(ch) ? "" : " sep"}"><i>${esc(ch)}</i></span>`).join("");
      return;
    }
    const old = el.textContent;
    [...str].forEach((ch, k) => {
      if (ch === old[k]) return;
      const i = cells[k];
      if (!i) return;
      i.dataset.prev = old[k];
      i.textContent = ch;
      const alt = !i.classList.contains("alt");
      i.classList.remove("roll-up", "roll-down");
      i.classList.add(dir === "up" ? "roll-up" : "roll-down");
      i.classList.toggle("alt", alt);
    });
  }

  function flash(el, dir) {
    if (!dir) return;
    const alt = !el.classList.contains("alt");
    el.classList.remove("tick-up", "tick-down");
    el.classList.add(dir === "up" ? "tick-up" : "tick-down");
    el.classList.toggle("alt", alt);
  }

  // The header logo breathes with the market: a short gold glow when BTC ticks up, magenta when it
  // ticks down. At most once every 3 s, same restart-without-layout trick as flash().
  let logoEl = null, lastPulse = 0;
  function pulseLogo(dirty) {
    const now = Date.now();
    if (now - lastPulse < 3000 || !dirty.includes("BTC")) return;
    const dir = state.coins.get("BTC")?.lastDir;
    if (!dir) return;
    logoEl = logoEl || document.querySelector(".topbar-brand .brand-logo");
    if (!logoEl) return;
    lastPulse = now;
    const alt = !logoEl.classList.contains("alt");
    logoEl.classList.remove("pulse-up", "pulse-down");
    logoEl.classList.add(dir === "up" ? "pulse-up" : "pulse-down");
    logoEl.classList.toggle("alt", alt);
  }

  // Skip DOM writes that would not change anything (most ticks only move the price).
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const setHtml = (el, v) => { if (el && el._html !== v) { el.innerHTML = v; el._html = v; } };

  function flush() {
    if (!state.dirty.size || (document.hidden && !pip.win)) return;
    const dirty = Array.from(state.dirty);
    state.dirty.clear();
    if (pip.win) updatePip(dirty);
    if (document.hidden) return; // only the pop-out window is visible

    if (MODE === "embed") {
      dirty.forEach(sym => patchWidget(document, sym, state.currency));
      return;
    }
    pulseLogo(dirty);

    if (MODE === "coin") {
      if (dirty.includes(state.coinPageSym) || dirty.some(s => RATE_COINS.includes(s))) updateCoinPage();
    }
    if (MODE === "heatmap") updateHeatmap(dirty);
    if (MODE === "race" && window.CPT_RACE) window.CPT_RACE(dirty);
    if ((MODE === "coin" || MODE === "convert") && (dirty.includes(conv.from) || dirty.includes(conv.to) || dirty.includes(pageCoin))) updateConverter();

    if (MODE === "home") {
      const now = Date.now();
      if (window.CPT_HOME) window.CPT_HOME(dirty);
      $("tickCounter").textContent = state.tickCount.toLocaleString();
      dirty.forEach(sym => {
        const c = state.coins.get(sym);
        const priceEl = $(`price-${sym}`);
        if (!priceEl) return;
        priceEl.textContent = fmtPrice(c.price);
        priceEl.classList.remove("is-stale");
        flash(priceEl, c.lastDir);
        setText($(`src-${sym}`), c.lastSource);
        setHtml($(`chg-${sym}`), chgPill(c));
        setHtml($(`chg7-${sym}`), pct7(c));
        // A 7-day chart barely moves per tick: redraw when its candles arrive, then at most every 10 s.
        if (c.spark7 && (c.sparkDrawn === undefined || now - c.sparkDrawn > 10000)) { $(`spark-${sym}`).innerHTML = spark7(c); c.sparkDrawn = now; }
        setText($(`mcap-${sym}`), fmtCompact(c.mcap));
        setText($(`vol-${sym}`), fmtCompact(c.vol24h));
        if (state.bag[sym] > 0) {
          $(`bagval-${sym}`).textContent = fmtPrice(state.bag[sym] * c.price);
          const pe = $(`bagpnl-${sym}`), p = pnlOf(c);
          if (pe && p) { pe.textContent = pnlText(p); pe.className = pnlClass(p); }
        }
        (tapeEls.get(sym) || []).forEach(el => { el.textContent = fmtPrice(c.price); });
      });
      updateSummary();
    }

    if (state.widgetModalOpen) {
      const stage = $("wgPreviewStage");
      const curr = $("wgCurr").value;
      dirty.forEach(sym => patchWidget(stage, sym, curr));
    }
    if (state.activeModalSym && dirty.includes(state.activeModalSym)) {
      const c = state.coins.get(state.activeModalSym);
      updateCoinDetail(c.sym, "md");
      if ($("md-price")) {
        $("md-price").textContent = fmtPrice(c.price);
        $("md-chg").innerHTML = chgPill(c);
        $("md-holdval").textContent = state.bag[c.sym] > 0 ? "= " + fmtPrice(state.bag[c.sym] * c.price) : "";
      }
    }
  }

  // Timer-driven (not requestAnimationFrame) so the pinned tab title updates in background tabs.
  setInterval(() => { flush(); updateTabTitle(); }, 200);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && MODE === "home") renderTable(); });

  const CANONICAL_TITLE = document.title;
  let lastTitle = "";
  function updateTabTitle() {
    if (MODE !== "home") return;
    const pinned = state.pinnedSym && state.coins.get(state.pinnedSym);
    const title = pinned && pinned.live ? `${pinned.sym} ${fmtPrice(pinned.price)} ${pinned.change24h >= 0 ? "▲" : "▼"} | CryptoPriceTicker.com` : CANONICAL_TITLE;
    if (title !== lastTitle) { document.title = title; lastTitle = title; }
  }

  /* ------------------------------------------------------------------
   * Data feeds — each subscribes only to the coins the current page shows
   * ------------------------------------------------------------------ */
  function activeSymbols() {
    if (MODE === "home" || MODE === "heatmap" || MODE === "race") return Array.from(state.coins.keys());
    if (MODE === "convert") return [conv.from, conv.to].filter(s => state.coins.has(s));
    // Widgets have a fixed currency, so they only need its rate coin; coin pages can switch currency.
    const rates = MODE === "coin" ? RATE_COINS : state.currency === "USD" ? [] : [state.currency];
    const base = MODE === "coin" ? [state.coinPageSym] : state.embed.coins;
    return Array.from(new Set(base.concat(rates))).filter(s => state.coins.has(s));
  }
  const onExchange = (ex, syms) => syms.map(s => state.coins.get(s)).filter(c => c.feeds.includes(ex));

  function setBadge(ex, text, online) {
    const el = $(`badge${ex}`);
    if (!el) return;
    el.textContent = `${ex}: ${text}`;
    el.classList.toggle("online", online);
    feedHealth();
  }

  // The header dot turns amber when some started feeds are down and red when all are, so a frozen
  // Coinbase or Kraken feed no longer hides behind a green "Live" (colour only: no layout shift).
  function feedHealth() {
    const sum = document.querySelector(".live-pop > summary");
    if (!sum) return;
    const started = ["CB", "BN", "KR"].map(ex => $(`badge${ex}`)).filter(b => b && !/INIT$/.test(b.textContent));
    if (!started.length) return;
    const up = started.filter(b => b.classList.contains("online")).length;
    sum.classList.toggle("feeds-partial", up > 0 && up < started.length);
    sum.classList.toggle("feeds-down", up === 0);
    sum.setAttribute("aria-label", up === started.length ? "Live feed status" : `Live feed status: ${up} of ${started.length} exchanges connected`);
  }

  // Reconnect with capped exponential backoff; reset after a healthy connection.
  const feeds = []; // one entry per exchange socket, so the page can drop and restore them
  let feedsPaused = false;
  function keepAlive(ex, connect) {
    let delay = 2000;
    const feed = { ws: null, retry: 0 };
    const open = () => {
      // One socket per exchange: a retry scheduled before the page went into the back/forward cache must not
      // open a second socket next to the one pageshow already opened.
      clearTimeout(feed.retry);
      if (feedsPaused || (feed.ws && feed.ws.readyState < 2)) return;
      let ws;
      try { ws = connect(); } catch (_) { return; }
      feed.ws = ws;
      ws.addEventListener("open", () => { delay = 2000; setBadge(ex, "LIVE", true); });
      ws.addEventListener("close", () => {
        if (feed.ws !== ws) return;
        setBadge(ex, "RETRY", false);
        if (feedsPaused) return;
        feed.retry = setTimeout(open, delay);
        delay = Math.min(delay * 2, 60000);
      });
    };
    feed.open = open;
    feeds.push(feed);
    open();
  }

  // View transition: the clicked coin's logo morphs into the coin page header (see app.css).
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest("a.coin-cell, a.mover-card, .quick-results a");
    const av = a && a.querySelector(".coin-avatar");
    // On a coin page the header logo carries the name; two elements with it cancel the transition.
    if (av && !document.querySelector(".coin-title .coin-avatar")) av.style.viewTransitionName = "coin-logo";
  }, true);
  addEventListener("pageshow", () => document.querySelectorAll('.coin-avatar[style*="view-transition-name"]').forEach(el => { el.style.viewTransitionName = ""; }));
  // An interrupted navigation skips the cross-document transition and rejects its promises: catch them so a
  // skipped animation isn't reported as an uncaught error.
  const settleTransition = e => { const vt = e.viewTransition; if (vt) [vt.ready, vt.finished, vt.updateCallbackDone].forEach(p => p && p.catch(() => {})); };
  addEventListener("pageswap", settleTransition); // the incoming page's side is in theme-init.js (it must run before first render)

  // Phones: the two-row header tucks away while scrolling down and comes back on any scroll up,
  // near the top, or when focus moves into it (keyboard users). One passive listener, one rAF.
  if (window.matchMedia && !IS_EMBED) {
    const phone = matchMedia("(max-width: 640px)");
    const bar = document.querySelector(".topbar");
    let lastY = scrollY, ticking = false;
    const update = () => {
      ticking = false;
      const y = scrollY, tuck = phone.matches && y > 160 && y > lastY + 4 && !bar.contains(document.activeElement) && !bar.querySelector("details[open]");
      if (tuck) bar.classList.add("is-tucked");
      else if (y < lastY - 4 || y <= 160 || !phone.matches) bar.classList.remove("is-tucked");
      if (Math.abs(y - lastY) > 4) lastY = y;
    };
    if (bar) {
      addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
      bar.addEventListener("focusin", () => bar.classList.remove("is-tucked"));
    }
  }

  // Back/forward cache: open WebSockets can keep a page out of it, so every page close drops the
  // feeds; if the page comes back from the cache, they reconnect with a fresh REST snapshot.
  addEventListener("pagehide", () => {
    feedsPaused = true;
    feeds.forEach(f => { clearTimeout(f.retry); if (f.ws && f.ws.readyState < 2) f.ws.close(); });
  });
  addEventListener("pageshow", e => {
    if (!e.persisted || !feedsPaused) return;
    feedsPaused = false;
    feeds.forEach(f => f.open());
    bootstrapBinance(Array.from(subscribed));
  });

  function binanceTick(t, symbolKey) {
    const sym = exToSym.BN.get(t[symbolKey].slice(0, -4));
    if (!sym) return;
    const close = +(t.c ?? t.lastPrice);
    const open = +(t.o ?? t.openPrice);
    applyTick(sym, close, "BN", {
      change24h: open > 0 ? ((close - open) / open) * 100 : undefined,
      high24h: +(t.h ?? t.highPrice),
      low24h: +(t.l ?? t.lowPrice),
      quoteVol: +(t.q ?? t.quoteVolume),
      at: t.E
    });
  }

  async function bootstrapBinance(syms) {
    const pairs = onExchange("BN", syms).map(c => tickerOf(c, "BN") + "USDT");
    if (!pairs.length) return;
    try {
      const res = await fetch(`${BINANCE_REST}/ticker/24hr?type=MINI&symbols=${encodeURIComponent(JSON.stringify(pairs))}`);
      if (!res.ok) throw new Error(res.status);
      const now = Date.now();
      (await res.json()).forEach(t => { if (now - t.closeTime < STALE_MS) binanceTick(t, "symbol"); });
      flush();
      if (MODE === "home") renderTable();
      if (MODE === "embed") renderEmbed();
      if (MODE === "heatmap") renderHeatmap();
    } catch (_) { /* the WebSocket snapshot fills in shortly */ }
  }

  let binanceSocket = null;
  function connectBinance(syms) {
    const streams = onExchange("BN", syms).map(c => tickerOf(c, "BN").toLowerCase() + "usdt@miniTicker");
    if (!streams.length) return;
    keepAlive("BN", () => {
      const ws = new WebSocket(BINANCE_WS + streams.concat(extraBinanceStreams).join("/"));
      ws.onmessage = ev => {
        try { const msg = JSON.parse(ev.data); if (msg.data && msg.data.s) binanceTick(msg.data, "s"); } catch (_) {}
      };
      binanceSocket = ws;
      return ws;
    });
  }
  const extraBinanceStreams = []; // pairs added via "Load more pairs"

  let coinbaseSocket = null;
  const extraCoinbaseIds = []; // products added later (converter)
  function connectCoinbase(syms) {
    const ids = onExchange("CB", syms).map(c => tickerOf(c, "CB") + "-USD");
    if (!ids.length) return;
    keepAlive("CB", () => {
      const ws = new WebSocket(COINBASE_WS);
      coinbaseSocket = ws;
      // ticker_batch (one update per product per 5 s), not every trade: Binance already ticks each second.
      ws.onopen = () => ws.send(JSON.stringify({ type: "subscribe", product_ids: ids.concat(extraCoinbaseIds), channels: ["ticker_batch"] }));
      ws.onmessage = ev => {
        try {
          const m = JSON.parse(ev.data);
          if (m.type !== "ticker" || !m.price) return;
          const sym = exToSym.CB.get(m.product_id.slice(0, -4));
          if (!sym) return;
          const p = +m.price;
          const open = +m.open_24h;
          applyTick(sym, p, "CB", {
            change24h: open > 0 ? ((p - open) / open) * 100 : undefined,
            high24h: +m.high_24h,
            low24h: +m.low_24h,
            quoteVol: +m.volume_24h * p,
            at: Date.parse(m.time)
          });
        } catch (_) {}
      };
      return ws;
    });
  }

  // On the home page Kraken streams only the coins Binance doesn't cover; other coins are added
  // on demand when their spread inspector opens (krakenAdd).
  const krakenSubs = new Set();
  let krakenSocket = null;
  function krakenAdd(sym) {
    const c = state.coins.get(sym);
    if (!c || !c.feeds.includes("KR") || krakenSubs.has(sym)) return;
    krakenSubs.add(sym);
    if (!krakenSocket) return connectKraken([]);
    if (krakenSocket.readyState === 1) {
      krakenSocket.send(JSON.stringify({ method: "subscribe", params: { channel: "ticker", symbol: [tickerOf(c, "KR") + "/USD"] } }));
    }
  }

  function connectKraken(syms) {
    onExchange("KR", syms).filter(c => (MODE !== "home" && MODE !== "heatmap") || !c.feeds.includes("BN")).forEach(c => krakenSubs.add(c.sym));
    if (!krakenSubs.size) return;
    keepAlive("KR", () => {
      const ws = new WebSocket(KRAKEN_WS);
      const symbols = () => Array.from(krakenSubs, s => tickerOf(state.coins.get(s), "KR") + "/USD");
      ws.onopen = () => ws.send(JSON.stringify({ method: "subscribe", params: { channel: "ticker", symbol: symbols() } }));
      krakenSocket = ws;
      ws.onmessage = ev => {
        try {
          const m = JSON.parse(ev.data);
          if (m.channel !== "ticker" || !Array.isArray(m.data)) return;
          m.data.forEach(d => {
            const sym = exToSym.KR.get(d.symbol.split("/")[0]);
            if (sym && d.last) applyTick(sym, +d.last, "KR", { change24h: +d.change_pct, high24h: +d.high, low24h: +d.low, quoteVol: +d.volume * (+d.vwap || +d.last) });
          });
        } catch (_) {}
      };
      return ws;
    });
  }

  const subscribed = new Set();
  function startFeeds() {
    const syms = activeSymbols();
    syms.forEach(s => subscribed.add(s));
    bootstrapBinance(syms);
    connectBinance(syms);
    connectCoinbase(syms);
    connectKraken(syms);
    setTimeout(backupPoll, BACKUP_FIRST_MS);
  }

  // Backup feed: coins with no live tick for BACKUP_STALE_MS get a REST price, least recently tried first.
  // Kraken (one call) only for coins with a live 24h change (its ticker has none), then Coinbase.
  const COINBASE_REST = "https://api.exchange.coinbase.com";
  const KRAKEN_REST = "https://api.kraken.com/0/public";
  const KRAKEN_REST_NAME = { BTC: "XBT", DOGE: "XDG" }; // where Kraken REST differs
  const BACKUP_FIRST_MS = 20e3, BACKUP_EVERY_MS = 45e3, BACKUP_STALE_MS = 40e3, BACKUP_CB_MAX = 6, BACKUP_KR_MAX = 30;
  const lastLive = c => Math.max(0, ...Object.values(c.exAt || {}));
  // A socket tick during the request wins over the older REST price.
  const backupTick = (c, t0, price, src, o) => lastLive(c) <= t0 && (applyTick(c.sym, price, src, o), true);
  async function backupKraken(coins, t0) {
    const names = coins.map(c => { const t = tickerOf(c, "KR"); return [c, KRAKEN_REST_NAME[t] || t]; });
    if (!names.length) return [];
    const res = await fetch(`${KRAKEN_REST}/Ticker?pair=${names.map(([, n]) => n + "USD").join(",")}`);
    const body = res.ok && (await res.json());
    // An unknown pair fails the whole call: then leave it to Coinbase.
    if (!body) return [];
    if ((body.error || []).length) return (backupKrOff = /EQuery/.test(body.error)), [];
    const r = body.result || {};
    return names.filter(([c, n]) => {
      // Older pairs answer as XXMRZUSD, newer ones as typed (KASUSD). Volume only where Kraken's already counts.
      const t = r[n + "USD"] || r["X" + n + "ZUSD"] || r["X" + n + "USD"] || r[n + "ZUSD"];
      const last = t && +t.c[0];
      return last > 0 && backupTick(c, t0, last, "KR", { high24h: +t.h[1], low24h: +t.l[1], quoteVol: c.exVol.KR > 0 ? +t.v[1] * (+t.p[1] || last) : 0 });
    }).map(([c]) => c.sym);
  }
  async function backupCoinbase(coins, t0) {
    for (const c of coins) {
      try {
        const res = await fetch(`${COINBASE_REST}/products/${tickerOf(c, "CB")}-USD/stats`);
        const m = res.ok && (await res.json()); // 24h open, high, low, last, volume
        const last = m && +m.last, open = m && +m.open;
        if (last > 0) backupTick(c, t0, last, "CB", { change24h: open > 0 ? ((last - open) / open) * 100 : undefined, high24h: +m.high, low24h: +m.low, quoteVol: +m.volume * last });
      } catch (_) { /* next product */ }
    }
  }
  let backupKrOff = false;
  async function backupPoll() {
    if (!feedsPaused && !document.hidden) {
      const t0 = Date.now();
      const stale = Array.from(subscribed, s => state.coins.get(s))
        .filter(c => c && t0 - lastLive(c) > BACKUP_STALE_MS)
        .sort((a, b) => (a.bkAt || 0) - (b.bkAt || 0)); // failing coins can't hold a slot
      if (stale.length) {
        let done = [];
        const kr = backupKrOff ? [] : stale.filter(c => c.live && c.feeds.includes("KR")).slice(0, BACKUP_KR_MAX);
        try { done = await backupKraken(kr, t0); } catch (_) { /* try Coinbase */ }
        const tried = stale.filter(c => c.feeds.includes("CB") && !done.includes(c.sym)).slice(0, BACKUP_CB_MAX);
        await backupCoinbase(tried, t0);
        kr.concat(tried).forEach(c => (c.bkAt = t0));
        flush(); // in place: no table rebuild to interrupt typing
      }
    }
    setTimeout(backupPoll, BACKUP_EVERY_MS);
  }

  // Adds coins to the running feeds (the converter can pick any coin after the page has loaded).
  function watchCoins(syms) {
    const fresh = syms.filter(s => state.coins.has(s) && !subscribed.has(s));
    if (!fresh.length) return;
    fresh.forEach(s => subscribed.add(s));
    bootstrapBinance(fresh);
    const send = (ws, msg) => {
      if (ws.readyState === 1) ws.send(JSON.stringify(msg));
      else if (ws.readyState === 0) ws.addEventListener("open", () => ws.send(JSON.stringify(msg)), { once: true });
    };
    const bn = onExchange("BN", fresh).map(c => tickerOf(c, "BN").toLowerCase() + "usdt@miniTicker");
    if (bn.length && binanceSocket) {
      extraBinanceStreams.push(...bn);
      send(binanceSocket, { method: "SUBSCRIBE", params: bn, id: Date.now() });
    } else if (bn.length) connectBinance(fresh);
    const cb = onExchange("CB", fresh).map(c => tickerOf(c, "CB") + "-USD");
    if (cb.length && coinbaseSocket) {
      extraCoinbaseIds.push(...cb);
      send(coinbaseSocket, { type: "subscribe", product_ids: cb, channels: ["ticker_batch"] });
    } else if (cb.length) connectCoinbase(fresh);
    onExchange("KR", fresh).forEach(c => krakenAdd(c.sym));
  }

  /* ------------------------------------------------------------------
   * Coin detail: exchange prices, spread, depth, alert (modal + coin page)
   * ------------------------------------------------------------------ */
  function coinDetailHtml(sym, p) {
    const c = state.coins.get(sym);
    const s = esc(sym);
    const ex = (key, label) => `<div class="metric-box"><div class="metric-label">${label}</div><div class="metric-val" id="${p}-${key}">—</div></div>`;
    return `
      <div class="bento-metrics">${ex("CB", "Coinbase (USD)")}${ex("BN", "Binance (USDT)")}${ex("KR", "Kraken (USD)")}</div>
      <div class="bento-metrics">
        <div class="metric-box"><div class="metric-label">Cross-exchange spread</div><div class="metric-val" id="${p}-spread" style="color:var(--accent)">—</div></div>
        <div class="metric-box"><div class="metric-label">24h volume / market cap</div><div class="metric-val" id="${p}-turnover">—</div></div>
        <div class="metric-box"><div class="metric-label">Order-book depth ±2%</div><div id="${p}-depth" class="metric-val${c.feeds.includes("BN") ? `" title="Measured from the Binance order book">…` : ` metric-note">Not on Binance`}</div></div>
      </div>
      <div style="background:var(--bg-primary);border:1px solid var(--border);padding:10px;border-radius:6px">
        <label class="metric-label" for="${p}-alert" style="display:block;margin-bottom:6px">🔔 Price alert (USD)</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input type="number" step="any" min="0" id="${p}-alert" class="bag-input" style="flex:1;min-width:140px;text-align:left;padding:6px 8px"
            placeholder="e.g. ${(c.price * 1.05).toPrecision(5)}" value="${state.alerts[sym] || ""}" />
          <button type="button" class="action-btn" data-action="save-alert" data-sym="${s}" data-input="${p}-alert">Save alert</button>
          <button type="button" class="action-btn" data-action="clear-alert" data-sym="${s}" id="${p}-clear" ${state.alerts[sym] ? "" : "hidden"}>Clear</button>
        </div>
        <div class="push-line metric-label" id="${p}-push" data-sym="${s}" style="margin-top:6px">Stored only in this browser; the page must stay open.</div>
      </div>` + (queueMicrotask(pushAlerts), "");
  }

  function updateCoinDetail(sym, p) {
    const c = state.coins.get(sym);
    if (!c || !$(`${p}-CB`)) return;
    ["CB", "BN", "KR"].forEach(ex => {
      $(`${p}-${ex}`).textContent = c.exPrices[ex] ? fmtPrice(c.exPrices[ex]) : c.feeds.includes(ex) ? "…" : "not listed";
    });
    const valid = Object.values(c.exPrices).filter(v => v > 0);
    $(`${p}-spread`).textContent = valid.length >= 2 ? (((Math.max(...valid) - Math.min(...valid)) / Math.min(...valid)) * 100).toFixed(3) + "%" : "single feed";
    $(`${p}-turnover`).textContent = c.mcap > 0 && c.vol24h > 0 ? ((c.vol24h / c.mcap) * 100).toFixed(2) + "%" : "—";
  }

  // Real ±2% depth from Binance's order book (one REST call, only when a coin is opened).
  async function loadDepth(sym, p) {
    const c = state.coins.get(sym);
    const el = $(`${p}-depth`);
    if (!c.feeds.includes("BN") || !el) return;
    try {
      const res = await fetch(`${BINANCE_REST}/depth?symbol=${tickerOf(c, "BN")}USDT&limit=1000`);
      if (!res.ok) throw new Error(res.status);
      const book = await res.json();
      const mid = (+book.bids[0][0] + +book.asks[0][0]) / 2;
      const sum = (side, ok) => side.reduce((t, [px, qty]) => (ok(+px) ? t + px * qty : t), 0);
      const bid = sum(book.bids, px => px >= mid * 0.98);
      const ask = sum(book.asks, px => px <= mid * 1.02);
      el.textContent = fmtCompact(bid + ask);
      el.title = `Binance ${tickerOf(c, "BN")}/USDT: ${fmtCompact(bid)} bids within −2%, ${fmtCompact(ask)} asks within +2% of mid`;
    } catch (_) { el.textContent = "—"; }
  }

  function ensureModals() {
    if ($("coinModal")) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = `
      <div class="modal-backdrop" id="syncModal" role="dialog" aria-modal="true" aria-labelledby="syncTitle">
        <div class="modal-card">
          <div class="modal-head"><h2 id="syncTitle">💾 Sync watchlist &amp; bag (no account)</h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
          <p style="color:var(--text-secondary);font-size:.7813rem">Open this link on another device to copy your watchlist and bag quantities there. Anyone with the link can see them, so keep it private.</p>
          <input type="text" class="sync-input" id="syncUrlInput" readonly aria-label="Sync link" />
          <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="action-btn btn-accent" data-action="copy" data-target="syncUrlInput" data-msg="📋 Sync link copied.">📋 Copy sync link</button></div>
        </div>
      </div>
      <div class="modal-backdrop" id="coinModal" role="dialog" aria-modal="true" aria-labelledby="modalCoinTitle">
        <div class="modal-card">
          <div class="modal-head"><h2 id="modalCoinTitle"></h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
          <div id="modalCoinBody" style="display:flex;flex-direction:column;gap:12px"></div>
        </div>
      </div>
      <div class="modal-backdrop" id="widgetModal" role="dialog" aria-modal="true" aria-labelledby="widgetTitle">
        <div class="modal-card modal-wide">
          <div class="modal-head"><h2 id="widgetTitle">🧩 Free live crypto ticker widget</h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
          <p style="color:var(--text-secondary);font-size:.7813rem;margin-bottom:12px">Add a live, ad-free price ticker to your blog, docs or portal. Pick a layout, coins and theme, then paste the snippet into your HTML.</p>
          <div class="form-grid">
            <div class="form-group"><label for="wgLayout">1. Layout</label>
              <select id="wgLayout" class="form-select">
                <option value="marquee">Scrolling ticker bar (full width × 54px)</option>
                <option value="grid">Coin cards grid (× 225px)</option>
                <option value="single">Single coin card (× 180px)</option>
              </select></div>
            <div class="form-group"><label for="wgTheme">2. Theme</label>
              <select id="wgTheme" class="form-select">
                <option value="auto">Auto: light or dark, matching each visitor</option><option value="kali">Kali style (dark blue)</option>
                <option value="parrot">Parrot style (dark teal)</option><option value="light">Light (brand)</option>
              </select></div>
            <div class="form-group"><label for="wgCoins">3. Coins (comma-separated tickers)</label>
              <input type="text" id="wgCoins" class="form-input" value="${DEFAULT_WIDGET_COINS}" />
              <div class="preset-chips">
                <button type="button" class="preset-chip" data-action="wg-preset" data-preset="BTC,ETH,SOL,XRP,BNB,DOGE,ADA,HYPE">Majors</button>
                <button type="button" class="preset-chip" data-action="wg-preset" data-preset="RENDER,TAO,HNT,FIL,AKT,AR,THETA,IOTX">📡 DePIN</button>
                <button type="button" class="preset-chip" data-action="wg-preset" data-preset="TAO,FET,NEAR,RENDER,ICP,VIRTUAL,WLD,ARKM">🧠 AI</button>
                <button type="button" class="preset-chip" data-action="wg-preset" data-preset="XMR,ZEC,DASH,ROSE,ZEN">🛡️ Privacy</button>
                <button type="button" class="preset-chip" data-action="wg-preset" data-preset="WATCHLIST">❤️ My watchlist</button>
              </div></div>
            <div class="form-group"><label for="wgCurr">4. Currency &amp; credit link</label>
              <div style="display:grid;grid-template-columns:1fr 1.6fr;gap:6px">
                <select id="wgCurr" class="form-select"><option value="USD">USD ($)</option><option value="BTC">BTC (₿)</option><option value="ETH">ETH (Ξ)</option><option value="SOL">SOL (◎)</option>${DISPLAY_FIATS.map(f => `<option value="${f}">${f} (${FIAT_SIGN[f]})</option>`).join("")}</select>
                <select id="wgAnchor" class="form-select" aria-label="Credit link text">
                  <option value="Live prices by CryptoPriceTicker.com">Live prices by CryptoPriceTicker.com</option>
                  <option value="Powered by CryptoPriceTicker.com">Powered by CryptoPriceTicker.com</option>
                  <option value="CryptoPriceTicker.com">CryptoPriceTicker.com</option>
                </select>
              </div></div>
          </div>
          <div class="form-group" style="margin-bottom:6px"><span class="metric-label">Live preview</span></div>
          <div class="widget-preview-stage" id="wgPreviewStage"></div>
          <div class="form-group"><label for="wgEmbedCode">HTML snippet (responsive iframe + credit link)</label><textarea id="wgEmbedCode" class="code-textarea" readonly></textarea></div>
          <div class="form-group"><label for="wgEmbedUrl">Widget link only (Notion <code>/embed</code>, Google Sites, other "embed a URL" blocks)</label><input type="text" id="wgEmbedUrl" class="form-input" readonly /></div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <span style="font-size:.6875rem;color:var(--text-muted);font-family:var(--font-mono)"><img src="/brand/mark.svg" width="14" height="14" alt="" style="vertical-align:-3px;margin-right:4px;border-radius:3px" />No scripts on your page • lazy-loaded iframe • free</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <a class="action-btn" id="wgOpenStandalone" href="/embed/" target="_blank" rel="noopener">↗ Open widget</a>
              <button type="button" class="action-btn btn-accent" data-action="copy" data-target="wgEmbedCode" data-msg="📋 Widget snippet copied.">📋 Copy HTML</button>
              <button type="button" class="action-btn" data-action="copy" data-target="wgEmbedUrl" data-msg="🔗 Widget link copied.">🔗 Copy link</button>
            </div>
          </div>
        </div>
      </div>
      <div class="toast-container" id="toastContainer" role="status" aria-live="polite"></div>`;
    document.body.append(...wrap.children);
    ["wgLayout", "wgTheme", "wgCurr", "wgAnchor", "wgCoins"].forEach(id => $(id).addEventListener("input", updateWidgetBuilder));
  }

  // While a dialog is open the rest of the page is inert, so Tab and screen readers stay inside it
  // (aria-modal alone doesn't keep Tab in). Toasts stay live: they announce what the dialog did.
  const setPageInert = on => Array.from(document.body.children).forEach(el => {
    if (!el.matches(".modal-backdrop, .toast-container")) el.inert = on;
  });
  let modalOpener = null;
  function openModal(id) {
    ensureModals();
    modalOpener = modalOpener || document.activeElement; // a dialog opened from another keeps the first opener
    const m = $(id);
    m.classList.add("open");
    setPageInert(true);
    (m.querySelector("input:not([readonly]), select, textarea, button:not([data-close])") || m.querySelector("button")).focus();
  }
  const hideModals = () => document.querySelectorAll(".modal-backdrop.open").forEach(m => m.classList.remove("open"));
  function closeModals() {
    hideModals();
    state.activeModalSym = null;
    state.widgetModalOpen = false;
    setPageInert(false);
    // The table may have re-rendered while the sheet was open: refocus the same row's button.
    let target = modalOpener;
    if (target && !document.contains(target) && target.dataset?.sym) {
      target = document.querySelector(`#row-${CSS.escape(target.dataset.sym)} [data-action="${target.dataset.action}"]`);
    }
    // Opened from the header menu, which has closed since: go back to the menu button.
    if (target && !target.getClientRects().length) target = target.closest("details")?.querySelector("summary");
    if (target) target.focus();
    modalOpener = null;
  }

  function openCoinModal(sym) {
    const c = state.coins.get(sym);
    if (!c) return;
    ensureModals();
    state.activeModalSym = sym;
    $("modalCoinTitle").textContent = c.name === c.sym ? c.name : `${c.name} (${c.sym})`;
    $("modalCoinBody").innerHTML = `
      <div class="qv-head">
        <span class="qv-price" id="md-price">${fmtPrice(c.price)}</span>
        <span id="md-chg">${chgPill(c)}</span>
        <span class="muted">#${c.rank}</span>
      </div>
      <div class="qv-actions" id="md-actions">${quickActions(sym)}</div>
      <div class="qv-hold">
        <label class="metric-label" for="md-hold">💼 How much ${esc(sym)} do you hold? <span class="muted">(saved only in this browser)</span></label>
        <div class="qv-hold-row">
          <input type="number" step="any" min="0" id="md-hold" class="bag-input" data-sym="${esc(sym)}" placeholder="0" value="${state.bag[sym] || ""}" />
          <span class="muted" id="md-holdval">${state.bag[sym] > 0 ? "= " + fmtPrice(state.bag[sym] * c.price) : ""}</span>
        </div>
        <label class="metric-label" for="md-cost">Average buy price in USD <span class="muted">(optional: shows your profit or loss)</span></label>
        <div class="qv-hold-row">
          <input type="number" step="any" min="0" id="md-cost" class="cost-input" data-sym="${esc(sym)}" placeholder="0" value="${state.cost[sym] || ""}" />
          <span class="${pnlClass(pnlOf(c))}" id="md-pnl">${pnlText(pnlOf(c))}</span>
        </div>
      </div>` + coinDetailHtml(sym, "md") + `
      <div class="qv-foot">
        ${c.hasPage ? `<a class="action-btn btn-accent" ${hrefAttr(coinUrl(sym))}>Full ${esc(sym)} page: chart &amp; history →</a>` : ""}
        <button type="button" class="action-btn" data-action="open-widget" data-sym="${esc(sym)}">🧩 Put ${esc(sym)} on your website</button>
      </div>`;
    updateCoinDetail(sym, "md");
    loadDepth(sym, "md");
    krakenAdd(sym);
    openModal("coinModal");
  }

  function quickActions(sym) {
    const fav = state.watchlist.has(sym), pin = state.pinnedSym === sym;
    return `<button type="button" class="action-btn${fav ? " btn-accent" : ""}" data-action="toggle-fav" data-sym="${esc(sym)}" aria-pressed="${fav}">${fav ? "★ In watchlist" : "☆ Add to watchlist"}</button>
        ${MODE === "home" ? `<button type="button" class="action-btn${pin ? " btn-accent" : ""}" data-action="toggle-pin" data-sym="${esc(sym)}" aria-pressed="${pin}">${pin ? "📌 Pinned to tab" : "📌 Show price in tab title"}</button>` : ""}`;
  }
  const refreshQuickActions = () => { if (state.activeModalSym && $("md-actions")) $("md-actions").innerHTML = quickActions(state.activeModalSym); };

  /* ------------------------------------------------------------------
   * Alerts, toasts, sound
   * ------------------------------------------------------------------ */
  function saveAlert(sym, inputId) {
    const val = parseFloat($(inputId).value);
    if (!(val > 0)) return showToast("Enter a target price above 0.");
    showToast(`🔔 Alert set: ${sym} at $${val}`);
    setAlert(sym, val);
  }
  // No price (or 0) clears the alert. Also used by assets/agent.js and assets/push.js (window.CPT).
  function setAlert(sym, usd) {
    if (usd > 0) state.alerts[sym] = usd; else delete state.alerts[sym];
    store.set("cpt_alerts", state.alerts);
    refreshAlertUi(sym);
  }
  function refreshAlertUi(sym) {
    ["md", "cp"].forEach(p => {
      const clear = $(`${p}-clear`);
      if (clear) clear.hidden = !state.alerts[sym];
      const input = $(`${p}-alert`);
      if (input && document.activeElement !== input) input.value = state.alerts[sym] || "";
    });
    if (MODE === "home") renderTable();
    pushAlerts(1);
  }

  // "Keep price alerts": a fired alert stays and re-arms once the price is 0.5% away from it.
  const alertPaused = new Set();
  function checkAlert(c, oldPrice, newPrice) {
    const target = state.alerts[c.sym];
    if (!target) return;
    if (alertPaused.has(c.sym)) { if (Math.abs(newPrice - target) / target >= 0.005) alertPaused.delete(c.sym); return; }
    if ((oldPrice < target && newPrice >= target) || (oldPrice > target && newPrice <= target)) {
      if (store.get("cpt_alert_repeat") === "1") alertPaused.add(c.sym);
      else { delete state.alerts[c.sym]; store.set("cpt_alerts", state.alerts); }
      beep();
      showToast(`🚨 ${c.sym} crossed $${target} (now ${fmtPrice(newPrice, "USD")})`);
      notify(`${c.sym} crossed $${target}`, `${c.name} is now ${fmtPrice(newPrice, "USD")}`, c.sym);
      bumpAppBadge();
      window.CPT?.logAlert?.(`${c.sym} crossed $${target}`, c.sym);
      refreshAlertUi(c.sym);
    }
  }

  // System notification for alerts (only if the visitor allowed it when saving an alert).
  // A tap opens the coin page's buyers/sellers box (sw.js notificationclick), or the home page.
  function notify(title, body, tag) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const sym = String(tag || "").replace(/^move-/, ""), url = REGISTRY.some(x => x.sym === sym) ? coinUrl(sym) + "#from-alert" : "/";
    const opts = { body, tag, icon: "/icon-192.png", badge: "/icon-192.png", data: { url } };
    const fallback = () => { try { new Notification(title, opts).onclick = () => { focus(); if (url !== "/" || location.pathname !== "/") location.href = url; }; } catch (_) {} };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then(reg => reg.showNotification(title, opts)).catch(fallback);
    } else fallback();
  }
  // Installed app: show how many alerts fired while the page was hidden on its icon (Badging API,
  // Chromium and Safari web apps); cleared as soon as the visitor comes back.
  let missedAlerts = 0;
  function bumpAppBadge() {
    if (!document.hidden || !navigator.setAppBadge) return;
    missedAlerts++;
    navigator.setAppBadge(missedAlerts).catch(() => {});
  }
  if (navigator.clearAppBadge) document.addEventListener("visibilitychange", () => {
    if (!document.hidden && missedAlerts) { missedAlerts = 0; navigator.clearAppBadge().catch(() => {}); }
  });
  function askNotifyPermission() {
    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});
  }

  let audioCtx = null;
  function beep() {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.12;
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.25);
    } catch (_) {}
  }

  function showToast(msg) {
    ensureModals();
    const div = document.createElement("div");
    div.className = "toast";
    div.textContent = msg;
    $("toastContainer").appendChild(div);
    setTimeout(() => div.remove(), 4500);
  }

  async function copyFrom(id, msg) {
    const el = $(id);
    try {
      await navigator.clipboard.writeText(el.value);
    } catch (_) {
      el.select();
      try { document.execCommand("copy"); } catch (__) { return showToast("Copy failed — select the text and copy it manually."); }
    }
    showToast(msg);
  }

  /* ------------------------------------------------------------------
   * Widget builder
   * ------------------------------------------------------------------ */
  function openWidgetModal(sym) {
    ensureModals();
    if (sym) { $("wgLayout").value = "single"; $("wgCoins").value = sym; }
    $("wgCurr").value = state.currency;
    $("wgTheme").value = state.theme;
    state.widgetModalOpen = true;
    state.activeModalSym = null;
    hideModals();
    updateWidgetBuilder();
    openModal("widgetModal");
  }

  function updateWidgetBuilder() {
    const layout = $("wgLayout").value;
    const theme = $("wgTheme").value;
    const curr = $("wgCurr").value;
    const anchor = $("wgAnchor").value;
    let coins = $("wgCoins").value.split(",").map(s => renamed(s.trim().toUpperCase())).filter(s => state.coins.get(s)?.hasPage);
    if (!coins.length) coins = ["BTC", "ETH", "SOL", "TAO"];

    const stage = $("wgPreviewStage");
    stage.setAttribute("data-theme", theme === "auto" ? (prefersLight() ? "light" : "kali") : theme);
    stage.innerHTML = buildWidgetMarkup({ layout, coins, curr });

    const height = { marquee: 54, grid: 225, single: 180 }[layout];
    const embedUrl = `${SITE}/embed/?layout=${layout}&coins=${encodeURIComponent(coins.join(","))}&theme=${theme}&curr=${curr}`;
    // Brand-only credit text: Google treats keyword-rich links inside distributed widgets as link spam.
    const href = layout === "single" ? SITE + coinUrl(coins[0]) : SITE + "/";
    const title = layout === "single" ? `Live ${coins[0]} price` : "Live crypto prices";
    $("wgEmbedCode").value = `<!-- CryptoPriceTicker.com live price widget -->
<div class="cpt-widget-embed" style="width:100%;max-width:100%;overflow:hidden;border-radius:8px;font-family:sans-serif;">
  <iframe src="${embedUrl}" width="100%" height="${height}" style="border:0;display:block;width:100%;height:${height}px;" loading="lazy" title="${title} — CryptoPriceTicker.com"></iframe>
  <div style="text-align:right;font-size:11px;padding:3px 4px;opacity:0.85;">
    <a ${hrefAttr(href)} target="_blank" rel="noopener" style="color:#7c3aed;text-decoration:none;font-weight:600;">${anchor}</a>
  </div>
</div>
<!-- End CryptoPriceTicker.com widget -->`;
    $("wgOpenStandalone").href = embedUrl;
    $("wgEmbedUrl").value = embedUrl;
  }

  /* ------------------------------------------------------------------
   * "Load more pairs": add liquid Binance USDT pairs outside the registry
   * ------------------------------------------------------------------ */
  async function expandPairs(btn) {
    btn.disabled = true;
    btn.textContent = "⏳ Fetching liquid Binance pairs…";
    try {
      const res = await fetch(`${BINANCE_REST}/ticker/24hr`);
      if (!res.ok) throw new Error(res.status);
      const now = Date.now();
      const pairs = (await res.json())
        .filter(t => t.symbol.endsWith("USDT") && now - t.closeTime < STALE_MS && +t.quoteVolume > 4e6)
        .map(t => ({ t, sym: t.symbol.slice(0, -4) }))
        .filter(({ sym }) => /^[A-Z0-9]{2,12}$/.test(sym) && !/(UP|DOWN|BEAR|BULL)$/.test(sym) && !exToSym.BN.has(sym) && !state.coins.has(sym))
        .sort((a, b) => b.t.quoteVolume - a.t.quoteVolume)
        .slice(0, 110);
      pairs.forEach(({ t, sym }) => {
        const price = +t.lastPrice;
        const vol = +t.quoteVolume;
        state.coins.set(sym, {
          sym, name: `${sym} (Binance pair)`, supply: (vol * 14.5) / price, price,
          change24h: +t.priceChangePercent, low24h: +t.lowPrice || price, high24h: +t.highPrice || price,
          mcap: vol * 14.5, vol24h: vol, exVol: { CB: 0, BN: vol, KR: 0 },
          sectors: [], feeds: ["BN"], tickers: {}, history: [price], rank: state.coins.size + 1,
          exPrices: { CB: null, BN: price, KR: null }, lastSource: "BN", live: true, hasPage: false, estimated: true
        });
        exToSym.BN.set(sym, sym);
        extraBinanceStreams.push(sym.toLowerCase() + "usdt@miniTicker");
      });
      if (binanceSocket && binanceSocket.readyState === 1 && pairs.length) {
        binanceSocket.send(JSON.stringify({ method: "SUBSCRIBE", params: pairs.map(p => p.sym.toLowerCase() + "usdt@miniTicker"), id: Date.now() }));
      }
      renderTable();
      btn.textContent = `✅ Tracking ${state.coins.size} assets`;
      showToast(`Added ${pairs.length} Binance pairs (market cap for these is a rough estimate).`);
    } catch (_) {
      btn.disabled = false;
      btn.textContent = "⚠️ Couldn't load pairs — retry";
    }
  }

  /* ------------------------------------------------------------------
   * Coin page (/coin/<sym>/)
   * ------------------------------------------------------------------ */
  function updateCoinPage() {
    const c = state.coins.get(state.coinPageSym);
    if (!c) return;
    const price = $("cpPrice");
    const pStr = fmtPrice(c.price);
    if (price.textContent !== pStr) rollTo(price, pStr, c.live ? c.lastDir : null);
    price.classList.toggle("is-stale", !c.live);
    $("cpChange").innerHTML = chgPill(c);
    $("cpSource").textContent = c.live ? `Last tick: ${{ CB: "Coinbase", BN: "Binance", KR: "Kraken" }[c.lastSource]} · ${new Date().toLocaleTimeString()}` : "Connecting to exchanges…";
    $("cpLow").textContent = fmtPrice(c.low24h);
    $("cpHigh").textContent = fmtPrice(c.high24h);
    $("cpMcap").textContent = fmtCompact(c.mcap);
    $("cpVol").textContent = fmtCompact(c.vol24h);
    $("cpRange").style.width = rangePct(c).toFixed(0) + "%";
    // No candles (yet): draw live ticks once there are enough.
    if (!coinChart.loaded && liveTicks(c).length) $("cpChart").innerHTML = buildSparkline(liveTicks(c), c.change24h >= 0, 600, 140, { fluid: true, label: `${c.name} live price ticks` });
    // Exchange boxes under the price: "—" until that exchange's first tick; unlisted ones keep the build's "Not listed".
    ["CB", "BN", "KR"].forEach(ex => {
      const el = $(`cpEx-${ex}`);
      if (el && c.feeds.includes(ex) && c.exPrices[ex]) el.textContent = fmtPrice(c.exPrices[ex]);
    });
    updateCoinDetail(c.sym, "cp");
  }

  const coinChart = { loaded: false }; // assets/chart.js sets it once exchange candles are drawn

  function initCoinPage() {
    const c = state.coins.get(state.coinPageSym);
    if (!c) return;
    $("coinDetail").innerHTML = coinDetailHtml(c.sym, "cp");
    syncFavButton();
    updateCoinPage();
    loadDepth(c.sym, "cp");
  }

  function syncFavButton() {
    const btn = $("cpFav");
    if (!btn) return;
    const fav = state.watchlist.has(state.coinPageSym);
    btn.setAttribute("aria-pressed", fav);
    btn.textContent = fav ? "♥ In watchlist" : "♡ Add to watchlist";
  }

  /* ------------------------------------------------------------------
   * Converter (coin pages and /convert/): any coin ⇄ any coin or fiat currency
   * ------------------------------------------------------------------ */
  const isCode = code => FIATS.includes(code) || state.coins.has(code);
  const pageCoin = PAGE === "coin" ? state.coinPageSym : null;
  const conv = {
    from: renamed((params.get("from") || "").toUpperCase()),
    to: renamed((params.get("to") || "").toUpperCase()),
    amount: parseFloat(params.get("amount")),
    edited: "A" // the side the visitor typed in; the other side follows the live price
  };
  if (!isCode(conv.from)) conv.from = pageCoin || "BTC";
  if (!isCode(conv.to) || conv.to === conv.from) conv.to = conv.from === "USD" ? "BTC" : "USD";
  if (!(conv.amount > 0)) conv.amount = 1;

  async function loadFx() {
    try {
      const cached = JSON.parse(sessionStorage.getItem("cpt_fx") || "null");
      if (cached && Date.now() - cached.t < 15 * 60e3) { Object.assign(fx, cached.rates); return; }
    } catch (_) {}
    try {
      const res = await fetch(FX_URL);
      if (!res.ok) throw new Error(res.status);
      const rates = (await res.json()).data.rates;
      const picked = {};
      FIATS.forEach(f => { if (+rates[f] > 0) picked[f] = +rates[f]; });
      Object.assign(fx, picked);
      try { sessionStorage.setItem("cpt_fx", JSON.stringify({ t: Date.now(), rates: picked })); } catch (_) {}
    } catch (_) { /* fiat other than USD shows "—" until the rates load */ }
  }

  // Value of one unit in USD (null while unknown).
  function unitUsd(code) {
    if (FIATS.includes(code)) return fx[code] ? 1 / fx[code] : null;
    const c = state.coins.get(code);
    return c && c.price > 0 ? c.price : null;
  }
  function convert(amount, from, to) {
    const a = unitUsd(from), b = unitUsd(to);
    return a && b && isFinite(amount) ? (amount * a) / b : null;
  }
  function fmtAmount(v, code) {
    if (v === null || !isFinite(v)) return "—";
    if (FIATS.includes(code)) {
      const digits = v >= 1 || v === 0 ? 2 : Math.min(8, 2 - Math.floor(Math.log10(v)));
      return v.toLocaleString("en-US", { style: "currency", currency: code, minimumFractionDigits: Math.min(2, digits), maximumFractionDigits: digits });
    }
    // Six significant digits below 1,000 (339.098, not 339.097999), two decimals above, none from 100k.
    const digits = v >= 100000 ? 0 : v >= 1000 ? 2 : Math.min(10, 5 - Math.floor(Math.log10(v || 1)));
    return v.toLocaleString("en-US", { maximumFractionDigits: digits }) + " " + code;
  }
  // Plain number for an <input type="number"> (no grouping separators).
  const inputValue = v => (v === null || !isFinite(v) ? "" : String(+v.toPrecision(v >= 1 ? 12 : 8)));

  function updateConverter() {
    const box = $("converter");
    if (!box) return;
    const a = $("cvA"), b = $("cvB");
    if (conv.edited === "A") {
      const out = convert(conv.amount, conv.from, conv.to);
      if (document.activeElement !== b) b.value = inputValue(out);
    } else {
      const back = convert(parseFloat(b.value), conv.to, conv.from);
      if (back !== null) conv.amount = back;
      if (document.activeElement !== a) a.value = inputValue(back);
    }
    const rate = convert(1, conv.from, conv.to);
    $("cvRate").textContent = rate === null ? "Loading live rate…" : `1 ${conv.from} = ${fmtAmount(rate, conv.to)}`;
    $("cvInverse").textContent = rate ? `1 ${conv.to} = ${fmtAmount(1 / rate, conv.from)}` : "";
    const live = [conv.from, conv.to].every(code => FIATS.includes(code) || state.coins.get(code)?.live);
    box.classList.toggle("is-stale", !live);
    // Coin-page tables: fixed amounts of the page's coin ⇄ the other side of the converter.
    const other = pageCoin && (conv.from === pageCoin ? conv.to : conv.to === pageCoin ? conv.from : "USD");
    if (other) {
      document.querySelectorAll("[data-cv-other]").forEach(el => { el.textContent = other; });
      document.querySelectorAll("[data-cv-amt]").forEach(el => {
        const amt = +el.dataset.cvAmt;
        el.textContent = el.dataset.cvDir === "rev" ? fmtAmount(convert(amt, other, pageCoin), pageCoin) : fmtAmount(convert(amt, pageCoin, other), other);
      });
      document.querySelectorAll("[data-cv-label]").forEach(el => { el.textContent = `${(+el.dataset.cvLabel).toLocaleString("en-US")} ${other}`; });
    }
  }

  function syncConverterUrl() {
    if (MODE !== "convert") return;
    const q = new URLSearchParams({ from: conv.from.toLowerCase(), to: conv.to.toLowerCase() });
    if (conv.amount !== 1 && conv.edited === "A") q.set("amount", String(+conv.amount.toPrecision(10)));
    history.replaceState(null, "", `${location.pathname}?${q}`);
    document.title = `${conv.from} to ${conv.to} converter | CryptoPriceTicker`;
  }

  function setConverterPair(from, to) {
    if (!isCode(from) || !isCode(to)) return;
    if (from === to) to = from === "USD" ? "BTC" : "USD";
    conv.from = from;
    conv.to = to;
    conv.edited = "A";
    $("cvFrom").value = from;
    $("cvTo").value = to;
    $("cvA").value = inputValue(conv.amount);
    if (MODE === "convert") watchCoins([from, to]);
    syncConverterUrl();
    updateConverter();
  }

  function initConverter() {
    if (!$("converter")) return;
    const a = $("cvA"), b = $("cvB"), opts = $("cvOpts");
    if (opts) ["cvFrom", "cvTo"].forEach(id => $(id).replaceChildren(opts.content.cloneNode(true))); // coin pages ship one option each
    $("cvFrom").value = conv.from;
    $("cvTo").value = conv.to;
    a.value = inputValue(conv.amount);
    a.addEventListener("input", () => { conv.edited = "A"; conv.amount = parseFloat(a.value) || 0; updateConverter(); });
    b.addEventListener("input", () => { conv.edited = "B"; updateConverter(); });
    a.addEventListener("change", syncConverterUrl);
    $("cvFrom").addEventListener("change", e => setConverterPair(e.target.value, conv.to === e.target.value ? conv.from : conv.to));
    $("cvTo").addEventListener("change", e => setConverterPair(conv.from === e.target.value ? conv.to : conv.from, e.target.value));
    if (MODE === "convert" && params.has("from")) syncConverterUrl();
    updateConverter();
    loadFx().then(updateConverter);
  }

  /* ------------------------------------------------------------------
   * Heatmap (/heatmap/): squarified treemap, area = market cap, colour = 24h change
   * ------------------------------------------------------------------ */
  const SECTOR_LABELS = { L1: "Layer 1", L2: "Layer 2", DePIN: "DePIN", AI: "AI", DeFi: "DeFi", RWA: "Real-world assets", Privacy: "Privacy", Gaming: "Gaming", Meme: "Memecoins", Stable: "Stablecoins" };
  const hm = { group: params.get("group") === "sector", balanced: params.get("size") !== "cap", stables: false, tiles: new Map(), laidOut: 0 };
  // "Balanced" sizes boxes by √market cap: still ordered by size, but Bitcoin no longer hides small coins.
  const hmWeight = c => (hm.balanced ? Math.sqrt(c.mcap) : c.mcap);
  const HM_MIN_FLAT = 1400, HM_MIN_GROUP = 2200;
  function syncHeatmapUrl() {
    const q = new URLSearchParams();
    if (hm.group) q.set("group", "sector");
    if (!hm.balanced) q.set("size", "cap");
    history.replaceState(null, "", q.toString() ? `?${q}` : location.pathname);
  }

  // Bruls/Huizing/van Wijk squarify: values must already sum to w*h.
  function squarify(items, x, y, w, h) {
    const out = [];
    const worst = (row, side) => {
      const sum = row.reduce((t, r) => t + r.v, 0);
      const max = Math.max(...row.map(r => r.v)), min = Math.min(...row.map(r => r.v));
      return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
    };
    let rest = items.filter(r => r.v > 0);
    while (rest.length) {
      const side = Math.min(w, h);
      let row = [rest[0]], best = worst(row, side), i = 1;
      for (; i < rest.length; i++) {
        const next = worst(row.concat(rest[i]), side);
        if (next > best) break;
        row = row.concat(rest[i]);
        best = next;
      }
      rest = rest.slice(i);
      const sum = row.reduce((t, r) => t + r.v, 0);
      if (w >= h) {
        const rw = sum / h;
        let yy = y;
        row.forEach(r => { const rh = r.v / rw; out.push({ ...r, x, y: yy, w: rw, h: rh }); yy += rh; });
        x += rw; w -= rw;
      } else {
        const rh = sum / w;
        let xx = x;
        row.forEach(r => { const rw = r.v / rh; out.push({ ...r, x: xx, y, w: rw, h: rh }); xx += rw; });
        y += rh; h -= rh;
      }
    }
    return out;
  }
  const scaleTo = (items, area) => { const sum = items.reduce((t, r) => t + r.v, 0) || 1; return items.map(r => ({ ...r, v: (r.v / sum) * area })); };

  // Fixed dark palette (white text stays readable on every theme): red ← grey → green, saturating at ±8%.
  function heatColor(c) {
    if (!c.live) return "rgb(55,65,81)";
    const t = Math.max(-1, Math.min(1, c.change24h / 8));
    const from = [55, 65, 81], to = t >= 0 ? [4, 120, 87] : [185, 28, 28];
    const k = Math.sqrt(Math.abs(t));
    return `rgb(${from.map((f, i) => Math.round(f + (to[i] - f) * k)).join(",")})`;
  }

  function heatmapCoins() {
    const max = window.innerWidth < 640 ? 50 : 110;
    return recomputeRanks().filter(c => c.mcap > 0 && !c.estimated && (hm.stables || !c.sectors.includes("Stable"))).slice(0, max);
  }

  function renderHeatmap() {
    const box = $("heatmap");
    if (!box) return;
    const W = box.clientWidth, H = box.clientHeight;
    const coins = heatmapCoins();
    // Balanced sizing gives every tile at least HM_MIN_* px² so it stays a usable tap target (WCAG 2.5.8);
    // "true market cap" sizing stays literal.
    const wt = new Map(coins.map(c => [c, hmWeight(c)]));
    if (hm.balanced) for (let k = 0; k < 4; k++) {
      const floor = (hm.group ? HM_MIN_GROUP : HM_MIN_FLAT) * [...wt.values()].reduce((t, v) => t + v, 0) / (W * H);
      wt.forEach((v, c) => { if (v < floor) wt.set(c, floor); });
    }
    let rects = [];
    const groupsHtml = [];
    if (hm.group) {
      const groups = new Map();
      coins.forEach(c => { const k = c.sectors[0] || "Other"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); });
      const gItems = Array.from(groups, ([k, list]) => ({ k, list, v: list.reduce((t, c) => t + wt.get(c), 0) })).sort((a, b) => b.v - a.v);
      squarify(scaleTo(gItems, W * H), 0, 0, W, H).forEach(g => {
        const head = g.h > 44 && g.w > 48 ? 18 : 0;
        groupsHtml.push(`<div class="hm-group" style="left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px">${head ? `<span class="hm-group-label">${esc(SECTOR_LABELS[g.k] || g.k)}</span>` : ""}</div>`);
        const inner = g.list.map(c => ({ c, v: wt.get(c) }));
        rects = rects.concat(squarify(scaleTo(inner, (g.w - 2) * (g.h - head - 2)), g.x + 1, g.y + head + 1, g.w - 2, g.h - head - 2));
      });
    } else {
      rects = squarify(scaleTo(coins.map(c => ({ c, v: wt.get(c) })), W * H), 0, 0, W, H);
    }
    hm.tiles.clear();
    box.innerHTML = groupsHtml.join("") + rects.map(r => {
      const c = r.c, s = esc(c.sym);
      const side = Math.min(r.w, r.h);
      const fs = Math.max(8, Math.min(30, side / 3.6, (r.w - 4) / (c.sym.length * 0.72)));
      const show = r.w > 26 && r.h > 16;
      return `<a class="hm-tile" id="hm-${s}" ${hrefAttr(coinUrl(c.sym))} style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;font-size:${fs.toFixed(1)}px;background:${heatColor(c)}">` +
        (r.h > fs * 4.6 + 12 && r.w > 80 && HAS_LOGO.has(c.sym) ? logoImg(c.sym, Math.round(fs * 1.15), "hm-logo") : "") +
        (show ? `<span class="hm-sym">${s}</span>` : "") +
        (r.h > 38 && r.w > 46 ? `<span class="hm-chg">${fmtChange(c)}</span>` : "") +
        (r.h > 70 && r.w > 80 ? `<span class="hm-price">${fmtPrice(c.price, "USD")}</span>` : "") + `</a>`;
    }).join("");
    rects.forEach(r => { const el = $(`hm-${r.c.sym}`); if (el) { hm.tiles.set(r.c.sym, el); labelTile(el, r.c); } });
    hm.laidOut = Date.now();
    heatmapSummary(coins);
  }

  // The accessible name starts with the box's visible text (voice control users say what they see).
  function labelTile(el, c) {
    const visible = Array.from(el.children, x => x.textContent).join(" ");
    const label = `${visible || c.sym}: ${c.name}, ${fmtPrice(c.price, "USD")}, ${c.live ? fmtChange(c) + " in 24 hours" : "connecting"}, market cap ${fmtCompact(c.mcap, "USD")}`;
    el.setAttribute("aria-label", label);
    el.title = label;
  }

  function heatmapSummary(coins) {
    const live = coins.filter(c => c.live);
    if (!live.length) return;
    const up = live.filter(c => c.change24h >= 0).length;
    const cap = live.reduce((t, c) => t + c.mcap, 0);
    const weighted = live.reduce((t, c) => t + c.change24h * c.mcap, 0) / (cap || 1);
    const best = live.reduce((a, b) => (b.change24h > a.change24h ? b : a));
    const worst = live.reduce((a, b) => (b.change24h < a.change24h ? b : a));
    $("hmSummary").innerHTML = `<strong>${up} of ${live.length}</strong> coins are up over 24 hours · market-cap-weighted move <strong class="${weighted >= 0 ? "chg-up" : "chg-down"}">${weighted >= 0 ? "+" : ""}${weighted.toFixed(2)}%</strong> · best <a ${hrefAttr(coinUrl(best.sym))}>${esc(best.sym)} ${fmtChange(best)}</a> · worst <a ${hrefAttr(coinUrl(worst.sym))}>${esc(worst.sym)} ${fmtChange(worst)}</a>`;
  }

  function updateHeatmap(dirty) {
    // Areas drift slowly with price, so re-lay out at most every 20 s; recolour on every flush.
    if (Date.now() - hm.laidOut > 20000) return renderHeatmap();
    dirty.forEach(sym => {
      const el = hm.tiles.get(sym), c = state.coins.get(sym);
      if (!el || !c) return;
      el.style.background = heatColor(c);
      const chg = el.querySelector(".hm-chg"), price = el.querySelector(".hm-price");
      if (chg) chg.textContent = fmtChange(c);
      if (price) price.textContent = fmtPrice(c.price, "USD");
      labelTile(el, c);
    });
    if (dirty.length) heatmapSummary(heatmapCoins());
  }

  function initHeatmap() {
    document.querySelectorAll("[data-action=hm-group]").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.group === "sector") === hm.group)));
    document.querySelectorAll("[data-action=hm-size]").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.size === "balanced") === hm.balanced)));
    renderHeatmap();
    let t;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(renderHeatmap, 150); });
  }

  /* ------------------------------------------------------------------
   * Quick coin search in the header of every sub-page (combobox → coin page)
   * ------------------------------------------------------------------ */
  function searchCoins(q, limit = 8) {
    q = q.trim().toLowerCase();
    if (!q) return [];
    const score = c => {
      const sym = c.sym.toLowerCase(), name = c.name.toLowerCase(), old = (RENAMED_FROM[c.sym] || "").toLowerCase();
      if (sym === q || old === q) return 0;
      if (sym.startsWith(q)) return 1;
      if (name.startsWith(q)) return 2;
      if (name.includes(q)) return 3;
      return 9;
    };
    return Array.from(state.coins.values()).filter(c => c.hasPage)
      .map(c => ({ c, s: score(c) })).filter(x => x.s < 9)
      .sort((a, b) => a.s - b.s || a.c.rank - b.c.rank).slice(0, limit).map(x => x.c);
  }
  const RENAMED_FROM = {};
  REGISTRY.forEach(c => { if (c.formerly) RENAMED_FROM[c.sym] = c.formerly; });

  function initQuickSearch() {
    const input = $("quickSearch"), list = $("quickResults");
    if (!input || !list) return;
    let items = [], active = -1;
    const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
    const render = () => {
      if (!input.value.trim()) return close();
      list.innerHTML = items.length ? items.map((c, i) => `<li role="option" id="qs-${i}" aria-selected="${i === active}"><a ${hrefAttr(coinUrl(c.sym))} tabindex="-1">${avatar(c.sym, "sm")}<strong>${esc(c.sym)}</strong><span class="qs-name">${esc(c.name)}</span></a></li>`).join("")
        : `<li class="qs-empty" role="option" aria-disabled="true">No coin matches “${esc(input.value.trim())}”</li>`;
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      if (active >= 0) input.setAttribute("aria-activedescendant", `qs-${active}`); else input.removeAttribute("aria-activedescendant");
    };
    input.addEventListener("input", () => { items = searchCoins(input.value); active = items.length ? 0 : -1; render(); });
    input.addEventListener("keydown", e => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!items.length) return;
        e.preventDefault();
        active = (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        render();
      } else if (e.key === "Enter" && items[active]) {
        e.preventDefault();
        location.href = coinUrl(items[active].sym);
      } else if (e.key === "Escape") {
        input.value = "";
        close();
      }
    });
    input.addEventListener("focus", () => { if (items.length) render(); });
    input.addEventListener("blur", () => setTimeout(close, 150));
  }

  /* ------------------------------------------------------------------
   * Shared controls: theme, currency, events
   * ------------------------------------------------------------------ */
  function applyTheme(t, persist = true) {
    state.theme = t;
    document.documentElement.setAttribute("data-theme", t);
    if (persist) store.set("cpt_theme", t);
    document.querySelectorAll("[data-theme-val]").forEach(b => {
      const on = b.getAttribute("data-theme-val") === t;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on);
    });
  }

  function applyCurrency(curr) {
    state.currency = curr;
    if (!IS_EMBED) store.set("cpt_curr", curr);
    document.querySelectorAll("[data-curr]").forEach(b => {
      const on = b.getAttribute("data-curr") === curr;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on);
    });
    document.querySelectorAll(".fiat-select").forEach(sel => { sel.value = FIAT_SIGN[curr] ? curr : ""; sel.classList.toggle("active", Boolean(FIAT_SIGN[curr])); });
    // Fiat needs the exchange rates: prices show "—" until they arrive, then everything re-renders.
    if (FIAT_SIGN[curr] && !fx[curr]) loadFx().then(() => { if (state.currency === curr) deferRender(rerender); });
  }
  document.querySelectorAll(".fiat-select").forEach(sel => sel.addEventListener("change", () => {
    applyCurrency(sel.value || "USD"); deferRender(rerender);
  }));

  function rerender() {
    if (MODE === "home") renderTable();
    if (MODE === "coin") updateCoinPage();
    if (MODE === "embed") renderEmbed();
  }

  // Interaction responsiveness (INP): a click first paints its own feedback (pressed state, active
  // chip), then the heavy re-render runs in a later task. scheduler.yield() keeps the work at the
  // front of the queue where supported (Chromium, Firefox); Safari falls back to setTimeout.
  // Repeated clicks before the render runs collapse into one render.
  const yieldToMain = () => (globalThis.scheduler && typeof scheduler.yield === "function") ? scheduler.yield() : new Promise(r => setTimeout(r, 0));
  const pendingRenders = new Set();
  // Rows that glide (same-document view transition): rows carry a name only while the transition
  // runs (.vt-glide on <html>), so page-to-page transitions aren't slowed by named rows.
  const GLIDE = ROLL && typeof document.startViewTransition === "function";
  let gliding = false;
  function glide(fn) {
    const table = $("cryptoTable");
    if (!GLIDE || gliding || !table || document.hidden) return fn();
    gliding = true;
    // Only rows on screen get a name (before and after): off-screen rows needn't be captured.
    const mark = () => { const h = innerHeight; table.querySelectorAll("tr[data-sym]").forEach(r => { const b = r.getBoundingClientRect(); r.classList.toggle("vt-on", b.bottom > 0 && b.top < h); }); };
    const root = document.documentElement, done = () => { root.classList.remove("vt-glide"); table.querySelectorAll("tr.vt-on").forEach(r => r.classList.remove("vt-on")); gliding = false; };
    mark();
    root.classList.add("vt-glide");
    let t;
    try { t = document.startViewTransition(() => { fn(); mark(); }); } catch (_) { done(); return fn(); }
    t.finished.catch(() => {}).finally(done);
    t.ready.catch(() => {});
  }
  const glideTable = () => glide(renderTable);

  // 7-day movers: one Binance request (rolling 7-day window, up to 100 pairs each) for every coin with a
  // Binance market, cached for 10 minutes; c.open7 is the price 7 days ago, so the change stays live.
  let open7At = 0;
  function loadOpen7() {
    if (Date.now() - open7At < 10 * 60e3) return;
    open7At = Date.now();
    const pairs = Array.from(state.coins.values()).filter(c => c.feeds.includes("BN")).map(c => [tickerOf(c, "BN") + "USDT", c]);
    for (let i = 0; i < pairs.length; i += 100) {
      const chunk = pairs.slice(i, i + 100), bySym = new Map(chunk);
      fetch(`${BINANCE_REST}/ticker?windowSize=7d&type=MINI&symbols=${encodeURIComponent(JSON.stringify(chunk.map(p => p[0])))}`)
        .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
        .then(rows => { rows.forEach(r => { const c = bySym.get(r.symbol); if (c && +r.openPrice > 0) c.open7 = +r.openPrice; }); updateSummary(true); })
        .catch(() => { open7At = 0; });
    }
  }
  setInterval(() => { if (MODE === "home" && state.moverTf === "7d" && !document.hidden) loadOpen7(); }, 10.5 * 60e3);
  function syncMoversTf() {
    document.querySelectorAll("[data-action=movers-tf]").forEach(b => { const on = b.dataset.tf === state.moverTf; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on); });
    const lbl = $("moversTf");
    if (lbl) lbl.textContent = state.moverTf === "7d" ? "7 days" : "24h";
  }
  // Table columns the visitor hid (home menu); saved in this browser.
  function applyCols() {
    const t = $("cryptoTable");
    if (!t) return;
    ["c7", "spark", "mcap", "vol"].forEach(k => t.classList.toggle("no-" + k, state.hiddenCols.has(k)));
    document.querySelectorAll("[data-col]").forEach(cb => { cb.checked = !state.hiddenCols.has(cb.dataset.col); });
  }
  document.querySelectorAll("[data-col]").forEach(cb => cb.addEventListener("change", () => {
    if (cb.checked) state.hiddenCols.delete(cb.dataset.col); else state.hiddenCols.add(cb.dataset.col);
    store.set("cpt_cols", Array.from(state.hiddenCols));
    applyCols();
  }));

  function deferRender(fn) {
    if (pendingRenders.has(fn)) return;
    pendingRenders.add(fn);
    yieldToMain().then(() => { pendingRenders.delete(fn); fn(); });
  }

  // Pop-out ticker (Document Picture-in-Picture; Chrome/Edge desktop): an always-on-top window with
  // live prices that keeps updating while the visitor works in other apps. The button stays hidden
  // where the API doesn't exist, so other browsers never see a control that can't work.
  const PIP_OK = "documentPictureInPicture" in window && !IS_EMBED;
  function pipCoins(sym) {
    if (sym && state.coins.has(sym)) return [sym];
    const watch = Array.from(state.watchlist).filter(s => state.coins.has(s));
    const list = watch.length ? watch : Array.from(state.coins.values()).filter(c => !c.estimated).sort((a, b) => a.rank - b.rank).map(c => c.sym);
    return list.slice(0, 8);
  }
  function updatePip(syms) {
    syms.forEach(sym => {
      const row = pip.rows.get(sym), c = state.coins.get(sym);
      if (!row || !c) return;
      rollTo(row.price, fmtPrice(c.price), c.live ? c.lastDir : null);
      row.chg.className = `chg-pill ${chgClass(c)}`;
      row.chg.textContent = fmtChange(c);
      row.price.classList.toggle("is-stale", !c.live);
    });
  }
  async function openPip(sym) {
    if (pip.win) { pip.win.close(); }
    const syms = pipCoins(sym);
    const w = await documentPictureInPicture.requestWindow({ width: 300, height: Math.min(64 + syms.length * 46, 460) });
    const d = w.document;
    d.documentElement.setAttribute("data-theme", state.theme);
    d.title = "CryptoPriceTicker — live";
    const css = document.querySelector('link[rel="stylesheet"][href*="/assets/app."]');
    if (css) { const l = d.createElement("link"); l.rel = "stylesheet"; l.href = css.href; d.head.appendChild(l); }
    d.body.className = "pip-body";
    d.body.innerHTML = `<ul class="pip-list">${syms.map(s => {
      const c = state.coins.get(s);
      return `<li class="pip-row">${avatar(s, "sm")}<a class="pip-sym" ${hrefAttr(coinUrl(s))} target="_blank" rel="noopener">${esc(s)}</a>` +
        `<span class="pip-price" data-pip-price="${esc(s)}">${fmtPrice(c.price)}</span><span class="chg-pill ${chgClass(c)}" data-pip-chg="${esc(s)}">${fmtChange(c)}</span></li>`;
    }).join("")}</ul><p class="pip-foot"><img src="/brand/mark.svg" width="14" height="14" alt="" /> CryptoPriceTicker.com · live</p>`;
    // Images in the PiP document resolve against about:blank; point them at this site.
    d.querySelectorAll("img").forEach(img => { img.src = new URL(img.getAttribute("src"), location.href).href; img.loading = "eager"; });
    pip.rows.clear();
    syms.forEach(s => pip.rows.set(s, { price: d.querySelector(`[data-pip-price="${s}"]`), chg: d.querySelector(`[data-pip-chg="${s}"]`) }));
    pip.win = w;
    w.addEventListener("pagehide", () => { pip.win = null; pip.rows.clear(); });
    if (MODE === "coin" || MODE === "convert") watchCoins(syms);
    updatePip(syms);
    (window.dataLayer = window.dataLayer || []).push({ event: "cpt_pip_open", coins: syms.length });
  }

  const actions = {
    pip(el) { if (PIP_OK) openPip(el.dataset.sym).catch(() => showToast("The pop-out ticker couldn't open in this browser window.")); },
    "toggle-index"(el) {
      const open = $("coinIndex").classList.toggle("collapsed") === false;
      el.textContent = open ? "Show fewer" : `Show all ${state.coins.size} coin pages`;
      el.setAttribute("aria-expanded", String(open));
    },
    "show-all"() {
      state.showAll = true;
      deferRender(glideTable);
    },
    "hm-group"(el) {
      hm.group = el.dataset.group === "sector";
      document.querySelectorAll("[data-action=hm-group]").forEach(b => b.setAttribute("aria-pressed", String(b === el)));
      syncHeatmapUrl();
      deferRender(renderHeatmap);
    },
    "hm-size"(el) {
      hm.balanced = el.dataset.size === "balanced";
      document.querySelectorAll("[data-action=hm-size]").forEach(b => b.setAttribute("aria-pressed", String(b === el)));
      syncHeatmapUrl();
      deferRender(renderHeatmap);
    },
    "hm-stables"(el) {
      hm.stables = !hm.stables;
      el.setAttribute("aria-pressed", String(hm.stables));
      deferRender(renderHeatmap);
    },
    "cv-swap"() {
      const out = parseFloat($("cvB").value);
      if (out > 0) conv.amount = out;
      setConverterPair(conv.to, conv.from);
    },
    "cv-pair"(el) {
      conv.amount = parseFloat(el.dataset.amount) || 1;
      setConverterPair(el.dataset.from, el.dataset.to);
      $("cvA").focus();
    },
    "toggle-fav"(el) {
      const sym = el.dataset.sym;
      if (state.watchlist.has(sym)) state.watchlist.delete(sym); else state.watchlist.add(sym);
      store.set("cpt_watch", Array.from(state.watchlist));
      if (MODE === "home") deferRender(glideTable); else syncFavButton();
      refreshQuickActions();
    },
    "toggle-pin"(el) {
      state.pinnedSym = state.pinnedSym === el.dataset.sym ? "" : el.dataset.sym;
      store.set("cpt_pin", state.pinnedSym);
      deferRender(renderTable);
      refreshQuickActions();
      if (state.pinnedSym) showToast(`📌 ${state.pinnedSym} live price pinned to this tab's title.`);
    },
    "open-coin": el => openCoinModal(el.dataset.sym),
    "open-widget": el => openWidgetModal(el.dataset.sym),
    "save-alert": el => { saveAlert(el.dataset.sym, el.dataset.input); if (state.alerts[el.dataset.sym]) askNotifyPermission(); },
    "clear-alert": el => setAlert(el.dataset.sym),
    theme: el => applyTheme(el.getAttribute("data-theme-val")),
    curr(el) { applyCurrency(el.getAttribute("data-curr")); deferRender(rerender); },
    sector(el) {
      state.sector = el.dataset.sector;
      document.querySelectorAll("[data-action=sector]").forEach(p => {
        p.classList.toggle("active", p === el);
        p.setAttribute("aria-pressed", p === el);
      });
      deferRender(glideTable);
    },
    sort(el) {
      const col = el.closest("th").dataset.sort;
      if (state.sortBy === col) state.sortAsc = !state.sortAsc;
      else { state.sortBy = col; state.sortAsc = col === "rank" || col === "name"; }
      deferRender(glideTable);
    },
    "movers-tf"(el) {
      state.moverTf = el.dataset.tf;
      store.set("cpt_movers_tf", state.moverTf);
      syncMoversTf();
      if (state.moverTf === "7d") loadOpen7();
      updateSummary(true);
    },
    "move-fav"(el) {
      // Swap with the on-screen neighbour; save the whole watchlist's order (a search may hide some).
      const shown = filteredSorted().map(c => c.sym), i = shown.indexOf(el.dataset.sym), j = i + +el.dataset.dir;
      if (i < 0 || j < 0 || j >= shown.length) return;
      const all = Array.from(state.watchlist).sort((a, b) => { const p = s => { const k = state.order.indexOf(s); return k < 0 ? 1e6 + (state.coins.get(s)?.rank || 0) : k; }; return p(a) - p(b); });
      const a = all.indexOf(shown[i]), b = all.indexOf(shown[j]);
      [all[a], all[b]] = [all[b], all[a]];
      const syms = all;
      state.order = syms;
      store.set("cpt_order", syms);
      const sel = `[data-action="move-fav"][data-sym="${CSS.escape(el.dataset.sym)}"][data-dir="${el.dataset.dir}"]`;
      glide(() => { renderTable(); const again = document.querySelector(sel); if (again) again.focus(); });
    },
    movers(el) {
      state.moverMode = el.dataset.mode;
      document.querySelectorAll("[data-action=movers]").forEach(b => {
        b.classList.toggle("active", b === el);
        b.setAttribute("aria-pressed", b === el);
      });
      updateSummary();
    },
    "reset-bag"() {
      state.bag = {};
      state.cost = {};
      store.set("cpt_bag", {});
      store.set("cpt_cost", {});
      deferRender(renderTable);
      showToast("💼 Bag quantities cleared.");
    },
    density() {
      state.compact = !state.compact;
      store.set("cpt_compact", state.compact ? "1" : "0");
      $("cryptoTable").classList.toggle("compact-mode", state.compact);
      $("densityBtn").setAttribute("aria-pressed", state.compact);
    },
    csv() {
      const q = v => `"${String(v).replace(/"/g, '""')}"`;
      const rows = [["Rank", "Symbol", "Name", "Price_USD", "Change_24h_Pct", "Market_Cap_USD", "Volume_24h_USD", "Bag_Qty", "Avg_Buy_USD"]];
      filteredSorted().forEach(c => rows.push([c.rank, q(c.sym), q(c.name), c.price, c.live ? c.change24h.toFixed(2) : "", Math.round(c.mcap), Math.round(c.vol24h), state.bag[c.sym] || 0, state.cost[c.sym] || ""]));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([rows.map(r => r.join(",")).join("\n")], { type: "text/csv" }));
      a.download = `cryptopriceticker-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      showToast("📥 Exported the current table to CSV.");
    },
    sync() {
      ensureModals();
      const w = Array.from(state.watchlist).join(",");
      const b = Object.entries(state.bag).map(([k, v]) => `${k}:${v}${state.cost[k] ? ":" + state.cost[k] : ""}`).join(",");
      $("syncUrlInput").value = `${location.origin}/?w=${encodeURIComponent(w)}&b=${encodeURIComponent(b)}`;
      openModal("syncModal");
    },
    copy: el => copyFrom(el.dataset.target, el.dataset.msg),
    "wg-preset"(el) {
      const preset = el.dataset.preset;
      $("wgCoins").value = preset === "WATCHLIST" ? (state.watchlist.size ? Array.from(state.watchlist) : ["BTC", "ETH", "SOL"]).join(",") : preset;
      updateWidgetBuilder();
    },
    expand: expandPairs
  };

  // Header popovers (<details>): close when clicking outside or after choosing a menu item.
  document.addEventListener("click", e => {
    document.querySelectorAll("details.pop[open]").forEach(d => {
      if (!d.contains(e.target) || e.target.closest(".menu-item, .theme-btn")) d.removeAttribute("open");
    });
  });

  document.addEventListener("click", e => {
    const backdrop = e.target.classList?.contains("modal-backdrop");
    if (backdrop || e.target.closest("[data-close]")) return closeModals();
    const el = e.target.closest("[data-action]");
    if (el && actions[el.dataset.action]) actions[el.dataset.action](el);
  });

  document.addEventListener("change", e => {
    const costIn = e.target.closest(".cost-input[data-sym]");
    if (costIn) {
      const sym = costIn.dataset.sym, v = parseFloat(costIn.value);
      if (v > 0) state.cost[sym] = v; else delete state.cost[sym];
      store.set("cpt_cost", state.cost);
      if (MODE === "home") deferRender(renderTable);
      const c = state.coins.get(sym), pe = $("md-pnl");
      if (pe && state.activeModalSym === sym) { pe.textContent = pnlText(pnlOf(c)); pe.className = pnlClass(pnlOf(c)); }
      return;
    }
    const input = e.target.closest(".bag-input[data-sym]");
    if (!input) return;
    const sym = input.dataset.sym;
    const qty = parseFloat(input.value);
    if (qty > 0) state.bag[sym] = qty; else delete state.bag[sym];
    store.set("cpt_bag", state.bag);
    if (MODE === "home") renderTable();
    const c = state.coins.get(sym);
    if ($("md-holdval") && state.activeModalSym === sym) $("md-holdval").textContent = qty > 0 ? "= " + fmtPrice(qty * c.price) : "";
    if ($("md-pnl") && state.activeModalSym === sym) { $("md-pnl").textContent = pnlText(pnlOf(c)); $("md-pnl").className = pnlClass(pnlOf(c)); }
    if (qty > 0 && input.id === "md-hold") showToast(`💼 Saved: ${qty} ${sym}. See it under “My bag”.`);
  });

  document.addEventListener("keydown", e => {
    const search = $("searchInput") || $("quickSearch");
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if (e.key === "/" && search && !typing) {
      e.preventDefault();
      search.focus();
    } else if (e.key === "Escape" && document.querySelector(".modal-backdrop.open")) {
      closeModals();
    } else if (e.key === "Escape") {
      document.querySelectorAll("details.pop[open]").forEach(d => d.removeAttribute("open"));
    }
  });

  /* ------------------------------------------------------------------
   * Boot
   * ------------------------------------------------------------------ */
  applyTheme(state.theme, false);
  applyCurrency(state.currency);
  if ($("registryDate") && window.CPT_COINS_UPDATED) $("registryDate").textContent = "on " + window.CPT_COINS_UPDATED;

  if (MODE === "embed") {
    recomputeRanks();
    renderEmbed();
  } else if (MODE === "home") {
    let searchTimer;
    $("searchInput").addEventListener("input", e => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => { state.search = e.target.value; renderTable(); }, 120);
    });
    // Phones: the coin-page list starts collapsed (links stay for crawlers; no JS = open).
    if (window.matchMedia("(max-width: 640px)").matches && $("coinIndex")) {
      $("coinIndex").classList.add("collapsed");
      const t = $("coinIndexToggle");
      t.hidden = false;
      t.textContent = `Show all ${$("coinIndex").querySelectorAll("a").length} coin pages`;
      t.setAttribute("aria-expanded", "false");
      t.setAttribute("aria-controls", "coinIndex");
    }
    // Enter jumps straight to the best match's coin page.
    $("searchInput").addEventListener("keydown", e => {
      const hit = e.key === "Enter" && !window.CPT_SCREEN && (window.CPT_SCREEN_UI || !/[\s%$<>]/.test(e.target.value.trim())) && searchCoins(e.target.value, 1)[0];
      if (hit) location.href = coinUrl(hit.sym);
    });
    $("cryptoTable").classList.toggle("compact-mode", state.compact);
    $("densityBtn").setAttribute("aria-pressed", state.compact);
    applyCols();
    syncMoversTf();
    if (state.moverTf === "7d") loadOpen7();
    // Sector hub pages link here as /?sector=AI etc.
    const pre = params.get("sector");
    const chip = pre && document.querySelector(`[data-action=sector][data-sector="${CSS.escape(pre)}"]`);
    if (chip) actions.sector(chip); else renderTable();
  } else if (MODE === "coin") {
    recomputeRanks();
    initCoinPage();
    initConverter();
  } else if (MODE === "heatmap") {
    initHeatmap();
  } else if (MODE === "convert") {
    recomputeRanks();
    initConverter();
  } else {
    recomputeRanks(); // about / sector / widgets pages: header menu and widget builder only
  }

  if (MODE === "home" || MODE === "coin" || MODE === "embed" || MODE === "convert" || MODE === "heatmap" || MODE === "race") {
    // A page prerendered by the speculation rules connects once the visitor opens it.
    if (document.prerendering) document.addEventListener("prerenderingchange", startFeeds, { once: true });
    else startFeeds();
  }
  if (MODE !== "embed") initQuickSearch();

  /* ------------------------------------------------------------------
   * Installable app: service worker (offline fallback only — always network-first) + install prompt
   * ------------------------------------------------------------------ */
  // Read-only hooks for the modules loaded after this file (flash.js, race.js, chart.js, home-plus.js, timemachine.js).
  if (MODE === "home" || MODE === "coin" || MODE === "race") window.CPT = { state, MODE, fmtPrice, esc, coinUrl, hrefAttr, store, notify, showToast, beep, bumpAppBadge, avatar, buildSparkline, tickerOf, coinChart, getRate, currSymbol, change7d, loadOpen7, render: () => deferRender(glideTable), setAlert };
  // WebMCP agent tools: only browsers with document.modelContext fetch assets/agent.js (hashed URL in
  // <meta name="cpt-agent">). setWatch below and setAlert are its only write access.
  const meta = n => document.querySelector(`meta[name="cpt-${n}"]`)?.content;
  const addScript = src => document.head.appendChild(Object.assign(document.createElement("script"), { src }));
  const agentSrc = meta("agent");
  if ((MODE === "home" || MODE === "coin") && agentSrc && typeof document.modelContext?.registerTool === "function") {
    window.CPT.setWatch = (sym, on) => {
      if (on) state.watchlist.add(sym); else state.watchlist.delete(sym);
      store.set("cpt_watch", Array.from(state.watchlist));
      if (MODE === "home") deferRender(glideTable); else syncFavButton();
      refreshQuickActions();
    };
    addScript(agentSrc);
  }
  // Plain-words filter for the home table (assets/screener.js), fetched the first time the search box gets focus.
  const scrSrc = MODE === "home" && meta("screener");
  if (scrSrc) $("searchInput").addEventListener("focus", () => addScript(scrSrc), { once: true });
  // On-device AI (assets/ondevice.js): coin pages, in browsers with Chrome's built-in model or translator.
  const odSrc = MODE === "coin" && meta("ondevice");
  if (odSrc && ("LanguageModel" in self || "Translator" in self)) addScript(odSrc);

  // Phone alerts (assets/push.js), fetched once an alert exists; pushAsked keeps an early save.
  function pushAlerts(changed) {
    if (window.CPT?.pushUi) return window.CPT.pushUi(changed);
    if (changed && window.CPT) CPT.pushAsked = 1;
    const src = window.CPT && meta("push");
    if (src && !pushAlerts.s && Object.keys(state.alerts).length && "PushManager" in window) pushAlerts.s = addScript(src);
  }
  if (store.get("cpt_push") === "1") pushAlerts();

  if (MODE !== "embed" && "serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
  let installPrompt = null;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  function addInstallItem(label, onClick) {
    document.querySelectorAll(".menu-list").forEach(menu => {
      if (menu.querySelector(".install-item")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "menu-item install-item";
      btn.textContent = label;
      btn.addEventListener("click", onClick);
      menu.insertBefore(btn, menu.querySelector(".menu-item"));
    });
  }
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    installPrompt = e;
    addInstallItem("📲 Install as an app", async () => {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") document.querySelectorAll(".install-item").forEach(b => b.remove());
    });
  });
  if (isIOS && !standalone && MODE !== "embed") {
    addInstallItem("📲 Add to Home Screen", () => showToast("In Safari, tap the Share button, then “Add to Home Screen”."));
  }
})();
