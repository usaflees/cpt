// CryptoPriceTicker.com: alert receipts and the "Send me a test alert" self-test, in the home page's Alerts section
// (#alerts, loaded by assets/lazy.js) and in each coin page's alert box (loaded by assets/flash.js the first time the
// box opens). On the home page it also runs the coin and price form and the list of saved alerts.
//
// Every alert in the history keeps a receipt (assets/flash.js logAlert; assets/push.js for alerts sent while the site
// was closed): the feed the price came from (f), the exchange's or our server's time for that price (x), when this page
// received it (g, when the feed sends no time of its own) and when the alert was shown (t). The delay compares two
// clocks, this device's and the exchange's or server's, so it is left out when they disagree by more than a little.
(() => {
  "use strict";
  const api = window.CPT, $ = id => document.getElementById(id);
  const log = $("alertLog"), btn = $("alertTest"), out = $("alertTestOut");
  if (!api || !log) return;
  const FEED = { BN: "Binance", CB: "Coinbase", KR: "Kraken" };
  const clock = t => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit", fractionalSecondDigits: 1 });
  const secs = ms => (ms < 10e3 ? (ms / 1000).toFixed(1) : Math.round(ms / 1000)) + " s";
  const lag = d => (d > -1000 && d < 6 * 3600e3 ? (d < 0 ? "under a second later (the two clocks differ slightly)" : secs(d) + " later") : "");

  function receipt(e) {
    const feed = FEED[e.f] || e.f || "", from = e.pressed || e.x || e.g;
    let s = "";
    if (from && e.t) {
      const src = e.pressed ? "you pressed the button at"
        : e.push ? (feed ? `our server read the ${feed} price at` : "our server sent it at")
        : e.x ? `${feed} price at` : `${feed} price reached this page at`;
      const own = e.x && !e.push && !e.pressed ? ` (${feed}'s clock)` : "";
      // A price that seems to reach the page more than a second before, or 5 s after, the exchange sent it means the
      // two clocks disagree, so no delay is shown. The server's clock can't be checked that way: that delay says whose.
      const skewed = e.x && e.g && !e.push && (e.g - e.x < -1000 || e.g - e.x > 5000);
      const d = skewed ? "" : lag(e.t - from);
      s = `Receipt: ${src} ${clock(from)}${own}, alert at ${clock(e.t)}, ${d ? d + (e.push ? " by this device's clock" : "") : "no delay shown because this device's clock disagrees with the other one"}.`;
    }
    if (e.push) s += " Sent while the site was closed.";
    else if (e.hidden) s += " The tab was in the background, where browsers slow pages down.";
    return s.trim();
  }

  api.renderLog = () => {
    const list = api.store.json("cpt_alertlog", []) || [];
    log.innerHTML = list.length
      ? list.slice(0, 8).map(e => {
        const r = receipt(e);
        return `<li><time datetime="${new Date(e.t).toISOString()}">${new Date(e.t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" })}</time> ${api.esc(e.msg)}${r ? ` <span class="muted">${api.esc(r)}</span>` : ""}</li>`;
      }).join("")
      : `<li class="muted">No alerts yet. Alerts that fire are listed here, each with a receipt.</li>`;
  };
  api.renderLog();

  /* ---------------- Home page: pick any coin, and see every saved alert in one list ---------------- */
  const pick = $("alCoin"), list = $("alertList");
  if (pick && list) {
    const { state, esc } = api, save = $("alSave"), price = $("al-alert"), now = $("alNow");
    const usd = v => api.fmtPrice(v, "USD"), name = c => (c.name === c.sym ? c.sym : `${c.name} (${c.sym})`);
    pick.innerHTML = [...state.coins.values()].filter(c => c.hasPage).sort((a, b) => a.rank - b.rank)
      .map(c => `<option value="${esc(c.sym)}">${esc(name(c))}</option>`).join("");
    const showNow = () => {
      const c = state.coins.get(pick.value), set = state.alerts[c.sym];
      now.textContent = `${c.sym} ${c.live ? `is at ${usd(c.price)} now.` : "is waiting for its live price."}${set ? ` A new alert replaces the one at ${usd(set)}.` : ""}`;
    };
    pick.addEventListener("change", () => {
      save.dataset.sym = pick.value;
      price.placeholder = `e.g. ${(state.coins.get(pick.value).price * 1.05).toPrecision(5)}`;
      showNow();
    });
    pick.dispatchEvent(new Event("change"));
    setInterval(() => { if (!document.hidden && !api.still()) showNow(); }, 3000);
    // assets/app.js calls this after any alert is saved, cleared or sent.
    api.renderAlerts = () => {
      const all = Object.entries(state.alerts);
      list.innerHTML = all.length ? all.map(([sym, t]) => {
        const c = state.coins.get(sym);
        return `<li><span><strong>${esc(c ? name(c) : sym)}</strong> at ${usd(t)}</span><button type="button" class="action-btn" data-action="clear-alert" data-sym="${esc(sym)}" aria-label="Remove the ${esc(sym)} alert">Remove</button></li>`;
      }).join("") : `<li class="muted">None yet. The alerts you save are listed here.</li>`;
      if (+price.value === +state.alerts[pick.value]) price.value = "";
      showNow();
    };
    api.renderAlerts();
    api.pushAlerts(); // an alert saved on an earlier visit gets the offer for alerts with the site closed
  }
  if (!btn || !out) return;

  /* ---------------- Self-test: sound, notification permission, then the server's push (if turned on here) ---------------- */
  const BLOCKED = "⚠️ Notifications: blocked for this site, so alerts can only beep and show inside the page. To fix it, tap the icon at the left of the address bar (a lock or ⓘ), open Permissions or Site settings, set Notifications to Allow, then reload this page. In Safari on a Mac: Safari, Settings, Websites, Notifications.";
  const line = text => { const li = document.createElement("li"); li.textContent = text; out.append(li); return li; };
  const done = () => { btn.disabled = false; btn.ariaBusy = null; };
  let waiting = null; // the phone test waiting for the server's alert: { li, t0, timer }

  // sw.js tells open pages when a pushed alert arrives; a test one ends the wait.
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", ev => {
    if (!ev.data || ev.data.type !== "cpt-push" || !ev.data.test || !waiting) return;
    const w = waiting;
    waiting = null;
    clearTimeout(w.timer);
    w.li.textContent = `✅ Alerts with the site closed: the test arrived ${secs((ev.data.shown || Date.now()) - w.t0)} after you pressed the button (our server checks prices once a minute). Its receipt is in the history below.`;
    done();
  });

  // assets/push.js holds the push sign-up; it is loaded only once an alert exists, so load it here if needed.
  const pushReady = () => new Promise(res => {
    if (api.pushTest) return res(true);
    const src = document.querySelector('meta[name="cpt-push"]')?.content;
    if (!src) return res(false);
    if (!document.querySelector(`script[src="${src}"]`)) document.head.append(Object.assign(document.createElement("script"), { src }));
    let n = 0;
    const iv = setInterval(() => { if (api.pushTest || ++n > 50) { clearInterval(iv); res(!!api.pushTest); } }, 100);
  });

  // Alerts sent while the site was closed wait in sw.js's notes until assets/push.js reads them, which it does only
  // once loaded: load it now that the history is open.
  if (api.store.get("cpt_push") === "1") pushReady();

  async function phoneTest(t0) {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      line("ℹ️ Alerts with the site closed: this browser can't receive them. On an iPhone or iPad, add this site to your Home Screen first and open it from there.");
      return done();
    }
    if (api.store.get("cpt_push") !== "1") {
      line("ℹ️ Alerts with the site closed: off in this browser. To turn them on, save a price alert and press “Also alert me when this site is closed”.");
      return done();
    }
    const li = line("⏳ Alerts with the site closed: asking our server for a test alert…");
    const status = (await pushReady()) ? await api.pushTest() : 0;
    if (status === 200) {
      li.textContent = "⏳ Alerts with the site closed: our server sends a test alert on its next check, within about a minute. You can close this page; the alert still comes.";
      waiting = {
        li, t0, timer: setTimeout(() => {
          waiting = null;
          li.textContent = "⚠️ Alerts with the site closed: the test didn't arrive within 100 seconds. Check that your device lets this browser show notifications (on Android: Settings, Apps, your browser, Notifications) and that battery saver isn't holding it back. If it comes later, its receipt shows in the history below.";
          done();
        }, 100e3)
      };
    } else {
      li.textContent = status === 429 ? "⚠️ Alerts with the site closed: too many tests just now. Try again in a minute."
        : `⚠️ Alerts with the site closed: couldn't reach our server just now${status ? ` (error ${status})` : ""}. Try again in a minute; your alerts still work while the home page or the coin's page is open.`;
      done();
    }
  }

  btn.addEventListener("click", async () => {
    const t0 = Date.now();
    btn.disabled = btn.ariaBusy = true;
    out.hidden = false;
    out.textContent = "";
    api.beep();
    line("🔊 Sound: played a short beep, the same sound alerts make. If you heard nothing, turn the volume up or switch off silent mode.");
    if (!("Notification" in window)) {
      line("⚠️ Notifications: this browser can't show them. On an iPhone or iPad, add this site to your Home Screen (Share, then Add to Home Screen) and open it from there.");
      return done();
    }
    let p = Notification.permission;
    if (p === "default") p = await Notification.requestPermission().catch(() => p);
    if (p === "denied") { line(BLOCKED); return done(); }
    if (p !== "granted") { line("⚠️ Notifications: not allowed yet. Press the button again and choose Allow."); return done(); }
    api.notify("Test alert", "Price alerts can reach you in this browser.", "test");
    if (api.logAlert) api.logAlert("Test alert", null, { pressed: t0 });
    line("✅ Notifications: allowed, and a test notification was shown. Its receipt is in the history below.");
    phoneTest(t0);
  });
})();
