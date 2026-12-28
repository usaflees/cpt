# Every failed check, and what Opus 5.6's own guides say about them (28 Dec 2026)

> Snapshot. Rules that came out of this: [../CLAUDE-CODE-WORKFLOW.md](../CLAUDE-CODE-WORKFLOW.md) section 2, steps 8 and 10, and
> [../CLAUDE-MODEL.md](../CLAUDE-MODEL.md) sections 1 and 2. An up-to-date list: `node scripts/ci-history.mjs --days 60`.

**Read:** all 676 GitHub Actions runs from 30 Oct to 28 Dec 05:50 UTC with every job and attempt, the logs of every failed or cancelled job and of
174 passed QA jobs, the commits that fixed them, and Cloudflare's deploy check on 475 commits. This goes further than the
[history review](2026-12-27-history-review.md): it adds 27 and 28 Dec, the failures GitHub's list leaves out, and a cause for each one.

## Result
43 failures, one cause counted for each. GitHub's list of failed runs shows 31 of them: 6 were re-run until green and 6 were in runs that a newer push cancelled.

| Cause | Failures | Examples | What stops it now |
| --- | --- | --- | --- |
| A real problem, stopped before visitors saw it | 16 | Five accessibility failures, text past the screen edge, the phone-alert offer that never appeared, an order-book box that grew 70 px | Nothing to change: this is what the checks are for |
| Live prices in a test | 8 | The home-table filter check 7 times (it failed an eighth time beside a real problem), the alert check once | Both use steady prices or the right exchange since 28 Dec (PRs 102, 111) |
| The test itself was wrong | 8 | A missing space, two wrong expectations, headless Chromium denying notifications, the moving price tape read as overflow | New lines for test writers in the recipe, step 10 |
| Generated pages not rebuilt or not committed | 3 | PRs 91 and two before it | Recipe step 8; found in under 20 seconds |
| Analytics loaded in a test run | 2 | Cloudflare's beacon refused localhost; Google's tag dropped a connection | Beacon only on the live host (PR 38); the crawl answers Google's tag itself (this pull request) |
| A script not told about a new file name or block | 2 | The data refresh of 14 and 21 Dec | PRs 89 and 98, `tests/classify.mjs` |
| No job started | 2 | 9 Nov, two pushes 12 minutes apart; the second commit passed on a re-run | GitHub's side as far as the record shows; re-run |
| A check that hung until the job's 25-minute limit | 1 | 27 Dec, in the price-list check | Fixed in this pull request, see below |
| Branch name | 1 | `claude/seo-fixes-dec27` fell under the automated run's rules, so the work moved to PR 100 | The error now says so; a line in the session rules |

- **Browser QA:** 204 finished attempts since 23 Nov, 30 failed (15%): 10 of 66 in November, 15 of 86 from 1 to 17 Dec, 5 of 52 from 21 to 28 Dec.
- **Cloudflare deploys:** 474 of 475 succeeded; one from 24 Nov still says "Building".

## The costliest one: a check called flaky that was right
The home-table filter check failed on 27 and 28 Nov, five times on 6 Dec and once on 21 Dec, because a coin's 24 h change jumped between the table being sorted
or filtered by it and the check reading it. Four of those were re-run until green. The jump was real: the page took the change from whichever exchange ticked last (fixed in PR 102 on
28 Dec). The guide's rule was "re-run once; the second time, fix the test", and nothing showed a session that others had already re-run it.
`scripts/ci-history.mjs` now shows that in one command.

## The hang: eight checks could never fail cleanly
On 27 Dec the price-list check never ended, the job ran into its limit and was re-run until green. Eight browser checks (`depth`, `flow`, `liq`, `moment`, `pricelist`,
`screener`, `spikes`, `walls`) printed an unexpected error but left the browser open, and an open browser keeps the check running. Reproduced here: still running after 25 s with
the old line, over in 1.3 s with the new one. That is the most likely cause; the cancelled log doesn't show the error itself. Those checks now exit, and `tests/run.sh` stops any
check after 300 s and names it.

## Time
One QA run took 7.0 minutes on 23 Nov and 10.6 on 28 Dec, one check after the other. Together 1,905 minutes finished and 225 more were cancelled by newer
pushes; a session waits for each one. The slowest checks in the last 16 passed runs: accessibility 119 s, the whole-site crawl 108 s, smoke 52 s, layout shift
43 s, search 39 s. Everything else is under 26 s. Split into three parts side by side, the first run (pull request 117)
took 4.1 minutes with the same 43 checks; the parts took 3.4 to 4.1 minutes each.

## Opus 5.6: read again at the source today
Official pages only: [prompting guide](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-6),
[launch playbook](https://claude.dev/blog/getting-the-most-out-of-opus-5-6/), [Claude Code best practices](https://code.claude.com/docs/en/best-practices).
Our guide of 27 Dec agrees with them. Added, because they fit what failed here:
- **Slow commands:** split tests and builds into independent parts, run those at the same time, and keep every check. About 15% less time as a
  reminder sent after a slow command, about 8% as a standing instruction, with similar quality and slightly higher cost. That's the reason for the three parts.
- **The two guides differ on testing:** the playbook says once for what changed and the full suite once at the end; the prompting guide says to run every
  check as often as before, only faster. We keep the playbook's rule and take the speed from the other.
- **Raise effort to `high`** for a flaky test, or a change where every reader of the old shape must be found. Those are 8 and 2 of the failures above.
- **Word limits** run slightly over: ask for about 70% of a hard limit.
- Not added: the prompting guide's long "treat warnings as things to check" text. It also made the model a little less likely to follow other
  instructions, and our one-line version already covers it.

## Not confirmed
- Whether test visits reach Google Analytics. `assets/consent.js` loads the real tag on any host, so localhost and previews load it too, with
  cookies off; what Google counts from that wasn't checked. Queued.
- Why no job started on 9 Nov: GitHub keeps no log for it.
- How much faster `high` effort finds a flaky test's cause here: nobody measured it.
