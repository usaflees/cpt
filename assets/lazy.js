/* CryptoPriceTicker.com — opens and loads a coin page's folded tools, and loads the home page's claim box.
 *
 * Each tool is a closed <details class="fold" data-lazy-script="/assets/<name>.js?v=…"> (scripts/build-coin-pages.mjs), so
 * the first load of a coin page skips the code of the spike check, investment calculator, price at a minute, slippage,
 * order book, buyers and sellers, busy hours and claim check (about 26 KB gzip). A tool's script loads when its fold
 * opens. A section with the same attribute (the claim box on the home page) loads within 600 px of the screen, or on a
 * tap or focus inside it. A form submitted before its script arrives waits for it and then runs as usual.
 *
 * Any link to an id inside a closed fold opens the fold and lands on it: the tool bar, the home page's tools, a shared
 * link. data-lazy-hash is the start of one more address that does the same (#from-alert after a price alert, #at=… for
 * a minute). Without IntersectionObserver the sections load straight away.
 */
(function () {
  "use strict";
  const boxes = Array.from(document.querySelectorAll("[data-lazy-script]"));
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
  const near = b => load(b).catch(() => {});
  // Open every closed box around the target of a link; answers with the target.
  function reveal(hash) {
    let el = null;
    try { el = document.querySelector(hash); } catch (e) { /* "#at=…" is no selector */ }
    if (!el) el = boxes.find(b => { const h = b.getAttribute("data-lazy-hash"); return h && hash.startsWith(h); });
    for (let d = el && el.closest("main details"); d; d = d.parentElement.closest("details")) d.open = true;
    const inner = el && el.matches("section, p") ? el.querySelectorAll("details.fold") : []; // a link to a section that is one closed box
    if (inner.length === 1) inner[0].open = true;
    return el;
  }
  const byHash = () => { if (location.hash) reveal(location.hash); boxes.forEach(b => { if (wanted(b)) near(b); }); };

  boxes.forEach(box => {
    // A submit before the script is in: hold it, load, then submit again for the box's own handler.
    // A form whose own script loads up front (data-lazy-skip, like the price list inside the Time Machine box) is left alone.
    box.querySelectorAll("form:not([data-lazy-skip])").forEach(form => form.addEventListener("submit", e => {
      if (ran.has(box)) return;
      e.preventDefault();
      load(box).then(() => form.requestSubmit()).catch(() => {});
    }));
    // A closed fold loads nothing, not even while Tab passes over its heading.
    ["focusin", "pointerdown"].forEach(ev => box.addEventListener(ev, () => { if (box.open !== false) near(box); }, { passive: true }));
    box.addEventListener("toggle", () => { if (box.open) near(box); });
  });

  byHash();
  addEventListener("hashchange", byHash);
  // The same link tapped again changes no address, so open its box here too.
  document.addEventListener("click", e => { const a = e.target.closest('a[href^="#"]'); if (a) reveal(a.getAttribute("href")); });
  // Arriving on a link into a closed box: the browser looked for the place before the box was open, so go there now,
  // and once more when the boxes above have their figures, unless the visitor has scrolled.
  const target = location.hash && reveal(location.hash);
  if (target && target.closest("details.fold")) {
    const go = [0, 600].map(ms => setTimeout(() => target.scrollIntoView(), ms));
    ["wheel", "touchstart", "keydown"].forEach(ev => addEventListener(ev, () => go.forEach(clearTimeout), { once: true, passive: true }));
  }
  const open = boxes.filter(b => b.open === undefined); // sections, not folds
  if (!("IntersectionObserver" in window)) { open.forEach(near); return; }
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); near(e.target); } }), { rootMargin: "600px 0px" });
  open.forEach(b => io.observe(b));
})();
