// Pulls the study content (SETS: weeks → blocks → stages, examples, traps, questions) out of a saved course page of the
// friend's "סוגרים מעגל" sites (docs/learn.md). The page is someone else's code: only the SETS literal is taken, it is
// checked to be plain data (no functions, no globals), evaluated in an empty sandbox with String.raw and Math only, and
// written as JSON. HTML inside it is cleaned later by scripts/learn-import.mjs.
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

/** The text of the array literal that starts at `start` (an opening "["), skipping strings, templates and comments. */
export function literalAt(src, start) {
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'") { for (i++; src[i] !== c; i++) if (src[i] === '\\') i++; continue; }
    if (c === '`') { i = templateEnd(src, i); continue; }
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 1; continue; }
    if (c === '[' || c === '{' || c === '(') depth++;
    if (c === ']' || c === '}' || c === ')') { depth--; if (!depth) return src.slice(start, i + 1); }
  }
  throw new Error('unterminated literal');
}
function templateEnd(src, i) {
  for (i++; i < src.length; i++) {
    if (src[i] === '\\') { i++; continue; }
    if (src[i] === '`') return i;
    if (src[i] === '$' && src[i + 1] === '{') { const lit = literalAt(src, i + 1); i += lit.length; }
  }
  throw new Error('unterminated template');
}
/** Everything outside strings, so the check below looks at code, not at the Hebrew text. */
function codeOnly(lit) {
  let out = '';
  for (let i = 0; i < lit.length; i++) {
    const c = lit[i];
    if (c === '"' || c === "'") { for (i++; lit[i] !== c; i++) if (lit[i] === '\\') i++; out += '""'; continue; }
    if (c === '`') { const e = templateEnd(lit, i); out += '``'; i = e; continue; }
    out += c;
  }
  return out;
}
export function extractSets(html) {
  const at = html.indexOf('const SETS=[');
  if (at < 0) throw new Error('no SETS');
  const lit = literalAt(html, at + 'const SETS='.length);
  const code = codeOnly(lit);
  const words = new Set(code.match(/[A-Za-z_$][\w$]*/g));
  const allowed = new Set(['R', 'Math', ...Object.getOwnPropertyNames(Math), 'true', 'false', 'null', 'undefined', 'Infinity', 'e']);
  const keys = new Set([...code.matchAll(/([A-Za-z_$][\w$]*)\s*:/g)].map((m) => m[1]));
  const bad = [...words].filter((w) => !allowed.has(w) && !keys.has(w));
  if (bad.length || /=>|\bfunction\b/.test(code)) throw new Error(`not plain data: ${bad.slice(0, 10).join(', ')}`);
  return vm.runInNewContext(`(${lit})`, Object.assign(Object.create(null), { R: String.raw, Math }), { timeout: 2000 });
}
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2]) {
  const sets = extractSets(fs.readFileSync(process.argv[2], 'utf8'));
  process.stdout.write(JSON.stringify(sets));
}
