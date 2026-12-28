#!/usr/bin/env node
// Bell Brief edition builder (scripts/lib/bell-core.mjs) with made-up feeds and candles, no network: BLS releases count
// from 8:30 am New York time, a refused candle call is tried again, a minute that two releases share is asked for once,
// and a starting price found for an earlier edition is kept. Prints "bell core test: N passed" or the first failure.
import { buildEdition, releasedAt, withEdition } from "../scripts/lib/bell-core.mjs";

let passed = 0;
const check = (ok, msg) => { if (!ok) { console.error(`bell core test FAILED: ${msg}`); process.exit(1); } passed++; };
const at = (feed, s) => releasedAt(feed, new Date(s)).toISOString();
check(at("bls-cpi", "2026-12-10T13:00:44Z") === "2026-12-10T13:30:00.000Z", "CPI uploaded at 8:00 am EST counts from 8:30");
check(at("bls-jobs", "2026-07-02T11:57:00Z") === "2026-07-02T12:30:00.000Z", "summer time: 7:57 am EDT counts from 8:30");
check(at("bls-ppi", "2026-12-15T15:10:00Z") === "2026-12-15T15:10:00.000Z", "a stamp after 8:30 stays");
check(at("fed", "2026-12-10T13:00:44Z") === "2026-12-10T13:00:44.000Z", "other agencies' times stay");

const atom = (title, link, t) => `<entry><title>${title}</title><link href="${link}"/><updated>${t}</updated></entry>`;
const rss = (title, link, t) => `<item><title>${title}</title><link>${link}</link><pubDate>${new Date(t).toUTCString()}</pubDate></item>`;
const quiet = "2026-11-01T12:00:00Z"; // every feed must parse; old items fill no slot
const FEEDS = {
  "cpi.rss": atom("Consumer Price Index", "https://www.bls.gov/news.release/cpi.nr0.htm", "2026-12-10T13:00:44Z"),
  "empsit.rss": atom("Employment Situation", "https://www.bls.gov/news.release/empsit.nr0.htm", "2026-12-10T13:01:00Z"),
  "ppi.rss": atom("Producer Price Index", "https://www.bls.gov/news.release/ppi.nr0.htm", quiet)
};
let calls = [], refuse = () => false;
globalThis.fetch = async url => {
  if (url.includes("candles")) {
    calls.push(url);
    if (refuse(url)) return new Response("slow down", { status: 429 });
    const t = Math.floor(Date.parse(new URL(url).searchParams.get("end")) / 60e3) * 60 - 60, p = t * 1e3 >= Date.parse("2026-12-10T14:00:00Z") ? 51000 : 50000;
    return Response.json([[t, p, p, p, p, 1], [t - 60, p, p, p, p, 1]]);
  }
  const name = Object.keys(FEEDS).find(k => url.endsWith(k)), host = new URL(url).hostname;
  return new Response(name ? FEEDS[name] : rss("Quiet day", `https://${host}/x`, quiet));
};
const NOW = new Date("2026-12-10T14:26:00Z"), job = { date: "2026-12-10", edition: "open" }, none = () => {};
let e = await buildEdition(job, NOW, none, null, [0, 0, 0]);
check(e.items.length === 2 && e.items.every(i => i.btcChange === 2 && i.btcStart === 50000 && i.published === "2026-12-10T13:30:00.000Z"), `both releases measured from 8:30: ${JSON.stringify(e.items)}`);
check(calls.length === 2, `one call for the shared minute and one for the bell, got ${calls.length}`);

calls = []; let n = 0; refuse = () => ++n <= 3;
e = await buildEdition(job, NOW, none, null, [0, 0, 0]);
check(e.btcAtCutoff === 51000 && e.items.every(i => i.btcChange === 2), "three refusals in a row still give a figure");

const first = withEdition(null, e), later = { date: "2026-12-10", edition: "close" };
refuse = url => url.includes("T13:"); // the release minute can no longer be read
e = await buildEdition(later, new Date("2026-12-10T21:06:00Z"), none, first, [0, 0, 0]);
check(e.items.length === 2 && e.items.every(i => i.btcChange === 2 && i.btcStart === 50000), `the closing edition keeps the morning's starting price: ${JSON.stringify(e.items)}`);
e = await buildEdition(later, new Date("2026-12-10T21:06:00Z"), none, null, [0, 0, 0]);
check(e.items.every(i => i.btcChange === null && i.btcStart === null), "no price found: no figure, never a guess");
console.log(`bell core test: ${passed} passed`);
