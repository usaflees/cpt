#!/usr/bin/env node
// Builds content/similar-coins.json: for each coin, the coins whose projects are most alike, for the "Similar
// projects" links on coin pages. Each coin's name, sectors and description (content/coin-about.json) are turned
// into an embedding by EmbeddingGemma 2 on Workers AI, and coins are ranked by cosine similarity. This runs at
// build time only: pages are plain links and make no model call (DECISIONS 2026-12-06).
//
//   node scripts/similar-coins.mjs                  compute and rewrite content/similar-coins.json when needed
//   node scripts/similar-coins.mjs --out <file>     write the result to <file> instead (only when it changed)
//   node scripts/similar-coins.mjs --inputs         print the texts that would be embedded (JSON), call nothing
//   node scripts/similar-coins.mjs --lists <file>   write the file from ranked lists computed elsewhere with
//                                                   the same texts ({"BTC": ["LTC", ...], ...}); no API call
//
// Needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (a token with Account > Workers AI > Read). Without them
// it keeps the existing file and exits 0, so the weekly refresh and every local build go on. It also calls
// nothing when the texts are unchanged since the last run (the file stores a hash of them), so a normal week
// costs nothing; a full run embeds about 7,000 tokens (well under a cent at the listed price).
// The file holds only coin symbols and the hash; scripts/check-refresh.mjs checks that before a publish.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { ROOT, loadRegistry } from "./lib/registry.mjs";

const USAGE = "Usage: node scripts/similar-coins.mjs [--out <file> | --inputs | --lists <file>]";
const args = process.argv.slice(2);
let out = ROOT + "content/similar-coins.json", mode = "run", listsFile = null;
const FILE = ROOT + "content/similar-coins.json";
if (args.length === 1 && args[0] === "--inputs") mode = "inputs";
else if (args.length === 2 && args[0] === "--out") out = args[1];
else if (args.length === 2 && args[0] === "--lists") { mode = "lists"; listsFile = args[1]; }
else if (args.length) { console.error("Unknown argument(s): " + args.join(" ") + "\n" + USAGE); process.exit(1); }

export const MODEL = "@cf/google/embeddinggemma-2";
export const KEEP = 10; // neighbours stored per coin; the page shows up to 6 that aren't already linked above them
const SECTOR_NAMES = {
  L1: "Layer 1 blockchain", L2: "Layer 2 network", DePIN: "decentralized physical infrastructure", AI: "AI",
  DeFi: "decentralized finance", RWA: "real-world assets", Privacy: "privacy", Gaming: "gaming", Meme: "memecoin",
  Stable: "stablecoin"
};

const { coins } = loadRegistry();
const about = JSON.parse(readFileSync(ROOT + "content/coin-about.json", "utf8"));
// EmbeddingGemma takes a task prefix; "sentence similarity" is its symmetric task (every text is compared with
// every other, with no query/document split).
const texts = coins.map(c => `task: sentence similarity | query: ${c.name} (${c.sym}). Sector: ${c.sectors.map(s => SECTOR_NAMES[s] || s).join(", ")}. ${about[c.sym] || ""}`.trim());
const inputs = createHash("sha256").update(JSON.stringify([MODEL, texts])).digest("hex");

if (mode === "inputs") { console.log(JSON.stringify(coins.map((c, i) => ({ sym: c.sym, text: texts[i] })), null, 1)); process.exit(0); }

// In GitHub Actions, problems also show as an annotation on the workflow run.
const warn = msg => console.log((process.env.GITHUB_ACTIONS ? "::warning::" : "") + "similar-coins: ⚠ " + msg);
const previous = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : null;

function save(lists, how) {
  const body = { model: MODEL, inputs, coins: Object.fromEntries(coins.map(c => [c.sym, (lists[c.sym] || []).filter(s => s !== c.sym && coins.some(o => o.sym === s)).slice(0, KEEP)])) };
  const text = JSON.stringify(body, null, 1).replace(/\[\n\s+([^\]]*?)\n\s+\]/g, (_, x) => "[" + x.replace(/,\n\s+/g, ", ") + "]") + "\n";
  if (existsSync(out) && readFileSync(out, "utf8") === text) { console.log(`similar-coins: unchanged (${how})`); return; }
  writeFileSync(out, text);
  console.log(`similar-coins: wrote ${out.replace(ROOT, "")} for ${coins.length} coins (${how})`);
}

if (mode === "lists") { save(JSON.parse(readFileSync(listsFile, "utf8")), "lists from " + listsFile); process.exit(0); }

if (previous?.model === MODEL && previous?.inputs === inputs) { console.log("similar-coins: texts unchanged since the last run, nothing to do"); process.exit(0); }
const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
if (!account || !token) { console.log((process.env.GITHUB_ACTIONS ? "::notice::" : "") + "similar-coins: the coin texts changed, but CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN is not set, so the existing lists stay"); process.exit(0); }
if (!/^[0-9a-f]{32}$/.test(account)) { warn("CLOUDFLARE_ACCOUNT_ID should be 32 hex characters; kept the existing lists"); process.exit(0); }

async function embed(batch) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ input: batch })
    });
    if (res.ok) {
      let json;
      try { json = await res.json(); } catch { throw new Error("Workers AI answered with something other than JSON"); }
      const data = (json.result || json).data;
      if (!Array.isArray(data) || data.length !== batch.length) throw new Error("unexpected response shape");
      return data.sort((a, b) => a.index - b.index).map(d => d.embedding);
    }
    // Never print the response body: keep anything the API echoes out of public CI logs.
    if (attempt >= 3 || ![429, 500, 502, 503, 504].includes(res.status)) throw new Error(`Workers AI answered HTTP ${res.status}`);
    await new Promise(r => setTimeout(r, 5000 * attempt));
  }
}

let vectors = [];
try {
  for (let i = 0; i < texts.length; i += 32) vectors.push(...await embed(texts.slice(i, i + 32)));
} catch (e) {
  // Keep last week's lists: a failed call must not stop the data refresh. Only messages written here are printed
  // (a runtime error's message can quote the response body).
  warn(`${/^(Workers AI|unexpected response)/.test(e.message) ? e.message : "the request to Workers AI failed"}; kept the existing lists`);
  process.exit(0);
}
if (vectors.some(v => !Array.isArray(v) || !v.length || v.some(x => !Number.isFinite(x)))) { warn("an embedding was not a list of numbers; kept the existing lists"); process.exit(0); }

const unit = vectors.map(v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); });
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const lists = {};
coins.forEach((c, i) => {
  lists[c.sym] = coins.map((o, j) => ({ sym: o.sym, score: i === j ? -Infinity : dot(unit[i], unit[j]) }))
    .sort((a, b) => b.score - a.score || a.sym.localeCompare(b.sym)).slice(0, KEEP).map(x => x.sym);
});
save(lists, MODEL);
