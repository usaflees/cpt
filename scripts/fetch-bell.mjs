#!/usr/bin/env node
// Weekly data refresh: copies the newest Bell Brief from the live /bell endpoint (written by the Cloudflare cron
// Worker in scripts/bell-worker/) into content/bell.json, so the home page's static section, which search engines and
// visitors without JavaScript see, shows a recent edition instead of the last one GitHub built. Only known fields are
// kept and checked (scripts/lib/bell-check.mjs). Never fails the refresh: when the endpoint can't be reached, answers
// with no edition, or sends data that doesn't pass the check, the file stays as it is.
//
//   node scripts/fetch-bell.mjs               fetch https://cryptopriceticker.com/bell
//   node scripts/fetch-bell.mjs --from <file> read that JSON file instead (tests)
// Exit code 0 always; the last line says what happened.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { ROOT } from "./lib/registry.mjs";
import { cleanBell, newestCutoff } from "./lib/bell-check.mjs";

const URL_LIVE = "https://cryptopriceticker.com/bell";
const OUT = ROOT + "content/bell.json";
const args = process.argv.slice(2);
let from = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--from" && args[i + 1]) from = args[++i];
  else { console.error(`Unknown or incomplete argument: ${args[i]}\nUsage: see the header of scripts/fetch-bell.mjs`); process.exit(2); }
}

const done = msg => { console.log(`bell: ${msg}`); process.exit(0); };
let current = null;
try { current = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null; } catch (_) {}
const have = newestCutoff(current);

let raw;
if (from) { try { raw = JSON.parse(readFileSync(from, "utf8")); } catch (e) { done(`kept ${have || "no edition"} (${from}: ${e.message})`); } }
else {
  let res;
  try { res = await fetch(URL_LIVE, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20_000) }); }
  catch (e) { done(`kept ${have || "no edition"} (${URL_LIVE} unreachable: ${e.message})`); }
  if (res.status === 204) done(`kept ${have || "no edition"} (the live endpoint has no edition)`);
  if (!res.ok) done(`kept ${have || "no edition"} (${URL_LIVE} answered ${res.status})`);
  try { raw = JSON.parse(await res.text()); } catch (_) { done(`kept ${have || "no edition"} (the live endpoint did not send JSON)`); }
}

let live;
try { live = cleanBell(raw); } catch (e) { done(`kept ${have || "no edition"} (${e.message})`); }
const got = live.editions[0];
if (have && got.cutoff <= have) done(`kept ${have} (the live edition is not newer)`);
writeFileSync(OUT, JSON.stringify(live, null, 1) + "\n");
done(`updated to ${got.id} (was ${have || "no edition"})`);
