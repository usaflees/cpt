# CryptoPriceTicker.com: notes for Claude

Static site on Cloudflare Pages, deployed from `main` (repo root; no build on Cloudflare's side). The repo is **public** until the
owner makes it private. A public mirror, `usaflees/CryptoPriceTicker`, waits on a deploy key (DECISIONS 2026-11-23, 2026-11-30).
New session? Run `node scripts/kb.mjs` (open owner actions, next builds, facts due for a re-check), then read
`docs/knowledge/HANDOFF.md`. Everything else is indexed in `docs/knowledge/README.md`. Model, effort and prompting:
`docs/knowledge/CLAUDE-MODEL.md`. Sessions, Duet threads and the feature recipe: `docs/knowledge/CLAUDE-CODE-WORKFLOW.md`.

## Goals, in priority order (details in the linked file)
1. **Get indexed and ranked:** `docs/INDEXING-PLAN.md`. Google had indexed only the home page (Search Console, 12 Nov) of now 154
   URLs, so add no new URL families until it catches up.
2. **Keep the live site correct and fast:** nothing merges without a green Site checks run on its last commit.
3. **Unique, verifiable data features** users can't get free elsewhere: `docs/QUEUE.md` "Ready". Prefer work that needs no owner step.
4. **Revenue only after AdSense approves:** `docs/NEWS-AND-MONETIZATION.md` §6–7.
5. **Low usage:** at most three threads, never two on the same files; durable lessons go in `docs/knowledge/facts.jsonl`, not chat.

Backlinks: none was earned by today's site. Never buy links, answer the spam sites or disavow by default; rules in `docs/BACKLINKS.md`.

## Check your work
- Quick, after a change: `node scripts/build-coin-pages.mjs && node scripts/seo-lint.mjs` (0 errors) and `node tests/links.mjs`.
- Full QA, once at the end: `bash tests/run.sh` (or `bash tests/run.sh <preview-url>`). Must end with `QA PASSED`; setup for axe-core
  and acorn is in the headers of `tests/axe.cjs` and `tests/minify.cjs`. No browser or exchange access? See the workflow guide, section 1.
- Don't re-run checks that passed. For a bug that's hard to reproduce or a risky change, check as much as you need.
- SEO work: `node scripts/seo-audit.mjs` before and after (a report; seo-lint is the gate).
- Learned something durable? Add a line to `docs/knowledge/facts.jsonl` (format: header of `scripts/kb.mjs`), run
  `node scripts/kb.mjs --write`, commit both.
- Going live: `.claude/skills/go-live/SKILL.md`. It covers the production check; IndexNow is sent by CI.

## Keep sessions cheap (Pro plan usage)
- `tests/run.sh`, `scripts/weekly-refresh.sh` and `tests/wait-deploy.sh <url>` print one line per check: use them instead of polling, and
  open a log only for a FAIL.
- Don't read generated or large files whole (`coin/`, `sector/`, `content/coin-stats.json`, `og/`, `brand/`,
  `docs/knowledge/research/`): grep, or read only the lines you need.
- Default effort `medium`; `high` or `xhigh` for audits, redesigns and hard bugs.
- Scripts reject unknown flags; read a script's header comment instead of trying `--help`.

## Where the code misleads
- Generated: `coin/`, `sector/`, `compare/`, `convert/`, `heatmap/`, `market/`, the sitemaps, `updates.xml`, `_redirects`, the header and menu of every page (from `scripts/lib/nav.mjs`), the `weekly-moves` block in
  `race/index.html`, and in `index.html` the `tableBody` rows and every block between `<name>:start` and `<name>:end` comments (`coin-index`, `sector-index`, `compare-index`, `bell-brief`, `claim-check`,
  `week-fact`, `tools`). Edit `scripts/build-coin-pages.mjs`, `scripts/lib/` or `content/*.json`, then rebuild.
- Adding or renaming a generated file or block: `scripts/classify-change.mjs` must know it, or the weekly data refresh stops. The
  workflow guide lists the other files that read it.
- `assets/app.css` is layered: later sections override earlier ones. Add changes in the matching late section and check all three
  themes (Light, Kali style, Parrot style) at 320 and 375 px first, then desktop.
- Strict CSP: no `on*` attributes and no inline scripts except the theme script the build inlines (allowed by its hash).
  Wire UI through `data-action` and the `actions` map in `assets/app.js`.
- Icons: `ico("name")` from `assets/icons.svg`, always with a visible label, no emoji in buttons, menus or headings. One icon, one meaning.
- Pages load generated `*.min.css` and `*.min.js` with a content hash (`?v=…`): edit the normal file in `assets/`, then rebuild. seo-lint
  enforces size budgets (0.2 KB left in app.js, 0.3 KB in app.css) and a CSP origin allowlist.
- Widgets (`/embed/`) run in narrow iframes: phone-width rules for the site must be scoped to `body:not(.is-embed)`.
- Prices start as a build-time snapshot (`is-stale`) and go live in the browser. Don't put opacity on the largest
  element, and reserve space for anything JavaScript fills in (layout shift).
- `scripts/`, `tests/`, `_headers`, `.github/`, `assets/app.*`, `CLAUDE.md` are off-limits to automated builds and the data refresh
  (enforced by `seo-lint --base` on `claude/seo-*` branches and by `classify-change`).
- Workflows are linted (seo-lint section 3c): SHA-pinned `actions/*` only, two allowed secrets, no `${{ }}` inside `run:`, write access
  only in the `publish` jobs. Who can publish and why: `docs/knowledge/ACCESS.md`.

## Decisions (reasons in docs/knowledge/DECISIONS.md)
- No live prices or dates in titles ("Today" is fine); titles ≤ 60, descriptions ≤ 160 (seo-lint enforces).
- Keep searchers' words ("price today in USD", "<sector> list by market cap", "slippage", "order book") when editing; targets per page
  type: `docs/knowledge/research/reports/Keyword targets vs competitors.md`.
- No FAQ/Product/Dataset markup, no AI filler text, no per-currency or price-prediction pages. Widget credit links are brand-only and `nofollow`.
- No fake data: show "—" or a placeholder until real data arrives.
- Look: teal brand, exactly three themes, no purple as a main colour. A new look needs the owner's pick of a mockup first.
- Never commit telemetry, search queries, analytics or personal data; they belong in the private `usaflees/cpt-telemetry`.
- Sitemap `lastmod` changes only when content changes.

## Working style
- Do what was asked, with the fewest changed lines that do it well. List other work worth doing at the end and leave it alone.
- Keep going when a step doesn't need the owner. Ask first before anything destructive or outside this repository: deleting data,
  force-pushing, public posts, spending, account or Cloudflare settings.
- Merging to `main` deploys the live site: only for changes the owner asked to have live.
- Say "done" only for what a command showed. Name what you didn't check.
- End every run with three headings: **Blocked on owner**, **Changed**, **Found**.
