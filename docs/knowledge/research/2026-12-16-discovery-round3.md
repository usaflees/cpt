# Discovery round 3: hands-off ways to get found (16 Dec 2026)

Asked by the owner: "new ways you can get us found without me having to do anything". Builds on
`2026-12-07-discovery-ideas.md`. Facts with sources are in `facts.jsonl` (ids named below).

## Already live (checked 16 Dec 2026)
robots.txt welcomes every search and AI crawler; sitemap.xml plus three section sitemaps with honest date-only
lastmod; IndexNow after every deploy; market/feed.xml with WebSub; llms.txt; /mcp server listed in the MCP Registry;
AI-catalog and MCP server card; `max-image-preview:large`; dateModified on coin pages. Cloudflare does not block AI
crawlers on this zone (AI bots protection off, Bot Fight Mode off).

## Built (draft PR, waits for the owner's yes)
- **updates.xml**: an Atom feed of every page changed in the last 30 days, dates copied from sitemap.xml. Google and
  Bing accept feeds as sitemaps and fetch them more often than a full sitemap; robots.txt lists it; the deploy job
  pings Google's WebSub hub when it changes (`google-feed-as-sitemap`). seo-lint keeps it in step with the sitemap.

## Found, not built
- **What gets pages cited by AI answers** (`ai-citation-retrieval-dominates`, confidence: claim): being in the
  engine's index matters far more than page features; markup and llms.txt showed no measurable effect. ChatGPT search
  and Copilot use Bing's index, Claude uses Brave's (`claude-search-brave`). So: keep Bing crawling (IndexNow, feeds),
  and get Brave to find the site through links.
- **Brave**: no webmaster console, sitemap or IndexNow; it finds pages through links and its own crawl. It has a
  public page for asking it to fetch a URL. Submitting there is an outside submission: owner's yes first.
  Not confirmed: whether Brave has indexed the site (this workspace can't reach search.brave.com).
- **Cloudflare Crawler Hints** (`cloudflare-crawler-hints`, status owner): free switch; sends change signals to
  IndexNow engines. A zone setting change: owner's yes first.
- **Cloudflare Search for Agents** (`cloudflare-search-for-agents`): beta, edits pages at the edge, can bill. Hold.
- **Markdown for Agents** (`cloudflare-markdown-for-agents-pro`): Pro plan only. Not worth paying for.
- Directories, awesome lists, outreach and social accounts publish in the owner's name: listed for the owner, not done.
