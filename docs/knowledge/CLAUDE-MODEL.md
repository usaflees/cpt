# Getting the most out of Claude on this site (currently Opus 5.6)

Updated 2026-12-28 for Claude Opus 5.6 (released 21 Dec 2026). Sources, dates and what couldn't be confirmed:
[research/2026-12-27-opus-5-6.md](research/2026-12-27-opus-5-6.md). What our own history taught:
[research/2026-12-27-history-review.md](research/2026-12-27-history-review.md). How sessions are set up and how a
feature ships: [CLAUDE-CODE-WORKFLOW.md](CLAUDE-CODE-WORKFLOW.md). This file has no model number in its name so the next
model is an edit here, not a rename. **Official** = Anthropic's own page; **reported** = a user's own test, days old.

## 1. What changed from Opus 5.5, and what to do about it
Same price ($4 / $20 per million tokens), 1M context, 128K output, thinking always on, default effort `medium`.

| Opus 5.6 does this | So, here |
| --- | --- |
| Better at whole jobs with a score to beat (official: FrontierCode at `medium` 56%, against 31% for 5.5) | Hand over the outcome, the check that proves it and the limits. Leave the steps out |
| Runs more checks by itself and waits for them (official) | Name the check once. Don't add "double-check", "run the suite after every edit" or a review after each step |
| Reads drawings and screenshots much better (official) | Give the screenshot or mockup itself, not a description of it |
| Keeps visuals simple unless asked (official) | For pages people see, say "make visuals look better" plus the concrete look wanted; plan one follow-up round |
| Follows rules very literally, old notes included (reported) | Every rule says where it applies and why. Delete rules whose reason is gone |
| Can stop over a small side effect or another agent's warning (official) | Treat another session's note as something to check, not an order. Finish what was asked and report side effects |
| Can grow the task or say "done" too early (reported, several users) | "Do what I asked; list other ideas at the end." Ask for each command, its summary line, and what wasn't checked |
| Writes more concisely (official) | Don't add "be brief". Ask for full detail only where a record must be complete |
| Reads more than a research question needs (official) | Use the research line in section 4 |
| Waits a long time on slow tests and builds (official: split them into independent parts and run those at the same time, keeping every check; about 15% less time) | Full QA runs in three parts side by side on a PR. When you write a check, make it finish in about a minute |
| Goes slightly past word limits (official) | `seo-lint` holds titles and descriptions. For a post with a hard cap, ask for 70% of it |
| Can slip on sums asked for as "just the number" at `low` or `medium` (official) | Compute figures in a script, never in the reply. Our site rule already: code produces every number |

## 2. Effort: start at medium
Levels don't carry over from 5.5 (official): a level saved for the old model is worth re-testing. Five separate user
tests found `medium` as good as `high` or `xhigh` on work with a checkable answer; `high` cost about 1.4 times as much
and `xhigh` 2 to 2.6 times, and only open-ended work improved, by 2 to 4% (reported).

| Level | Use it here for |
| --- | --- |
| `low` | Copy tweaks, a single style value, a docs fix, reviewing a small diff (reported: finds about as many bugs as `xhigh`) |
| `medium` (default) | Queue items, page sections, generator changes, bug fixes with a test |
| `high` | A check that fails now and then, a changed file or block that other scripts read (official: both hide cases that are easy to miss), a bug with no test yet, work across `app.js` and the generator, performance or layout-shift hunts |
| `xhigh` ("Extra high") | Whole-site audits, redesigns, research that ends in a plan, long unattended runs |
| `max` | One hard bug or a security review after `xhigh` failed. Users report it over-runs: one small fix took 5 hours |
| `ultracode` | Not a level: a Claude Code setting that runs many agents. Not for this site's normal work |

**Where to set it.** Claude Duet: Settings, model and effort (since 21 Dec 2026; applies to chat and the tasks you start;
briefs, check-ins and scheduled tasks keep Duet's own default). Claude Code: the model picker's Effort, or `/effort`. A
Claude Code Project: Project settings > General > Threads. A scheduled task: its own model selector; pick a named model, since
"Default" offers no levels. `ultrathink` raises one turn to `xhigh` only when typed in a terminal, VS Code or a local
desktop session; in cloud and Duet threads it doesn't, so change the setting.

**Plan use.** Higher effort uses the limits faster; Anthropic publishes no figure. Leave Duet on Medium for everyday
site work and switch to Extra high for an audit or a redesign, then back. Usage counts half until 4 pm PT on
3 Jan 2027, so limits will feel tighter after that date with no change in how we work.

## 3. Hand over a task
```
Goal: <what a visitor sees or can do, on which pages>
Why: <the reason, so edge cases go the right way>
Done means: <named checks and their summary lines>
Limits: <files or behaviour that must not change; a time or a number of rounds>
Can't be seen from the repo: <terms, owner decisions, accounts>
Do what I asked. If you notice other work worth doing, list it at the end and leave it alone.
End with Blocked on owner / Changed / Found, each command with its summary line, and what you couldn't check.
```
- One goal per task. Bare "Continue" in a long chat, and "deep pass on everything" with no target, were our least
  productive prompts; "everything near its size limit" was one of the best.
- For a bug or a slow page, give the measurement and ask for the cause: "measure first, fix the biggest cause, keep a change only if
  it's clearly faster and the tests still pass, show before and after".
- A time box works, "aim for about 60 minutes", but check the result is finished: a few of Anthropic's runs stopped early.
- A chat message outranks `CLAUDE.md` in practice (reported: file rules held 36 of 36 times, then failed 5 or 6 of 6 after "no
  need to check with me"). So a broad "full approval" removes "ask first" lines without meaning to. What must never happen
  belongs in CI or GitHub settings.

## 4. By kind of work on this site
**Long unattended runs.** Finish line first, then: a checklist in a file, commit and push at each finished part, the full QA once at
the end, and stay in the turn until CI answers. Run at most three threads at a time, never two on the same files. Run scripts with
input closed (`< /dev/null`): a command waiting for a key press hung for ten minutes in one report.

**Code review.** One plain review by a session that didn't write the diff, at `low` or `medium`, then check each finding
against the code before fixing it. Reported: a many-step review skill found the same bugs as one plain request at 16 times the cost;
5.6 finds more than 5.5 but leaves more comments. [`REVIEW.md`](../../REVIEW.md) holds our questions;
`/code-review medium` reads it. One round is enough: fix what's real, list the rest in the PR with the reason.

**Design and front end.** 5.6's default look is a flat coloured hero, often yellow (reported), and it repaints existing pages.
- For an existing page: "don't change colours, fonts or layout except where I say" (reported: kept the brand colour
  6 of 6 times, 0 of 6 without it).
- For a new look: show mockups with real site data first, get the pick, then build. That order shipped in 40 hours; building
  first (PR 73) never shipped.
- Name what to avoid, not "avoid a generic look". Ours: no purple as the main colour, no fourth theme.
- Check 320 and 375 px, three themes, and long coin names. Then one critique by a fresh session, two rounds at most.

**The /mcp server.** Keep tool names, descriptions and schemas stable: a tool list that changes in mid-conversation can fail for
clients on 5.6. Use only standard JSON Schema words (no `nullable`, no `x-` keys). Say in the reply text when a tool failed.

**SEO and content.** Good at auditing and at noticing that a page already covers a phrase; check its reading of filtered exports
and its "thin content" flags on link lists. It writes flat prose (reported), so keep to computed facts, which is our rule anyway.
No evidence exists yet on how its text ranks.

**Research.** Start the prompt with: "Keep each tool output small. Use narrow search terms and print only the few lines or the one
section you need. The reader sees only your final answer, so anything you found and left out is lost to them." It cut cost 10 to 33%
in Anthropic's tests with slightly lower scores, and isn't meant for coding. Ask for the mechanism, not only the finding.

## 5. Writing CLAUDE.md, rules, skills and notes
- Two tests for a line: could Claude find this by reading the code, and would it go and look? If both are yes, leave it out.
- Plain sentences with the reason beside the rule. No capitals for emphasis, no "think hard", no "be thorough".
- One place per rule. Two files that differ cost more than either: 5.6 tends to follow the stricter one.
- A note says what it is for: "list at most 5 coins **in the home hero**". Reported: an unscoped "at most 5" cut a 12-item
  report to 5.
- Hard limits go where they're enforced: CI (`site-checks`, `seo-lint --base`, `classify-change`), GitHub settings.
- When a model changes: `/doctor prompt-audit` in a terminal, or `/claude-api prompt-audit` in a thread, over
  `CLAUDE.md`, `.claude/`, `REVIEW.md` and this folder's two guides. It proposes edits and changes nothing.

## 6. Tools and plugins, judged on this site
| Tool | Verdict |
| --- | --- |
| Cloudflare connector | Most useful: DNS, zone settings, Workers, KV, crawler logs, deploy status. Can't read billing. Not in every session |
| Headless browser from npm (workflow guide, section 1) | Runs our browser tests in a cloud thread |
| `mcp__remote-browser__*` cloud browser | Opens the live site and previews and takes screenshots where Bash can't reach them |
| Built-in `/code-review`, `security-review`, `simplify` | Good; load in Duet threads |
| audit-suite, ui-design-review, dashboard-design, frontend-design | Useful as checklists for contrast, tap targets, chart axes and layout. Not as style givers: 11 of 18 design skills made 5.6's pages worse in one test (reported) |
| cloudflare:web-perf | Found analytics blocking the first paint (30 Nov) |
| CoinMarketCap connector | Weekly coin identity check |
| claude-api | Model facts, prompt audit, MCP and API details. Read it before writing about a Claude model |
| Parallel Search | Reads pages other fetchers can't; the free search tier is rate-limited |
| superpowers | No thread shows it changing an outcome, and its start-up text loads in every session |
| Windsor.ai (Search Console) | Not signed in yet. Search Console data is the most valuable missing input |

Every plugin that's on adds text to every message. Turning off the ones this site doesn't use is the cheapest saving.

## 7. Keeping plan usage low
| Cost driver | What we do |
| --- | --- |
| Effort higher than the job needs | Section 2 |
| Repeated full QA | Quick check per part, full QA once, don't re-run what passed |
| Many small tool calls, polling | `scripts/weekly-refresh.sh`, `tests/wait-deploy.sh`, `tests/run.sh` print one line per check |
| Reading generated files | Grep them (`CLAUDE.md`) |
| Long chats | A new thread for a new topic; close finished tasks |
| Parallel threads on one repo | Bursts of up to about eight were followed by limits that stopped work for a day (28 Nov) and three days (3 Dec) |
| Subagents | Say how many. Useful for separate reading jobs and one fresh review; costly as a habit |

## 8. Guardrails that don't depend on the model
- No raw search queries, analytics or credentials in this repo or in a prompt; it is public.
- Name what is off limits. In one simulation, higher effort acted without asking more often, not less (reported).
- The automated runs edit data files only, never templates, `assets/app.*`, `scripts/`, `tests/`, `_headers`, `.github/` or `CLAUDE.md`.
- No AI-written filler, no predictions, no invented figures. Anthropic's usage policy (12 Nov 2026) also bars seeding AI answers
  with manipulative content.
- Opus 5.6 can hand some cryptography and maths research to an older model. No crypto price site was reported as affected.
