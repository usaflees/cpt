# Would a paid Cloudflare plan take the site to a new level? (2026-11-30)

The owner asked whether buying a Cloudflare hosting plan would let the site offer much higher-quality features and
stand out. Method: the project's history (QUEUE, DECISIONS, facts, research notes, the code in `functions/` and
`scripts/bell-worker/`), the live account (read through the Cloudflare connector), and Cloudflare's own pricing and
limits pages (read 30 Nov). Prices in USD.

## Short answer
- **Buy Workers Paid ($5 a month), but only when the first server feature is ready to ship.** It is the plan that
  matters: it lifts the per-run limits that would break the features users ask for most, and at this site's size
  everything else stays inside what $5 includes. Set a Workers spending limit at the same time.
- **Don't buy a website plan (Pro, $20–25 a month).** It adds image optimisation, more rules and ticket support,
  none of which this static, SVG-heavy site needs.
- **A plan alone won't make the site stand out.** It makes three things possible that free browser code can't do
  well: alerts that reach a phone when the site is closed, history the site records itself, and dependable
  scheduled jobs. Those can be real differentiators. Traffic is still limited by indexing and links
  (INDEXING-PLAN), and the biggest non-technical risk for server-side data is the exchanges' data terms (below).

## What the site uses today (account, last 7 days to 30 Nov)
| Piece | What it does | Use | Free limit |
|---|---|---|---|
| Pages | the whole static site | unlimited (static requests are free) | — |
| Pages Functions (`functions/`) | block private paths; `/mcp` AI tool endpoint | 4–133 requests a day | 100,000 a day, shared with Workers |
| Worker `cpt-bell` + KV | Bell Brief editions on a cron | 69 runs a week; CPU p50 1.9 ms, **p99 23 ms** | **10 ms CPU per run**; 5 cron triggers |
| D1, R2, Durable Objects, Queues | not used | — | — |

The Bell Worker already runs past the free CPU limit on its slowest runs; Cloudflare tolerates occasional overruns
but stops a Worker that hits the limit regularly (Error 1102). That alone is a reason to move to Paid once it runs
more often.

## Free vs Workers Paid, for what this site would build
| | Workers Free | Workers Paid ($5/mo) |
|---|---|---|
| CPU per run | 10 ms | 30 s default, up to 5 min (15 min for hourly crons) |
| Requests | 100,000 a day, then errors | 10 M a month included, then $0.30 per million |
| Outgoing requests per run | 50 | 10,000 |
| Cron triggers (account) | 5 | 1,000 |
| KV writes | 1,000 a day | 1 M a month |
| D1 / Durable Objects (SQLite) | 5 M rows read and 100,000 written a day, 5 GB | 25 B read and 50 M written a month, 5 GB |
| Queues | 10,000 operations a day | 1 M a month |
| Workers AI | 10,000 neurons a day, nothing more | same free amount, then $0.011 per 1,000 |
| Browser Rendering | 10 minutes a day | 10 hours a month |
| Logs | 3 days | 7 days, plus Logpush |
| On overrun | the operation fails | billed (or stopped by a spending limit) |

R2 (10 GB, 1 M writes, 10 M reads a month free) and static assets are the same on both. Source:
[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
[limits](https://developers.cloudflare.com/workers/platform/limits/),
[Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/),
[D1](https://developers.cloudflare.com/d1/platform/pricing/),
[Queues](https://developers.cloudflare.com/queues/platform/pricing/),
[R2](https://developers.cloudflare.com/r2/pricing/),
[Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/),
[Browser Rendering](https://developers.cloudflare.com/browser-rendering/pricing/),
[plans](https://www.cloudflare.com/plans/), [domain plans](https://www.cloudflare.com/plans/network-cdn.md).

## What a server makes possible, ranked by value to users
Each was parked in the project history because it needs a server; "fits" means it fits Goals 1–5 and DECISIONS.

1. **Alerts that reach your phone when the site is closed (Web Push).** Today alerts work only while a tab or the
   pop-out is open; late or missed alerts are the top complaint about every competitor (research Nov 8), and rivals
   charge for more than 1–3 alerts. A Worker cron checks prices every minute with one batch request per exchange
   and sends pushes; subscriptions live in D1. Web Push signs and encrypts each message, which won't fit reliably
   in 10 ms of CPU, so this needs Paid. No account needed (the browser's push subscription is the identity), which
   keeps the "no login" promise. iPhones need the site added to the home screen first. **Fits; biggest win.**
2. **History the site records itself.** Minute or five-minute snapshots of the exchange gaps, spreads, order-book
   depth and the market mood, kept in D1. Nobody publishes cross-exchange gap history for free; it is the top
   unbuilt idea (research Nov 23) and becomes dated, unique data for coin pages and the weekly report (Goal 3,
   and it deepens existing pages instead of adding URL families). 114 coins every 5 minutes is ~33,000 rows a day:
   inside the free 100,000, but one-minute snapshots (~164,000 a day) need Paid. **Fits; check data terms first.**
3. **Dependable schedules.** The Bell Brief already moved to a Worker after GitHub's scheduler skipped runs. Paid
   lifts the 5-cron account limit and the CPU limit, so data refreshes, report builds and alert checks can all run
   on time. **Fits; low risk.**
4. **Share images for Coin Race, Time Machine and the weekly report**, rendered on demand so a shared link shows the
   actual race or result. Needs more CPU (or Browser Rendering hours) than Free allows. **Fits; helps links.**
5. **A public data API and the `/mcp` endpoint with proper caching and rate limits.** LiveCoinWatch's free API is
   one reason developers link to it. Paid raises the KV write ceiling a rate limiter needs. **Owner decision: a
   public API redistributes exchange data more directly than a web page does.**
6. **Headlines in the news block.** The Worker part is cheap; the real cost is a licensed headline feed
   (NEWS-AND-MONETIZATION §5). **Waits on that licence, not on hosting.**

Not worth it now:
- **One shared exchange connection relayed to every visitor (Durable Objects WebSockets).** At always-on use it
  costs $20–140 a month in Cloudflare's own examples, and relaying prices from our server is the clearest form of
  redistribution under exchange terms. The browser-direct connections work today.
- **AI-written "why it moved" text.** Blocked by the no-AI-filler decision, not by the plan.
- **Pro website plan.** See the short answer.

## Expected monthly cost at this site's size
All of items 1–4 at once, with 10,000 alert subscribers: about 45,000 cron runs, about 2–3 million CPU-ms, up to
100,000 pushes, about 5 million D1 rows written, all inside the $5 included amounts. **Expected bill: $5 a
month.** It grows only with real traffic (millions of Worker requests), and a spending limit caps surprises.

## Risks and what to decide first
1. **Exchange data terms** (fact `exchange-data-terms`): Coinbase, Binance and OKX restrict public display of their
   data; storing, recomputing and re-serving it from our servers is closer to redistribution than a browser
   fetching it directly. Computed statistics (a gap in %, a median) are safer than raw prices. Owner: accept and
   document, ask the exchanges in writing, or license, before items 2 and 5 go public.
2. **Privacy promise**: push subscriptions are a new kind of stored data. Store only what sends the alert (no IP,
   no cookies), delete on unsubscribe, and say so on /trust/.
3. **Maintenance**: server code needs monitoring (Workers Logs, a weekly check in the daily task) and tests.
4. **Spending**: set the Workers spending limit at purchase.

## Suggested order
1. Owner: decide on the data-terms question (affects items 2 and 5 only).
2. Build Web Push alerts on Free first (subscribe, store, test pushes), and buy Workers Paid on the day it ships.
3. Then gap and depth history (5-minute snapshots on Free; 1-minute after Paid), feeding coin pages and the weekly
   report.
4. Then share images, then the API if the terms allow.
