// Runs in <head> before first paint so the colour theme never flashes: ?theme=, then the saved
// choice, then the device's light/dark setting (Light or Kali). Old theme names from before Nov 28
// (saved choices and widget embed codes) map to the nearest of the three themes.
(function () {
  var themes = ["light", "kali", "parrot"], old = { neon: "kali", slate: "kali", oled: "kali", green: "parrot" };
  var q = new URLSearchParams(location.search);
  var device = function () { return window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "kali"; };
  var t = (q.get("theme") || "").toLowerCase();
  // ?theme=auto (widgets): follow the visitor's light/dark setting.
  if (t === "auto") t = device();
  t = old[t] || t;
  var embed = /^\/embed\//.test(location.pathname) || q.get("embed") === "1";
  // A visitor's saved choice is for the site itself; widgets follow only their embed code.
  if (themes.indexOf(t) < 0 && !embed) {
    try { t = localStorage.getItem("cpt_theme"); } catch (e) { t = null; }
    t = old[t] || t;
  }
  // Widgets stay dark unless their embed code asks otherwise; pages follow the device.
  if (themes.indexOf(t) < 0) t = embed ? "kali" : device();
  document.documentElement.setAttribute("data-theme", t);
  // Pop-out ticker buttons show only where Document Picture-in-Picture exists. Decided here, before the first paint,
  // so revealing them can't push the page down (it did at tablet widths when app.js unhid them later).
  if (!embed && "documentPictureInPicture" in window) document.documentElement.classList.add("has-pip");
  // A skipped cross-document view transition rejects its promises; handle them (see app.js, pageswap).
  addEventListener("pagereveal", function (e) { var v = e.viewTransition; if (v) [v.ready, v.finished, v.updateCallbackDone].forEach(function (p) { if (p) p.catch(function () {}); }); });
})();
