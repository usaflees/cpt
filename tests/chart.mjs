#!/usr/bin/env node
// Coin page chart (assets/chart.js) with a made-up page and candles, no browser: each exchange's own candle length in the
// note, and a chart that is asked for again after five minutes instead of staying as it was when the page opened.
// Prints "chart test: N passed" or the first failure.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { ROOT } from "../scripts/lib/registry.mjs";

let passed = 0;
const check = (ok, msg) => { if (!ok) { console.error(`chart test FAILED: ${msg}`); process.exit(1); } passed++; };
const src = readFileSync(ROOT + "assets/chart.js", "utf8");
async function page(feeds, bnAge = 0) {
  const el = () => ({ textContent: "", innerHTML: "", listeners: {}, addEventListener(t, f) { this.listeners[t] = f; }, setAttribute() {}, querySelector: () => el(), querySelectorAll: () => [] });
  const els = { cpChart: el(), cpChartNote: el(), cpChartPair: el() }, group = el(), doc = el(), asked = [];
  let now = 1.8e12, every = null;
  const coin = { sym: "TST", name: "Test", feeds, tickers: {} };
  const ctx = {
    window: { CPT: { MODE: "coin", still: () => false, coinChart: {}, state: { coinPageSym: "TST", coins: new Map([["TST", coin]]) }, tickerOf: c => c.sym, fmtPrice: v => "$" + v, esc: s => s } },
    document: Object.assign(doc, { hidden: false, getElementById: id => els[id] || null, querySelector: () => group }),
    Date: class extends Date { static now() { return now; } }, Intl, Math, Map, URL, setInterval: f => { every = f; },
    fetch: async url => { asked.push(url); const t = Math.floor(now / 1e3); return { ok: true, json: async () => url.includes("coinbase") ? [2, 1, 0].map(i => [t - (2 - i) * 21600, 1, 2, 1, 1 + i / 10, 5]) : url.includes("kraken") ? { result: { TSTUSD: [2, 1, 0].map(i => [t - i * 14400, "1", "2", "1", String(1 + i / 10)]), last: 1 } } : [2, 1, 0].map(i => [now - bnAge - i * 144e5, "1", "2", "1", String(1 + i / 10)]) }; }
  };
  vm.runInNewContext(src, ctx);
  const settle = () => new Promise(r => setTimeout(r, 20));
  await settle();
  return { asked, settle, note: () => els.cpChartNote.textContent, pick: async k => { group.listeners.click({ target: { closest: () => ({ dataset: { range: k } }) } }); await settle(); }, later: async ms => { now += ms; every(); await settle(); }, doc };
}
for (const [feeds, want] of [[["CB"], "6-hour · Coinbase"], [["BN"], "4-hour · Binance"], [["KR"], "4-hour · Kraken"]]) {
  const p = await page(feeds); await p.pick("30d");
  check(p.note().endsWith(want), `30 days from ${feeds}: "${p.note()}", expected "${want}"`);
}
{ // an exchange that dropped the coin still answers, with candles that end weeks ago: the next one is asked
  const p = await page(["BN", "CB"], 30 * 864e5); await p.pick("7d");
  check(p.note().endsWith("Coinbase"), `a stale Binance chart was used: "${p.note()}"`);
}
const p = await page(["BN"]);
check(p.asked.length === 1, `one request on open, got ${p.asked.length}`);
await p.later(60e3);
check(p.asked.length === 1, "a minute later the kept candles are used");
await p.later(300e3);
check(p.asked.length === 2, "after five minutes the open chart is asked for again");
p.doc.hidden = true; await p.later(600e3);
check(p.asked.length === 2, "a hidden tab asks for nothing");
console.log(`chart test: ${passed} passed`);
