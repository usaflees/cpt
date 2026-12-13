#!/usr/bin/env node
// Checks the Bell Brief archive without Cloudflare or the network: the dated KV key format, the 60-edition cap and
// order in scripts/bell-worker/index.mjs, and /bell?history=1 in functions/bell.js against a fake KV namespace.
// Prints "bell archive test: N passed" or the first failure.
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const { editionKey, addToHistory, cleanHistory, HISTORY_CAP } = await import(pathToFileURL(root + "scripts/bell-worker/index.mjs").href);
const { onRequest } = await import(pathToFileURL(root + "functions/bell.js").href);
let passed = 0;
const check = (ok, msg) => { if (!ok) { console.error(`bell archive test FAILED: ${msg}`); process.exit(1); } passed++; };
const throws = f => { try { f(); return false; } catch { return true; } };

// Key format: one dated key per edition, and nothing else can become a key.
check(editionKey("2026-12-11-open") === "bell:edition:2026-12-11-open", "open edition key");
check(editionKey("2026-12-11-close") === "bell:edition:2026-12-11-close", "close edition key");
for (const bad of ["bell", "2026-12-11", "2026-12-11-noon", "2026-12-11-open/../bell", "", null, undefined]) check(throws(() => editionKey(bad)), `editionKey must refuse ${JSON.stringify(bad)}`);

// History: newest first by cutoff, open before close on the same day sorts by time, one entry per id, capped at 60.
const ed = (date, e) => ({ id: `${date}-${e}`, cutoff: `${date}T${e === "open" ? "14:25" : "21:05"}:00.000Z`, items: [] });
check(HISTORY_CAP === 60, "cap is 60");
let h = addToHistory(null, ed("2026-12-11", "open"));
h = addToHistory(h, ed("2026-12-11", "close"));
check(h.map(e => e.id).join() === "2026-12-11-close,2026-12-11-open", `same-day order by time: ${h.map(e => e.id)}`);
h = addToHistory(h, { ...ed("2026-12-11", "close"), items: [1] });
check(h.length === 2 && h[0].items.length === 1, "re-publishing an id replaces it");
let big = [];
for (let d = 0; d < 40; d++) for (const e of ["open", "close"]) big = addToHistory(big, ed(new Date(Date.UTC(2026, 9, 1 + d)).toISOString().slice(0, 10), e));
check(big.length === HISTORY_CAP, `capped at ${HISTORY_CAP}, got ${big.length}`);
check(big.every((e, i) => i === 0 || big[i - 1].cutoff >= e.cutoff), "history stays newest first");
check(addToHistory("junk", ed("2026-12-11", "open")).length === 1, "a corrupt stored list starts over");
check(addToHistory("{not json", ed("2026-12-11", "open")).length === 1, "unreadable stored text starts over");
check(addToHistory([{ id: "x" }, null, 5, ed("2026-12-10", "close")], ed("2026-12-11", "open")).length === 2, "entries without id and cutoff are dropped");
check(cleanHistory(JSON.stringify({ a: 1 })).length === 0 && cleanHistory(null).length === 0, "non-list values read as empty");

// /bell?history=1 serves the list; /bell still serves the live edition; no binding or no archive answers 204.
const kv = store => ({ get: async k => (k in store ? store[k] : null) });
const get = (path, env) => onRequest({ request: new Request(`https://cryptopriceticker.com${path}`), env, waitUntil: () => {} });
const env = { BELL: kv({ bell: JSON.stringify({ editions: [ed("2026-12-11", "close")] }), "bell:history": JSON.stringify(h) }) };
let r = await get("/bell?history=1", env), j = await r.json();
check(r.status === 200 && j.editions?.length === 2 && j.editions[0].id === "2026-12-11-close", `/bell?history=1: ${r.status} ${JSON.stringify(j).slice(0, 120)}`);
check(/max-age=300/.test(r.headers.get("cache-control")) && r.headers.get("x-robots-tag") === "noindex", "history cached 5 minutes, noindex");
r = await get("/bell", env); j = await r.json();
check(r.status === 200 && j.editions?.length === 1 && /max-age=30\b/.test(r.headers.get("cache-control")), "/bell unchanged");
r = await get("/bell?history=1", { BELL: kv({}) });
check(r.status === 204, "no archive yet: 204");
r = await get("/bell?history=1", {});
check(r.status === 204, "no binding: 204");
// A corrupt archive never turns the endpoint into a 500: it serves an empty or cleaned list.
for (const bad of ["{not json", JSON.stringify({ a: 1 }), JSON.stringify([{ id: "x" }, ed("2026-12-10", "open")])]) {
  r = await get("/bell?history=1", { BELL: kv({ "bell:history": bad }) }); j = await r.json();
  check(r.status === 200 && Array.isArray(j.editions) && j.editions.every(e => e.id && e.cutoff), `corrupt archive ${bad.slice(0, 20)}: ${r.status} ${JSON.stringify(j)}`);
}
console.log(`bell archive test: ${passed} passed`);
