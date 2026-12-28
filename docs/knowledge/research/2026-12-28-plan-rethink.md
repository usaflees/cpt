# SEO plan rethink (28 Dec 2026)

Asked: pull fresh data, judge the plan (steps 1–21 in `2026-12-21-seo-plan.md` and `2026-12-28-growth-presence.md`) and
change course where the data says so. The owner's Search Console figures stay out of this public repo; the plan doc holds them.

## What the data says
- **Google still hasn't crawled the site.** Search Console's page counts have not moved since 23 Nov (one page indexed, the
  rest "Discovered – currently not indexed"), the sitemaps were read on 26–27 Dec, and the daily indexing requests began on
  27 Dec. Daily impressions are in single digits. Bing and the AI search crawlers keep reading most pages (weekly crawler report).
- **"Discovered" for almost a whole site means Google sees little reason to spend crawls on it.** Guides from 19–27 Dec
  agree: links from pages Google already visits, a reliable server and fewer near-duplicate URLs; rewriting pages Google
  hasn't fetched changes nothing (ultrascale.io 19 Dec, trywebtec.com 26 Dec, launchqa.io 27 Dec; Google's crawl-budget
  guide names sites with a large share of Discovered URLs). Our server and URLs are clean (deep pass, 21 Dec).
- **Google preannounced a January 2027 core update** that "focuses on improving how our systems evaluate content,
  including freshness, especially when people ask longer, more complex questions" (Search Status Dashboard, 16 Dec; official).
- **ChatGPT is where AI traffic comes from, and it reads new pages fast.** ChatGPT sent 95.66% of AI referrals in November
  (SE Ranking, 22 Dec; study). On one site Bingbot reached every new page in about 12 hours and ChatGPT cited 63% of new
  pages, a median 2.5 days after publishing (meikai.ai, 8 Dec; case). A small blog went from 0 to 155 Bing AI citations
  within about three weeks of being indexed (yunuserturk.com, 4 Dec; case). Bing Webmaster Tools' AI Performance report is
  the only first-party count of AI citations (Copilot and Bing).
- **Our long-tail niche has filled up.** Pages read on 28 Dec: exchange price gaps (maketo.com, monthly since 2017;
  cryptonro.com; countroom.org), slippage (perpfinder.com, bykaranteli.com, cryptomatchapp.com) and year-to-date returns for
  600 coins (returnsview.com). Most are new, dated, computed tables like ours. Tables alone no longer set the site apart;
  the live in-browser feeds, the free widget and stream overlay, the MCP server and Claim Check still do.

## Changes to the plan
- **Two tracks.** Google stays the goal but is slow and depends on outside signals. Meanwhile, measure and win where
  crawling already works: ChatGPT, Bing and Copilot, Brave and Claude.
- **Measure first.** The Bing Webmaster Tools import moves up to sit with the indexing requests: it is ten minutes, and it
  is the only way to see AI citations and Bing queries.
- **Protect freshness.** The Live check now fails on data older than 9 days (this PR); the weekly report switches to the full
  year 2026 with the first January refresh.
- **Build tools, not more tables.** New work goes to what copies lack (live feeds, widget, MCP, Claim Check), not to further
  computed tables.
- **Dropped:** round-up outreach (owner declined, 28 Dec). Merged: the community, launch, video and profile steps become one
  optional owner step. The question-match pass is part of the content pass (PR 104).
- **Decision date for the sitemap trim (step 15): 12 Jan**, after the 16-day indexing-request run. If requested pages were
  crawled and nothing else moved, list only the top 40 pages (owner's yes first).
