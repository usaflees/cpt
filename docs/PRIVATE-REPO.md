# Making `usaflees/cpt` private while the site and its claims stay public

Owner request, 6 Dec 2026: move everything done so far, and all future work, to a private setup "without affecting
the claims"; keep publishing the information, but not everything as it is visible now. DECISIONS 2026-12-06.

## What is public today (checked 6 Dec 2026)

| Where | What anyone can read | After the switch |
| --- | --- | --- |
| `github.com/usaflees/cpt` (public, 0 forks, 0 stars) | All code, `docs/` (strategy, knowledge store, research, SEO log, backlinks, decisions), `CLAUDE.md`, `.claude/`, tests, workflows, the full commit history, 63 pull requests with their discussions, Actions logs | Private: only the owner and the apps already installed (Cloudflare Pages, Claude) |
| `cryptopriceticker.com` | Every page, script, stylesheet and image (any browser can download them). The working files (`scripts/`, `docs/`, `content/`, `tests/`, `.claude/`, `.github/`, `functions/`, `CLAUDE.md`, `README.md`, `SECURITY.md`) already return 404 (`functions/_middleware.js`, since 9 Nov) | Unchanged |
| `github.com/usaflees/CryptoPriceTicker` (public mirror) | Only a README today: the deploy key was never added, so `publish-public.yml` skips | Every served file plus the data scripts and Cloudflare code, updated on every push to `main` and daily |

Copies made while `cpt` was public (anyone's clones, web archives, code-search indexes) can't be recalled. Going
private stops new reading; it does not erase those.

## The claims, and what keeps each one true

| Claim (where) | Kept true by |
| --- | --- |
| "Public source code", "the complete site, including every data script, is public" (footers on every page, Trust, About, `llms.txt`, home JSON-LD) | The mirror publishes served files, `functions/`, `scripts/build-*`, `fetch-*`, `refresh-*`, `scripts/lib/` and every `scripts/*-worker/` (`scripts/build-public-mirror.mjs`). New data scripts and Workers named that way are published automatically |
| "Every change is a public commit" (Trust) | Reworded to "every change to those files is published there as a public commit": the mirror commits on each push to `main`, and its daily run catches pushes made by the weekly data refresh (GitHub can delay scheduled runs) |
| "Compare what your browser receives with the files on GitHub" (Trust) | The mirror holds byte-for-byte the files Cloudflare serves. "Full history" became "when each file changed": the mirror's history starts at its first run |
| "Hosted on Cloudflare Pages straight from that repository" (Trust, About) | Reworded: Cloudflare builds from the working repository's `main`; the public repository receives the same files |
| "Open an issue on GitHub" (Trust, About, Accessibility) and the security contact (`security.txt`) | Point to the mirror's Issues, which the owner turns on (step 2). A private repository's issues can't be opened by visitors |
| "Code changes are public on GitHub every week" (About) | Same mirror |
| "The only code that runs on the server is a small rule" (Trust, SECURITY.md) | Was already out of date (`/bell` and `/mcp` run there too); now names all three, and their code is in the mirror. Price alerts (PR 59) will need this line updated again |
| No accounts, no payments, no wallets, no tracking without consent, hosting on Cloudflare | Not affected: no served file changes because of the switch |
| Site ownership checks (IndexNow key file, `ads.txt`, Search Console, Bing) | Not affected: they read the live site, not GitHub |

Also published: `SECURITY.md`, the reporting policy. Not published in the mirror, on purpose: `docs/`,
`CLAUDE.md`, `README.md` (the mirror gets its own), `.claude/`, `.github/`,
`tests/`, `content/`, Workers' `wrangler.toml`, the QA, SEO and knowledge tools (`seo-*`, `kb`, `check-*`,
`classify-change`, `indexnow`, `telemetry/`, `weekly-refresh.sh`, `build-public-mirror.mjs`) and the git history.
The mirror script stops before publishing anything if a published file looks like it holds a private key or token.

## Order of steps (owner)

The site's links already point to the mirror in this change, so merge it only after step 3.

1. **Add the mirror's deploy key** (5 minutes). On your computer: `ssh-keygen -t ed25519 -N "" -f mirror_key`.
   In `usaflees/CryptoPriceTicker` → Settings → Deploy keys → Add deploy key: paste `mirror_key.pub`, tick
   "Allow write access". In `usaflees/cpt` → Settings → Secrets and variables → Actions → New repository secret:
   name `PUBLIC_MIRROR_KEY`, value the contents of `mirror_key`. Delete both files.
2. **Turn on Issues and private security reports in the mirror:** `usaflees/CryptoPriceTicker` → Settings →
   General → Features → tick Issues (optional there: untick Wiki and Projects); then Settings → Code security →
   Private vulnerability reporting → Enable, which `SECURITY.md` (published in the mirror) points reporters to.
3. **Fill the mirror:** `usaflees/cpt` → Actions → Publish public mirror → Run workflow. Its log ends with
   "Published …". Check that `github.com/usaflees/CryptoPriceTicker` shows `index.html` and the `coin/` folder.
4. **Merge this pull request** (or tell Claude to). The push publishes again, this time with the data scripts.
   After the deploy, `node scripts/check-live.mjs` checks that the mirror holds `index.html` and the data scripts.
5. **Make `cpt` private:** `usaflees/cpt` → Settings → General → Danger Zone → Change repository visibility →
   Make private. Then check, in this order: the next push still deploys (Cloudflare → Workers & Pages →
   cryptopriceticker → Deployments), and Actions still run.
6. **Optional, costs money:** GitHub Pro ($4 a month) restores branch rules on a private repository and raises
   Actions minutes from 2,000 to 3,000. Today `cpt` has no branch rules or rulesets to lose, so Free works.

## How future work flows

All work stays in the private `cpt`: Claude's branches, pull requests, notes and the knowledge store. Each push to
`main` deploys the site (Cloudflare reads the private repository through its GitHub app) and publishes the served
files and data scripts to the mirror. Nothing needs copying by hand.

## What changes for Claude and the workflows

- Cloudflare Pages: already connected through the Cloudflare GitHub app (project `cryptopriceticker`, repo
  `usaflees/cpt`, branch `main`), which keeps access to a private repository.
- Actions on a private repository count against 2,000 free minutes a month. Run time from 6 Nov to 6 Dec 2026 was
  about 480 minutes (site checks 462, data refresh 13, mirror 3); each job bills whole minutes, so the bill is
  somewhat higher but well under the limit. If it nears the limit, site checks on drafts are the first to trim.
- Secret scanning for private personal repositories isn't offered; the mirror script's key check covers what
  goes public.
- Claude sessions and routines reach the repository through the Claude GitHub app, which keeps working.
