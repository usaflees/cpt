# Monthly AI-answer watch: citation-gap steps (SEO plan step 9, 21 Dec 2026)

The monthly routine already asks each tracked question with web search and Parallel Search and records who is cited
(baseline 15 Dec in the channel's notes). These steps turn that record into one fix a month, using the AgentGEO
method (fact `ai-citation-question-match`): diagnose why a specific page isn't cited, then make a small targeted edit.
They never publish, post or submit anything outside this repo.

## For each tracked question
1. **Is our page eligible?** Name the page on cryptopriceticker.com that should answer it (or "none"). Check it is in
   sitemap.xml, `index, follow`, and that its answer is in the HTML a crawler gets (no JavaScript):
   `node scripts/seo-audit.mjs --pages` shows words and issues per page.
2. **Who was cited instead?** For the top 3 cited pages, read each one and note in one line what it has that ours
   lacks, in these buckets: intent (answers a different question), missing fact (no figure, date or source), stale,
   access (blocked, script-only, heavy boilerplate), or not retrieved at all (ours isn't in the engine's index).
3. **Pick one fix**, the cheapest bucket first:
   - not retrieved: an indexing step (owner's Search Console, Bing or Brave step; record it, don't do it);
   - access: make the answer server-rendered;
   - intent or missing fact: change the page's title, H1 or first paragraph so it answers the question in the
     searcher's words with a dated figure, editing about 5% of the page at most;
   - none of ours fits and the question is in scope: add a section to an existing page (no new URL family).
4. **Record** one line per question in the routine's post: cited (yes/no), bucket, the fix chosen, and the PR if one
   was opened. Open at most one draft PR per run. Content edits wait while a Google core update is rolling out.

## Never
No FAQ or Dataset markup, no llms.txt or "chunking" tricks, no pages written for a single query, no AI filler, no
posts or submissions in the owner's name.
