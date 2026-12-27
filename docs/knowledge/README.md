# Knowledge base

Everything learned while building and optimising cryptopriceticker.com, in one place, for the owner and for
Claude sessions (interactive and scheduled). Start with the playbook; open the research notes only when you need
the evidence behind a rule.

| File | What it holds | Update when |
| --- | --- | --- |
| [facts.jsonl](facts.jsonl) → [FACTS.md](FACTS.md) | **The knowledge store**: every sourced, dated finding (Google, AI search, Bing, Cloudflare, Claude tooling, our own measurements) with status, confidence and a re-check date. `node scripts/kb.mjs` prints the digest; `--topic`, `--status`, `--find` query it | Any new finding: add a line, run `node scripts/kb.mjs --write` |
| [HANDOFF.md](HANDOFF.md) | **Start here in a new session**: where things stand, what's blocked on the owner, tooling notes | End of every long session |
| [../STRATEGY.md](../STRATEGY.md) | **The roadmap**: measured baseline, pillars A–F, prioritized backlog, what we decided against, KPIs | Roadmap items ship or priorities change |
| [../NEWS-AND-MONETIZATION.md](../NEWS-AND-MONETIZATION.md) | News block and phased, compliance-gated monetization plan; decisions only the owner can make | Owner decisions, phase changes |
| [PLAYBOOK.md](PLAYBOOK.md) | The working rules: SEO, content, performance, accessibility, growth, measurement, security, each marked done / owner action / next / don't | A rule changes or a "next" item ships |
| [DECISIONS.md](DECISIONS.md) | Dated decision log with the reason and source for each choice | Any non-obvious choice is made or reversed |
| [STATE.md](STATE.md) | Snapshot of the live site: pages, features, scores, QA results, open owner actions, known trade-offs | In the same pull request as each release |
| [CLAUDE-MODEL.md](CLAUDE-MODEL.md) | How to get the most out of the current Claude model here (Opus 5.6): what changed, effort levels, how to hand over a task, by kind of work, tools worth using, plan usage. [CLAUDE-OPUS-5-5.md](CLAUDE-OPUS-5-5.md) only points to it | A new model, or a tested change in how it behaves |
| [ACCESS.md](ACCESS.md) | Who can change the repository and publish the site: every path, what the repo enforces, the owner's settings checklist, public vs private | Access, workflows or hosting change |
| [CLAUDE-CODE-WORKFLOW.md](CLAUDE-CODE-WORKFLOW.md) | How sessions are set up here (what cloud and Claude Duet threads load), the feature recipe, asking the owner, keeping threads cheap, scheduled tasks. Summary auto-loads from `.claude/rules/claude-workflow.md` | New Claude Code or Duet features, a change in how we work |
| [RETROSPECTIVE.md](RETROSPECTIVE.md) | What we did Oct 29 – Nov 3 and Nov 4 – Dec 27, what it achieved, what went wrong and the lessons | After a major round of work |
| [research/](research/README.md) | Raw, sourced research snapshots (web crawls of Google, Bing, Cloudflare, Anthropic and practitioner sources) | New research round (add a new dated file; don't rewrite old ones) |

Related, outside this folder:
- [../../CLAUDE.md](../../CLAUDE.md): the short instructions every Claude session in this repo loads.
- [../SELF-IMPROVING.md](../SELF-IMPROVING.md): the rules the automated loop follows.
- [../../REVIEW.md](../../REVIEW.md): what a code review here looks for (read by `/code-review`).
- [../DAILY-TASKS.md](../DAILY-TASKS.md): the daily scheduled tasks' prompts (build, SEO, check), none running. [../WEEKLY-TASK.md](../WEEKLY-TASK.md) is retired.
- [../LAUNCH-KIT.md](../LAUNCH-KIT.md): launch checklist, venues and post skeletons.
- [../AUDIT.md](../AUDIT.md): the original audit (October 2026), kept as history.
- [../../tests/README.md](../../tests/README.md): the QA suite (`bash tests/run.sh`).

## How to use it
- **Start of every session:** `node scripts/kb.mjs`. For a topic: `node scripts/kb.mjs --topic google` (or `--status owner`, `--find indexnow`).
- **Before changing the site:** read the relevant PLAYBOOK section and check DECISIONS for a past call on the same thing.
- **In the release's own pull request:** its line in STATE.md, its tick in QUEUE.md, and a DECISIONS.md row for a real choice.
- **New research:** save it as `research/YYYY-MM-DD-topic.md` with sources inline, add each finding to `facts.jsonl`
  (with confidence and a re-check date), then fold any changed rule into PLAYBOOK.md and log the decision. Research files are snapshots: correct a mistake with a note, don't rewrite them.
- This repo is **public**. Never add search queries, analytics exports, credentials or personal data here; they
  belong in the private `usaflees/cpt-telemetry` repo.
