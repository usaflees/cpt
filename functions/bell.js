// GET /bell: the newest Bell Brief edition as JSON, from the Workers KV namespace bound to this Pages project as
// BELL (written by the cron Worker in scripts/bell-worker/). assets/bell.js asks for it only after a bell has
// passed that the static home page doesn't show yet, and swaps in the section's HTML when the edition is newer.
// Without the binding or before the first edition it answers 204 No Content (not 404, which browsers log as a failed
// request on every home page load), and the page keeps its static edition.
// Cached 30 s at the edge so a busy minute costs a handful of KV reads. No cookies or visitor data.
// GET /bell?history=1: the archive, the newest 60 editions (newest first) that the cron Worker keeps under
// "bell:history", as { editions: [...] }; cached 5 minutes. Any other query is ignored.
const NONE = () => new Response(null, { status: 204, headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } });

export async function onRequest({ request, env, waitUntil }) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  if (!env.BELL) return NONE();
  const history = new URL(request.url).searchParams.get("history") === "1";
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const key = new Request(new URL(history ? "/bell?history=1" : "/bell", request.url).toString());
  const hit = cache && (await cache.match(key));
  if (hit) return hit;
  let body = await env.BELL.get(history ? "bell:history" : "bell");
  if (!body) return NONE();
  if (history) {
    // A stored value that isn't a readable list is served as an empty archive, never a 500.
    let list; try { list = JSON.parse(body); } catch { list = null; }
    body = JSON.stringify({ editions: Array.isArray(list) ? list.filter(e => e && typeof e.id === "string" && typeof e.cutoff === "string") : [] });
  }
  const res = new Response(body, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${history ? 300 : 30}`, "x-robots-tag": "noindex", "x-content-type-options": "nosniff" } });
  if (cache) waitUntil(cache.put(key, res.clone()));
  return request.method === "HEAD" ? new Response(null, res) : res;
}
