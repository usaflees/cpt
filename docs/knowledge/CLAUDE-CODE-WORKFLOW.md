# Working with Claude Code and Claude Duet on this site

Updated 2026-12-28 from Anthropic's docs, the Claude Code changelog (to 2.1.358) and a review of all 100 pull requests
on this repo. Sources: [research/2026-12-27-opus-5-6.md](research/2026-12-27-opus-5-6.md) (tools and docs) and
[research/2026-12-27-history-review.md](research/2026-12-27-history-review.md) (what happened here), and every failed check with its cause in
[research/2026-12-28-failed-checks.md](research/2026-12-28-failed-checks.md). Earlier rounds:
[2026-11-18](research/2026-11-18-claude-code-and-duet.md), [2026-11-28](research/2026-11-28-guide-results.md).
Model, effort and prompting live in [CLAUDE-MODEL.md](CLAUDE-MODEL.md); this file is how sessions are set up and how a
feature gets from idea to live. The short version in [`.claude/rules/claude-workflow.md`](../../.claude/rules/claude-workflow.md)
loads in every session. Re-check by 2027-01-31.

## 1. What each kind of session loads

| In the repo | Terminal / Desktop | Cloud session on this repo | Claude Code Project thread | Duet thread (measured 27 Dec) |
| --- | --- | --- | --- | --- |
| `CLAUDE.md`, `.claude/rules/*.md` without `paths` | ✅ | ✅ | ✅ | ✅ |
| `.claude/rules/*.md` with `paths` | when a matching file is touched | same | not at the start | not seen |
| `.claude/skills/`, agents, commands | ✅ | ✅ | ✅ since 1 Oct 2026 | not seen |
| `.claude/settings.json` hooks, deny and ask rules, `.mcp.json` | ✅ | ✅ | ❌ | ❌ |
| Plugins, skills and connectors turned on in the Claude account | ✅ | ✅ | ✅ | ✅ |

The first three columns are Anthropic's docs. No Anthropic page says what a Duet thread loads, so the last column is one
measurement. Our skill was named `ship` until 27 Dec. Where Claude Code has its own `/ship` (terminal and desktop, since about 30 Nov) it doesn't load a repo
skill called `ship`, `ship-local` or `steward`. Why the Duet thread didn't list ours is unknown: look again now that it's `go-live`.

- What every session must know goes in `CLAUDE.md` or a rules file without `paths`. Keep both short.
- Name procedures by path too (`.claude/skills/go-live/SKILL.md`), so any session can open them.
- A rule that must hold every time goes in CI ("Site checks", `classify-change`, `seo-lint --base`). Nothing else holds it
  here: `main` has no branch protection and no rulesets (checked 27 Dec), and hooks don't run in Project or Duet threads.

**What works in a cloud or Duet container (measured 27 Dec):**
- **GitHub:** use `gh api`. `gh auth status` says the token is invalid when it works.
- **The live site and the exchanges** can't be reached from Bash. To check production, run the "Live check" workflow
  (`gh api -X POST repos/usaflees/cpt/actions/workflows/live-check.yml/dispatches -f ref=main`) and read its run. To look
  at a page, use the cloud browser tools if the session has them.
- **A local browser** installs from npm when Playwright's own download is blocked: fact `cloud-audit-tools-registries-only`
  has the commands. Install it outside the repo. Tests that read live exchange prices still fail there.
- **Site checks' "Full QA" on the PR is the browser evidence.** It runs on pull requests only, not on a push to `main`.

## 2. Feature recipe (anything a visitor will see)
1. **Check fit.** Is it in `docs/QUEUE.md` or `docs/STRATEGY.md`, or against a decision? Is there an open PR for it already?
   Two threads once fixed the same failed run (PRs 89 and 90).
2. **For a new look, agree on a mockup first**, built with real site data. Then write code.
3. **Write the finish line** in the PR or brief: what the visitor sees, on which pages, where each number comes from, and the
   checks that prove it. Include 320 and 375 px, all three themes, no invented data, and layout shift at 375 px
   (`tests/layout-shift.cjs` covers ten pages; add yours if its template isn't there).
4. **Say what Claude can't see:** API limits and terms, owner decisions, account settings.
5. **One thread, one feature, one draft PR** on a `claude/` branch. List open PRs that touch the same files. Any PR that
   touches `assets/`, `content/` or the page builder restamps all ~155 pages, so it overlaps every other such PR.
   Don't start the branch name with `claude/seo-`: that prefix is the automated SEO run's, and CI refuses changes to scripts and redirects on it.
6. **Adding or renaming a generated file or block?** Search for its old shape in `scripts/classify-change.mjs`,
   `tests/wait-deploy.sh`, `scripts/indexnow.mjs`, `content/page-dates.json`, `sw.js` and `scripts/seo-lint.mjs`, then
   run `node tests/classify.mjs`, which simulates a data refresh. Missing this stopped the 21 Dec refresh and left the site's data
   two weeks old.
7. **Check what you changed as you go** (build, `seo-lint`, `links`), and run the full QA once at the end. Tests that read live
   prices use frozen data; layout tests use the longest coin name.
8. **Merge main once, just before the review.** Rebuild generated pages and `FACTS.md`; never hand-resolve them. Commit what the build changed
   before pushing: a push with old generated pages failed three times.
9. **One fresh review** by a subagent that didn't write it, using `REVIEW.md`: gaps that affect correctness, users or `CLAUDE.md` rules, plus
   "which sentences on the page aren't true in the code?" and "what else reads the files this changes?". Check each finding, fix
   what's real, list the rest in the PR.
10. **Stay in the turn until Site checks answers.** A PR with no checks is untested, usually because it conflicts with
    `main`. One based on another PR's branch is only tested against that branch: point it at `main` before going live.
    - **Red?** For a QA part, `gh api repos/usaflees/cpt/check-runs/<job id>/annotations` gives the reason without the log. Then run
      `node scripts/ci-history.mjs`. A first failure with an outside cause (an exchange, Google) may be re-run once, with its failing
      line in the PR. A check that has failed before gets its cause found, not a re-run: the home-table filter check
      failed eight times and was re-run until green four times, and the cause was a 24 h change that really flipped between exchanges on the page.
    - **A new or changed test:** use made-up prices (`tests/fixtures/fake-feeds.cjs`), print what it saw when it fails, and expect
      what CI's browser does: it denies notifications, and Playwright can't stand in for requests a service worker answers. An error must end the check
      (`process.exit(1)`): an open browser keeps it running.
11. **Going live** follows [`go-live`](../../.claude/skills/go-live/SKILL.md). The same PR carries its one line in `STATE.md`, its `QUEUE.md`
    tick and any `DECISIONS.md` row: notes left for later weren't written for 15 releases in a row.

**Closing a PR without merging:** move its facts and its "not in this PR" list to `facts.jsonl` or `QUEUE.md` first.
**After a merge:** never push to that branch again; start a new one from `main`.

## 3. Asking the owner
- Look for the answer in the tools first, and check that an "owner step" isn't already done: the www redirect, the duplicate DMARC
  record and Crawler Hints stayed on our lists for weeks after a session reported doing them (24 Nov).
- Prefer work that needs no owner step. When one is needed, say it first, then do everything else.
- "Ship it if it passes" covers a change the owner asked for. Still ask before: Terms or Privacy wording, anything that costs money or
  can bill, public posts and listings, Cloudflare or GitHub settings, a new look, and deleting data.
- "Wait" stops the work, including anything queued behind it.

## 4. Claude Duet and project threads on a budget
- **Model and effort:** Settings in Claude Duet (since 21 Dec 2026). It covers chat and the tasks you start; morning briefs, check-ins
  and scheduled tasks keep Duet's default. Which level for what: [CLAUDE-MODEL.md](CLAUDE-MODEL.md) section 2. Claude
  Code Projects: Project settings > General > Threads.
- **At most three threads at a time, never two on the same files** (Anthropic's suggestion, 16 Dec). Bursts of up to eight here ended in
  usage-limit stops of a day and of three days.
- **Close finished tasks.** Open ones are re-checked every few hours and use the plan while idle (reported).
- **New work, new thread.** A thread idle for over an hour re-reads its history, and one that watches a PR wakes on every event.
- **Stale PRs** drift: 59, 65, 73 and 82 sat for 14 to 20 days and all ended in conflict. After a week, merge, fold in or close.
- **Turn off plugins this site doesn't use.** Their text is loaded into every message.

## 5. Scheduled tasks
- A cloud scheduled task needs `usaflees/cpt` attached, or it runs as a plain chat with no repo. Ours were blocked 12 times for this.
  Only the owner can attach it (Tasks > Scheduled > Edit > Repository).
- Set the model and effort on each task. "Default" offers no levels. The shortest interval is one hour, and every connector
  is on unless removed.
- A green run only means it ended. The mirror job was green 77 times and published nothing. A job that skips or can't
  confirm its work must say so with a warning or a failure.
- To wait for something (a review, a date), schedule a task that checks for it.
- Skills used by a scheduled task shouldn't declare `allowed-tools` or hooks, or the run stops to ask.

## 6. Claude Code commands worth knowing
| Command | Use |
| --- | --- |
| `/code-review low` or `medium` | Bugs and broken rules in the branch, by a fresh context; follows our [`REVIEW.md`](../../REVIEW.md). It remembers the last level you typed. Add `--fix` to apply |
| `/simplify` | A separate pass for cleanups |
| `/doctor prompt-audit` | After a new model: outdated or clashing instructions (terminal) |
| `/goal` | Keep going until a stated condition is met |
| `/ship` | Anthropic's: opens a PR and watches it. It never puts this site live |
| `Esc`, then redirect | When it drifts. After two failed corrections, start fresh with one better prompt |

## 7. Upkeep
New findings go to a dated file in `research/` and a line in `facts.jsonl`, then change this guide. When a model or a large
Claude Code release lands, run the prompt audit, re-test effort levels, and re-check the table in section 1.
