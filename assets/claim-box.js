/* CryptoPriceTicker.com — Claim Check box (coin pages and the home page).
 *
 * The visitor pastes a claim about a past price move. assets/claim.js (the same parser and evaluator the /mcp tool
 * check_price_claim uses) reads it here first, so a claim it can't read is answered at once with what was
 * understood. A claim it can read goes to /mcp, which checks it against the stored daily closes and answers with
 * the closes, dates and exchange; nothing is computed from live prices. lazy.js loads this file when the box comes
 * near the screen (section data-lazy-script); this file loads assets/claim.js (data-core, hashed by the build) when the
 * claim field gets focus or a claim is sent.
 * The answer's rows are hidden until the first Check, which shows them with "—" at once: the page moves under the
 * visitor's own tap, and the answer then fills the rows without moving anything.
 */
(function () {
  "use strict";
  const box = document.getElementById("claim");
  const form = document.getElementById("claimForm");
  if (!box || !form) return;
  const $ = id => document.getElementById(id);
  const input = $("claimText"), btn = form.querySelector("button");
  const pageSym = box.getAttribute("data-sym") || null;
  const VERDICT_CLASS = { true: "is-true", false: "is-false", depends: "is-depends", cant_check: "is-cant" };

  // The parser (about 9 KB gzip) loads only once the visitor focuses the claim box or sends a claim.
  let core = null;
  const getCore = () => core || (core = new Promise((ok, fail) => {
    if (window.CPTClaim) return ok(window.CPTClaim);
    const s = document.createElement("script");
    s.src = box.getAttribute("data-core");
    s.onload = () => (window.CPTClaim ? ok(window.CPTClaim) : fail(new Error("claim core")));
    s.onerror = () => { core = null; s.remove(); fail(new Error("claim core")); }; // the next try loads it again
    document.head.appendChild(s);
  }));
  input.addEventListener("focus", () => { getCore().catch(() => {}); });
  if (document.activeElement === input) getCore().catch(() => {});

  const coins = () => (Array.isArray(window.CPT_COINS) ? window.CPT_COINS.map(c => ({ sym: c.sym, name: c.name })) : []);
  const set = (id, text) => { $(id).textContent = text; };
  const coinName = sym => { const c = sym && coins().find(x => x.sym === sym); return c ? `${c.name} (${c.sym})` : sym || "—"; };

  function readAs(C, u) {
    if (!u) return "—";
    const parts = [u.coin ? coinName(u.coin) + (u.coin_from === "page" ? ", this page's coin" : "") : "no coin"];
    if (u.claim) parts.push(u.claim);
    else if (u.change_pct !== null) parts.push(`${u.direction || "up or down?"} ${Array.isArray(u.change_pct) ? u.change_pct.join("–") : u.change_pct}%`);
    if (u.period && u.period.label) parts.push(`${u.period.label} (${C.nice(u.period.start)} to ${C.nice(u.period.end)} close)`);
    return "Read as: " + parts.join(" · ");
  }
  const reveal = () => ["claimVerdict", "claimTable", "claimRange"].forEach(id => { $(id).hidden = false; });
  function show(C, r) {
    const v = $("claimVerdict");
    v.className = "claim-verdict " + (VERDICT_CLASS[r.verdict] || "");
    v.textContent = r.verdict_text;
    set("claimRead", r.verdict === "cant_check" ? `${readAs(C, r.understood)}. Can't check: ${r.reason}.` : readAs(C, r.understood));
    const b = r.basis;
    const fall = r.understood && r.understood.kind === "never_fell";
    set("claimStart", b ? `${C.fmtUsd(b.start.close)} on ${C.nice(b.start.date)}` : "—");
    set("claimEnd", b ? `${C.fmtUsd(b.end.close)} on ${C.nice(b.end.date)}` : "—");
    set("claimMetricName", fall ? "Largest fall" : "Change");
    set("claimMetric", !b ? "—" : fall ? (b.largest_fall.pct > 0 ? `${b.largest_fall.pct.toFixed(1)}%, ${C.nice(b.largest_fall.from)} to ${C.nice(b.largest_fall.to)}` : "none (never closed below an earlier close)") : C.fmtPct(b.change_pct));
    set("claimSource", b ? `${b.exchange} ${b.pair}, daily closes (UTC)` : "—");
    const sd = r.start_dates;
    const show1 = x => (fall ? x.toFixed(1) + "%" : C.fmtPct(x));
    set("claimRange", sd && sd.count > 1
      ? `Cherry-pick check: starting on any day from ${C.nice(sd.from)} to ${C.nice(sd.to)} instead, the ${fall ? "largest fall" : "change"} ranged from ${show1(sd.min.pct)} (${C.nice(sd.min.date)}) to ${show1(sd.max.pct)} (${C.nice(sd.max.date)}); the claim holds for ${sd.holds} of ${sd.count} start dates.`
      : "Cherry-pick check: —");
  }
  function pending(C, parsed) {
    const v = $("claimVerdict");
    v.className = "claim-verdict";
    v.textContent = "Checking…";
    set("claimRead", readAs(C, parsed.understood));
    ["claimStart", "claimEnd", "claimMetric", "claimSource"].forEach(id => set(id, "—"));
    set("claimRange", "Cherry-pick check: —");
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    reveal();
    let C;
    try { C = await getCore(); } catch (err) { set("claimRead", "The checker didn't load; reload the page and try again."); return; }
    const text = input.value.trim();
    const parsed = C.parseClaim(text, coins(), pageSym);
    if (!parsed.ok) { show(C, C.evaluate(parsed, null, null)); return; } // answered here: nothing to look up
    pending(C, parsed);
    btn.disabled = btn.ariaBusy = true;
    try {
      const res = await fetch("/mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "check_price_claim", arguments: pageSym ? { claim: text, symbol: pageSym } : { claim: text } } })
      });
      const j = await res.json();
      const r = j && j.result && j.result.structuredContent;
      if (!r || r.error || !r.verdict) throw new Error((j && j.error && j.error.message) || (r && r.error) || "no answer");
      show(C, r);
    } catch (err) {
      const v = $("claimVerdict");
      v.className = "claim-verdict is-cant";
      v.textContent = "No answer";
      set("claimRead", "The check didn't answer just now (the site may be busy). Try again in a minute.");
    } finally { btn.disabled = false; btn.ariaBusy = null; }
  });
})();
