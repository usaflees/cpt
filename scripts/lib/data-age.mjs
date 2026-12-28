// How old the live data is: the first <time datetime="YYYY-MM-DD"> in a generated coin page is its "As of" date, the
// last daily close the weekly data refresh published. scripts/check-live.mjs fails when it is more than MAX_AGE_DAYS
// old, so a refresh that GitHub never started, or that was refused, shows up as a red Live check instead of a quiet
// freeze (21 Dec 2026: a refused refresh left the data two weeks old while every check stayed green).
// The refresh runs on Mondays and GitHub has started it up to 18 hours late, so normal data is at most 9 days old.
export const MAX_AGE_DAYS = 9;

export function dataAge(html, now = new Date()) {
  const m = /<time datetime="(\d{4}-\d{2}-\d{2})"/.exec(html || "");
  if (!m) return { date: null, days: null, stale: true };
  const days = Math.floor((Date.parse(now.toISOString().slice(0, 10)) - Date.parse(m[1])) / 864e5);
  return { date: m[1], days, stale: days > MAX_AGE_DAYS };
}
