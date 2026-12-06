// Bell Brief data check, shared by scripts/fetch-bell.mjs (which copies the live /bell edition into content/bell.json
// during the weekly data refresh) and scripts/classify-change.mjs (which re-checks that file before an unattended
// publish). cleanBell() rebuilds the JSON from known fields only and throws on anything unexpected, so nothing the
// network returns reaches the home page unless it has the shape scripts/lib/bell-core.mjs writes. The Worker's
// pre-rendered "html" field is dropped: the build renders the section itself (scripts/lib/bell-html.mjs).
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;   // as Date#toISOString() writes it, so text order is time order
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// The agencies in bell-core.mjs FEEDS; a link must be https on one of these domains or a subdomain.
const HOSTS = ["federalreserve.gov", "bls.gov", "bea.gov", "sec.gov", "cftc.gov"];

function fail(where, what) { throw new Error(`bell data: ${where}: ${what}`); }
const iso = (v, w) => (typeof v === "string" && ISO.test(v) && !isNaN(Date.parse(v)) ? v : fail(w, "not an ISO time"));
const day = (v, w) => (typeof v === "string" && DAY.test(v) ? v : fail(w, "not a date"));
const bool = (v, w) => (typeof v === "boolean" ? v : fail(w, "not true/false"));
const num = (v, w) => (typeof v === "number" && Number.isFinite(v) ? v : fail(w, "not a number"));
const numOrNull = (v, w) => (v === null ? null : num(v, w));
const kind = (v, w) => (v === "open" || v === "close" ? v : fail(w, "not open/close"));
// Plain text of limited length, without control characters.
const text = (v, w, max) => (typeof v === "string" && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v) ? v : fail(w, `not text of up to ${max} characters`));
const list = (v, w, max) => (Array.isArray(v) && v.length <= max ? v : fail(w, `not a list of up to ${max}`));
function link(v, w) {
  let u;
  try { u = new URL(text(v, w, 400)); } catch (_) { fail(w, "not a URL"); }
  if (u.protocol !== "https:" || u.username || u.password || u.port) fail(w, "not a plain https link");
  if (!HOSTS.some(h => u.hostname === h || u.hostname.endsWith("." + h))) fail(w, `link to ${u.hostname}, not a federal agency in the feed list`);
  return v;
}

export function cleanBell(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) fail("top", "not an object");
  const editions = list(raw.editions, "editions", 6).map((e, i) => {
    const w = `editions[${i}]`;
    if (!e || typeof e !== "object") fail(w, "not an object");
    const out = {
      id: text(e.id, `${w}.id`, 20), edition: kind(e.edition, `${w}.edition`), date: day(e.date, `${w}.date`),
      cutoff: iso(e.cutoff, `${w}.cutoff`), generated: iso(e.generated, `${w}.generated`), windowStart: iso(e.windowStart, `${w}.windowStart`),
      earlyClose: bool(e.earlyClose, `${w}.earlyClose`), btcAtCutoff: numOrNull(e.btcAtCutoff, `${w}.btcAtCutoff`),
      items: list(e.items, `${w}.items`, 3).map((it, j) => {
        const v = `${w}.items[${j}]`;
        if (!it || typeof it !== "object") fail(v, "not an object");
        return {
          feed: typeof it.feed === "string" && /^[a-z0-9-]{1,24}$/.test(it.feed) ? it.feed : fail(`${v}.feed`, "not a feed id"),
          source: text(it.source, `${v}.source`, 60), topic: text(it.topic, `${v}.topic`, 80), title: text(it.title, `${v}.title`, 300),
          link: link(it.link, `${v}.link`), published: iso(it.published, `${v}.published`),
          score: num(it.score, `${v}.score`), btcChange: numOrNull(it.btcChange, `${v}.btcChange`),
        };
      }),
      sourcesFailed: list(e.sourcesFailed, `${w}.sourcesFailed`, 10).map((s, j) => text(s, `${w}.sourcesFailed[${j}]`, 60)),
    };
    if (out.id !== `${out.date}-${out.edition}`) fail(`${w}.id`, "does not match its date and edition");
    return out;
  });
  if (!editions.length) fail("editions", "empty");
  for (let i = 1; i < editions.length; i++) if (editions[i].cutoff >= editions[i - 1].cutoff) fail("editions", "not newest first");
  if (Date.parse(editions[0].cutoff) > Date.now() + 864e5) fail("editions[0].cutoff", "in the future");
  const next = list(raw.next, "next", 12).map((n, i) => {
    const w = `next[${i}]`;
    if (!n || typeof n !== "object") fail(w, "not an object");
    return { edition: kind(n.edition, `${w}.edition`), date: day(n.date, `${w}.date`), at: iso(n.at, `${w}.at`), early: bool(n.early, `${w}.early`) };
  });
  return { updated: iso(raw.updated, "updated"), next, editions };
}

// The newest edition's cutoff, or "" when there is none (or the data doesn't pass cleanBell).
export function newestCutoff(raw) {
  try { return cleanBell(raw).editions[0].cutoff; } catch (_) { return ""; }
}
