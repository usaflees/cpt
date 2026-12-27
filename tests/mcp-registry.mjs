#!/usr/bin/env node
// Checks the discovery plumbing that has no page of its own: the MCP Registry listing
// (scripts/mcp-registry/server.json and .github/workflows/mcp-registry.yml) and the WebSub hub named by the weekly
// market feed. No network. Prints "discovery test: N passed" or the first mismatch.
// The registry's own rules (read 2026-12-07, modelcontextprotocol.io/registry): description at most 100
// characters; a GitHub OIDC login may publish only io.github.<repository owner>/ names; remotes use streamable-http.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = f => readFileSync(root + f, "utf8");
let passed = 0;
const check = (ok, msg) => { if (!ok) { console.error(`discovery test FAILED: ${msg}`); process.exit(1); } passed++; };

const s = JSON.parse(read("scripts/mcp-registry/server.json"));
check(s.$schema === "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json", "server.json: unexpected $schema");
check(/^io\.github\.usaflees\/[a-z0-9-]+$/.test(s.name), `server.json: name "${s.name}" is outside io.github.usaflees/, which the workflow's login can't publish`);
check(typeof s.description === "string" && s.description.length >= 20 && s.description.length <= 100, `server.json: description must be 20-100 characters (${s.description?.length})`);
check(/^\d+\.\d+\.\d+$/.test(s.version), `server.json: version "${s.version}" is not x.y.z`);
const served = /SERVER_INFO = \{[^}]*version:\s*"([^"]+)"/.exec(read("functions/mcp.js"))?.[1];
check(served === s.version, `server.json version ${s.version} differs from functions/mcp.js SERVER_INFO.version ${served}`);
check(Array.isArray(s.remotes) && s.remotes.length === 1 && s.remotes[0].type === "streamable-http" && s.remotes[0].url === "https://cryptopriceticker.com/mcp",
  "server.json: needs exactly one streamable-http remote at https://cryptopriceticker.com/mcp");
check(!s.packages, "server.json: remote-only listing; packages would need their own ownership checks");
check(JSON.parse(read("_routes.json")).include?.includes("/mcp"), "_routes.json no longer routes /mcp to the Function the listing points at");

const wf = read(".github/workflows/mcp-registry.yml");
const on = /^on:\n((?:  .*\n)+)/m.exec(wf)?.[1] || "";
check(on.trim() === "workflow_dispatch:", `mcp-registry.yml must run only on "Run workflow" (found: ${on.trim() || "nothing"})`);
check(/MCP_PUBLISHER_VERSION: v\d+\.\d+\.\d+\n/.test(wf) && /MCP_PUBLISHER_SHA256: [0-9a-f]{64}\n/.test(wf) && /sha256sum -c -/.test(wf),
  "mcp-registry.yml must pin mcp-publisher's version and SHA-256 and check it");
check(/login github-oidc/.test(wf) && !/\bsecrets\b/.test(wf), "mcp-registry.yml must log in with GitHub OIDC and read no secret");

const feed = read("market/feed.xml");
const hub = /export const WEBSUB_HUB = "([^"]+)"/.exec(read("scripts/lib/market-report.mjs"))?.[1];
check(hub === "https://pubsubhubbub.appspot.com/", `unexpected WebSub hub ${hub}`);
check(feed.includes(`<link rel="hub" href="${hub}" />`) && feed.includes('<link rel="self" type="application/atom+xml" href="https://cryptopriceticker.com/market/feed.xml" />'),
  "market/feed.xml must name the hub and its own address (rebuild with scripts/build-coin-pages.mjs)");
// indexnow.mjs --dry: a feed change since <ref> prints the ping; --all never pings. The first check needs git
// history (CI's shallow checkouts have none), so it is skipped there.
const run = a => execFileSync("node", ["scripts/indexnow.mjs", ...a], { cwd: root, encoding: "utf8" });
check(!/WebSub/.test(run(["--all", "--dry"])), "indexnow.mjs --all must not ping the hub");
const lastFeed = (() => { try { return execFileSync("git", ["rev-list", "-1", "HEAD", "--", "market/feed.xml"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } })();
let parent = "";
try { parent = execFileSync("git", ["rev-parse", "--verify", "-q", `${lastFeed}^`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch {}
if (parent) check(/^WebSub \(dry run\): would tell https:\/\/pubsubhubbub\.appspot\.com\/ that https:\/\/cryptopriceticker\.com\/market\/feed\.xml changed$/m.test(run([parent, "--dry"])),
  "indexnow.mjs <ref> --dry should print the WebSub ping when the feed changed since <ref>");
console.log(`discovery test: ${passed} passed`);
