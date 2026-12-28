// Local Cloudflare Pages emulator for QA: applies _headers (incl. CSP), _redirects, directory indexes and 404.html.
// Usage: node tests/serve.mjs [root] [port]   (defaults: repo root, 8788)
// Also runs the Pages Function functions/mcp.js for /mcp, with env.ASSETS reading files straight from the root
// (like Cloudflare's static layer, which the function reads past the middleware).
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.argv[2] || new URL("..", import.meta.url).pathname;
const PORT = +process.argv[3] || 8788;
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".xml": "application/xml", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };

function parseRules(file) {
  if (!existsSync(file)) return [];
  const rules = [];
  let cur = null;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) { cur = { pattern: line.trim(), headers: [] }; rules.push(cur); }
    else if (cur) { const i = line.indexOf(":"); cur.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); }
  }
  return rules;
}
const toRe = p => new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
const toPattern = p => new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "(?<splat>.*)").replace(/:([a-z]\w*)/gi, "(?<$1>[^/]+)") + "$");
const headerRules = parseRules(join(ROOT, "_headers")).map(r => ({ ...r, re: toRe(r.pattern) }));
const redirects = existsSync(join(ROOT, "_redirects")) ? readFileSync(join(ROOT, "_redirects"), "utf8").split("\n").filter(l => l.trim() && !l.startsWith("#")).map(l => l.trim().split(/\s+/)) : [];

// Mirrors functions/_middleware.js: the paths in _routes.json (the repo's working files) are not served.
const routesFile = join(ROOT, "_routes.json");
const privateRes = existsSync(routesFile) ? JSON.parse(readFileSync(routesFile, "utf8")).include.map(p => new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$", "i")) : [];

// Pages Functions with their own route (listed in _routes.json "include" but not private).
const FUNCTIONS = { "/mcp": "functions/mcp.js", "/bell": "functions/bell.js" };
// /bell reads Workers KV; locally CPT_BELL_JSON=<file> stands in for key "bell" (unset: /bell answers 204 as without the
// binding; the archive key bell:history is always empty here, so /bell?history=1 answers 204).
const BELL = process.env.CPT_BELL_JSON ? { get: async (k, type) => { if (k !== "bell") return null; const t = readFileSync(process.env.CPT_BELL_JSON, "utf8"); return type === "json" ? JSON.parse(t) : t; } } : undefined;
const ASSETS = { fetch: async u => {
  const f = join(ROOT, decodeURIComponent(new URL(u).pathname));
  return existsSync(f) && statSync(f).isFile() ? new Response(readFileSync(f), { headers: { "content-type": TYPES[extname(f)] || "application/octet-stream" } }) : new Response("Not found", { status: 404 });
} };
async function runFunction(file, req, res) {
  const mod = await import(pathToFileURL(join(ROOT, file)).href);
  const chunks = []; for await (const c of req) chunks.push(c);
  const request = new Request(`http://localhost:${PORT}${req.url}`, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) });
  const r = await mod.onRequest({ request, env: { ASSETS, BELL }, waitUntil() {}, next: () => new Response("Not found", { status: 404 }) });
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}

http.createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (FUNCTIONS[path]) return runFunction(FUNCTIONS[path], req, res).catch(e => { res.writeHead(500, { "Content-Type": "text/plain" }); res.end(String(e)); });
  if (privateRes.some(re => re.test(path))) { res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex", "Cache-Control": "no-store" }); return res.end(readFileSync(join(ROOT, "404.html"))); }
  // Exact rules first, then patterns: a splat ("/en/crypto-news/* /market/ 301") takes the rest of the path, a placeholder
  // ("/:lang/contact-us") one part of it, and the target can use both (":splat", ":sym"), as Cloudflare Pages does.
  const r = redirects.find(([from]) => from === path) || redirects.find(r => (r.m ??= toPattern(r[0])).test(path));
  if (r) {
    const parts = r.m?.exec(path)?.groups || {};
    res.writeHead(+r[2] || 302, { Location: encodeURI(r[1].replace(/:([a-z]\w*)/gi, (all, name) => parts[name] ?? all)) });
    return res.end();
  }
  let file = join(ROOT, path);
  let status = 200;
  if (existsSync(file) && statSync(file).isDirectory()) {
    if (!path.endsWith("/")) { res.writeHead(308, { Location: path + "/" }); return res.end(); }
    file = join(file, "index.html");
  }
  if (!existsSync(file) || path.split("/").some(seg => seg.startsWith("_"))) { file = join(ROOT, "404.html"); status = 404; }
  const headers = { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "public, max-age=0, must-revalidate" };
  for (const rule of headerRules) if (rule.re.test(path)) for (const [k, v] of rule.headers) headers[k] = v;
  res.writeHead(status, headers);
  res.end(readFileSync(file));
}).listen(PORT, () => console.log("pages emulator on", PORT));
