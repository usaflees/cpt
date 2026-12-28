// Bell Brief on Cloudflare: a cron Worker that publishes each edition into Workers KV, so the Bell Brief no longer
// depends on GitHub Actions starting a scheduled run on time (GitHub skipped or delayed several in Nov 2026).
//
// Each run reads the last published JSON from KV key "bell", asks scripts/lib/bell-core.mjs which edition is due
// (same calendar, sources, scoring rule and 4-hour late window as scripts/build-bell.mjs), builds it, and writes
//   { updated, next, editions[≤6], html }    html = the home page section (scripts/lib/bell-html.mjs)
// back to KV. functions/bell.js serves that at /bell, and assets/bell.js swaps the section in when it is newer
// than the edition in the static page. Nothing is committed to the repository and the site is not rebuilt.
//
// Archive: each published edition is also kept under its own dated key, "bell:edition:<YYYY-MM-DD>-<open|close>"
// (never overwritten by a later edition), and the newest HISTORY_CAP editions are kept in one list under
// "bell:history", newest first, which functions/bell.js serves at /bell?history=1. This is the site's own record of
// what each edition said and when. tests/bell-archive.mjs covers the key format and the cap.
//
// Setup and deploy: see wrangler.toml next to this file. Cron times are UTC (Monday to Friday by name); two hours per bell cover
// daylight saving, and the core decides what is due (a run with nothing due does nothing).
import { dueEdition, buildEdition, withEdition, cutoffOf, etDate, CALENDAR_END } from "../lib/bell-core.mjs";
import { bellSection } from "../lib/bell-html.mjs";

const KEY = "bell", HISTORY_KEY = "bell:history";
export const HISTORY_CAP = 60;
const ID = /^\d{4}-\d{2}-\d{2}-(open|close)$/;

// The dated KV key for one edition; refuses anything that isn't an edition id, so a bad id can't overwrite another key.
export function editionKey(id) {
  if (!ID.test(String(id))) throw new Error(`not an edition id: ${id}`);
  return `bell:edition:${id}`;
}
// The archive list with `edition` added: newest first by cutoff, one entry per id, at most HISTORY_CAP entries.
// Entries without a string id and cutoff are dropped, so one bad entry can't stop the archive.
export function addToHistory(history, edition, cap = HISTORY_CAP) {
  const list = cleanHistory(history).filter(e => e.id !== edition.id);
  return [edition, ...list].sort((a, b) => b.cutoff.localeCompare(a.cutoff)).slice(0, cap);
}

// The stored archive as a list of usable entries, from KV text; unreadable or non-list values give [].
export function cleanHistory(value) {
  let list = value;
  if (typeof value === "string") { try { list = JSON.parse(value); } catch { list = null; } }
  return Array.isArray(list) ? list.filter(e => e && typeof e.id === "string" && typeof e.cutoff === "string") : [];
}

export async function run(env, at) {
  if (!env.BELL) throw new Error("no KV namespace bound as BELL (see wrangler.toml)");
  if (etDate(at) > CALENDAR_END) console.warn(`bell: the NYSE calendar in scripts/lib/bell-core.mjs ends ${CALENDAR_END}; add the next year's holidays`);
  const previous = await env.BELL.get(KEY, "json");
  const job = dueEdition(at, previous);
  if (!job) return console.log(`bell: nothing due at ${at.toISOString()}`);
  // Cron runs start on time, so never publish before the bell (the GitHub script waits instead).
  if (at < cutoffOf(job.date, job.edition)) return console.log(`bell: ${job.date}-${job.edition} is not due until ${cutoffOf(job.date, job.edition).toISOString()}`);
  const edition = await buildEdition(job, new Date(), m => console.warn(m), previous);
  const out = withEdition(previous, edition);
  await env.BELL.put(KEY, JSON.stringify({ ...out, html: bellSection(out) }));
  // The archive is written after the live edition, so a failure here never holds back the home page.
  await env.BELL.put(editionKey(edition.id), JSON.stringify(edition));
  await env.BELL.put(HISTORY_KEY, JSON.stringify(addToHistory(await env.BELL.get(HISTORY_KEY), edition)));
  console.log(`bell: published ${edition.id} with ${edition.items.length} item(s)${edition.sourcesFailed.length ? `; unreachable: ${edition.sourcesFailed.join(", ")}` : ""}`);
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(run(env, new Date(event.scheduledTime)).catch(e => { console.error(`bell: ${e.message}`); throw e; }));
  },
  // No public URL: the site reads the edition from KV through functions/bell.js.
  async fetch() { return new Response("Not found", { status: 404 }); },
};
