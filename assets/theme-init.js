// Runs in <head> before first paint so the colour theme never flashes: ?theme=, then the saved
// choice, then the device's light/dark setting (Light or Neon). Two themes since Dec 6, built from the /brand/ kit; every older theme name
// (saved choices and widget embed codes: kali, parrot, slate, oled, green) maps to Neon.
(function () {
  var themes = ["light", "neon"], old = { kali: "neon", parrot: "neon", slate: "neon", oled: "neon", green: "neon" };
  var q = new URLSearchParams(location.search);
  var device = function () { return window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "neon"; };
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
  if (themes.indexOf(t) < 0) t = embed ? "neon" : device();
  document.documentElement.setAttribute("data-theme", t);
  // Pop-out ticker buttons show only where Document Picture-in-Picture exists. Decided here, before the first paint,
  // so revealing them can't push the page down (it did at tablet widths when app.js unhid them later).
  if (!embed && "documentPictureInPicture" in window) document.documentElement.classList.add("has-pip");
  // A skipped cross-document view transition rejects its promises; handle them (see app.js, pageswap).
  addEventListener("pagereveal", function (e) { var v = e.viewTransition; if (v) [v.ready, v.finished, v.updateCallbackDone].forEach(function (p) { if (p) p.catch(function () {}); }); });
})();
