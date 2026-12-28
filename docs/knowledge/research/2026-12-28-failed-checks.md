# Every failed check, and what Opus 5.6's own guides say about them (28 Dec 2026)

> Snapshot. Rules that came out of this: [../CLAUDE-CODE-WORKFLOW.md](../CLAUDE-CODE-WORKFLOW.md) section 2, steps 8 and 10, and
> [../CLAUDE-MODEL.md](../CLAUDE-MODEL.md) sections 1 and 2. An up-to-date list: `node scripts/ci-history.mjs --days 60`.

**Read:** all 676 GitHub Actions runs from 30 Oct to 28 Dec 05:45 UTC with every job and attempt, the logs of all 37 failed jobs and
174 passed QA jobs, the commits that fixed them, and Cloudflare's deploy check on 475 commits. This goes further than the
[history review](2026-12-27-history-review.md): it adds 27 and 28 Dec, the failures GitHub's list leaves out, and a cause for each one.

## Result
39 failures. GitHub's list of failed runs shows 31 of them: 5 were re-run until green and 3 were in runs that a newer push cancelled.

| Cause | Failures | Examples | What stops it now |
| --- | --- | --- | --- |
| A real problem, stopped before visitors saw it | 14 | Five accessibility failures, text past the screen edge, the phone-alert offer that never appeared, an order-book box that grew 70 px | Nothing to change: this is what the checks are for |
| Live prices in a test | 8 | The home-table filter check 7 times, the alert check once | Both use steady prices or the right exchange since 28 Dec (PRs 102, 111) |
| The test itself was wrong | 7 | A missing space, two wrong expectations, headless Chromium denying notifications, the moving price tape read as overflow | New lines for test writers in the recipe, step 10 |
| Generated pages not rebuilt or not committed | 3 | PRs 91 and two before it | Recipe step 8; found in under 20 seconds |
| Analytics loaded in a test run | 2 | Cloudflare's beacon refused localhost; Google's tag dropped a connection | Beacon only on the live host (PR 38); the crawl answers Google's tag itself (this pull request) |
| A script not told about a new file name or block | 2 | The data refresh of 14 and 21 Dec | PRs 89 and 98, `tests/classify.mjs` |
| No job started | 2 | 9 Nov, two pushes 12 minutes apart; the second commit passed on a re-run | GitHub's side as far as the record shows; re-run |
| Branch name | 1 | `claude/seo-fixes-dec27` fell under the automated run's rules, so the work moved to PR 100 | The error now says so; a line in the session rules |

- **Browser QA:** 204 finished attempts since 23 Nov, 30 failed (15%): 10 of 66 in November, 15 of 86 from 1 to 17 Dec, 5 of 52 from 21 to 28 Dec.
- **Cloudflare deploys:** 474 of 475 succeeded; one from 24 Nov still says "Building".

## The costliest one: a check called flaky that was right
The home-table filter check failed on 27 and 28 Nov, four times on 6 Dec and once on 21 Dec, each time because a coin's 24 h change jumped while the table was
sorted by it. Four of those were re-run until green. The jump was real: the page took the change from whichever exchange ticked last (fixed in PR 102 on
28 Dec). The guide's rule was "re-run once; the second time, fix the test", and nothing showed a session that others had already re-run it.
`scripts/ci-history.mjs` now shows that in one command.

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
- **Raise effort to `high`** for a flaky test, or a change where every reader of the old shape must be found. Those two are 8 and 2 of the failures above.
- **Word limits** run slightly over: ask for about 70% of a hard limit.
- Not added: the prompting guide's long "treat warnings as things to check" text. It also made the model a little less likely to follow other
  instructions, and our one-line version already covers it.

## Not confirmed
- Whether test visits reach Google Analytics. `assets/consent.js` loads the real tag on any host, so localhost and previews load it too, with
  cookies off; what Google counts from that wasn't checked. Queued.
- Why no job started on 9 Nov: GitHub keeps no log for it.
- How much faster `high` effort finds a flaky test's cause here: nobody measured it.
