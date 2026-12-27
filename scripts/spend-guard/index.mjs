// Spend guard: an hourly cron Worker that reads this billing cycle's Workers, Pages Functions, KV and D1 usage from
// Cloudflare's analytics and writes a verdict ("ok", "save" or "stop") to KV key "spend-guard" in the BELL namespace.
// Optional heavy features read it through guard.mjs and slow down or pause before the account reaches the $5
// spending limit, which would pause every Worker, the Bell Brief included. It changes no Cloudflare setting and
// spends nothing; it only reads analytics and writes one KV key (about 720 writes a month of the 1 million included).
//
// Setup and deploy: see wrangler.toml next to this file.
import { cycleOf, USAGE_QUERY, usageVariables, usageFrom, assess } from "./core.mjs";
import { KEY } from "./guard.mjs";

export async function run(env, at, fetchImpl = fetch) {
  if (!env.BELL) throw new Error("no KV namespace bound as BELL (see wrangler.toml)");
  if (!env.CF_ACCOUNT_ID || !env.CF_ANALYTICS_TOKEN) throw new Error("secrets CF_ACCOUNT_ID and CF_ANALYTICS_TOKEN are not set (see wrangler.toml)");
  const cycle = cycleOf(at, Number(env.CYCLE_DAY || 1));
  const res = await fetchImpl("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ query: USAGE_QUERY, variables: usageVariables(env.CF_ACCOUNT_ID, cycle.start, at) }),
  });
  if (!res.ok) throw new Error(`analytics: HTTP ${res.status}`);
  const verdict = assess(usageFrom(await res.json()), at, cycle);
  const previous = await env.BELL.get(KEY, "json");
  await env.BELL.put(KEY, JSON.stringify(verdict));
  const log = { msg: "spend-guard", level: verdict.level, reason: verdict.reason, changed: previous?.level !== verdict.level };
  (verdict.level === "ok" ? console.log : console.warn)(JSON.stringify(log));
  return verdict;
}

export default {
  async scheduled(event, env, ctx) {
    // A failed run keeps the last verdict; guard.mjs treats a verdict older than 6 hours as "ok".
    // The error goes to the log and to KV key "spend-guard-error", so a run that keeps failing can be seen.
    ctx.waitUntil(run(env, new Date(event.scheduledTime)).catch(async e => {
      const error = { msg: "spend-guard failed", error: String(e.message || e), at: new Date().toISOString() };
      console.error(JSON.stringify(error));
      await env.BELL?.put(`${KEY}-error`, JSON.stringify(error)).catch(() => {});
    }));
  },
  async fetch() {
    return new Response("Not found", { status: 404 });
  },
};
