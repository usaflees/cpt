# What our own history teaches (reviewed 27 Dec 2026)

> Snapshot. Rules that came out of this are in [../CLAUDE-CODE-WORKFLOW.md](../CLAUDE-CODE-WORKFLOW.md), [`REVIEW.md`](../../../REVIEW.md) and [../../QUEUE.md](../../QUEUE.md).

**Read:** all 100 pull requests (bodies, comments, commits), 556 GitHub Actions runs since 30 Oct with the logs of failed jobs since 23 Nov, every guide and note in
`docs/`, and the site's earlier planning sessions. **Not checked:** Cloudflare settings (the connector didn't connect this day), so anything about them rests on earlier notes.

## Totals
| | |
| --- | --- |
| Pull requests 1 to 97 | 85 merged, 6 closed without merging, 6 open |
| Median time from open to merge (PRs 47 to 97) | 16 hours |
| Merges of `main` into branches | about 40 for PRs 19 to 46, about 46 for PRs 47 to 97: the guide's advice hadn't reduced it |
| PR check runs that failed at least once since 23 Nov | 25 of 154 (16%): roughly 10 real problems, 8 test faults, 8 live-price flakes, 7 of those from one test |

## Defects that reached the live site, by cause
| Cause | Examples | What stops it now |
| --- | --- | --- |
| A script wasn't told that a file or block it reads had changed | The redesign's `week-fact` block stopped the weekly data refresh from 21 Dec (PR 91); `.min` file names broke the deploy waiter for 60 hours (PR 80) | Recipe step 6, reviewer question 2, PR 98's simulated refresh |
| Tested with short or lucky live values | Liquidation amounts cut off at 375 px; layout shift of 0.12 to 0.18 on 25 coins with long names | Frozen prices and longest names in tests; a layout-shift check is queued |
| Merge or branch accidents | A fix pushed to a merged branch never reached `main` for 65 hours (PR 30 → 54); three merges silently broke code, all caught before `main` | "Never push to a merged branch"; rebuild, never hand-resolve |
| A feature live before its data | Claim Check answered "Can't check" for 21 hours | Commit the data in the feature's PR |
| A sentence on a page that wasn't true in the code | "Rates refresh every 15 minutes", "BTC/USD" over a USDT chart, supply more than 25% off on 21 coins | Reviewer question 1, the coin identity watch |
| Seen only by visitors or crawlers | Header not sticky, invisible logos, ETags stripped, unfilled link templates | Crawler report, three-theme checks |

Of 22 such defects, 2 were first caught by an automated run on `main`, 2 by the owner's screenshots, the rest by a later audit, watch or log read.

## Jobs that were green and did nothing
- The public mirror ran green 77 of 77 times and published nothing (no deploy key).
- IndexNow hid a failed build check behind `|| echo` on 8 pushes.
- `QA PASSED` once appeared with the accessibility check missing (fixed by PR 25).
- The daily Live check stayed green while the site's data was frozen: it never looks at the data's date.
- Scheduled Claude tasks that write to the repo were blocked 12 times and shipped nothing; read-only ones that use connectors work.

## What cost the most
- **Parallel work on the same generated pages.** Bursts of up to about eight threads were followed by plan limits that stopped work for one day and for three days.
- **Building before asking about direction.** PR 73 (two-theme revamp, 324 files) and PR 16 (quant engine) were never merged; the redesign that started from approved mockups went live in 40 hours (PR 91).
- **Two threads fixing one failure** eleven minutes apart (PRs 89 and 90).
- **Notes left for later.** A weekly roll-up was meant to write the release notes and never ran, so 15 releases had no line in `STATE.md`.
- **Threads that ended their turn while CI was running,** leaving a finished change unmerged until someone asked.

## What paid off
| Practice | Result |
| --- | --- |
| Full browser QA on every pull request (PR 23) | About 10 product problems stopped in five weeks |
| A second session trying to break the change | Found something in all but one of 41 reviewed PRs; in PR 87, five wrong "True" answers after 9,026 tests had passed |
| Measuring before optimising (PRs 4, 49, 80) | Largest paint 2.36 → 1.79 s; `app.js` 38.8 → 29.4 KB gzip |
| Crawler logs (PR 68) | Led to PRs 74, 81, 88 and 100 |
| Computed tables instead of prose (PRs 18, 69) | Sector hubs from 303 to about 1,200 words of their own data |
| Mockup approved before code (PR 91) | 40 hours against 20 days open and unmerged |

## Defects found in the code, not fixed here
1. **24 h change flips between exchanges.** `applyTick` in `assets/app.js` stores the change from whichever exchange ticked last. On 7 Dec, 13 coins moved more than 1.5 points within 20 seconds, some
   changing sign. It also causes the failures of `tests/screener.cjs`.
2. **The sync link puts holdings in the address.** The `sync` action in `assets/app.js` makes `/?w=…&b=…` with holdings and average buy prices, and a query string is sent to the server when the link is opened, while /about/ says the portfolio is never sent. A `#` fragment
   stays in the browser. Opening such a link also replaces the saved portfolio without asking.
3. **`scripts/check-live.mjs` has no data-age check.**
4. **No test measures layout shift,** and the accessibility scan runs at desktop width only.
5. **Four stray images** in the repo root (`gaps.png`, `tm375.png`, `tv.png`, `tv375.png`, about 385 KB) are served publicly and linked from nowhere.
6. **`/brand/` and the share images** still show the look from before the redesign.

## Not confirmed
- When the layout shift, ETag loss and template-link fetches began.
- Which Search Console steps the owner has already done.
- Whether 11 supply gaps can be settled from primary sources.
