# Review guide for this repo

Read by `/code-review` and by anyone reviewing a pull request here.

## Answer these two every time
1. Which sentences on the changed pages aren't true in the code? (Past misses: "never leaves your browser", a wrong list of
   exchanges, a feature described before it worked.)
2. What else reads the files or generated blocks this changes? Check `scripts/classify-change.mjs`, `tests/wait-deploy.sh`,
   `scripts/indexnow.mjs`, `content/page-dates.json`, `sw.js` and `scripts/seo-lint.mjs`.

## Report as important
- A wrong, stale or invented price, percentage, supply or date, including one exchange's number shown as the market's.
- Anything a visitor typed or saved (portfolio, watchlist, alerts) leaving the browser when the page says it doesn't.
- Text from an exchange, a URL or a visitor put into the page without escaping; an inline script or `on*` attribute; a new
  outside address missing from the Content Security Policy.
- A job that skips its work or can't confirm it, yet ends green.
- A broken rule in `CLAUDE.md`, sideways scrolling at 320 or 375 px, or a break in one of the three themes.

## Leave out
- Generated files: `coin/`, `sector/`, `compare/`, `convert/`, `heatmap/`, `market/`, the sitemaps, `updates.xml`, `_redirects`, `assets/*.min.*`, `sw.js` hashes,
  `docs/knowledge/FACTS.md`. Review `scripts/build-coin-pages.mjs` and `content/` instead.
- Style, naming and wording preferences. Dated files in `docs/knowledge/research/`, which are snapshots.
- More than three minor points: give the three that matter most and a count of the rest.

Give the file and line, and what would go wrong for a visitor. Say if you didn't confirm it by reading or running the code.
