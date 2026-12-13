// Part of the QA suite (see tests/README.md). The JS minifier (scripts/lib/minify-js.mjs) keeps meaning: each
// assets/*.js and its committed .min.js must parse to the same syntax tree (string, template and regex text
// included). The build only checks that the output compiles, and a regex misread as division would still compile
// with its spaces gone, so this is the check that catches it. Needs acorn (CI installs it next to playwright;
// locally: npm i --prefix <dir> acorn, then NODE_PATH=<dir>/node_modules). Usage: node tests/minify.cjs
const fs = require('fs');
const path = require('path');
let acorn;
try { acorn = require('acorn'); } catch (e) { console.log('minify: skipped (acorn not installed; see the header of tests/minify.cjs)'); process.exit(0); }
const dir = path.join(__dirname, '../assets');
const tree = text => JSON.stringify(acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'script' }), (k, v) => (k === 'start' || k === 'end' ? undefined : v));
let bad = 0, n = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.min.js'))) {
  const src = path.join(dir, f.replace(/\.min\.js$/, '.js'));
  if (!fs.existsSync(src)) { console.log(`FAIL ${f}: no source file`); bad++; continue; }
  n++;
  if (tree(fs.readFileSync(src, 'utf8')) !== tree(fs.readFileSync(path.join(dir, f), 'utf8'))) { console.log(`FAIL ${f}: does not mean the same as its source`); bad++; }
}
console.log(`minify: ${n} scripts, ${bad} problem(s)`);
process.exit(bad ? 1 : 0);
