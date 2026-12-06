// Read the spend guard's verdict from any Worker or Pages Function that has the BELL KV namespace bound.
//
//   import { spendLevel, extrasAllowed } from "../spend-guard/guard.mjs";
//   if (!(await extrasAllowed(env))) return;          // skip optional heavy work near the allowance
//
// Levels: "ok", "save" (70% of an allowance used, or on pace to pass it: run optional work less often) and "stop"
// (90% used: skip optional work until the next billing cycle). Core features, the Bell Brief included, never call
// this. It fails open: no verdict, an unreadable one, or one older than 6 hours counts as "ok", because the $5
// spending limit set in the Cloudflare dashboard still stops everything at the hard line.
export const KEY = "spend-guard";
const MAX_AGE_MS = 6 * 3600 * 1000;

export async function spendLevel(env, now = Date.now()) {
  try {
    const v = await env.BELL.get(KEY, { type: "json", cacheTtl: 300 });
    if (!v || !["ok", "save", "stop"].includes(v.level) || !(now - Date.parse(v.at) < MAX_AGE_MS)) return "ok";
    return v.level;
  } catch { return "ok"; }
}

export async function extrasAllowed(env, now) {
  return (await spendLevel(env, now)) !== "stop";
}
