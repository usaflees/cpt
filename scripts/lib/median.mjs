// The one median every page uses, so a sector's figure is the same on its own page, on coin pages, on /market/ and in
// /mcp (functions/mcp.js has the same arithmetic): the middle value, or the mean of the middle two. Missing values are skipped.
export function median(values) {
  const v = values.filter(x => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b), m = v.length >> 1;
  return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null;
}
