// Conservative JavaScript minifier for the build (scripts/build-coin-pages.mjs), with no dependency, so the build
// still runs in jobs that may not install packages (data-refresh `publish`). It removes comments, indentation and
// the spaces the grammar never needs, and joins a line onto the one before only where that line ends in { ( [ , ;
// or : (no automatic semicolon can be inserted there) or the next line starts with }. Names, strings, templates, regular expressions and numbers
// are copied untouched, so the output does exactly what the source does; only the bytes change.
// Measured Dec 6: app.js 125 KB / 38.8 KB gzip -> 91 KB / 29.4 KB, the same AST (docs/knowledge/facts.jsonl minify-assets-savings).
// The result is compiled with node:vm before it is returned, so a tokenizer mistake fails the build instead of
// shipping. tests: scripts/seo-lint.mjs re-minifies each source and checks the committed .min.js matches.
import vm from "node:vm";

const isWord = ch => ch !== undefined && (/[A-Za-z0-9_$#\\]/.test(ch) || ch.charCodeAt(0) > 127);
const isLineEnd = ch => ch === "\n" || ch === "\r" || ch === "\u2028" || ch === "\u2029";
// After one of these the next line can't start a new statement by automatic semicolon insertion.
const JOIN_AFTER = new Set(["{", "(", "[", ",", ";", ":"]);
// After these words a / starts a regular expression; after any other word or number it divides.
const REGEX_AFTER_WORD = new Set(["return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await"]);

// Two characters that would read as one token (or open a comment) if the space between them went.
function needsSpace(a, b) {
  if (!a || !b) return false;
  if (isWord(a) && isWord(b)) return true;
  if ((a === "+" || a === "-") && a === b) return true; // a - -b, a + +b
  if (a === "/" && (b === "/" || b === "*")) return true; // a / /re/
  if (a === "<" && b === "!") return true; // <!-- is a comment in classic scripts
  if (a === "-" && b === ">") return true; // --> likewise
  if (/[0-9]/.test(a) && b === ".") return true; // 1 .toFixed()
  return false;
}

export function minifyJs(src) {
  let out = "";
  let i = 0;
  let space = false, newline = false; // whitespace seen since the last token
  let last = { kind: "punct", text: "" }; // last significant token, for regex-or-division
  const braces = []; // "code" for a block or object, "tmpl" for a template's ${

  const emit = (text, kind) => {
    const prev = out[out.length - 1];
    if (newline && out && !JOIN_AFTER.has(prev) && text !== "}") out += "\n"; // a } ends the statement anyway
    else if ((space || newline) && needsSpace(prev, text[0])) out += " ";
    out += text;
    space = newline = false;
    last = { kind, text };
  };
  const regexAllowed = () => {
    if (last.kind === "word") return REGEX_AFTER_WORD.has(last.text);
    if (last.kind !== "punct") return false; // after a string, template or regex
    if (last.text === ")" || last.text === "]" || last.text === "}") return false;
    const tail = out.slice(-2);
    return tail !== "++" && tail !== "--";
  };
  // Copies a template's text from start (its opening ` or the } closing a ${) to its end or its next ${.
  const template = start => {
    let j = start + 1;
    for (;;) {
      if (j >= src.length) throw new Error("minifyJs: unterminated template literal");
      const c = src[j];
      if (c === "\\") { j += 2; continue; }
      if (c === "`") { out += src.slice(start, j + 1); last = { kind: "tmpl", text: "`" }; return j + 1; }
      if (c === "$" && src[j + 1] === "{") {
        out += src.slice(start, j + 2);
        braces.push("tmpl");
        last = { kind: "punct", text: "{" };
        return j + 2;
      }
      j++;
    }
  };

  while (i < src.length) {
    const c = src[i];
    if (isLineEnd(c)) { newline = true; i++; continue; }
    if (c === " " || c === "\t" || c === "\v" || c === "\f" || c === "\u00a0" || c === "\ufeff") { space = true; i++; continue; }
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && !isLineEnd(src[i])) i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end < 0) throw new Error("minifyJs: unterminated comment");
      if (/[\n\r\u2028\u2029]/.test(src.slice(i, end))) newline = true; else space = true;
      i = end + 2;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) {
        if (isLineEnd(src[j])) throw new Error("minifyJs: unterminated string");
        j += src[j] === "\\" ? 2 : 1;
      }
      emit(src.slice(i, j + 1), "str");
      i = j + 1;
      continue;
    }
    if (c === "`") {
      emit("", "tmpl");
      i = template(i);
      continue;
    }
    if (c === "/" && regexAllowed()) {
      let j = i + 1, inClass = false;
      for (;;) {
        const r = src[j];
        if (r === undefined || isLineEnd(r)) throw new Error("minifyJs: unterminated regular expression");
        if (r === "\\") { j += 2; continue; }
        if (r === "[") inClass = true;
        else if (r === "]") inClass = false;
        else if (r === "/" && !inClass) break;
        j++;
      }
      j++;
      while (j < src.length && isWord(src[j])) j++; // flags
      emit(src.slice(i, j), "regex");
      i = j;
      continue;
    }
    if (isWord(c)) {
      let j = i + 1;
      // A number keeps its decimal point and exponent sign: 1.5, 2e-3.
      while (j < src.length && (isWord(src[j]) || (src[j] === "." && /^[0-9]/.test(c)) ||
        ((src[j] === "-" || src[j] === "+") && /^[0-9]/.test(c) && /[eE]/.test(src[j - 1]) && !/^0[xX]/.test(src.slice(i, j))))) j++;
      emit(src.slice(i, j), "word");
      i = j;
      continue;
    }
    if (c === "{") { braces.push("code"); emit(c, "punct"); i++; continue; }
    if (c === "}" && braces[braces.length - 1] === "tmpl") {
      braces.pop();
      space = newline = false; // whitespace before the } of ${ … } is code, so it goes
      i = template(i);
      continue;
    }
    if (c === "}") braces.pop();
    emit(c, "punct");
    i++;
  }
  out = out.trim() + "\n";
  new vm.Script(out, { filename: "minified.js" }); // throws on a syntax error: never ship a broken file
  return out;
}
