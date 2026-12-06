#!/usr/bin/env node
// Copies the files the live site serves, plus the code that makes its data, into <outdir>, for the public
// mirror repository (.github/workflows/publish-public.yml; DECISIONS 2026-11-23 and 2026-12-06).
// Published: every file a visitor's browser can download, the Pages functions (functions/), the data scripts
// (scripts/build-*, fetch-*, refresh-*), their shared code (scripts/lib/), the Workers' code
// (scripts/*-worker/) and SECURITY.md. That keeps the Trust page's "the complete site, including every data script, is public"
// true while the repository itself is private.
// Never published: notes, plans and research (docs/, CLAUDE.md, README.md), tests, CI, tooling
// config (.claude/, .github/, Workers' wrangler.toml), content data (content/), the QA/SEO/knowledge tools in
// scripts/ (seo-*, kb, check-*, classify-change, indexnow, telemetry, weekly-refresh.sh, this script) and the
// git history. New files follow these rules on their own: a new data script named build-/fetch-/refresh-* or
// a new Worker in scripts/<name>-worker/ is published, anything else in scripts/ stays private.
// Only files tracked by git are copied, and the run stops if a published file looks like it holds a key.
// Writes a README.md of its own. Installs nothing, needs no network.
// Usage: node scripts/build-public-mirror.mjs <outdir>   (outdir must not exist yet)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, copyFileSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const args = process.argv.slice(2);
if (args.length !== 1 || args[0].startsWith("-")) {
  console.error("usage: node scripts/build-public-mirror.mjs <outdir>");
  process.exit(2);
}
const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "..");
const OUT = resolve(args[0]);
if (existsSync(OUT)) { console.error(`${OUT} already exists`); process.exit(2); }
if (OUT === ROOT || OUT.startsWith(ROOT + "/")) { console.error("outdir must be outside the repository"); process.exit(2); }

// Hidden paths come from the same list the live site uses, so the two can't drift apart.
const routes = JSON.parse(readFileSync(join(ROOT, "_routes.json"), "utf8"));
// _headers and _redirects are Cloudflare settings, not files a browser can download.
const hidden = new Set(["/_routes.json", "/.gitattributes", "/_headers", "/_redirects"]);
for (const p of routes.include || []) hidden.add(p.replace(/\/\*$/, "").toLowerCase());
const isHidden = file => {
  const p = "/" + file.toLowerCase();
  for (const h of hidden) if (p === h || p.startsWith(h + "/")) return true;
  return false;
};

// Code that is hidden from the live site (so it can't be downloaded there) but published in the mirror.
const CODE = [
  /^functions\/.+\.(m?js)$/,
  /^scripts\/lib\/.+\.(m?js|cjs)$/,
  /^scripts\/[a-z0-9-]+-worker\/.+\.(m?js|cjs|sql)$/,
  /^scripts\/(build|fetch|refresh)-[a-z0-9-]+\.(m?js|cjs)$/,
];
const NEVER = new Set(["scripts/build-public-mirror.mjs"]);
// The security policy is for the public: GitHub shows it on the mirror's Security tab.
const ALSO = new Set(["SECURITY.md"]);
const isPublishedCode = file => ALSO.has(file) || (!NEVER.has(file) && CODE.some(re => re.test(file)));
// A last check before anything leaves: no private keys or access tokens in what is published.
const SECRET = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}|\bAKIA[0-9A-Z]{16}\b|\bsk-[A-Za-z0-9_-]{32,}/;

const files = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean);
let copied = 0, code = 0;
for (const f of files) {
  const published = isPublishedCode(f);
  if (isHidden(f) && !published) continue;
  if (/\.(m?js|cjs|sql|txt|json|html|xml|css)$/.test(f) && SECRET.test(readFileSync(join(ROOT, f), "utf8"))) {
    console.error(`${f} looks like it holds a key or token; nothing was published`);
    process.exit(1);
  }
  if (published) code++;
  const to = join(OUT, f);
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(join(ROOT, f), to);
  copied++;
}

writeFileSync(join(OUT, "README.md"), `# CryptoPriceTicker.com

The source of [cryptopriceticker.com](https://cryptopriceticker.com/): every page, script, stylesheet and image
a visitor's browser downloads, the code that runs on Cloudflare (\`functions/\`, \`scripts/*-worker/\`) and the
data scripts that build the pages and their figures (\`scripts/\`), published here within a day of each change.
Compare the files with what your browser receives (View source) to check that the site does what its
[Trust page](https://cryptopriceticker.com/trust/) says.

Prices load in your browser straight from the public Coinbase, Binance and Kraken feeds. The site has no
accounts, no payments and no wallet connections, and it is hosted on Cloudflare Pages.

Spotted a wrong price, figure or description, or a copy of the site at another address? Please open an issue.
`);

console.log(`public mirror: ${copied} files copied to ${OUT} (${code} of them code), ${files.length - copied} working files left out`);
