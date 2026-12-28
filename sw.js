// CryptoPriceTicker service worker: makes the site installable and usable offline.
// Strategy is network-first for everything, so visitors always get the latest deploy;
// the cache is only a fallback when the network is unavailable. Exchange APIs are never cached.
const CACHE = "cpt-v4";
const CORE = ["/", "/assets/app.min.css?v=94a12561ad", "/assets/app.min.js?v=cf1821af03", "/assets/coins.min.js?v=034f4e3298", "/favicon.svg", "/brand/mark.svg", "/site.webmanifest"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== PUSH_NOTES).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Site assets carry a content hash (?v=…), so every release caches new copies. Once a new version
// of a file is stored, drop its older copies: the cache stays one release deep instead of growing.
const isAsset = url => url.pathname.startsWith("/assets/") && url.search;
// Pages (not the home page, assets or images, which are a fixed set): keep the newest MAX_PAGES (cache.keys()
// lists entries oldest first) so the cache can't grow with every page a visitor opens. Addresses with a query (?utm=…, ?c=…) are not stored: they would be duplicate copies.
const MAX_PAGES = 30;
const trimPages = cache => cache.keys().then(keys => {
  const pages = keys.map(k => [k, new URL(k.url).pathname]).filter(([, p]) => p !== "/" && (p.endsWith("/") || !/\.\w+$/.test(p))).map(([k]) => k);
  return Promise.all(pages.slice(0, Math.max(0, pages.length - MAX_PAGES)).map(k => cache.delete(k)));
});
const pruneOld = (cache, url) => cache.keys().then(keys => Promise.all(
  keys.filter(k => { const u = new URL(k.url); return u.pathname === url.pathname && u.search !== url.search; }).map(k => cache.delete(k))
));

// A tapped alert opens the page it carries (a coin page): a tab already on that page is focused and moved there,
// otherwise a new one opens (a tab on another page is left alone). Only addresses on this site.
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  // Only tabs this worker controls can be moved; the move to the same page only changes the #, which the page reads.
  event.waitUntil(self.clients.matchAll({ type: "window" }).then(list => {
    const tab = list.find(w => new URL(w.url).pathname === url.pathname);
    if (!tab) return self.clients.openWindow(url.href);
    return tab.focus().then(w => (url.hash && w ? w.navigate(url.href).catch(() => w) : w), () => self.clients.openWindow(url.href));
  }));
});

// Price alerts sent while the site is closed (scripts/alerts-worker): show them like the open page does, and note each
// one so assets/push.js can take it off this browser's alert list next time the site opens.
const PUSH_NOTES = "cpt-push";
self.addEventListener("push", event => {
  let m = {};
  try { m = event.data ? event.data.json() : {}; } catch (e) { /* not JSON */ }
  const sym = /^[A-Z0-9]{1,12}$/.test(m.sym || "") ? m.sym : "";
  const url = typeof m.url === "string" && m.url.startsWith("/") && !m.url.startsWith("//") ? m.url : "/";
  const test = m.test === 1;
  // The receipt: when the server read the price, which exchange it came from, and when this device showed it.
  const receipt = { at: Number(m.at) > 0 ? Number(m.at) : 0, feed: /^[A-Za-z]{1,20}$/.test(m.feed || "") ? m.feed : "", shown: Date.now() };
  const note = (sym && Number(m.target) > 0) || test ? caches.open(PUSH_NOTES).then(async cache => {
    const old = await cache.match("/__push-fired").then(r => (r ? r.json() : []), () => []);
    await cache.put("/__push-fired", new Response(JSON.stringify(old.concat({ sym, target: Number(m.target) || 0, test, ...receipt }).slice(-50))));
  }).catch(() => {}) : Promise.resolve();
  // Open pages take the sent alert off their list and log its receipt now (assets/push.js, assets/receipts.js).
  const tell = note.then(() => self.clients.matchAll({ type: "window" })).then(list => list.forEach(w => w.postMessage({ type: "cpt-push", test, shown: receipt.shown })));
  event.waitUntil(Promise.all([tell, self.registration.showNotification(String(m.title || "Price alert").slice(0, 120), {
    body: String(m.body || "").slice(0, 200), tag: sym || "alert", icon: "/icon-192.png", badge: "/icon-192.png", data: { url }
  })]));
});

self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  // /push is the alert sign-up endpoint (functions/push.js): never cached, always the network.
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/embed/") || url.pathname === "/push") return;
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && res.type === "basic" && (isAsset(url) || !url.search || req.mode !== "navigate")) {
          const copy = res.clone();
          event.waitUntil(caches.open(CACHE).then(cache => cache.put(req, copy).then(() => (isAsset(url) ? pruneOld(cache, url) : trimPages(cache)))).catch(() => {}));
        }
        return res;
      })
      // Offline: the cached copy; for assets any cached version (an older cached page may ask for
      // a pruned one); for pages the same page without its query, else the cached home page.
      .catch(() => caches.match(req)
        .then(hit => hit || (isAsset(url) || req.mode === "navigate" ? caches.match(req, { ignoreSearch: true }) : undefined))
        .then(hit => hit || (req.mode === "navigate" ? caches.match("/") : Response.error())))
  );
});
