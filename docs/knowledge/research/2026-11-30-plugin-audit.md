# Plugin audit of the live site (30 Nov 2026)

The owner asked for a scan with every newly installed plugin, a plan, and the fixes. Measured on
https://cryptopriceticker.com (main 22fbd4c5 plus the 30 Nov data refresh) from a cloud session in headless Chromium.

## Plugins installed (12) and what each is for here
| Plugin | Use on this site |
| --- | --- |
| ui-design-review (UXKIN) | Rendered UI review and polish. Used below. UXKIN examples need a sign-in; not needed |
| cloudflare (web-perf, workers, wrangler…) | Lighthouse / Core Web Vitals audit (used below); Workers guidance if the site moves to Workers |
| audit-suite (10 lenses, web-design-guidelines) | Plan and code audits; web-interface checklist used below |
| frontend-design, design, dashboard-design | Design system and future redesigns (STRATEGY decision 3); nothing to build today |
| superpowers | Process: plans, verification, code review before merge |
| engineering, data | Code review, testing strategy; data exploration for the refresh files |
| finance, operations, pdf-viewer | No use on this site |

## What was measured
- **Rendered checklist (ui-review):** 6 pages (/, /coin/btc/, /market/, /widgets/, /sector/ai/, /convert/) × 375,
  768, 1440 px × dark (kali) and light. No sideways scrolling, no console errors, every image has alt text, every
  tab stop tested shows a focus indicator (the search box's border fades in over 0.15 s). The horizontal chip rows
  on the home page are deliberate scrollers.
- **Lighthouse 12.8 mobile:** home performance 87, accessibility, best practices and SEO 100: FCP 1.5 s, LCP 2.1 s,
  CLS 0, **TBT 470 ms**. /coin/btc/ performance 98 (TBT 150 ms). On the home page, gtag.js (GA4, 185 KB) blocked
  the main thread for 313 ms; app.js 268 ms scripting; "unused JavaScript" 77 KB.
- **Defect found:** the liquidations box's "$2.19M in the last minute" line was cut off at 375 px (4 px too wide),
  which also made `tests/liq.cjs` and so `bash tests/run.sh` fail on main.

## Done in this pass
- Liquidations: on phones the sub-line wraps with two lines reserved, so nothing is cut off and the box keeps
  its height when it fills (`assets/liq.css`). `tests/liq.cjs` passes again.

## Plan: what's next, in order
1. **Owner decision: when GA4 loads.** gtag.js already waits for `load` plus idle, yet it still costs 313 ms of
   blocking in Lighthouse and competes with the first taps. Options: (a) keep as is; (b) load it on the first
   scroll, tap or key press, or after 8 s, whichever comes first (lab TBT drops to ~150 ms; visits that leave
   within 8 s without touching the page aren't counted); (c) load it only after "Accept" (Consent Mode basic: no
   cookieless pings). Queued under "Waiting on the owner".
2. **Build step with JS minification** (readiness note §6.1): app.js ships unminified (~11 KB of savings by
   Lighthouse's count) and is at 125.4 of its 126 KB budget; minifying would give every at-budget file room
   before more features. Needs the owner's OK to add a build dependency.
3. **Widget-only bundle** (already first in QUEUE "Ready").
4. Not worth acting on: legacy-JS and cache-TTL findings point at Cloudflare's own beacon; the coin sprite is
   versioned but cached for a week, which costs ~9 KB a week per returning visitor.
