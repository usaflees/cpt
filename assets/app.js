/* CryptoPriceTicker.com — live multi-exchange ticker.
 *
 * One script, three modes (chosen by <body data-page> and ?embed=1):
 *   home   index.html — full table, movers, portfolio, widget builder
 *   coin   /coin/<sym>/ — one coin: live hero, 24h chart, exchange spread, order-book depth
 *   embed  /embed/ (or legacy /?embed=1) — the iframe widget other sites embed
 *   convert /convert/ — converter between any tracked coin and 20 fiat currencies
 *   heatmap /heatmap/ — live treemap of every coin (drawn by assets/heatmap.js; this file feeds it prices)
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
    ok: true, // false while the browser refuses to store (full or blocked)
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (_) { store.ok = false; return fallback; }
    },
    json(key, fallback) {
      try { const v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch (_) { return fallback; }
    },
    set(key, value) {
      if (IS_EMBED) return true;
      try { localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value)); store.ok = true; } catch (_) { store.ok = false; }
      return store.ok;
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
  const LOGO_SPRITE = "/coin-icons/sprite.svg?v=0ccc1c05c1";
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
      (logo ? logoImg(sym, 20, "", true) : esc(sym[0])) + `</span>`;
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
    hiddenCols: new Set(store.json("cpt_cols", [])),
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

  const allCoins = () => Array.from(state.coins.values());

  // What the visitor saved, by storage key: [name in state, how it is read]. Every open tab shares it, so an edit starts
  // from what is stored now: an older tab used to write its whole copy over what a newer one had just saved.
  const SAVED = {
    cpt_watch: ["watchlist", () => new Set(store.json("cpt_watch", []).map(renamed))],
    cpt_bag: ["bag", () => migrateKeys(store.json("cpt_bag", {}))],
    cpt_cost: ["cost", () => migrateKeys(store.json("cpt_cost", {}))], // average buy price in USD per coin (optional)
    cpt_alerts: ["alerts", () => migrateKeys(store.json("cpt_alerts", {}))],
    cpt_order: ["order", () => store.json("cpt_order", [])], // the visitor's own watchlist order (symbols)
    cpt_pin: ["pinnedSym", () => renamed(store.get("cpt_pin", ""))]
  };
  const loadSaved = () => Object.values(SAVED).forEach(([name, read]) => { state[name] = read(); });
  loadSaved();
  function saveEdit(edit, ...keys) {
    if (store.ok) loadSaved(); // while nothing can be stored, this page's own copy is the newest
    edit();
    const ok = keys.map(k => { const v = state[SAVED[k][0]]; return store.set(k, v instanceof Set ? Array.from(v) : v); }).every(Boolean);
    if (!ok) showToast("⚠️ Not saved: this browser's storage is full or blocked. The change is gone once you close this tab.");
    return ok;
  }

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
   * URL parameters: legacy widget links, embed config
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
    // visitor's own watchlist. Old sync links carry both w= and b=; assets/home-plus.js reads those.
    const deep = renamed((params.get("coin") || (!params.has("b") ? params.get("w") || "" : "")).toUpperCase());
    if (deep && !deep.includes(",") && state.coins.has(deep)) {
      location.replace(coinUrl(deep));
      return;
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

  // "+1.23%", "−1.23%" with a real minus sign, and "0.00%" without a sign (pctText in scripts/lib/format.mjs).
  const pct = v => { const n = Math.abs(v).toFixed(2); return (+n ? (v > 0 ? "+" : "−") : "") + n + "%"; };
  const fmtChange = c => (c.live ? pct(c.change24h) : "—");
  const byDir = (v, up, down, none = "") => (Math.abs(v) < .005 ? none : v > 0 ? up : down);
  const chgClass = c => (c.live ? byDir(c.change24h, "chg-up", "chg-down") : "");
  const chgPill = (c, style = "") => `<span class="chg-pill ${chgClass(c)}"${style ? ` style="${style}"` : ""}>${fmtChange(c)}</span>`;
  const lohi = (c, curr) => (c.live && c.low24h ? `${fmtPrice(c.low24h, curr)} – ${fmtPrice(c.high24h, curr)}` : "—");
  const rangePct = c => Math.max(2, Math.min(98, ((c.price - c.low24h) / ((c.high24h - c.low24h) || 1)) * 100));

  // Tick charts need enough ticks to show a shape (a 2-point line looks like a trend).
  const liveTicks = c => (c.history.length >= 5 ? c.history : []);

  function buildSparkline(history, isUp, w = 88, h = 24, opts = {}) {
    if (!history || history.length < 2) {
      return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="var(--border)" stroke-dasharray="3 3"/></svg>`;
    }
    let min = Math.min(...history);
    const max = Math.max(...history);
    // 7-day lines fill their height only from a 2% range up, so a stablecoin looks flat next to Bitcoin.
    const span = opts.flat ? Math.max(max - min, max * .02) : max - min || 1;
    min -= (span - max + min) / 2;
    const pts = history.map((v, i) => {
      const x = ((i / (history.length - 1)) * w).toFixed(1);
      const y = (h - 3 - ((v - min) / span) * (h - 6)).toFixed(1);
      return `${x},${y}`;
    }).join(" ");
    const stroke = isUp ? "var(--up)" : "var(--down)";
    const size = opts.fluid ? `preserveAspectRatio="none"` : `width="${w}" height="${h}"`;
    return `<svg ${size} viewBox="0 0 ${w} ${h}" ${opts.label ? `role="img" aria-label="${esc(opts.label)}"` : `aria-hidden="true"`}><polyline fill="none" stroke="${stroke}" stroke-width="${opts.fluid ? 1.5 : 1.75}" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/></svg>`;
  }

  // Widgets: the last 7 days, coloured by their own change, or a neutral placeholder for a coin without Binance candles.
  const spark7wg = (c, w, h) => (c.spark7 ? `<small class="muted">7d</small> ${buildSparkline(c.spark7.concat(c.price), (change7d(c) || 0) >= 0, w, h, { flat: true })}` : buildSparkline([], true, w, h));

  /* ------------------------------------------------------------------
   * Embed widget markup (used by /embed/ and the live preview)
   * ------------------------------------------------------------------ */
  function buildWidgetMarkup(cfg) {
    const picked = cfg.coins.map(s => state.coins.get(s)).filter(Boolean);
    if (!picked.length) picked.push(state.coins.get("BTC"));
    const curr = cfg.curr || state.currency;
    const link = c => (c.hasPage ? SITE + coinUrl(c.sym) : SITE + "/");
    // Until a coin's first live tick its price is the last build's: shown muted, and the label says so (see patchWidget).
    const stale = c => (c.live ? "" : " is-stale");
    const status = text => `<span class="embed-live"><span class="pulse-dot" aria-hidden="true"></span><span data-wg-live="${text}">${picked.some(c => c.live) ? text : "Connecting to exchanges…"}</span></span>`;

    if (cfg.layout === "marquee") {
      const items = picked.map(c => `<a ${hrefAttr(link(c))} target="_blank" rel="noopener nofollow" class="tape-item">
          ${HAS_LOGO.has(c.sym) ? logoImg(c.sym, 14, "tape-logo") : ""}<span class="tape-sym">${esc(c.sym)}</span>
          <span class="tape-price${stale(c)}" data-wg-price="${esc(c.sym)}">${fmtPrice(c.price, curr)}</span>
          <span data-wg-chg="${esc(c.sym)}">${chgPill(c, "padding:1px 5px;font-size:12px")}</span>
        </a>`).join("");
      return `<div class="embed-marquee-bar">
          <div class="ticker-tape-wrap" style="border:none;flex:1;background:transparent">
            <div class="ticker-tape" style="animation-duration:28s">${items}<span aria-hidden="true" style="display:contents">${items.replace(/<a /g, "<a tabindex=\"-1\" ")}</span></div>
          </div>
          <a ${hrefAttr(SITE + "/")} target="_blank" rel="noopener nofollow" class="embed-brand-dock"><img src="/brand/mark.svg" width="14" height="14" alt="" style="border-radius:3px" />CryptoPriceTicker.com</a>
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
                  <span class="${stale(c)}" style="font-family:var(--font-mono);font-size:18px;font-weight:800" data-wg-price="${esc(c.sym)}">${fmtPrice(c.price, curr)}</span>
                  <span data-wg-chg="${esc(c.sym)}">${chgPill(c)}</span>
                </div>
              </div>
            </div>
            <div data-wg-spark="${esc(c.sym)}">${spark7wg(c, 120, 34)}</div>
          </div>
          <div class="bento-metrics embed-metrics">
            <div class="metric-box"><div class="metric-label">Market Cap</div><div class="metric-val" style="font-size:12px" data-wg-cap="${esc(c.sym)}">${fmtCompact(c.mcap, curr)}</div></div>
            <div class="metric-box"><div class="metric-label">24h Volume</div><div class="metric-val" style="font-size:12px" data-wg-vol="${esc(c.sym)}">${fmtCompact(c.vol24h, curr)}</div></div>
            <div class="metric-box"><div class="metric-label">24h low – high</div><div style="font-size:12px" data-wg-lohi="${esc(c.sym)}">${lohi(c, curr)}</div><div class="range-track" style="margin-top:3px"><div class="range-fill" data-wg-range="${esc(c.sym)}" style="width:${rangePct(c).toFixed(0)}%"></div></div></div>
          </div>
          <div class="embed-footer-bar" style="border-radius:4px">
            ${status("Live exchange feed")}
            <a ${hrefAttr(link(c))} target="_blank" rel="noopener nofollow" class="embed-credit"><img src="/brand/mark.svg" width="14" height="14" alt="" />CryptoPriceTicker.com ↗</a>
          </div>
        </div>`;
    }

    const cards = picked.slice(0, 8).map(c => `<a ${hrefAttr(link(c))} target="_blank" rel="noopener nofollow" class="embed-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong style="font-family:var(--font-mono);font-size:12.5px;display:inline-flex;align-items:center;gap:6px">${HAS_LOGO.has(c.sym) ? logoImg(c.sym, 14, "tape-logo") : ""}${esc(c.sym)}</strong>
            <span data-wg-chg="${esc(c.sym)}">${chgPill(c, "font-size:12px;padding:1px 5px")}</span>
          </div>
          <div class="${stale(c)}" style="font-family:var(--font-mono);font-size:14px;font-weight:800" data-wg-price="${esc(c.sym)}">${fmtPrice(c.price, curr)}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:2px">
            <span style="font-size:12px;color:var(--text-muted);white-space:nowrap">MCap <span data-wg-cap="${esc(c.sym)}">${fmtCompact(c.mcap, curr)}</span></span>
            <span data-wg-spark="${esc(c.sym)}" style="white-space:nowrap">${spark7wg(c, 36, 18)}</span>
          </div>
        </a>`).join("");
    return `<div style="border:1px solid var(--border);border-radius:8px;overflow:hidden;background:var(--bg-primary)">
        <div class="embed-grid-wrap">${cards}</div>
        <div class="embed-footer-bar">
          ${status("Live multi-exchange prices")}
          <a ${hrefAttr(SITE + "/")} target="_blank" rel="noopener nofollow" class="embed-credit"><img src="/brand/mark.svg" width="14" height="14" alt="" />CryptoPriceTicker.com ↗</a>
        </div>
      </div>`;
  }

  // The scrolling bar has no chart; the single card shows one coin and the grid up to eight.
  const loadWidgetSparks = (layout, coins) => coins.slice(0, { marquee: 0, single: 1 }[layout] ?? 8).forEach(s => queueSpark(s));
  function renderEmbed() {
    const root = $("embedWidgetRoot");
    if (root) root.innerHTML = buildWidgetMarkup({ layout: state.embed.layout, coins: state.embed.coins, curr: state.currency });
    loadWidgetSparks(state.embed.layout, state.embed.coins);
  }

  // Patch live values inside a rendered widget (embed page and builder preview).
  function patchWidget(scope, sym, curr) {
    const c = state.coins.get(sym);
    const each = (name, fn) => scope.querySelectorAll(`[data-wg-${name}="${sym}"]`).forEach(fn);
    each("cap", el => { el.textContent = fmtCompact(c.mcap, curr); });
    each("vol", el => { el.textContent = fmtCompact(c.vol24h, curr); });
    each("lohi", el => { el.textContent = lohi(c, curr); });
    each("range", el => { el.style.width = rangePct(c).toFixed(0) + "%"; });
    each("price", el => {
      el.classList.toggle("is-stale", !c.live);
      if (c.live) scope.querySelectorAll("[data-wg-live]").forEach(e => { e.textContent = e.dataset.wgLive; });
      el.textContent = fmtPrice(c.price, curr);
      flash(el, c.lastDir);
    });
    each("chg", el => { el.innerHTML = chgPill(c, el.firstElementChild?.getAttribute("style") || ""); });
    each("spark", el => {
      const svg = el.querySelector("svg"), at = c.spark7 && Math.floor(Date.now() / 1e4); // a 7-day line barely moves: every 10 s
      if (el._at === at) return;
      el._at = at;
      el.innerHTML = spark7wg(c, +svg.getAttribute("width"), +svg.getAttribute("height"));
    });
  }

  /* ------------------------------------------------------------------
   * Home: ranking, filtering, table
   * ------------------------------------------------------------------ */
  const SECTOR_KEYS = ["L1", "L2", "DePIN", "AI", "DeFi", "Privacy", "Gaming", "Meme", "Stable"];
  const inSector = (c, sector) => c.sectors.includes(sector) || (sector === "DeFi" && c.sectors.includes("RWA"));

  function recomputeRanks() {
    const all = allCoins().sort((a, b) => b.mcap - a.mcap);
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
    // Coins without a market cap come last in both directions.
    const noCap = c => /^(rank|mcap)$/.test(sortBy) && !c.mcap;
    list.sort((a, b) => noCap(a) - noCap(b) || (sortBy === "name" ? a.name.localeCompare(b.name) : key(a) - key(b)) * dir);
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
          <td class="col-center col-rank">${c.mcap ? c.rank : "—"}</td>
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
  const pnlText = p => (p && getRate() ? `${byDir(p.usd, "+", "−")}${fmtPrice(Math.abs(p.usd))} (${byDir(p.pct, "+", "−")}${Math.abs(p.pct).toFixed(1)}%)` : "");
  const pnlClass = p => (p ? (p.usd >= 0 ? "bag-pnl txt-up" : "bag-pnl txt-down") : "bag-pnl");

  /* 7-day trend: 4-hour Binance candles, fetched lazily (4 at a time) for rows that scroll into view.
   * Coins without a Binance market fall back to the live ticks collected since the page opened. */
  // Binance's rolling 7-day open (loadOpen7) once loaded, so the column matches 7-day movers; else the first 4-hour candle.
  const change7d = c => (c.open7 > 0 ? ((c.price - c.open7) / c.open7) * 100 : c.spark7 && c.spark7[0] > 0 ? ((c.price - c.spark7[0]) / c.spark7[0]) * 100 : null);
  const pct7 = c => {
    const v = change7d(c);
    return v === null ? `<span class="muted">—</span>` : `<span class="${byDir(v, "txt-up", "txt-down")}">${pct(v)}</span>`;
  };
  const spark7 = c => (c.spark7
    ? buildSparkline(c.spark7.concat(c.price), (change7d(c) || 0) >= 0, 110, 32, { flat: true, label: `${c.sym} last 7 days` })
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
  // A page left open (a stream overlay, a status screen) asks again every 4 hours, so 7 days stay 7 days.
  setInterval(() => allCoins().forEach(c => { if (c.spark7) queueSpark(c.sym, true); }), 4 * 3600e3);
  function queueSpark(sym, again) {
    const c = state.coins.get(sym);
    if (!c || (c.spark7 && again !== true) || c.sparkLoading || !c.feeds.includes("BN")) return;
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
        .then(k => { c.spark7 = k.slice(0, -1).map(x => +x[4]); c.sparkDrawn = undefined; state.dirty.add(c.sym); const el = $(`spark-${c.sym}`); if (el) el.innerHTML = spark7(c); })
        .catch(() => {})
        .finally(() => { c.sparkLoading = false; sparkActive--; pumpSparks(); });
    }
  }

  // The default view lists the top 25 so the page stays short; filters, search and "Show all" list
  // everything. Starred coins outside the top 25 still show (after it, in the same order), so the
  // shorter list never hides what this visitor follows.
  const DEFAULT_ROWS = 25;
  function renderTable() {
    if (isStill()) { heldAt = Date.now(); showStill(); } // a sort or a filter draws the newest prices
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
      `<tr><td colspan="11" class="col-center empty-row">${state.sector === "WATCH" ? "Your watchlist is empty. Tap All, then ☆ next to a coin." : state.sector === "BAG" ? "No holdings yet. Tap All, then ⋯ next to a coin, and type how much you hold." : "No coins match your search."}</td></tr>`;
    document.querySelectorAll("th[data-sort]").forEach(th => {
      const col = th.getAttribute("data-sort");
      th.setAttribute("aria-sort", col === state.sortBy ? (state.sortAsc ? "ascending" : "descending") : "none");
    });
    if ($("phoneSort")) $("phoneSort").value = state.sortBy + (state.sortAsc ? "+" : "-");
    observeSparks();
    updateSummary(true);
    renderTape();
  }

  let lastMovers = 0;
  function updateSummary(force) {
    let mcap = 0, vol = 0, bagTotal = 0, bagPnl = 0, costPnl = 0, invested = 0;
    state.coins.forEach(c => {
      if (!c.hasPage) return; // the totals cover the coins tracked here, not the pairs added with "expand"
      mcap += c.mcap || 0;
      vol += c.vol24h || 0;
    });
    state.coins.forEach(c => {
      const qty = state.bag[c.sym] || 0;
      if (qty > 0) {
        bagTotal += qty * c.price;
        bagPnl += qty * c.price * (1 - 1 / (1 + Math.max(-99.99, c.change24h) / 100)); // against yesterday's value, not today's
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
    const pnlEl = $("bagPnlVal");
    pnlEl.textContent = `${byDir(bagPnl, "+", "−")}${fmtPrice(Math.abs(bagPnl))} (${pct(bagTotal > bagPnl ? (bagPnl / (bagTotal - bagPnl)) * 100 : 0)})`;
    pnlEl.style.color = byDir(bagPnl, "var(--up)", "var(--down)");
    const costEl = $("bagCostPnlVal");
    if (costEl) {
      costEl.textContent = invested > 0 ? pnlText({ usd: costPnl, pct: (costPnl / invested) * 100 }) : "—";
      costEl.className = invested > 0 ? (costPnl >= 0 ? "txt-up" : "txt-down") : "";
    }
    $("watchlistCountVal").textContent = `${state.watchlist.size} / ${Object.keys(state.alerts).length}`;

    // Movers cards re-render at most every 3s so they don't jump around under the cursor.
    if (!force && Date.now() - lastMovers < 3000) return;
    lastMovers = Date.now();
    const wk = state.moverTf === "7d";
    const mv = c => (wk ? (c.open7 > 0 ? (c.price / c.open7 - 1) * 100 : null) : c.change24h);
    const movers = allCoins()
      .filter(c => c.live && c.hasPage && !c.sectors.includes("Stable") && mv(c) !== null)
      .sort((a, b) => (state.moverMode === "gainers" ? mv(b) - mv(a) : mv(a) - mv(b)))
      .slice(0, 6);
    const pill7 = c => { const v = mv(c); return `<span class="chg-pill ${byDir(v, "chg-up", "chg-down")}">${pct(v)}</span>`; };
    const pill = m => (wk ? pill7(m) : chgPill(m)), box = $("moversList"), cards = Array.from(box.querySelectorAll("a"));
    // Same coins, or a finger, mouse or focus on the list: only the numbers change, so no card moves away under it.
    if (cards.length && ((!force && box.matches(":hover, :focus-within")) || cards.map(a => a.dataset.sym).join() === movers.map(m => m.sym).join())) {
      return cards.forEach(a => { const m = state.coins.get(a.dataset.sym); a.querySelector(".mc-price").textContent = fmtPrice(m.price); a.lastElementChild.outerHTML = pill(m); });
    }
    box.innerHTML = movers.length ? movers.map(m => `<a class="mover-card" data-sym="${esc(m.sym)}" ${hrefAttr(coinUrl(m.sym))}>
          <span class="mc-head">${avatar(m.sym, "sm")}<span><strong>${esc(m.sym)}</strong><span class="mc-name">${esc(m.name)}</span></span></span>
          <span class="mc-price">${fmtPrice(m.price)}</span>
          ${pill(m)}
        </a>`).join("") : Array.from({ length: 6 }, () => `<div class="mover-card skeleton" aria-hidden="true"></div>`).join("");
  }

  // The tape repeats the top coins twice for a seamless loop; it is decorative (the table has the same
  // data), so it is hidden from screen readers and its links are skipped by Tab.
  function renderTape() {
    const top = allCoins().filter(c => c.hasPage).sort((a, b) => a.rank - b.rank).slice(0, 16);
    const html = top.map(c => `<a class="tape-item" ${hrefAttr(coinUrl(c.sym))} tabindex="-1">
          ${HAS_LOGO.has(c.sym) ? logoImg(c.sym, 14, "tape-logo") : ""}<span class="tape-sym">${esc(c.sym)}</span>
          <span data-tape="${esc(c.sym)}">${tapeText(c)}</span>
        </a>`).join("");
    $("tickerTape").innerHTML = `${html}<span class="tape-again">${html}</span>`;
    tapeEls.clear();
    document.querySelectorAll("[data-tape]").forEach(el => tapeEls.set(el.dataset.tape, (tapeEls.get(el.dataset.tape) || []).concat(el)));
  }
  const tapeEls = new Map();
  const tapeText = c => `<span class="tape-price">${fmtPrice(c.price)}</span> <span class="${byDir(c.change24h, "txt-up", "txt-down")}">${c.live ? byDir(c.change24h, "▲ ", "▼ ") + Math.abs(c.change24h).toFixed(2) + "%" : ""}</span>`;

  /* ------------------------------------------------------------------
   * Live updates
   * ------------------------------------------------------------------ */
  // One exchange leads each coin: the busiest one sending a 24 h change. Another takes over when it has been quiet for
  // LEAD_QUIET_MS or when a busier one starts sending. The change and range, the flashes and the price alerts follow
  // it. Each exchange measures its 24 h from its own open, so taking every tick's figure made the change jump between
  // them. The price shown is still the latest trade on any exchange, and the range stretches to hold it.
  const LEAD_QUIET_MS = 120e3;
  // An exchange that quotes a very small price with one or two digits moves in steps of several percent: a difference
  // from another exchange is then rounding, not a gap. Read by the coin page, assets/home-plus.js and assets/agent.js.
  const rounded = (c, ex) => c.exPrices[ex] < 1e-4 && !(c.digits?.[ex] > 2);
  let firstDraw = 0;
  function applyTick(sym, price, source, o = {}) {
    const c = state.coins.get(sym);
    if (!c || !(price > 0)) return;
    const prev = c.price, wasLive = c.live, now = Date.now();
    (c.exAt || (c.exAt = {}))[source] = now; // read by assets/agent.js to skip stale quotes
    const heard = c.heard || (c.heard = {}); // when each exchange last sent a 24 h change
    const quiet = ex => !(now - heard[ex] < LEAD_QUIET_MS);
    if (o.quoteVol > 0) {
      // Volume = sum of the tracked exchanges' USD/USDT markets (Coinbase + Binance + Kraken).
      c.exVol[source] = o.quoteVol;
      c.vol24h = c.exVol.CB + c.exVol.BN + c.exVol.KR;
    }
    if (isFinite(o.change24h)) {
      const back = quiet(source);
      heard[source] = now;
      // The old lead's last price stays the reference for alerts, so a move made while it was quiet still counts.
      if (quiet(c.lead)) c.lead = Object.keys(heard).reduce((a, ex) => (!quiet(ex) && c.exVol[ex] > c.exVol[a] ? ex : a), source);
      // Compared only when an exchange appears or comes back, so two of a similar size don't take turns. Its own earlier
      // price becomes the reference: the gap between two exchanges isn't a move.
      else if (back && c.exVol[source] > c.exVol[c.lead]) { c.lead = source; c.leadPrice = c.exPrices[source] || undefined; }
    }
    // A backup price without a 24 h change can't lead, but it stands in while the lead is quiet.
    const leads = source === c.lead || quiet(c.lead);
    c.price = price;
    c.lastSource = source;
    c.evAt = o.at; // exchange's time (alert receipts)
    // When this price was set: a backup poll that finds the price it already had says nothing new.
    if (!o.poll || price !== c.exPrices[source]) (c.pxAt || (c.pxAt = {}))[source] = o.at || now;
    // How many digits this exchange has shown (see rounded).
    if (price < 1e-4) (c.digits || (c.digits = {}))[source] = Math.max(c.digits[source] || 0, price.toExponential().replace(/e.*|\D/g, "").length);
    c.exPrices[source] = price;
    c.mcap = price * c.supply;
    c.live = true;
    const ref = c.leadPrice; // the leading exchange's previous price
    if (leads) {
      c.leadPrice = price;
      if (isFinite(o.change24h)) c.change24h = o.change24h;
      if (o.high24h > 0) c.high24h = o.high24h;
      if (o.low24h > 0) c.low24h = o.low24h;
    }
    c.high24h = Math.max(c.high24h, price);
    c.low24h = Math.min(c.low24h, price);
    if (prev !== price || !wasLive) {
      // Flash only when the leading exchange moved and the number on screen moved the same way. The first live
      // price replaces the build-time snapshot: not a move, so nothing flashes.
      c.lastDir = wasLive && leads && (price - ref) * (price - prev) > 0 ? (price > prev ? "up" : "down") : null;
      c.history.push(price);
      if (c.history.length > 40) c.history.shift();
      state.tickCount++;
      state.dirty.add(sym);
      if (!wasLive && !firstDraw) firstDraw = setTimeout(() => { firstDraw = 0; flush(); }, 150); // a coin's first price shows at once
    }
    if (leads && ref && MODE !== "embed") checkAlert(c, ref, price);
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

  // Skip DOM writes that would not change anything (most ticks only move the price).
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  const setHtml = (el, v) => { if (el && el._html !== v) { el.innerHTML = v; el._html = v; } };

  // "Pause live prices" (Live panel, menu, Coin Race): numbers and the strip stand still until the visitor resumes, on
  // the next page too, which first draws today's prices for 5 s. applyTick goes on, so alerts still fire. Scripts with a
  // timer of their own ask CPT.still(), and hear "cpt-still" when it changes. Widgets have no pause.
  const wantsStill = () => !IS_EMBED && store.get("cpt_still", "") === "1";
  let still = wantsStill(), heldAt = 0, holdSoon = 0; // the visitor's choice; since when the numbers are held
  const isStill = () => heldAt > 0;
  function hold(on) {
    clearTimeout(holdSoon);
    holdSoon = 0;
    heldAt = on ? Date.now() : 0;
    showStill();
    document.dispatchEvent(new Event("cpt-still"));
  }
  function showStill() {
    document.documentElement.classList.toggle("is-still", still);
    document.querySelectorAll("[data-action=still]").forEach(b => { b.innerHTML = `${ico(still ? "play" : "pause")}${still ? "Resume" : "Pause"} live prices`; });
    const word = document.querySelector(".live-pop > summary > span:last-child"), note = $("stillNote");
    if (word) word.textContent = still ? "Paused" : "Live";
    if (note) { note.hidden = !still; note.textContent = `Paused at ${new Date(heldAt || Date.now()).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. Alerts still work.`; }
    [document, pip.win && pip.win.document].forEach(d => d && d.querySelectorAll("[data-live]").forEach(e => { e.textContent = still ? "paused" : "live"; }));
    feedHealth();
  }
  // The choice can change while this page is out of sight: another tab, or the page before it in the history.
  function readStill() {
    if (wantsStill() === still) return;
    still = !still;
    if (!still) hold(false); else showStill(); // flush() holds once it has drawn
  }

  // Which way a coin's number went since it was last drawn. Only when the leading exchange's price moved the same way (as in
  // applyTick): another exchange's quote, or a new rate, isn't a move.
  function drift(c, rate = 1) {
    const now = { v: c.price / rate, by: c.lead, p: c.leadPrice }, was = c.drawn;
    c.drawn = c.live ? now : null;
    return was && c.live && was.by === now.by && (now.v - was.v) * (now.p - was.p) > 0 ? (now.v > was.v ? "up" : "down") : null;
  }

  // Runs once a second, so a busy price can be read between two updates.
  function flush() {
    if (!state.dirty.size || (document.hidden && !pip.win) || isStill()) return;
    const dirty = Array.from(state.dirty);
    state.dirty.clear();
    if (pip.win) updatePip(dirty);
    if (document.hidden) return; // only the pop-out window is visible
    if (still && !holdSoon && dirty.some(s => state.coins.get(s)?.live)) holdSoon = setTimeout(hold, 5000, true);

    if (MODE === "embed") {
      dirty.forEach(sym => patchWidget(document, sym, state.currency));
      return;
    }

    if (MODE === "coin" && dirty.some(s => s === state.coinPageSym || RATE_COINS.includes(s))) updateCoinPage();
    if (MODE === "heatmap" && window.CPT_HEAT) window.CPT_HEAT(dirty);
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
        flash(priceEl, drift(c));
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
        (tapeEls.get(sym) || []).forEach(el => { el.innerHTML = tapeText(c); });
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
  setInterval(() => { flush(); if (!isStill()) updateTabTitle(); }, 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && MODE === "home" && !isStill()) renderTable(); });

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
    sum.setAttribute("aria-label", (still ? "Paused. " : "") + (up === started.length ? "Live feed status" : `Live feed status: ${up} of ${started.length} exchanges connected`));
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

  // In-page links: sections not drawn yet (content-visibility) have guessed heights, so the first jump can land beside its
  // target. Go there again as they are drawn, unless the visitor has started scrolling.
  if (!IS_EMBED) addEventListener("hashchange", () => {
    let el = null;
    try { el = document.querySelector(location.hash); } catch (_) {}
    if (!el) return;
    const go = [0, 120, 350].map(ms => setTimeout(() => el.scrollIntoView(), ms));
    ["wheel", "touchstart", "keydown"].forEach(ev => addEventListener(ev, () => go.forEach(clearTimeout), { once: true, passive: true }));
  });

  // Back/forward cache: open WebSockets can keep a page out of it, so every page close drops the
  // feeds; if the page comes back from the cache, they reconnect with a fresh REST snapshot.
  addEventListener("pagehide", () => {
    feedsPaused = true;
    feeds.forEach(f => { clearTimeout(f.retry); if (f.ws && f.ws.readyState < 2) f.ws.close(); });
  });
  addEventListener("pageshow", e => {
    if (!e.persisted || !feedsPaused) return;
    feedsPaused = false;
    readStill();
    if (!IS_EMBED && store.ok) showSaved();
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
      if (MODE === "heatmap" && window.CPT_HEAT) window.CPT_HEAT();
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
    readStill(); // a prerendered page may have read the choice long ago
    const syms = activeSymbols();
    syms.forEach(s => subscribed.add(s));
    bootstrapBinance(syms);
    connectBinance(syms);
    connectCoinbase(syms);
    connectKraken(syms);
    if (MODE === "home") savedPairs();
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
  const backupTick = (c, t0, price, src, o) => lastLive(c) <= t0 && (applyTick(c.sym, price, src, { ...o, poll: true }), true);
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
   * Coin detail: exchange prices, spread, depth (modal + coin page). The modal adds the alert box; coin pages have it
   * under the price (.alert-box in scripts/build-coin-pages.mjs, same ids with the prefix cp).
   * ------------------------------------------------------------------ */
  function coinDetailHtml(sym, p) {
    const c = state.coins.get(sym);
    const s = esc(sym);
    const ex = (key, label) => `<div class="metric-box"><div class="metric-label">${label}</div><div class="metric-val" id="${p}-${key}">—</div></div>`;
    return `
      <div class="bento-metrics">${ex("CB", "Coinbase (USD)")}${ex("BN", "Binance (USDT)")}${ex("KR", "Kraken (USD)")}</div>
      <div class="bento-metrics">
        <div class="metric-box"><div class="metric-label">Biggest gap between exchanges (spread)</div><div class="metric-val" id="${p}-spread" style="color:var(--accent)">—</div></div>
        <div class="metric-box"><div class="metric-label">24h volume as % of market cap</div><div class="metric-val" id="${p}-turnover">—</div></div>
        <div class="metric-box"><div class="metric-label">Orders within 2% of price (depth)</div><div id="${p}-depth" class="metric-val${c.feeds.includes("BN") ? `" title="Measured from the Binance order book">…` : ` metric-note">Not on Binance`}</div></div>
      </div>` + (queueMicrotask(pushAlerts), "");
  }
  // Quick view: the price alert, above everything else you can do there. Coin pages have their own box (#price-alert).
  function alertBoxHtml(sym) {
    const c = state.coins.get(sym), s = esc(sym);
    return `
      <div class="qv-hold">
        <label class="metric-label" for="md-alert">${ico("bell")}Alert me when ${s} reaches this price in USD</label>
        <div class="alert-row">
          <input type="number" step="any" min="0" id="md-alert" class="bag-input" inputmode="decimal" placeholder="e.g. ${(c.price * 1.05).toPrecision(5)}" value="${state.alerts[sym] || ""}" />
          <button type="button" class="action-btn" data-action="save-alert" data-sym="${s}" data-input="md-alert">Save alert</button>
          <button type="button" class="action-btn" data-action="clear-alert" data-sym="${s}" id="md-clear" ${state.alerts[sym] ? "" : "hidden"}>Remove alert</button>
        </div>
        <div class="push-line metric-label" id="md-push" data-sym="${s}">Kept in this browser. Works while the home page or the coin's page is open.</div>
      </div>`;
  }

  function updateCoinDetail(sym, p) {
    const c = state.coins.get(sym);
    if (!c || !$(`${p}-CB`)) return;
    ["CB", "BN", "KR"].forEach(ex => {
      $(`${p}-${ex}`).textContent = c.exPrices[ex] ? fmtPrice(c.exPrices[ex]) : c.feeds.includes(ex) ? "…" : "not listed";
    });
    const quoted = Object.keys(c.exPrices).filter(ex => c.exPrices[ex] > 0), valid = quoted.filter(ex => !rounded(c, ex)).map(ex => c.exPrices[ex]);
    $(`${p}-spread`).textContent = quoted.length > 1 && valid.length < 2 ? "Rounded prices" : valid.length >= 2 ? (((Math.max(...valid) - Math.min(...valid)) / Math.min(...valid)) * 100).toFixed(2) + "%" : "single feed";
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
      <div class="modal-backdrop" id="coinModal" role="dialog" aria-modal="true" aria-labelledby="modalCoinTitle">
        <div class="modal-card">
          <div class="modal-head"><h2 id="modalCoinTitle"></h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
          <div id="modalCoinBody" style="display:flex;flex-direction:column;gap:12px"></div>
        </div>
      </div>
      <div class="toast-container" id="toastContainer" role="status" aria-live="polite"></div>`;
    document.body.append(...wrap.children);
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
        <span class="muted">${c.mcap ? "#" + c.rank : ""}</span>
      </div>
      <div class="qv-actions" id="md-actions">${quickActions(sym)}</div>${alertBoxHtml(sym)}
      <div class="qv-hold">
        <label class="metric-label" for="md-hold">${ico("bag")}How much ${esc(sym)} do you hold? <span class="muted">(saved only in this browser)</span></label>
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
        <button type="button" class="action-btn" data-action="open-widget" data-sym="${esc(sym)}">${ico("widget")}Put ${esc(sym)} on your website</button>
      </div>`;
    updateCoinDetail(sym, "md");
    loadDepth(sym, "md");
    krakenAdd(sym);
    openModal("coinModal");
  }

  function quickActions(sym) {
    const fav = state.watchlist.has(sym), pin = state.pinnedSym === sym;
    return `<button type="button" class="action-btn" data-action="toggle-fav" data-sym="${esc(sym)}" aria-pressed="${fav}">${ico("star")}${fav ? "In watchlist" : "Add to watchlist"}</button>
        ${MODE === "home" ? `<button type="button" class="action-btn" data-action="toggle-pin" data-sym="${esc(sym)}" aria-pressed="${pin}">${ico("pin")}${pin ? "Pinned to tab" : "Show price in tab title"}</button>` : ""}`;
  }
  const refreshQuickActions = () => { if (state.activeModalSym && $("md-actions")) $("md-actions").innerHTML = quickActions(state.activeModalSym); };

  /* ------------------------------------------------------------------
   * Alerts, toasts, sound
   * ------------------------------------------------------------------ */
  function saveAlert(sym, inputId) {
    const val = parseFloat($(inputId).value);
    if (!(val > 0)) return showToast("Enter a target price above 0.");
    if (saveEdit(() => { state.alerts[sym] = val; }, "cpt_alerts")) {
      showToast(`🔔 Alert set: ${sym} at $${val}`);
      // The bell in the alert button, the section's heading and the menu bar swings once.
      if (ROLL) document.querySelectorAll('.alert-box > summary .ico, .alerts h2 .ico, .mainnav > a:nth-child(3) .ico').forEach(i => i.animate({ rotate: ["0deg", "14deg", "-9deg", "0deg"] }, 480));
    }
    refreshAlertUi(sym);
  }
  // No price (or 0) clears the alert. Also used by assets/agent.js and assets/push.js (window.CPT).
  function setAlert(sym, usd) {
    saveEdit(() => { if (usd > 0) state.alerts[sym] = usd; else delete state.alerts[sym]; }, "cpt_alerts");
    refreshAlertUi(sym);
  }
  // Coin pages: the button that opens the alert box shows the alert that is set.
  function alertLabel() {
    const el = $("cpAlertBtn"), t = state.alerts[state.coinPageSym];
    if (el) el.textContent = t ? `${state.coinPageSym} alert set: ${fmtPrice(t, "USD")}` : `Set a ${state.coinPageSym} price alert`;
  }
  function refreshAlertUi(sym) {
    alertLabel();
    ["md", "cp"].forEach(p => {
      const clear = $(`${p}-clear`);
      const t = state.alerts[p === "cp" ? state.coinPageSym : sym]; // another coin's alert can fire on a coin page
      if (clear) clear.hidden = !t;
      const input = $(`${p}-alert`);
      if (input && document.activeElement !== input) input.value = t || "";
    });
    if (MODE === "home") {
      if (isStill()) document.querySelectorAll("#tableBody .more-btn").forEach(b => b.classList.toggle("has-alert", b.dataset.sym in state.alerts));
      else renderTable();
    }
    window.CPT?.renderAlerts?.();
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
      else saveEdit(() => { delete state.alerts[c.sym]; }, "cpt_alerts");
      beep();
      showToast(`🚨 ${c.sym} crossed $${target} (now ${fmtPrice(newPrice, "USD")})`);
      notify(`${c.sym} crossed $${target}`, `${c.name} is now ${fmtPrice(newPrice, "USD")}`, c.sym);
      bumpAppBadge();
      window.CPT?.logAlert?.(`${c.sym} crossed $${target}`, c.sym);
      refreshAlertUi(c.sym);
    }
  }

  // Another tab saved something, or the browser brought this page back from its cache: show what is stored now.
  function showSaved() {
    loadSaved();
    // Redrawing the table under an amount being typed would save it half-finished: wait until they leave the box.
    const box = document.activeElement;
    if (box && box.matches(".bag-input, .cost-input")) return box.addEventListener("blur", () => setTimeout(showSaved), { once: true });
    refreshAlertUi(state.activeModalSym || state.coinPageSym);
    syncFavButton();
    refreshQuickActions();
  }
  if (!IS_EMBED) addEventListener("storage", e => { readStill(); if (!e.key || SAVED[e.key]) showSaved(); });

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
  // The dialog lives in assets/widget.js, fetched the first time someone opens it (address in <meta name="cpt-widget">).
  let builder = null;
  function openWidgetModal(sym) {
    ensureModals();
    if (builder) return builder.open(sym);
    if (openWidgetModal.busy) return;
    openWidgetModal.busy = true;
    const el = addScript(meta("widget") || "/assets/widget.min.js");
    el.onload = () => {
      builder = window.CPT_WIDGET({ SITE, DEFAULT_WIDGET_COINS, DISPLAY_FIATS, FIAT_SIGN, state, fx, loadFx, renamed, coinUrl, hrefAttr, ico, prefersLight, buildWidgetMarkup, loadWidgetSparks, hideModals, openModal });
      builder.open(sym);
    };
    el.onerror = () => { openWidgetModal.busy = false; showToast("Couldn't load the widget builder. Check your connection and try again."); };
  }

  /* ------------------------------------------------------------------
   * "Load more pairs": add liquid Binance USDT pairs outside the registry
   * ------------------------------------------------------------------ */
  // Adds pairs the page doesn't have yet: the busiest 110, or the ones in `only` (saved by the visitor on an earlier visit).
  async function addPairs(only) {
      const ask = q => fetch(`${BINANCE_REST}/ticker/24hr${q}`);
      let res = await ask(only ? `?symbols=${encodeURIComponent(JSON.stringify(only.map(s => s + "USDT")))}` : "");
      if (only && res.status === 400) res = await ask(""); // one of them is no longer listed, and Binance then refuses the whole list
      if (!res.ok) throw new Error(res.status);
      const now = Date.now();
      const pairs = (await res.json())
        .filter(t => t.symbol.endsWith("USDT") && now - t.closeTime < STALE_MS)
        .map(t => ({ t, sym: t.symbol.slice(0, -4) }))
        .filter(({ t, sym }) => PAIR.test(sym) && !exToSym.BN.has(sym) && !state.coins.has(sym) && (only ? only.includes(sym) : +t.quoteVolume > 4e6 && !/(UP|DOWN|BEAR|BULL)$/.test(sym)))
        .sort((a, b) => b.t.quoteVolume - a.t.quoteVolume)
        .slice(0, 110);
      pairs.forEach(({ t, sym }) => {
        const price = +t.lastPrice;
        const vol = +t.quoteVolume;
        state.coins.set(sym, {
          sym, name: `${sym} (Binance pair)`, supply: 0, price, // supply unknown: no market cap, so listed last
          change24h: +t.priceChangePercent, low24h: +t.lowPrice || price, high24h: +t.highPrice || price,
          mcap: 0, vol24h: vol, exVol: { CB: 0, BN: vol, KR: 0 },
          sectors: [], feeds: ["BN"], tickers: {}, history: [price], rank: state.coins.size + 1,
          exPrices: { CB: null, BN: price, KR: null }, lastSource: "BN", live: true, hasPage: false
        });
        exToSym.BN.set(sym, sym);
        extraBinanceStreams.push(sym.toLowerCase() + "usdt@miniTicker");
      });
      const ws = binanceSocket;
      if (ws && pairs.length) {
        const ask = () => ws.send(JSON.stringify({ method: "SUBSCRIBE", params: pairs.map(p => p.sym.toLowerCase() + "usdt@miniTicker"), id: Date.now() }));
        if (ws.readyState === 1) ask(); else if (!ws.readyState) ws.addEventListener("open", ask, { once: true });
      }
      renderTable();
      return pairs;
  }
  const PAIR = /^[A-Z0-9]{2,12}$/;
  // A star, an amount or an alert on one of those pairs comes back with the page; the pair has to be loaded for it.
  function savedPairs() {
    const syms = new Set([...state.watchlist, ...Object.keys(state.bag), ...Object.keys(state.alerts), state.pinnedSym].filter(s => PAIR.test(s) && !state.coins.has(s)));
    if (syms.size) addPairs(Array.from(syms).slice(0, 100)).catch(() => {});
  }
  async function expandPairs(btn) {
    btn.disabled = btn.ariaBusy = true;
    btn.textContent = "Loading Binance pairs…";
    state.showAll = true; // the button says "Show": the short list would hide them
    try {
      const pairs = await addPairs();
      btn.textContent = `${state.coins.size} coins shown`;
      showToast(`Added ${pairs.length} Binance pairs. Their market cap isn't known, so they come last.`);
    } catch (_) {
      btn.disabled = false;
      btn.textContent = "Couldn't load the pairs. Try again";
    }
    btn.ariaBusy = null;
  }

  /* ------------------------------------------------------------------
   * Coin page (/coin/<sym>/)
   * ------------------------------------------------------------------ */
  function updateCoinPage() {
    const c = state.coins.get(state.coinPageSym);
    if (!c) return;
    const price = $("cpPrice");
    const pStr = fmtPrice(c.price);
    const dir = drift(c, getRate() || 1);
    if (price.textContent !== pStr) {
      rollTo(price, pStr, dir);
      if (!ROLL) flash(price, dir); // reduced motion: a tint shows which way it went
    }
    price.classList.toggle("is-stale", !c.live);
    $("cpChange").innerHTML = chgPill(c) + " in 24 hours";
    // The time belongs to the price shown (the exchange's own time where it sends one), so a quiet coin looks quiet.
    $("cpSource").textContent = c.live ? `Latest price: ${{ CB: "Coinbase", BN: "Binance", KR: "Kraken" }[c.lastSource]}, ${new Date(c.pxAt[c.lastSource]).toLocaleTimeString()}` : "Connecting to exchanges";
    $("cpLow").textContent = fmtPrice(c.low24h);
    $("cpHigh").textContent = fmtPrice(c.high24h);
    $("cpMcap").textContent = fmtCompact(c.mcap);
    $("cpVol").textContent = fmtCompact(c.vol24h);
    $("cpRange").style.left = rangePct(c).toFixed(0) + "%";
    // No candles (yet): draw live ticks once there are enough.
    if (!coinChart.loaded && liveTicks(c).length) $("cpChart").innerHTML = buildSparkline(liveTicks(c), c.change24h >= 0, 600, 140, { fluid: true, label: `${c.name} live price ticks` });
    // Exchange boxes under the price: "—" until that exchange's first tick; unlisted ones keep the build's "Not listed".
    ["CB", "BN", "KR"].forEach(ex => {
      const el = $(`cpEx-${ex}`);
      if (el && c.feeds.includes(ex) && c.exPrices[ex]) el.textContent = fmtPrice(c.exPrices[ex]);
    });
    document.querySelector(".ex-strip")?.classList.toggle("is-rows", pStr.length > 10); // a long price gets a row per exchange
    updateCoinDetail(c.sym, "cp");
  }

  const coinChart = { loaded: false }; // assets/chart.js sets it once exchange candles are drawn

  function initCoinPage() {
    const c = state.coins.get(state.coinPageSym);
    if (!c) return;
    $("coinDetail").innerHTML = coinDetailHtml(c.sym, "cp");
    if ($("cp-alert")) { // an offline copy from before 28 Dec 2026 has no box up there
      $("cp-alert").value = state.alerts[c.sym] || "";
      $("cp-alert").placeholder = `e.g. ${(c.price * 1.05).toPrecision(5)}`;
      $("cp-clear").hidden = !state.alerts[c.sym];
      alertLabel();
      if (location.hash === "#price-alert") actions["show-alert"]();
    }
    syncFavButton();
    updateCoinPage();
    loadDepth(c.sym, "cp");
  }

  function syncFavButton() {
    const btn = $("cpFav");
    if (!btn) return;
    const fav = state.watchlist.has(state.coinPageSym);
    btn.setAttribute("aria-pressed", fav);
    btn.lastChild.textContent = fav ? "In watchlist" : "Add to watchlist";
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
  // One unit of a very small coin is worth too little to read, so those start at a million.
  const startAmount = code => (state.coins.get(code)?.price < 1e-4 ? 1e6 : 1);
  if (!(conv.amount > 0)) conv.amount = startAmount(conv.from);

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
      const digits = v >= 1 || v === 0 ? 2 : Math.min(20, 2 - Math.floor(Math.log10(v)));
      return v.toLocaleString("en-US", { style: "currency", currency: code, minimumFractionDigits: Math.min(2, digits), maximumFractionDigits: digits });
    }
    // Six significant digits below 1,000 (339.098, not 339.097999), two decimals above, none from 100k.
    const digits = v >= 100000 ? 0 : v >= 1000 ? 2 : Math.min(20, 5 - Math.floor(Math.log10(v || 1)));
    return v.toLocaleString("en-US", { maximumFractionDigits: digits }) + " " + code;
  }
  // Plain number for an <input type="number"> (no grouping separators, and never "5e-8").
  const inputValue = v => (v === null || !isFinite(v) ? "" : v > 0 && v < 1e-6 ? v.toFixed(Math.min(20, 7 - Math.floor(Math.log10(v)))).replace(/0+$/, "") : String(+v.toPrecision(v >= 1 ? 12 : 8)));

  function updateConverter() {
    const box = $("converter");
    if (!box) return;
    const a = $("cvA"), b = $("cvB");
    if (conv.edited === "A") {
      const out = convert(conv.amount, conv.from, conv.to);
      if (document.activeElement !== b) b.value = inputValue(out);
    } else {
      const back = convert(Math.max(0, parseFloat(b.value) || 0), conv.to, conv.from);
      if (back !== null) conv.amount = back;
      if (document.activeElement !== a) a.value = inputValue(back);
    }
    const rate = convert(1, conv.from, conv.to);
    $("cvRate").textContent = rate === null ? "Loading live rate…" : `1 ${conv.from} = ${fmtAmount(rate, conv.to)}`;
    if (!$("cvTotal")) return; // a page saved for offline use before this release
    $("cvRate").hidden = conv.amount === 1 && rate !== null; // the total says the same
    $("cvTotal").textContent = cvTotal();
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

  // "2.5 BTC = $120,934.95": the answer in words, for the big line, the clipboard and screen readers.
  function cvTotal() {
    const n = conv.amount;
    const left = FIATS.includes(conv.from) ? fmtAmount(n, conv.from) : `${n.toLocaleString("en-US", { maximumSignificantDigits: 12 })} ${conv.from}`;
    return `${left} = ${fmtAmount(convert(n, conv.from, conv.to), conv.to)}`;
  }
  // The price moves many times a second, so screen readers hear the total only after the visitor changes something.
  const sayTotal = () => { $("cvSay").textContent = cvTotal(); };

  function syncConverterUrl() {
    if (MODE !== "convert") return;
    const q = new URLSearchParams({ from: conv.from.toLowerCase(), to: conv.to.toLowerCase() });
    if (conv.amount !== startAmount(conv.from) && conv.edited === "A") q.set("amount", String(+conv.amount.toPrecision(10)));
    history.replaceState(null, "", `${location.pathname}?${q}`);
    document.title = `${conv.from} to ${conv.to} converter | CryptoPriceTicker`;
  }

  function setConverterPair(from, to) {
    if (!isCode(from) || !isCode(to)) return;
    if (from === to) to = from === "USD" ? "BTC" : "USD";
    if (conv.amount === startAmount(conv.from)) conv.amount = startAmount(from); // not typed by the visitor: 1,000,000 PEPE, but 1 BTC
    conv.from = from;
    conv.to = to;
    conv.edited = "A";
    $("cvFrom").value = from;
    $("cvTo").value = to;
    $("cvA").value = inputValue(conv.amount);
    if (MODE === "convert") watchCoins([from, to]);
    syncConverterUrl();
    updateConverter();
    sayTotal();
    syncCvAlert();
  }
  // The converter page's "Set BTC alert" follows the coin that was picked.
  function syncCvAlert() {
    const link = $("cvAlert"), c = [conv.from, conv.to].map(s => state.coins.get(s)).find(x => x && x.hasPage);
    if (link) link.hidden = !c;
    if (!link || !c) return;
    link.href = `${coinUrl(c.sym)}#price-alert`;
    link.lastElementChild.textContent = `Set ${c.sym} alert`;
  }

  function initConverter() {
    if (!$("converter")) return;
    const a = $("cvA"), b = $("cvB"), opts = $("cvOpts");
    if (opts) ["cvFrom", "cvTo"].forEach(id => $(id).replaceChildren(opts.content.cloneNode(true))); // coin pages ship one option each
    $("cvFrom").value = conv.from;
    $("cvTo").value = conv.to;
    a.value = inputValue(conv.amount);
    a.addEventListener("input", () => { conv.edited = "A"; conv.amount = Math.max(0, parseFloat(a.value) || 0); updateConverter(); });
    b.addEventListener("input", () => { conv.edited = "B"; updateConverter(); });
    a.addEventListener("change", syncConverterUrl);
    [a, b].forEach(el => el.addEventListener("change", sayTotal));
    $("cvFrom").addEventListener("change", e => setConverterPair(e.target.value, conv.to === e.target.value ? conv.from : conv.to));
    $("cvTo").addEventListener("change", e => setConverterPair(conv.from === e.target.value ? conv.to : conv.from, e.target.value));
    if (MODE === "convert" && params.has("from")) syncConverterUrl();
    updateConverter();
    syncCvAlert();
    loadFx().then(updateConverter);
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
    return allCoins().filter(c => c.hasPage)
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

  const curSelect = document.querySelector(".cur-select");
  function applyCurrency(curr) {
    state.currency = curr;
    if (!IS_EMBED) store.set("cpt_curr", curr);
    if (curSelect) curSelect.value = curr;
    // Fiat needs the exchange rates: prices show "—" until they arrive, then everything re-renders.
    if (FIAT_SIGN[curr] && !fx[curr]) loadFx().then(() => { if (state.currency === curr) deferRender(rerender); });
  }
  if (curSelect) curSelect.addEventListener("change", () => { applyCurrency(curSelect.value); deferRender(rerender); });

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
    const pairs = allCoins().filter(c => c.feeds.includes("BN")).map(c => [tickerOf(c, "BN") + "USDT", c]);
    for (let i = 0; i < pairs.length; i += 100) {
      const chunk = pairs.slice(i, i + 100), bySym = new Map(chunk);
      fetch(`${BINANCE_REST}/ticker?windowSize=7d&type=MINI&symbols=${encodeURIComponent(JSON.stringify(chunk.map(p => p[0])))}`)
        .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
        .then(rows => { rows.forEach(r => { const c = bySym.get(r.symbol); if (c && +r.openPrice > 0) c.open7 = +r.openPrice; }); updateSummary(true); })
        .catch(() => { open7At = 0; });
    }
  }
  setInterval(() => { if (MODE === "home" && state.moverTf === "7d" && !document.hidden && !isStill()) loadOpen7(); }, 10.5 * 60e3);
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
    const list = watch.length ? watch : allCoins().filter(c => c.hasPage).sort((a, b) => a.rank - b.rank).map(c => c.sym);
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
    }).join("")}</ul><p class="pip-foot"><img src="/brand/mark.svg" width="14" height="14" alt="" /> CryptoPriceTicker.com · <span data-live>${still ? "paused" : "live"}</span></p>`;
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

  // One icon set (assets/icons.svg, scripts/lib/nav.mjs): its address, with the build's hash, comes from the header.
  const icons = document.querySelector(".mainnav use")?.getAttribute("href").split("#")[0];
  const ico = name => icons ? `<svg class="ico" aria-hidden="true"><use href="${icons}#${name}"/></svg>` : "";
  const pickList = key => document.querySelector(`[data-sector="${key}"]`).click();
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
    "cv-swap"() {
      const out = parseFloat($("cvB").value);
      if (out > 0) conv.amount = out;
      setConverterPair(conv.to, conv.from);
    },
    "cv-copy"() {
      const text = cvTotal();
      navigator.clipboard.writeText(text).then(() => showToast("Copied: " + text), () => showToast("Your browser blocked the copy. Select the result and copy it."));
    },
    "cv-pair"(el) {
      conv.amount = parseFloat(el.dataset.amount) || 1;
      setConverterPair(el.dataset.from, el.dataset.to);
      $("cvA").focus();
    },
    "toggle-fav"(el) {
      const sym = el.dataset.sym;
      const on = !state.watchlist.has(sym); // what the button showed
      saveEdit(() => { state.watchlist[on ? "add" : "delete"](sym); }, "cpt_watch");
      if (MODE === "home") deferRender(state.sector === "WATCH" ? glideTable : renderTable); else syncFavButton();
      refreshQuickActions();
    },
    still() {
      still = !still;
      store.set("cpt_still", still ? "1" : "");
      hold(still);
      flush();
      showToast(still ? "Live prices paused. Alerts still work." : "Live prices are running again.");
    },
    "toggle-pin"(el) {
      const pin = state.pinnedSym === el.dataset.sym ? "" : el.dataset.sym;
      saveEdit(() => { state.pinnedSym = pin; }, "cpt_pin");
      deferRender(renderTable);
      refreshQuickActions();
      if (state.pinnedSym) showToast(`📌 ${state.pinnedSym} live price pinned to this tab's title.`);
    },
    "open-coin": el => openCoinModal(el.dataset.sym),
    "open-widget": el => openWidgetModal(el.dataset.sym),
    "save-alert": el => { saveAlert(el.dataset.sym, el.dataset.input); if (state.alerts[el.dataset.sym]) askNotifyPermission(); },
    "clear-alert": el => setAlert(el.dataset.sym),
    "show-alert"() { $("price-alert").open = true; },
    theme: el => applyTheme(el.getAttribute("data-theme-val")),
    "nav-prices": () => pickList("ALL"),
    "nav-watch": () => pickList("WATCH"),
    sector(el) {
      state.sector = el.dataset.sector;
      const watch = state.sector === "WATCH";
      document.querySelectorAll('[data-action^="nav-"]').forEach((a, i) => a.setAttribute("aria-current", watch === !!i ? "page" : "false")); // Prices, Watchlist
      if (!watch && location.hash === "#watchlist") history.replaceState(null, "", location.pathname + location.search);
      $("phoneSort").options[0].text = watch ? "My order" : "Market cap";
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
      saveEdit(() => { state.order = all; }, "cpt_order");
      const sel = `[data-action="move-fav"][data-sym="${CSS.escape(el.dataset.sym)}"][data-dir="${el.dataset.dir}"]`;
      glide(() => { renderTable(); const again = document.querySelector(sel); if (again) again.focus(); });
    },
    movers(el) {
      state.moverMode = el.dataset.mode;
      document.querySelectorAll("[data-action=movers]").forEach(b => {
        b.classList.toggle("active", b === el);
        b.setAttribute("aria-pressed", b === el);
      });
      updateSummary(true);
    },
    "reset-bag"() {
      if (!confirm("Clear every amount and buy price saved in this browser? This can't be undone.")) return;
      saveEdit(() => { state.bag = {}; state.cost = {}; }, "cpt_bag", "cpt_cost");
      deferRender(renderTable);
      showToast("Holdings cleared.");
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
      filteredSorted().forEach(c => rows.push([c.mcap ? c.rank : "", q(c.sym), q(c.name), c.price, c.live ? c.change24h.toFixed(2) : "", Math.round(c.mcap) || "", Math.round(c.vol24h), state.bag[c.sym] || 0, state.cost[c.sym] || ""]));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([rows.map(r => r.join(",")).join("\n")], { type: "text/csv" }));
      a.download = `cryptopriceticker-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      showToast("📥 Exported the current table to CSV.");
    },
    copy: el => copyFrom(el.dataset.target, el.dataset.msg),
    "wg-preset": el => builder.preset(el.dataset.preset),
    expand: expandPairs
  };

  // Header popovers (<details>): close when clicking outside or after choosing a menu item.
  document.addEventListener("click", e => {
    document.querySelectorAll("details.pop[open]").forEach(d => {
      if (!d.contains(e.target) || e.target.closest(".menu-item, .theme-btn")) { d.removeAttribute("open"); e.closedPop = true; }
    });
  });

  document.addEventListener("click", e => {
    const backdrop = e.target.classList?.contains("modal-backdrop");
    if (backdrop || e.target.closest("[data-close]")) return closeModals();
    const el = e.target.closest("[data-action]");
    if (el && actions[el.dataset.action]) return actions[el.dataset.action](el);
    // Home table: a tap anywhere else on a row opens its coin.
    const row = e.target.closest("#tableBody tr[data-sym]"), picked = getSelection();
    if (row && !e.closedPop && !(e.ctrlKey || e.metaKey || e.shiftKey) && !e.target.closest(".col-star, .col-more, .col-bag, a, button") && !(picked.type === "Range" && picked.containsNode(row, true))) row.querySelector(".coin-cell").click();
  });

  document.addEventListener("change", e => {
    const costIn = e.target.closest(".cost-input[data-sym]");
    if (costIn) {
      const sym = costIn.dataset.sym, v = parseFloat(costIn.value);
      saveEdit(() => { if (v > 0) state.cost[sym] = v; else delete state.cost[sym]; }, "cpt_cost");
      if (MODE === "home") deferRender(renderTable);
      const c = state.coins.get(sym), pe = $("md-pnl");
      if (pe && state.activeModalSym === sym) { pe.textContent = pnlText(pnlOf(c)); pe.className = pnlClass(pnlOf(c)); }
      return;
    }
    if (e.target.id === "phoneSort") { // phones have no column headings to sort by
      const v = e.target.value;
      state.sortBy = v.slice(0, -1);
      state.sortAsc = v.endsWith("+");
      return deferRender(glideTable);
    }
    const input = e.target.closest(".bag-input[data-sym]");
    if (!input) return;
    const sym = input.dataset.sym;
    const qty = parseFloat(input.value);
    const kept = saveEdit(() => { if (qty > 0) state.bag[sym] = qty; else delete state.bag[sym]; }, "cpt_bag");
    if (MODE === "home") renderTable();
    const c = state.coins.get(sym);
    if ($("md-holdval") && state.activeModalSym === sym) $("md-holdval").textContent = qty > 0 ? "= " + fmtPrice(qty * c.price) : "";
    if ($("md-pnl") && state.activeModalSym === sym) { $("md-pnl").textContent = pnlText(pnlOf(c)); $("md-pnl").className = pnlClass(pnlOf(c)); }
    if (kept && qty > 0 && input.id === "md-hold") showToast(`💼 Saved: ${qty} ${sym}. See it under “My holdings”.`);
  });

  document.addEventListener("keydown", e => {
    const search = $("searchInput") || $("quickSearch");
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if (e.key === "Enter" && /^(md|cp|al)-alert$/.test(e.target.id)) {
      e.preventDefault();
      actions["save-alert"](e.target.closest("div").querySelector("[data-action=save-alert]"));
    } else if (e.key === "/" && search && !typing) {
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
  if (still) showStill();
  if ($("registryDate") && window.CPT_COINS_UPDATED) $("registryDate").textContent = "on " + new Date(window.CPT_COINS_UPDATED).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });

  if (MODE === "embed") {
    recomputeRanks();
    renderEmbed();
  } else if (MODE === "home") {
    let searchTimer;
    const list = $("prices");
    $("searchInput").addEventListener("input", e => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        const first = !state.search && e.target.value, y = list.getBoundingClientRect().top;
        state.search = e.target.value;
        renderTable();
        if (first && (y < 0 || y > innerHeight / 2)) list.scrollIntoView(); // the results would be off the screen
      }, 120);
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
    const pre = location.hash === "#watchlist" ? "WATCH" : params.get("sector");
    const chip = pre && document.querySelector(`[data-action=sector][data-sector="${CSS.escape(pre)}"]`);
    if (chip) actions.sector(chip); else renderTable();
    if (params.get("q")) { $("searchInput").value = params.get("q"); $("searchInput").dispatchEvent(new Event("input", { bubbles: true })); } // from the search box on the not-found page
  } else if (MODE === "coin") {
    recomputeRanks();
    initCoinPage();
    initConverter();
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
  // Read-only hooks for the modules loaded after this file (flash.js, race.js, heatmap.js, chart.js, home-plus.js, timemachine.js).
  if (MODE === "home" || MODE === "coin" || MODE === "race" || MODE === "heatmap") window.CPT = { state, MODE, still: isStill, renamed, openModal, fmtPrice, esc, coinUrl, hrefAttr, store, notify, showToast, beep, bumpAppBadge, avatar, buildSparkline, tickerOf, coinChart, getRate, currSymbol, change7d, loadOpen7, recomputeRanks, fmtChange, byDir, rounded, fmtCompact, logoImg, HAS_LOGO, deferRender, render: () => deferRender(glideTable), setAlert, pushAlerts };
  // WebMCP agent tools: only browsers with document.modelContext fetch assets/agent.js (hashed URL in
  // <meta name="cpt-agent">). setWatch below and setAlert are its only write access.
  const meta = n => document.querySelector(`meta[name="cpt-${n}"]`)?.content;
  const addScript = src => document.head.appendChild(Object.assign(document.createElement("script"), { src }));
  const agentSrc = meta("agent");
  if ((MODE === "home" || MODE === "coin") && agentSrc && typeof document.modelContext?.registerTool === "function") {
    window.CPT.setWatch = (sym, on) => {
      saveEdit(() => { state.watchlist[on ? "add" : "delete"](sym); }, "cpt_watch");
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

  // Phone alerts (assets/push.js), fetched once an alert exists.
  function pushAlerts(changed) {
    if (window.CPT?.pushUi) return window.CPT.pushUi(changed);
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
      btn.innerHTML = ico("phone") + label;
      btn.addEventListener("click", onClick);
      menu.querySelector(".menu-grid").append(btn);
    });
  }
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    installPrompt = e;
    addInstallItem("Install as an app", async () => {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") document.querySelectorAll(".install-item").forEach(b => b.remove());
    });
  });
  if (isIOS && !standalone && MODE !== "embed") {
    addInstallItem("Add to Home Screen", () => showToast("In Safari, tap the Share button, then “Add to Home Screen”."));
  }
})();
