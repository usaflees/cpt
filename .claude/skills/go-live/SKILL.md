---
name: go-live
description: Take a finished change on cryptopriceticker.com from its pull request to the live site with the checks that count here (local QA, Site checks on the PR, merge to main, Live check on production). Use when the owner asks for a change to go live. Not for the automated data refresh, which publishes through its own workflow.
---

# Put a change live on cryptopriceticker.com

Go live only when the owner has asked for that change, or that kind of change, to go live. Stop at the first failing step,
fix the cause, and start that step again. Merging to `main` deploys the site within a few minutes.

1. **Local QA.** Rebuild (`node scripts/build-coin-pages.mjs`), commit generated files, then `bash tests/run.sh`. It must end with
   `QA PASSED` where a browser and the exchanges are reachable. In a cloud container without them, every non-browser line must be
   `ok`; name the failing browser steps in the PR and rely on step 3.
2. **Pull request.** Push the working branch (never `main`): `git push -u origin <branch>`. Merge the latest `main` once, rebuild,
   and check that no other open PR changes the same files. The PR includes its own line in `docs/knowledge/STATE.md`, its tick in
   `docs/QUEUE.md`, and a `docs/knowledge/DECISIONS.md` row for any choice that isn't obvious.
3. **Site checks must be green on the PR's last commit,** "Full QA" included. That job runs the browser tests against a real
   browser and live prices, and it runs on pull requests only. A PR with no checks usually conflicts with
   `main` and is untested. If its base is another PR's branch, green means tested against that branch only: point it at `main` and wait for a new run.
4. **Preview QA, where this session can reach it:** `bash tests/wait-deploy.sh https://<alias>.cryptopriceticker.pages.dev`, then
   `bash tests/run.sh` with that URL. The alias is the branch name in lower case, with everything except letters and digits
   turned into `-`, cut to 28 characters. The preview applies the real `_headers`, so Content Security Policy problems show there.
   Required when `_headers`, `_redirects`, `functions/` or a new outside address changed; if you can't reach it, look at the
   preview in the cloud browser and say so.
5. **Merge** the PR when no "Weekly data refresh" run is in progress (a push to `main` during its ~15 minutes stops the new data from
   publishing), or fast-forward: `git fetch origin main`, confirm `git merge-base --is-ancestor origin/main HEAD`, then
   `git push origin HEAD:main`. Never force-push.
6. **Production check.** With network access: `bash tests/wait-deploy.sh https://cryptopriceticker.com` and
   `node scripts/check-live.mjs`. Without it: run the "Live check" workflow and read its result
   (`gh api -X POST repos/usaflees/cpt/actions/workflows/live-check.yml/dispatches -f ref=main`). Also confirm that Site checks
   on `main` is green (it runs only the generator and seo-lint there, not the browser tests).
7. **Search engines** are told by the `indexnow` job on `main`. Read its summary, since it can stay green without confirming
   anything. Don't run `scripts/indexnow.mjs` by hand.
8. **Finish.** Tell the owner what's live and what wasn't checked. Don't push to the merged branch again.
