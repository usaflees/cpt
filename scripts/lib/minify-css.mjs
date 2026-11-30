// Conservative CSS minifier for the build (scripts/build-coin-pages.mjs): removes comments and the whitespace
// the CSS grammar never needs, and nothing else (no rule merging, no value rewriting), so the output means
// exactly what the source says. Strings are copied untouched. Spaces next to + and - are kept because calc()
// needs them. Measured Nov 28: app.css 90.7 KB / 18.3 KB Brotli -> 70.3 KB / 13.1 KB, the same as esbuild.
// tests: scripts/seo-lint.mjs re-minifies each source and checks the committed .min.css matches.
const NO_SPACE_AFTER = new Set(["{", "}", ";", ",", ">", "~", ":", "("]);
const NO_SPACE_BEFORE = new Set(["{", "}", ";", ",", ">", "~", ")", "!"]);

// CSS whitespace is only space, tab and line breaks; a no-break space is part of a name or value.
const isWs = ch => ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";

export function minifyCss(src) {
  let out = "";
  for (let i = 0; i < src.length; ) {
    const c = src[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === "\\" ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
    } else if (c === "/" && src[i + 1] === "*") {
      // A comment between two tokens separates nothing (.a/**/.b is .a.b), so it is dropped outright.
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? src.length : end + 2;
    } else if (isWs(c)) {
      // Skip the whole run of whitespace and comments, then decide on the token that follows it.
      let j = i;
      while (j < src.length) {
        if (isWs(src[j])) j++;
        else if (src[j] === "/" && src[j + 1] === "*") { const end = src.indexOf("*/", j + 2); j = end < 0 ? src.length : end + 2; }
        else break;
      }
      const prev = out[out.length - 1], next = src[j];
      if (prev && next && !NO_SPACE_AFTER.has(prev) && !NO_SPACE_BEFORE.has(next)) out += " ";
      i = j;
    } else {
      // Drop the last semicolon of a block here, outside strings, rather than over the whole output.
      if (c === "}" && out[out.length - 1] === ";") out = out.slice(0, -1);
      out += c;
      i++;
    }
  }
  return out.trim() + "\n";
}
