/* CryptoPriceTicker.com — loads a coin page's lower boxes only when the visitor gets near them.
 *
 * Each box's <section> carries data-lazy-script="/assets/<name>.js?v=…" (scripts/build-coin-pages.mjs), so the
 * first load of a coin page skips the spike check, Time Machine, link-to-a-moment, big-order cost, walls,
 * buyers-vs-sellers and hourly-moves code (about 26 KB gzip). A box's script loads once its section is within 600 px of the screen, on a tap
 * or focus inside it, or at once when the address points into it. A form submitted before its script arrives
 * waits for it and then runs as usual. data-lazy-hash is the start of one more address that loads the box at
 * once (#from-alert brings the buyers-vs-sellers box into view after a price alert; #at=… opens the
 * link-to-a-moment box on a minute). Without IntersectionObserver
 * every box loads straight away, as before.
 */
(function () {
  "use strict";
  const boxes = Array.from(document.querySelectorAll("[data-lazy-script]"));
  if (!boxes.length) return;
  const ready = new Map(); // section -> Promise that settles when its script has run
  const ran = new WeakSet(); // sections whose script has run

  function load(box) {
    if (!ready.has(box)) {
      ready.set(box, new Promise((ok, fail) => {
        const s = document.createElement("script");
        s.src = box.getAttribute("data-lazy-script");
        s.onload = () => { ran.add(box); ok(); };
        s.onerror = () => { ready.delete(box); s.remove(); fail(); }; // a later scroll or tap tries again
        document.head.appendChild(s);
      }));
    }
    return ready.get(box);
  }

  const wanted = box => {
    const h = location.hash;
    if (!h) return false;
    const start = box.getAttribute("data-lazy-hash");
    if (start && h.startsWith(start)) return true;
    try { return !!box.querySelector(h) || box.matches(h); } catch (e) { return false; }
  };
  const byHash = () => boxes.forEach(b => { if (wanted(b)) load(b).catch(() => {}); });

  boxes.forEach(box => {
    // A submit before the script is in: hold it, load, then submit again for the box's own handler.
    // A form whose own script loads up front (data-lazy-skip, like the price list inside the Time Machine box) is left alone.
    box.querySelectorAll("form:not([data-lazy-skip])").forEach(form => form.addEventListener("submit", e => {
      if (ran.has(box)) return;
      e.preventDefault();
      load(box).then(() => form.requestSubmit()).catch(() => {});
    }));
    ["focusin", "pointerdown"].forEach(ev => box.addEventListener(ev, () => { load(box).catch(() => {}); }, { passive: true }));
  });

  byHash();
  addEventListener("hashchange", byHash);
  if (!("IntersectionObserver" in window)) { boxes.forEach(b => load(b).catch(() => {})); return; }
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { io.unobserve(e.target); load(e.target).catch(() => {}); }
  }), { rootMargin: "600px 0px" });
  boxes.forEach(b => io.observe(b));
})();
