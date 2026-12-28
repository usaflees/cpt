# Getting indexed and ranked on Google: step-by-step plan (12 Nov 2026)

Written from the owner's first Search Console exports (Page indexing and Crawl stats, to 9 Nov). The figures
themselves stay out of this public repo; this file records what they mean and what to do.

## Update 28 Dec: A1 and A3 are done; requests started
- **Sitemaps (A3) are done.** The owner's Search Console screenshot (27 Dec) lists only the four https sitemaps, submitted
  25 Nov and read 26–27 Dec with status Success; there is no `http://` entry. The Domain property (A1) exists. The notes
  of 24 Nov, 6 Dec and 14 Dec below that ask for the sitemap swap are out of date.
- **Request indexing (B) started 27 Dec:** 10 pages a day from a 16-day list, most important first (sector hubs and the
  converter on day 1).

## Update 21 Dec: deep pass, same answer
- **Checked:** Cloudflare zone (Bot Fight Mode, AI-bot blocking, crawler protection, managed robots.txt all off;
  security level low; no custom WAF, managed or rate-limit rules; only the www and old-host redirects), the live
  deploy (matches `main`), `_headers` (noindex only on pages.dev, `/embed/` and repo folders), robots.txt, canonicals.
- **Googlebot's week (zone logs):** 200 on robots.txt, all four sitemaps, `updates.xml`, the home page and
  `/coin/btc/`; no 403, 429 or 5xx; no challenge. It has every URL and still requests no other page. `/coin/btc/`
  is its most-read page because old external links redirect there: Google crawls where links point.
- **So the cause is Google's choice, not a block:** a re-registered domain with an old footprint, no earned links,
  spam links from Oct–Nov 2026, and 114 coin pages that share most of their wording (seo-audit: 38% own phrases on
  average) in a niche full of new look-alike price sites. Only B (Request indexing) and C (first links) move it now;
  making coin pages less alike is the slower on-site lever.

## Update 14 Dec: fresh sweep
- **Still no technical block.** seo-lint 0 errors on 154 pages; every page `index, follow` with a self canonical; the
  only `noindex` is the widget (and `?embed=1` copies). Cloudflare zone: Bot Fight Mode, AI-bot blocking and crawler
  protection off, security level low, no custom WAF rules. Googlebot gets 200s.
- **What Googlebot did (11-14 Dec):** robots.txt, the home page, `/coin/btc/`, the scripts those pages load, and old
  coin pages from the previous site under other languages (`/zh/currencies/unus-sed-leo`, `/ko/…`, `/tr/…`), which
  were 404. Only `/en/currencies/*` redirected. **Fixed:** every `/<lang>/currencies/*` and `/currencies/*` now
  301s to the `/en/` form and on to our coin page, so the URLs Google already wants lead it to current pages.
- **Template-heavy coin pages fixed:** 34 coin pages were under 35% own wording (seo-audit), now none. The
  converter's 58 currency options (the same on every coin page) moved out of the page text into a template the
  script fills, and 71 coins got a "How it works" section with dated key facts (`content/coin-profiles.json`). On 28 Dec all
  114 got a sourced background, which took coin pages from 38% to 51% own wording and sector hubs from 63% to 75%.
- **Owner steps are still the lever:** A3 (sitemap swap), B (Request indexing), A4 (Bing import), C (first links).

## Update 6 Dec: robots.txt, sitemaps and crawler logs checked
- **robots.txt and all four sitemaps are correct** (live copies match the repo; 154 URLs, exactly the indexable
  pages; canonical, `index, follow`; lastmod from content hashes). Repo folders return 404 through the middleware,
  and the guessed sitemap names (`/sitemap_index.xml`, `.gz`, `/sitemaps.xml`, `/sitemap.txt`) now 301 (PR #68).
- **Fixed since 24 Nov:** `www`, `mail.`, `secure.` and `app.` now 301 instead of failing DNS (A6), and HTML pages
  answer conditional requests with 304 (the ETag fact in `facts.jsonl`).
- **Still the same picture:** Googlebot's week (zone analytics, 30 Nov–6 Dec) reached the home page, `/coin/btc/`
  and the widget, nothing else; Bingbot read most coin pages. So the lever is still crawl demand, not the files.
- **Built:** the home page (the page Google re-reads) now links all nine sector hubs ("Crypto lists by sector");
  before, no hub was linked from it.
- **Owner steps that still matter most:** A3 (remove the old `http://` sitemap and submit the four current ones),
  B (Request indexing, starting with the sector hubs), A4 (Bing Webmaster Tools import), and first links (A7).

## Update 24 Nov: new exports (crawl stats to 17 Nov, Sitemaps, Bing Site Explorer, referring domains)
- **Crawling is still flat:** 4–11 Googlebot requests a day since 4 Nov, 99% "Refresh" and under 1% "Discovery";
  only ~7% of requests are HTML pages. About a fifth still fail: DNS errors on the old `mail.` and `secure.` hosts
  and 404s for old addresses. Same picture as 9 Nov, so steps A3–A6 and B below are still the levers.
- **Search Console still uses the 2021 sitemap submissions.** `https://…/sitemap.xml` was last *submitted* on
  20 Dec 2021 (Google re-reads it: last processed 21 Nov, 132 URLs, while it lists 154 today), and an old
  `http://cryptopriceticker.com/sitemap.xml` sitemap index from 30 Nov 2021 (160 URLs from the old script) is still
  listed. **Do:** Sitemaps → open the `http://` entry → ⋮ → *Remove sitemap*; then submit `sitemap.xml`,
  `sitemap-coins.xml`, `sitemap-sectors.xml` and `sitemap-pages.xml` again (step A3).
- **Bing hasn't seen the new site.** Site Explorer lists 2 URLs (the home page over http and https), both
  *Excluded*, last crawled 21 and 25 Sep 2026, before the relaunch; it also remembers `app.cryptopriceticker.com/account`
  from the old script. The site is not blocking it (checked 24 Nov: Bingbot gets 200, `index, follow`, no
  `X-Robots-Tag`; all four sitemaps serve 200 XML; the IndexNow key file is live). **Do, in Bing Webmaster Tools:**
  1. *Sitemaps* → Submit sitemap → `https://cryptopriceticker.com/sitemap.xml`.
  2. *URL Inspection* → `https://cryptopriceticker.com/` → *Live URL* → **Request indexing**; note the reason it
     gives for "Excluded" and drop it in a chat.
  3. *URL Submission* → paste the day-1 and day-2 URLs from section B (Bing takes more than 10 a day).
- **Old hosts:** add `app.` to step A6's DNS list with `mail.` and `secure.` (Proxied records plus a redirect rule
  to `https://cryptopriceticker.com/`), so crawlers get one 301 instead of DNS errors.
- **Update 30 Nov (Ubersuggest):** 284 referring domains / 2,745 links are recorded for the domain name, but none was
  earned by today's site (old links, directories, Nov 2026 spam). Old addresses that ground.news and others still link
  to now redirect; reindex `/market/`. Analysis, disavow draft and rules: `docs/BACKLINKS.md`.
- **Links:** the site has 0 referring domains. LiveCoinWatch has 500 in the same export, but 10 of them supply 74% of
  its 34,385 links: small exchanges and coin projects that link site-wide (footers, price widgets on every market
  page), plus Telegram, Bitcointalk and blogs. Our widget and badge links are `nofollow` since 28 Dec (link-spam
  policy), so embeds on small exchanges, coin projects and crypto blogs bring visitors, not ranking credit. Links that
  count are ones a site writes itself, such as a quoted figure, and the GitHub repo link (A7).

## What the exports say
- **Only the home page is indexed.** Every other sitemap URL is "Discovered – currently not indexed": Google
  knows the address from the sitemap but has never fetched it. The three other excluded URLs are expected (the
  widget's `noindex`, one redirect, one canonical alternate).
- **Google is barely crawling.** After the first three days it dropped to a handful of requests a day. Almost all
  of them re-rendered the home page: about two thirds were images and other page resources, only a few percent
  were HTML pages, and under 1% was discovery of new URLs.
- **About a fifth of requests failed, all left over from the earlier site on this domain:** 404s for old addresses
  and DNS errors for two old hosts (`mail.` and `secure.`). The owner confirmed (12 Nov) that the earlier site was
  their own crypto price site, a CodeCanyon PHP script run around 2021–2022, so Google's memory of the domain is
  on-topic and its old addresses can be redirected to today's pages where they match. Our own server is fast and
  Search Console reports no host problems.
- **Conclusion:** nothing technical is blocking Google. It has little demand for a re-registered domain with an old
  footprint and no links. The levers, in order: check the domain's history, ask for the key pages, earn the first
  links, keep the site cheap to crawl, and give it weeks.

## A. Owner, once (about 20 minutes)
1. Search Console → **Security & Manual actions**: both reports must say "No issues detected". If a manual action
   from the old site is listed, press *Request review* and say the 2022 script was retired, the domain was
   re-registered on 22 Oct 2026 and it now serves a new static site. Nothing else in this plan works while a manual
   action is open.
2. Search Console → **Removals**: nothing should be listed for this domain. Cancel any old request.
3. **Sitemaps:** submit `sitemap.xml`, `sitemap-coins.xml`, `sitemap-sectors.xml` and `sitemap-pages.xml`. The three
   section files let the Page indexing report show coins, sectors and other pages separately.
4. **Bing Webmaster Tools:** *Import from Google Search Console*. Bing usually indexes a new site sooner, and it
   feeds DuckDuckGo, Copilot and part of ChatGPT search. IndexNow already reports every change to Bing.
5. Crawl stats → *By response* → **Not found (404)** → export the examples, and **Links → Top linked pages
   (externally)** → export; drop both files in a chat. Old addresses from the 2022 script that match a current
   page get a 301 redirect (those with external links first); the rest are left to expire. `/coin/<name>/` and
   `/coin/<TICKER>/` already redirect, so old addresses of that shape are covered.
6. **DNS (Cloudflare):** add `www` (AAAA `100::`, Proxied) plus the www → root redirect rule, and delete the
   duplicate `_dmarc` record that contains `p=none`.
7. **GitHub repo → About:** Website `https://cryptopriceticker.com`, a one-line description and topics. It is a
   crawlable link from a site Google visits constantly.

## B. Owner, daily for about two weeks (5 minutes)
Search Console → URL Inspection → paste one URL → **Request indexing**. Google accepts roughly 10 a day, and asking
twice for the same URL doesn't help. All URLs start with `https://cryptopriceticker.com`.

| Day | URLs |
| --- | --- |
| 1 | `/sector/layer-1/` `/sector/layer-2/` `/sector/ai/` `/sector/defi/` `/sector/depin/` `/sector/memecoins/` `/sector/privacy/` `/sector/gaming/` `/sector/stablecoins/` `/convert/` |
| 2 | `/heatmap/` `/widgets/` `/about/` `/trust/` `/coin/btc/` `/coin/eth/` `/coin/bnb/` `/coin/xrp/` `/coin/sol/` `/coin/doge/` |
| 3 | `/coin/trx/` `/coin/hype/` `/coin/zec/` `/coin/xmr/` `/coin/link/` `/coin/ada/` `/coin/bch/` `/coin/xlm/` `/coin/near/` `/coin/uni/` |
| 4 | `/coin/ltc/` `/coin/avax/` `/coin/sui/` `/coin/gram/` `/coin/hbar/` `/coin/shib/` `/coin/qnt/` `/coin/tao/` `/coin/pepe/` `/coin/okb/` |
| 5 | `/coin/aave/` `/coin/sky/` `/coin/mnt/` `/coin/dot/` `/coin/icp/` `/coin/paxg/` `/coin/wlfi/` `/coin/ondo/` `/coin/aster/` `/coin/ena/` |
| 6+ | The remaining coins in the order of the home page table, 10 a day; stablecoins last. |

Stop once the Page indexing report shows Google crawling pages by itself (the "Discovered" count falling without
requests).

## C. First links, one a day (the real unlock)
"Discovered – currently not indexed" on a new domain is mostly a demand problem, and links from sites Google
already crawls are what create demand. `docs/LAUNCH-KIT.md` has the drafts. In order of effort:
1. GitHub repo About link (step A7) and the repo README link (already there).
2. Your own profiles: X, LinkedIn, GitHub profile, any site you control. Embed the widget on one of them.
3. Listings: AlternativeTo (as an alternative to CoinMarketCap/CoinGecko), Product Hunt, relevant GitHub
   "awesome" lists (crypto tools, self-hosted dashboards), free widget directories.
4. One community post where the tool answers a question (a ticker for a stream, a no-login tracker, a price
   widget for a blog). Write it yourself; don't mass-post.
Never buy links or use link exchanges: on a domain with an old footprint that is the fastest way to a manual action.

## D. Site side (the daily build task works through `docs/QUEUE.md`)
- Done: honest `lastmod`, section sitemaps, IndexNow after every release, name and upper-case redirects,
  `pages.dev` copies `noindex`, valid robots.txt, crawler-access checks in `check-live`.
- Queued: fewer image requests when Google renders the home page (one icon sprite instead of a request per coin),
  so the little crawling Google does goes to pages instead of logos.
- Keep releases batched (the daily build ships at most once a day): every asset change makes Google re-fetch the
  scripts and styles before it gets to pages.

## E. Hold for now
- **No new URL families** (comparison pages, category hubs, per-currency pages; PR #16, closed 6 Dec) until at least half of
  today's pages are indexed. Google has not crawled the pages that exist; more templated URLs lengthen the queue and
  raise the risk that the site is judged as mass-produced.
- **Don't `noindex` or remove coin pages yet.** If the indexed count hasn't moved four weeks after steps A–C,
  the fallback is to list only the top ~40 pages in the sitemap and let the rest be found through links.

## F. Measure weekly (Mondays)
Export the same two reports (Page indexing → Export; Settings → Crawl stats → Export) and drop them in a chat, or
finish the Apps Script collector (`scripts/telemetry/README.md`) so the numbers arrive by themselves. Watch three
things: pages indexed, crawl requests per day, and the share of requests that are HTML.

## What to expect
Google's own figures put first crawling of a new URL anywhere from hours to "weeks or never" on a site it does
not yet trust. Requested URLs are usually fetched within days; pages left to the sitemap follow once links exist.
Rankings come after indexing: the pages have to be in the index for a few weeks before positions settle.
