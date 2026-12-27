# Crawlers, outreach and automation (6 Dec 2026)

Owner's ask: research and plan automated outreach, run automated SEO passes, and find original ways to use the
latest tools, connectors and plugins to build the site's reputation. The ranked plan is a Claude Doc
("CryptoPriceTicker: automated outreach and SEO plan"); this note keeps the evidence and the rules for later sessions.

## What crawlers fetched, 30 Nov – 6 Dec (Cloudflare request analytics, user-agent match)
Read with the Cloudflare connector (GraphQL `httpRequestsAdaptiveGroups`, filtered by user agent) and summarised by
`scripts/crawl-watch.mjs`. Counts stay out of this public repo (like the Search Console figures); they are in the
owner's plan Doc. User agents can be faked, so small counts are approximate.

- **Googlebot:** two sitemap pages (home and /coin/btc/). Most of its requests were robots.txt, ads.txt, sitemaps and
  assets, and about a sixth went to the old `mail.`, `app.`, `www.` and `secure.` hosts (now 301s).
- **Bingbot:** more than half of the sitemap pages, mostly coin pages, since IndexNow; a few requests a day on guessed
  sitemap names that 404.
- **OAI-SearchBot (ChatGPT search):** most coin, compare and sector pages, several times each.
- **ChatGPT-User (live fetches when someone asks ChatGPT):** mostly the home page, plus dozens of coin and compare pages.
- **ClaudeBot, Claude-SearchBot, PerplexityBot, Applebot:** a few pages each; Applebot reads /compare/ pages.

Conclusions:
- Still true from INDEXING-PLAN: nothing technical blocks Google; it has almost no demand for this domain. Google
  crawls robots.txt and the home page and stops. Links from sites Google already crawls are the lever.
- AI search (ChatGPT, then Bing/Copilot) already reads the site. Keeping coin pages correct and quotable matters now,
  not only after Google indexes them.
- Small crawl waste worth fixing when the generator is free of open PRs: redirect `/sitemap_index.xml`,
  `/sitemap.xml.gz`, `/sitemaps.xml`, `/sitemap.txt` to `/sitemap.xml` (crawl-watch prints the lines). `//market/`
  is fetched by OpenAI's crawlers and served with a canonical to `/market/` (no link to it exists in the repo).

## Automation that is allowed, and what isn't
- Hacker News, Reddit and Stack Exchange forbid automated or undisclosed promotional posting; Google's spam policies
  count automated link building and links in comments or forum signatures as link spam. So automation finds chances,
  drafts and monitors; a person reads, decides and posts in their own words, saying they run the site.
- Public APIs used by `scripts/outreach-scan.mjs`: Hacker News (Algolia), Stack Exchange (anonymous, 300 requests a
  day), GitHub issue search (anonymous, 10 a minute). Not used: Reddit (API needs an approved app and forbids this
  use without one), Bluesky search (unconfirmed whether it still answers without a sign-in; not checked here).
- In Claude cloud sessions the sandbox blocks Hacker News and Stack Exchange; GitHub works. The weekly workflow
  `outreach-watch.yml` runs on GitHub's runners, which reach all three.
- GitHub search must be limited to titles (`in:title`): body search matched dozens of long agent checklist issues.

## Tools in reach and what each can do for reputation
- Cloudflare connector: crawler logs (above), cache/redirect rules (owner's yes for settings).
- Windsor.ai (installed, sign-in unfinished): Search Console queries and indexing, weekly, without CSV exports.
- Gmail/Calendar: draft pitches to data journalists and tool lists for the owner to send.
- CoinMarketCap/Coinbase/Crypto.com connectors: read-only market data for fact checks in drafted posts.
- Claude Docs / artifacts: the plan, monthly data notes to pitch.
- Scheduled routines (set up by the channel): weekly crawl-watch, monthly data note drafts.
