// CryptoPriceTicker.com: price alerts that reach this device when the site is closed (Web Push).
// Loaded by assets/app.js (pushAlerts) once a price alert exists, on the home page and coin pages. After an alert is
// saved, and in the coin quick view, the line under the alert box (.push-line) offers "Also alert me when this site
// is closed"; once turned on it keeps the server's copy of this browser's alerts in step (functions/push.js) and the
// cron Worker (scripts/alerts-worker) sends the ones that cross. What leaves the browser: the push address the browser
// makes, and each alert's coin and USD price. A sent alert comes off this browser's list (sw.js notes it).
(() => {
  const CPT = window.CPT;
  if (!CPT || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
  const ON = "cpt_push", isOn = () => CPT.store.get(ON) === "1" && Notification.permission === "granted";
  const MAX = 20; // functions/push.js takes up to 20 alerts per browser
  let key = null;
  const getKey = async () => {
    if (key !== null) return key;
    try { const r = await fetch("/push"); key = r.status === 200 ? (await r.json()).key || "" : ""; } catch (e) { key = ""; }
    return key;
  };
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  // dir: the side of the alert the live price is on now (just after a save), so an alert that crosses before the
  // server's next check still fires. A coin still showing its build-time snapshot sends none.
  const list = () => Object.entries(CPT.state.alerts).map(([sym, t]) => {
    const target = Number(t), c = CPT.state.coins.get(sym);
    return c && c.live && c.price > 0 && c.price !== target ? { sym, target, dir: c.price < target ? "up" : "down" } : { sym, target };
  }).filter(a => a.target > 0).slice(0, MAX);
  const timeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);

  async function subscription(create) {
    const reg = await timeout(navigator.serviceWorker.ready, 8000);
    let sub = await reg.pushManager.getSubscription();
    // Signed up with an older site key: the push service would refuse every alert, so sign up again.
    if (sub && create && CPT.store.get("cpt_push_key") !== key) { await sub.unsubscribe().catch(() => {}); sub = null; }
    if (!sub && create) {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
      CPT.store.set("cpt_push_key", key);
    }
    return sub;
  }
  async function send(sub, alerts) {
    const r = await fetch("/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sub: sub.toJSON(), alerts }) });
    if (!r.ok) throw new Error("push " + r.status);
  }
  // Alerts the server already sent come off this browser's list first (unless "Keep price alerts"), so a sync
  // never sends them back. Resolves true when the server has this browser's list.
  let syncing = Promise.resolve(true);
  const sync = () => (syncing = syncing.then(async () => {
    if (!isOn() || !(await getKey())) return false;
    await clearFired();
    await send(await subscription(true), list());
    return true;
  }).catch(() => false));

  async function turnOn() {
    if ((await Notification.requestPermission()) !== "granted") { CPT.showToast("Notifications are blocked for this site in your browser settings."); return render(); }
    CPT.store.set(ON, "1");
    if (await sync()) CPT.showToast("📱 Your price alerts now reach this device even with the site closed.");
    else { CPT.store.set(ON, "0"); CPT.showToast("Couldn't turn this on right now. Your alerts still work while the home page or the coin's page is open."); }
    render();
  }
  async function turnOff() {
    CPT.store.set(ON, "0");
    try {
      const sub = await subscription(false);
      if (sub) { await send(sub, []).catch(() => {}); await sub.unsubscribe(); }
    } catch (e) { /* nothing stored, or already gone */ }
    CPT.showToast("Alerts now work only while the home page or the coin's page is open.");
    render();
  }

  // The line under each alert box (.push-line) starts as "Kept in this browser…". Once the coin has an alert it offers
  // alerts with the site closed. It sits in the quick view or in a coin page's closed alert box, so nothing below it
  // moves as a page loads.
  async function render() {
    const lines = document.querySelectorAll(".push-line");
    if (!lines.length || !(await getKey())) return;
    const on = isOn();
    lines.forEach(el => {
      const sym = el.dataset.sym, btn = document.createElement("button");
      btn.type = "button";
      btn.className = on ? "link-btn" : "action-btn btn-accent";
      if (on) {
        el.textContent = "📱 Also sent to this device when the site is closed. ";
        btn.textContent = "Turn off";
        btn.addEventListener("click", turnOff);
        el.append(btn);
      } else if (Notification.permission === "denied") {
        el.textContent = "Your browser blocks notifications from this site, so alerts only beep and show on the page while it is open. Allow them in the browser's site settings.";
      } else if (sym ? CPT.state.alerts[sym] : Object.keys(CPT.state.alerts).length) { // no coin: the home page's list
        el.textContent = "";
        btn.textContent = "📱 Also alert me when this site is closed";
        btn.addEventListener("click", turnOn);
        el.append(btn, " Sends this browser's push address and alerts (coin and price) to our server, which checks prices every minute. No account, no email.");
      } else el.textContent = "Kept in this browser. Works while the home page or the coin's page is open.";
    });
  }

  async function clearFired() {
    try {
      const cache = await caches.open("cpt-push"), res = await cache.match("/__push-fired");
      if (!res) return;
      await cache.delete("/__push-fired");
      const fired = await res.json();
      // Into the alert history, with its receipt (assets/receipts.js).
      for (const f of fired) CPT.logAlert?.(f.test ? "Test alert from our server" : `${f.sym} crossed $${f.target}`, f.sym, { f: f.feed, x: f.at, t: f.shown, push: 1 });
      if (CPT.store.get("cpt_alert_repeat") === "1") return;
      for (const f of fired) if (!f.test && Number(CPT.state.alerts[f.sym]) === f.target) CPT.setAlert(f.sym, 0);
    } catch (e) { /* no note */ }
  }
  // A push that arrives while a page is open (sw.js tells open pages): take the alert off now.
  navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.type === "cpt-push") clearFired(); });

  // Self-test (assets/receipts.js): the server sends one test alert on its next check. Resolves to its HTTP status, or 0.
  CPT.pushTest = async () => {
    try {
      if (!isOn() || !(await getKey())) return 0;
      const sub = await subscription(true);
      return (await fetch("/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sub: sub.toJSON(), test: 1 }) })).status;
    } catch (e) { return 0; }
  };

  // assets/app.js calls this after an alert changes (changed: the visitor saved or cleared one) or a box is drawn.
  CPT.pushUi = changed => { render(); if (changed) sync(); };
  (async () => {
    await getKey();
    if (isOn()) await sync();
    render();
  })();
})();
