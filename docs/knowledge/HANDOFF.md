# Handoff: start here in a new session (updated 2026-12-27)

Everything earlier sessions produced is in this repo; nothing should live only in a chat. This is the short version: what the
owner wants, where things stand, what's blocked. The session-by-session log that used to be here (Nov 4 to Dec 2) is in git
history (`git show f440da148:docs/knowledge/HANDOFF.md`); what it taught is in `DECISIONS.md`, `facts.jsonl` and the
[history review](research/2026-12-27-history-review.md).

## Read first (only as far as the task needs)
1. `CLAUDE.md`: checks, traps in the code, decisions, working style.
2. [STATE.md](STATE.md): what's live, measurements, open owner actions, known trade-offs.
3. [../QUEUE.md](../QUEUE.md): what to build next, ranked. `../STRATEGY.md` holds the longer roadmap.
4. [DECISIONS.md](DECISIONS.md) before changing SEO, content, data, analytics or design; [PLAYBOOK.md](PLAYBOOK.md) for how.
5. [CLAUDE-MODEL.md](CLAUDE-MODEL.md) for effort and prompting; [CLAUDE-CODE-WORKFLOW.md](CLAUDE-CODE-WORKFLOW.md) for sessions and shipping.

## What the owner wants
- **Real features for visitors,** and visibility in search. Original ideas over copies of what the big price sites have.
- **Ship what passes.** For site changes the owner asked for, "put it live if it passes" is the usual rule (said again on 20 and 26 Dec).
  Still ask, naming the action, for: Terms and Privacy wording, a new look, public posts and listings, anything that costs money,
  Cloudflare or GitHub settings, deleting data, force-pushing.
- **Look:** exactly three themes (Light with the site's brand, Kali style, Parrot style), teal, clean, no purple as a main colour. Show
  visual changes as previews with real site data first.
- **Phones first.** The owner checks on Android Chrome, in phone and "desktop site" mode, and sends screenshots.
- **Few owner steps.** Prefer work that needs none. Bundle the ones that are needed at the end, each with the exact clicks, and check
  first that it isn't already done. Prefer free, one-click tools.
- **Check which tools work before starting** (connectors, browser, network), and measure before building.
- **"Wait" stops the work,** including anything queued behind it.
- **Research-backed plans** with sources, saved in `docs/` so later sessions can build on them.

## Where things stand (27 Dec 2026)
- **Live:** 154 URLs. What's on the site: STATE.md.
- **Weekly data refresh:** Mondays, due 05:23 UTC but often 8 to 17 hours late. The 14 Dec run published and then failed its own check of the live
  site (fixed by PR 89); the 21 Dec run was refused because `scripts/classify-change.mjs` didn't know the redesign's `week-fact` block (fixed by
  PR 98, 27 Dec, which also added a test that simulates a refresh). Don't merge to `main` while it runs (~15 minutes), or it can't publish. If the data date
  in `content/coin-stats.json` is more than 9 days old, look at this workflow's last run first.
- **Being merged by other threads** on the owner's "Put all four live" (26 Dec): PR 59 then 67 (price alerts with the site closed, alert receipts). PR 96
  (sector intros), PR 97 (/mcp 0.3.0), PR 98 (refresh) and PR 100 (old coin links redirect) are in.
- **Waiting on the owner:** PR 82 (Terms and Privacy wording), PR 65 (private-repo claims).
- **Close PR 73** (two-theme revamp): the redesign replaced it, and its three facts are now in `facts.jsonl`.
- **Indexing** is still the main limit on growth: Google has read almost none of the site's pages, no technical block was found
  (21 Dec), and the open steps are the owner's in Search Console (`docs/INDEXING-PLAN.md`).

## Scheduled jobs
| Job | State on 27 Dec |
| --- | --- |
| Weekly data refresh (GitHub Actions, Mondays) | Working again: run by hand on 27 Dec after PR 98, published (data to 26 Dec) |
| Live check (GitHub Actions, daily) | Green, but it doesn't check how old the data is |
| Outreach watch (GitHub Actions, Mondays) | Green; output only in the run summary |
| Public mirror (GitHub Actions) | Green 77 times, published nothing: no deploy key |
| Crawler report (Mondays), coin identity check (Tuesdays), AI-answer watch (monthly) | Claude scheduled tasks, read-only, working |
| Daily build, daily SEO, AI-plan builder, weekly knowledge roll-up | Claude scheduled tasks that need the repo attached: blocked or switched off |

## Blocked on the owner
The full list with details is in STATE.md, "Owner actions still open". The four that matter most:
1. **Search Console:** check Manual actions and Security, submit the current sitemaps, request indexing 10 pages a day.
2. **Bing Webmaster Tools:** import from Search Console.
3. **Read PR 82** (Terms and Privacy).
4. **Coinbase and Kraken permission requests** (`research/2026-12-10-data-rights.md`): they block paid tools and some data features.

## Decided against (measured; don't redo without new evidence)
- Worker-thread feeds: JavaScript is ~4 ms/s of the home page's ~110–130 ms/s main thread.
- Opacity-overlay price flash: measured worse. Rolling digits in the home table: ~115 → ~320 ms/s main thread.
- Fading scroll reveals (contrast failures) and `@property`-animated gradients that run forever (~30 ms/s).
- Logos inside converter `<select>`s: ~20 KB extra HTML per coin page for a Chromium-only effect.
- JS framework, bundler, FAQ or Dataset markup, price-prediction pages, per-currency pages. (Script minification was on this list until PR 49
  and PR 80 measured a 9.4 KB gzip saving on `app.js` alone; it's live.)
- 7-day sparkline under 480 px: it cut off 22 coin names at 412 px.
- GitHub's cron for anything timed: runs start hours late or not at all.

## Tooling notes
- QA: `bash tests/run.sh [preview-url]`. For the accessibility step install axe-core once:
  `npm i --no-save --prefix /tmp/cpt-axe axe-core@4.10.2`, then
  `AXE=/tmp/cpt-axe/node_modules/axe-core/axe.min.js bash tests/run.sh`.
  Don't set `NODE_PATH` for axe: it hides the preinstalled Playwright.
- Lighthouse (optional): `npm i --prefix /tmp/lh lighthouse@12.2.1`, then
  `CHROME_PATH=/opt/pw-browsers/chromium /tmp/lh/node_modules/.bin/lighthouse <url> --chrome-flags="--headless=new --no-sandbox"`.
  Local servers don't compress or cache; judge performance on the preview or production.
- Preview URL of a branch: `https://<alias>.cryptopriceticker.pages.dev`, alias = branch name lowercased,
  non-alphanumerics → `-`, cut to 28 characters.
- Wait for a deploy with `bash tests/wait-deploy.sh <url>` (give it ≥ 10 minutes of timeout; production can be
  slow). Then confirm a changed string with curl before trusting `check-live.mjs`.
- `node scripts/indexnow.mjs <sha>` takes the **old** `main` SHA (the commit before the release).
- Stop local servers with `pkill -f "^node .*serve\.mjs"` (a pattern without `^node` can kill your own shell).
- Headless Chromium refuses the back/forward cache for its own reasons; test the bfcache path by dispatching
  `pagehide`/`pageshow` (`persisted: true`) events instead.
- Force-push is blocked by the session's safety rules. After a squash-merged PR, a branch restarted from `main`
  can't push normally; `git merge -s ours origin/<branch>` records the old history without changing files.
