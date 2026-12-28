# Growth and presence beyond page wording (28 Dec 2026)

Round 3 of the SEO plan (`2026-12-21-seo-plan.md`, steps 1–15). Asked: deeper research on growing the site's reach.
Read first: `docs/LAUNCH-KIT.md` (Oct), `docs/BACKLINKS.md`, discovery rounds of 7 and 16 Dec. None of the launch-kit
posts has happened yet, so the open question is which of them still pays, and what changed since October.
Strength of evidence: **official** (the platform's own page), **study** (a large independent sample), **vendor** (a
company measuring its own product or clients), **case** (one site). Sources were read on 28 Dec 2026.

## What changed or is new since October

1. **AI answers name a brand mostly when it appears in the pages they cite.** On unbranded questions a brand was named
   in 49% of answers when it was in the linked article, 9% when it wasn't (rankinai.io, 40,525 answers, 9 Dec; study,
   correlational). Brands mentioned in 10 or more of the cited sources were named 67% of the time, against 3% for none
   (Yext Research, 14 Dec; study). 36% of answers that recommend a brand cite a comparison or alternatives page
   (promptlyfound.com, 2,233 answers, 28 Nov; study). So: being listed in the "best free crypto widget / tracker"
   articles that answers already cite matters more than anything on our own pages.
2. **Reddit and YouTube feed Google's AI features, not ChatGPT or Claude.** Reddit mentions correlate 0.75 with AI
   visibility (Ahrefs, 260M prompts, 3 Nov; study, correlational). In a 52-day test, Reddit threads and YouTube Shorts
   earned AI citations almost only in Gemini, AI Overviews and AI Mode; ChatGPT and Claude cited only the blog
   (OtterlyAI, 30 Nov; case). YouTube was cited in 33% of AI Overview answers (Yext, 14 Dec). Reddit's share of ChatGPT
   citations fell from 6.8% in May to 0.7% in October (Search Engine Land, 7 Dec; study).
3. **Google said on 1 Dec that taking part in conversations is fine and can feed its AI answers, if it is authentic;
   undisclosed paid praise is not** (Search Central blog, 1 Dec; official).
4. **Reddit is narrow for self-promotion.** 0.59% of 107,650 active subreddits allow it unconditionally (KissMyPost, 14
   Nov; study); Reddit's own help names the "10% rule" used by many communities (official). r/CryptoCurrency still needs
   500 comment karma and a 60-day account (launch kit). Across 40 reports, a median 0.8% of Reddit views became site
   visits (rctrl.com, 18 Dec; vendor round-up).
5. **A small Show HN mostly creates copies, not votes.** A Show HN with 2 points produced 20 of a new tool site's first 45
   linking pages, nearly all from feed and dashboard copies (devpack on dev.to, 20 Dec; case). That still gives Google
   and Brave (Claude's search index) paths to the site. Product Hunt brought 13 visits and new dev.to/Medium accounts
   about 3 in one zero-budget test (aiyun.com.au, 7 Nov; case).
6. **Journalist requests are open to small sites and reject AI text.** HARO is free again (owned by Featured since April
   2025); of 1,742 first pitches 2–14 Dec, 28% were returned as AI-written; of 152 source mentions, 49% carried a
   followed link (HARO's own figures, Dec; vendor). Source of Sources is free; 34% of its queries came from independent
   sites in Sep–Dec, up from 23% (alexbrod.com, 2,550 queries, 17 Dec; study).
7. **Two or three real social profiles help small sites a little; broken profile links hurt.** After controls, +3
   positions for indie domains with 2–3 corroborated profiles, −10 for a 404 social link (seoroast.com, 23 Dec; study,
   correlational).
8. **Links still lead the rankings of new sites.** A new domain went to DR 48 in about five months at 5–7 links a month,
   6 of its first 18 links from "best tools" round-ups (mentiohunt.com, 15 Dec; case). Paid placements did nothing for a
   new domain in another test (ogtool.com, 20 Oct; case). Buying links stays banned here (`docs/BACKLINKS.md`).
9. **Original data earns citations when writers can find it.** A finance brand's monthly research went from 5–20 to
   70–200 citations a year (Vendry case, 8 Nov; vendor). Year-end is when writers look for full-year figures.

## Not now
- **Publishing the price data as a Kaggle, Hugging Face or Zenodo dataset:** the exchanges' terms restrict redistribution
  (`2026-12-10-data-rights.md`). Revisit only with written permission.
- **API and MCP directories:** covered by another thread (`docs/AI-DIRECTORIES.md`). Public APIs on GitHub is busy and
  `nofollow` (3,710 open pull requests on 22 Dec, findly.tools; study).
- **Pushing the widget for links:** Google names keyword-rich widget links as link spam; ours is brand-only already. The
  widget earns mentions only when a writer covers it, so it rides on step 18 below.

## New steps, ranked by what each should bring

| # | Step | Who | Evidence |
|---|---|---|---|
| 16 | **Year-to-date section on /market/** (built 28 Dec): the calendar year so far, the full year through January, in dated sentences writers can quote. | Claude (live on the owner's yes) | 9; AI citations favour fresh, fact-dense pages (content brief, 28 Dec) |
| 17 | **Get listed in the round-ups AI answers already cite** for "free crypto price widget", "crypto price tracker no login", "crypto heatmap by sector" (targets in the Dec 15 AI-answer watch). One short, honest note per author. | Owner sends; Claude drafts each note and finds where the author takes suggestions | 1, 8 |
| 18 | **Answer journalist requests** on crypto prices and market data (HARO, Source of Sources), offering a dated figure from /market/. In the owner's own words. | Owner signs up and writes; Claude can flag fitting requests and pull the figure | 6, 9 |
| 19 | **One launch round from the owner's accounts:** Show HN, r/SideProject, r/webdev Showoff Saturday (drafts in the launch kit, updated with the year-to-date figures). Expect discovery links, not traffic. | Owner | 5 |
| 20 | **A weekly YouTube Short of the market report** (30–60 s screen recording of the week's gainers, losers and sectors), on the owner's channel. | Owner records; Claude writes the script from the week's figures | 2, 3 |
| 21 | **Two or three real profiles linked from the site** (YouTube, Bluesky, GitHub mirror) with `sameAs` once they exist; never a link to a profile that doesn't exist. | Owner opens; Claude adds the links | 7 |

Measure: Search Console impressions and indexed count (weekly crawler report), referring domains in the next backlink
export (classify A–D per `docs/BACKLINKS.md`), and the monthly AI-answer watch for the brand being named.
