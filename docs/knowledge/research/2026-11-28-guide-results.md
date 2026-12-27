> **Results check, 2026-11-28.** How work on this repo went in the ten days after the Claude Code and Duet guide
> ([../CLAUDE-CODE-WORKFLOW.md](../CLAUDE-CODE-WORKFLOW.md), PR 22, merged 18 Nov) went in, read from git history for
> PRs 19 to 46, plus Claude Code and Claude Duet changes since the [18 Nov snapshot](2026-11-18-claude-code-and-duet.md).
> Confidence words as in that snapshot: **measured** (from this repo), **official** (Anthropic's docs or changelog).

# 1. What held

| Guide rule | Result | Confidence |
| --- | --- | --- |
| One draft PR on a `claude/` branch; the owner merges | Every change a Claude session made to `main` from 19 to 28 Nov came through a PR the owner merged (merge commits, squash merges `(#n)`, or fast-forwards whose head is a PR head, e.g. PR 37 and PR 46). The only direct pushes are the automated Bell Brief and data-refresh commits by github-actions, which their workflows are built to make | measured |
| Fix the Duet effort tip | Landed in PR 24 on 23 Nov | measured |
| Record durable lessons in `facts.jsonl` | 37 facts added after the guide went in, including three about cloud sessions and GitHub cron | measured |
| Fresh-eyes review | At least one PR body records review findings and their fixes (PR 32, "Review findings"); commit 3de84f2a is a review-fix round. PR bodies can't be read from this session, so how often this ran is unknown | measured, partial |

# 2. What didn't, and the correction

| Problem | Evidence | Correction (where) |
| --- | --- | --- |
| Parallel PRs re-merged each other's work again | 19 to 24 Nov: about ten PRs open at once and roughly 30 to 40 merges of `main` into branches (29 to 43 depending on whether you count by commit date, from `main` or across all branches). The files those merges changed were mostly generated pages: about 3,000 changes in `coin/`, then `compare/` and `sector/` in the hundreds, and ~23 for each hand-written page (asset hashes). Merges of main continued on some branches 26 to 28 Nov; squash merges hide how many PRs needed them | Generated pages count as shared files; rebuild after merging main, never hand-resolve; merge main once, just before review (guide §2.4, §4; rule file) |
| "QA PASSED" asked of sessions that can't run it | Cloud threads often have no browser (facts `cloud-session-no-chromium` 23 Nov, `cloud-audit-tools-registries-only` 28 Nov). PR 25 made `tests/run.sh` print `QA INCOMPLETE` when axe-core is missing; without a browser the browser steps fail and the run ends `QA FAILED`. Since commit ee1990db (23 Nov) the PR Site checks run the full browser QA. The 23 Nov fact still said Site checks ran only build and seo-lint | Local and preview QA as CLAUDE.md says; where the session has no browser, say so and point to the PR's Site checks "Full QA" step; `QA INCOMPLETE` or `QA FAILED` isn't a pass; fact corrected (guide §2.2, §2.5; rule file; facts) |
| "No layout shift" in the finish line, but nothing measures it | `tests/` has no layout-shift check; the Nov 24 release measured Lighthouse on home and Bitcoin only, and STATE.md's quality table still listed CLS 0.003 on coin pages (now marked). A phone-width shift of 0.12–0.18 on ~25 coin pages went unnoticed until the 28 Nov quality pass (PR 46, `minmax(0, 1fr)` on the coin hero). When it started isn't clear from history | Measure three pages of each changed template; a CLS check in QA is the lasting fix (guide §2.2; fact `claude-layout-shift-unmeasured`, status next) |
| Stale PRs | Still open on 28 Nov: PR 30 (CLAUDE.md note, last commit 23 Nov), PR 33 (fact correction, 24 Nov), PR 26 (research, re-merged with main 28 Nov), PR 44 (design pass 3, 28 Nov) | Merge, fold or close a PR untouched for three days (guide §4) |

# 3. Claude Code and Claude Duet since 18 Nov

| Date | Change | Confidence | What it means here |
| --- | --- | --- | --- |
| 19 Nov | 2.1.328: `/code-review` reports only bugs and CLAUDE.md violations, each marked Important, Pre-existing or Nit, with a suggested fix; `/simplify` does cleanups. 2.1.329: with no target it reviews the whole branch against the default branch ([changelog](https://code.claude.com/docs/en/changelog)) | official | Matches the guide's "skip style" review; fix Important, leave Nits (guide §6) |
| 20 Nov | 2.1.330: recurring scheduled tasks and `/loop` run up to 30 days instead of 7 | official | A long watch no longer needs re-creating weekly (guide §6) |
| 25 Nov | 2.1.332: prompts say "cloud scheduled task" instead of "routine"; skills from MCP servers (beta) | official | Naming only (guide §6) |
| Read 28 Nov | [Get started with Claude Duet](https://support.claude.com/en/articles/17631495-get-started-with-claude-duet) ("Updated this week"): still Opus 5.5 with no model choice, effort picked per job; finished work shows in the Make tab; Duet can search past chats; it checks accounts at set intervals; Pro limit resets (three) expire 15 Dec 2026 | official | No change needed to the guide's Duet sections |

# 4. Couldn't check

- PR descriptions, review comments and CI run results: GitHub's API isn't reachable from this session, so the review
  and evidence habits are judged from commit messages, which hold little of either.
- Parallel's search hit its free-tier rate limit; the changelog and help center were read directly.
- Whether the guide itself changed thread behaviour can't be separated from other changes (CI running full QA from
  23 Nov, fewer PRs open at once from 25 Nov).
