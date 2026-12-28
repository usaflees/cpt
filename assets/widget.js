/* CryptoPriceTicker.com: the widget builder dialog ("Put BTC on your site", /widgets/).
 *
 * assets/app.js fetches this file the first time someone opens the builder and hands it what it needs. The widget
 * itself (buildWidgetMarkup) stays in app.js, because /embed/ draws it without this file.
 */
window.CPT_WIDGET = function (kit) {
  "use strict";
  const { SITE, DEFAULT_WIDGET_COINS, DISPLAY_FIATS, FIAT_SIGN, state, fx, loadFx, renamed, coinUrl, hrefAttr, ico, prefersLight, buildWidgetMarkup, loadWidgetSparks, hideModals, openModal } = kit;
  const $ = id => document.getElementById(id);
  let wgRates = false; // exchange rates asked for once, when a national currency is picked
  document.getElementById("toastContainer").insertAdjacentHTML("beforebegin", `<div class="modal-backdrop" id="widgetModal" role="dialog" aria-modal="true" aria-labelledby="widgetTitle">
        <div class="modal-card modal-wide">
          <div class="modal-head"><h2 id="widgetTitle">Free live crypto ticker widget</h2><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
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
                <button type="button" class="preset-chip" data-action="wg-preset" data-preset="RENDER,TAO,HNT,FIL,AKT,AR,THETA,IOTX">DePIN</button>
                <button type="button" class="preset-chip" data-action="wg-preset" data-preset="TAO,FET,NEAR,RENDER,ICP,VIRTUAL,WLD,ARKM">AI</button>
                <button type="button" class="preset-chip" data-action="wg-preset" data-preset="XMR,ZEC,DASH,ROSE,ZEN">Privacy</button>
                <button type="button" class="preset-chip" data-action="wg-preset" data-preset="WATCHLIST">My watchlist</button>
              </div></div>
            <div class="form-group"><label for="wgCurr">4. Currency &amp; credit link</label>
              <div style="display:grid;grid-template-columns:1fr 1.6fr;gap:8px">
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
              <button type="button" class="action-btn btn-accent" data-action="copy" data-target="wgEmbedCode" data-msg="Widget snippet copied.">${ico("copy")}Copy HTML</button>
              <button type="button" class="action-btn" data-action="copy" data-target="wgEmbedUrl" data-msg="Widget link copied.">${ico("link")}Copy link</button>
            </div>
          </div>
        </div>
      </div>`);
  ["wgLayout", "wgTheme", "wgCurr", "wgAnchor", "wgCoins"].forEach(id => $(id).addEventListener("input", update));

  function open(sym) {
    if (sym) { $("wgLayout").value = "single"; $("wgCoins").value = sym; }
    $("wgCurr").value = state.currency;
    $("wgTheme").value = state.theme;
    state.widgetModalOpen = true;
    state.activeModalSym = null;
    hideModals();
    update();
    openModal("widgetModal");
  }

  function update() {
    const layout = $("wgLayout").value;
    const theme = $("wgTheme").value;
    const curr = $("wgCurr").value;
    const anchor = $("wgAnchor").value;
    let coins = $("wgCoins").value.split(",").map(s => renamed(s.trim().toUpperCase())).filter(s => state.coins.get(s)?.hasPage);
    if (!coins.length) coins = ["BTC", "ETH", "SOL", "TAO"];

    const stage = $("wgPreviewStage");
    stage.setAttribute("data-theme", theme === "auto" ? (prefersLight() ? "light" : "kali") : theme);
    stage.innerHTML = buildWidgetMarkup({ layout, coins, curr });
    loadWidgetSparks(layout, coins);

    // Cards wrap four to a row at about 700 px; narrower frames scroll (see #embedShell in app.css).
    const height = { marquee: 54, grid: coins.length > 4 ? 270 : 160, single: 220 }[layout];
    if (FIAT_SIGN[curr] && !fx[curr] && !wgRates) { wgRates = true; loadFx().then(() => { if (fx[curr]) update(); else wgRates = false; }); }
    const embedUrl = `${SITE}/embed/?layout=${layout}&coins=${encodeURIComponent(coins.join(","))}&theme=${theme}&curr=${curr}`;
    // Brand-only credit text and rel=nofollow, here and in buildWidgetMarkup: Google lists links in distributed widgets as link spam.
    const href = layout === "single" ? SITE + coinUrl(coins[0]) : SITE + "/";
    const title = layout === "single" ? `Live ${coins[0]} price` : "Live crypto prices";
    $("wgEmbedCode").value = `<!-- CryptoPriceTicker.com live price widget -->
<div class="cpt-widget-embed" style="width:100%;max-width:100%;overflow:hidden;border-radius:8px;font-family:sans-serif;">
  <iframe src="${embedUrl}" width="100%" height="${height}" style="border:0;display:block;width:100%;height:${height}px;" loading="lazy" title="${title} — CryptoPriceTicker.com"></iframe>
  <div style="text-align:right;font-size:11px;padding:3px 4px;opacity:0.85;">
    <a ${hrefAttr(href)} target="_blank" rel="noopener nofollow" style="color:#7c3aed;text-decoration:none;font-weight:600;">${anchor}</a>
  </div>
</div>
<!-- End CryptoPriceTicker.com widget -->`;
    $("wgOpenStandalone").href = embedUrl;
    $("wgEmbedUrl").value = embedUrl;
  }

  function preset(coins) {
    $("wgCoins").value = coins === "WATCHLIST" ? (state.watchlist.size ? Array.from(state.watchlist) : ["BTC", "ETH", "SOL"]).join(",") : coins;
    update();
  }
  return { open, preset };
};
