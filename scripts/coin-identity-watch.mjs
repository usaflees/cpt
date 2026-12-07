#!/usr/bin/env node
// Coin identity watch: checks that every coin in assets/coins.js is still the token people mean by that name. The
// registry's supply and seed price come from CoinLore (scripts/refresh-coins.mjs); this compares them with a second,
// independent source (CoinMarketCap) and reports coins whose price is on a different scale (likely a different
// token, a migration or a redenomination), whose circulating supply differs by more than 25%, whose ticker changed,
// or that CoinMarketCap no longer prices. It reports; it never changes a file. CoinMarketCap figures are used only
// to check the site's own data and are never shown on the site.
//
//   node scripts/coin-identity-watch.mjs --print-ids               CoinMarketCap ids to quote (one comma-separated line)
//   node scripts/coin-identity-watch.mjs --from quotes.json         report from saved quotes
//   node scripts/coin-identity-watch.mjs --from quotes.json --json  the same report as JSON (for a routine or a diff)
//
// Getting the quotes: in a Claude session, call the CoinMarketCap connector's get_crypto_quotes_latest with the
// printed ids and save its answer (or several answers in an array) as /tmp/quotes.json. Either answer shape works:
// an array of objects, or { headers, rows }. Keep the file out of the repo; it is a vendor snapshot, not site data.
//
// The map from our tickers to CoinMarketCap ids is content/coin-identity.json. A coin missing from it is reported
// as unmapped: look its id up (search_cryptos on the connector, checking name and rank) and add a line.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, loadRegistry } from "./lib/registry.mjs";

// Circulating supply: sources count locked and unlocked tokens differently, so 5-25% apart is common (60 of 114 coins
// on the first run, 2026-12-06). Over 25% the site's market cap and rank are clearly wrong; between 5% and 25% it is
// counted, not listed.
const SUPPLY_TOLERANCE = 0.25, SUPPLY_DRIFT = 0.05;
const PRICE_SCALE = 3;           // a price this many times higher or lower than ours is not market movement

const args = process.argv.slice(2);
const usage = () => { console.error("Usage: see the header of scripts/coin-identity-watch.mjs"); process.exit(2); };
let from = null, json = false, printIds = false, mapPath = join(ROOT, "content/coin-identity.json"), registryPath = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--from" && args[i + 1]) from = args[++i];
  else if (args[i] === "--json") json = true;
  else if (args[i] === "--print-ids") printIds = true;
  // Test hooks: a different id map or coin registry (a JSON array of { sym, name, supply, price }).
  else if (args[i] === "--map" && args[i + 1]) mapPath = args[++i];
  else if (args[i] === "--registry" && args[i + 1]) registryPath = args[++i];
  else { console.error(`Unknown argument: ${args[i]}`); usage(); }
}

const map = JSON.parse(readFileSync(mapPath, "utf8")).coins;
const coins = registryPath ? JSON.parse(readFileSync(registryPath, "utf8")) : loadRegistry().coins;

if (printIds) {
  console.log(coins.map(c => map[c.sym]?.cmc).filter(Boolean).join(","));
  process.exit(0);
}
if (!from) usage();

// Quotes: one connector answer or an array of them. An answer is an array of objects or { headers, rows }.
function quoteRows(v) {
  if (v && Array.isArray(v.headers) && Array.isArray(v.rows)) return v.rows.map(r => Object.fromEntries(v.headers.map((h, i) => [h, r[i]])));
  if (Array.isArray(v)) return v.flatMap(x => (x && typeof x === "object" && !("headers" in x) && ("id" in x)) ? [x] : quoteRows(x));
  throw new Error("quotes must be an array of objects or { headers, rows }, as the connector returns them");
}
const quotes = new Map(quoteRows(JSON.parse(readFileSync(from, "utf8"))).map(q => [String(q.id), q]));

const num = v => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const fmt = n => (n >= 1 ? n.toLocaleString("en-US", { maximumFractionDigits: 2 }) : n.toPrecision(3));
const pct = r => `${r > 0 ? "+" : ""}${(r * 100).toFixed(1)}%`;

const findings = [];
let checked = 0, drift = 0, noSupply = 0;
for (const c of coins) {
  const m = map[c.sym];
  if (!m) { findings.push({ sym: c.sym, kind: "unmapped", note: `no CoinMarketCap id in content/coin-identity.json` }); continue; }
  const q = quotes.get(String(m.cmc));
  if (!q) { findings.push({ sym: c.sym, kind: "no quote", note: `id ${m.cmc} was not in the quotes (not asked for, or dropped as unknown)` }); continue; }
  checked++;
  if (q.symbol && String(q.symbol).toUpperCase() !== c.sym.toUpperCase()) {
    findings.push({ sym: c.sym, kind: "ticker", note: `CoinMarketCap now lists id ${m.cmc} as ${q.symbol} (${q.name}): a rename or migration?` });
  }
  const price = num(q.price);
  if (price === null) { findings.push({ sym: c.sym, kind: "inactive", note: `CoinMarketCap has no price for ${q.name || m.name}: delisted or inactive?` }); continue; }
  if (c.price > 0) {
    const ratio = price / c.price;
    if (ratio > PRICE_SCALE || ratio < 1 / PRICE_SCALE) {
      findings.push({ sym: c.sym, kind: "price scale", ratio: Number(ratio.toPrecision(3)),
        note: `ours $${fmt(c.price)}, CoinMarketCap $${fmt(price)} (${ratio >= 1 ? fmt(ratio) + "×" : "1/" + fmt(1 / ratio)}): a different token or a redenomination?` });
    }
  }
  const supply = num(q.circulating_supply);
  if (!supply) noSupply++;
  if (supply && c.supply > 0) {
    const theirs = supply / 1e6, diff = theirs / c.supply - 1;
    if (Math.abs(diff) > SUPPLY_DRIFT && Math.abs(diff) <= SUPPLY_TOLERANCE) drift++;
    if (Math.abs(diff) > SUPPLY_TOLERANCE) {
      findings.push({ sym: c.sym, kind: "supply", diff: Number(diff.toFixed(4)),
        note: `circulating supply ours ${fmt(c.supply)}M, CoinMarketCap ${fmt(theirs)}M (${pct(diff)}): if CoinMarketCap is right, our market cap is off by that much` });
    }
  }
}

const order = ["ticker", "price scale", "inactive", "supply", "unmapped", "no quote"];
findings.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.sym.localeCompare(b.sym));
if (json) {
  console.log(JSON.stringify({ coins: coins.length, checked, supplyDrift5to25: drift, noSupply, findings }, null, 2));
} else {
  console.log(`identity: ${checked} of ${coins.length} coins checked against CoinMarketCap, ${findings.length} to look at`);
  for (const f of findings) console.log(`  ${f.sym.padEnd(8)} ${f.kind.padEnd(12)} ${f.note}`);
  if (!findings.length) console.log("  Every coin matches: same ticker, price on the same scale, supply within 25%.");
  if (noSupply) console.log(`  (${noSupply} quote${noSupply === 1 ? "" : "s"} had no circulating supply, so supply was not checked for them)`);
  if (drift) console.log(`  (${drift} more coin${drift === 1 ? "" : "s"} with supply 5-25% apart: normal between sources, not listed)`);
}
