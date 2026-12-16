// Imports the friend's study sites ("סוגרים מעגל", approved by her for Moodle+ on 2026-12-01; docs/learn.md) into
// public/learn/: one JSON per course (weeks → blocks → stages, examples, traps, questions) and index.json (the weeks and
// topics of each course, for תרשים התקדמות). Usage:
//   node scripts/learn-import.mjs quantum=<saved page.html> circuits=<…> prob=<…> complex=<…> harmonic=<…>
// The pages are someone else's code, so nothing of them runs here except the SETS literal (scripts/learn-extract.mjs),
// and every HTML string is rebuilt from an allow-list (cleanHtml): no scripts, no event handlers, no links out, no
// global styles; a diagram's own <style> is kept only scoped to that diagram and only for drawing properties.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractSets } from './learn-extract.mjs';

// How a Moodle course is recognised (public/learn/index.json): its TAU course number (the start of Moodle's short name,
// e.g. 0512283001 = 0512-2830 group 01), else a word in its name (a regular expression, any spelling).
export const COURSES = {
  quantum: { name: 'פיזיקה קוונטית ומצב מוצק', match: 'קוו?א?נט|מצב מוצק|quantum', codes: ['05122830'], url: 'https://claude.ai/artifact/<artifact-id>' },
  circuits: { name: 'מעגלים ומערכות ליניאריות', match: 'מעגלים|circuits', codes: ['05122832'], url: 'https://claude.ai/artifact/<artifact-id>' },
  prob: { name: 'הסתברות וסטטיסטיקה', match: 'הסתברות|probability', codes: [], url: 'https://claude.ai/artifact/<artifact-id>' },
  complex: { name: 'פונקציות מרוכבות', match: 'מרוכבות|complex', codes: [], url: 'https://claude.ai/artifact/<artifact-id>' },
  harmonic: { name: 'אנליזה הרמונית', match: 'הרמוני|harmonic', codes: ['05092843'], url: 'https://claude.ai/artifact/<artifact-id>' },
};
export const HUB_URL = 'https://claude.ai/artifact/<artifact-id>';

const TAGS = new Set(['h3', 'h4', 'p', 'b', 'i', 'u', 'em', 'strong', 'br', 'ol', 'ul', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'span', 'div', 'bdi', 'small', 'sub', 'sup', 'details', 'summary', 'figure', 'figcaption', 'img', 'hr', 'code',
  'svg', 'g', 'line', 'circle', 'ellipse', 'text', 'tspan', 'polyline', 'polygon', 'path', 'rect', 'defs', 'clippath', 'mask', 'marker', 'style']);
const VOID = new Set(['br', 'img', 'hr', 'line', 'circle', 'ellipse', 'polyline', 'polygon', 'path', 'rect']);
const SVG_VOID = new Set(['line', 'circle', 'ellipse', 'polyline', 'polygon', 'path', 'rect']); // written "<rect …/>": inside SVG a bare "<rect>" would swallow what follows
const CASE = { viewbox: 'viewBox', refx: 'refX', refy: 'refY', markerwidth: 'markerWidth', markerheight: 'markerHeight', clippath: 'clipPath' };
const DROP_WITH_CONTENT = new Set(['script', 'button', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'select', 'template', 'noscript', 'video', 'audio', 'canvas', 'foreignobject', 'link', 'meta', 'math-field']);
const ATTRS = new Set(['class', 'dir', 'start', 'viewbox', 'width', 'height', 'role', 'aria-label', 'alt', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy',
  'r', 'rx', 'ry', 'points', 'd', 'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'stroke-opacity',
  'fill-opacity', 'opacity', 'transform', 'text-anchor', 'dominant-baseline', 'font-size', 'font-weight', 'font-style', 'font-family',
  'direction', 'id', 'marker-end', 'marker-start', 'marker-mid', 'mask', 'clip-path', 'refx', 'refy', 'markerwidth', 'markerheight', 'orient',
  'colspan', 'rowspan', 'open', 'style', 'src']);
const CSS_PROPS = new Set(['stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-opacity', 'fill', 'fill-opacity',
  'opacity', 'color', 'direction', 'unicode-bidi', 'font-size', 'font-weight', 'font-style', 'text-align', 'max-width', 'width', 'height',
  'margin', 'margin-top', 'margin-bottom', 'display', 'vertical-align', 'white-space', 'text-anchor', 'dominant-baseline']);
const SAFE_VALUE = /^[#\w\s.,%+-]*(var\(--[\w-]+\))?[#\w\s.,%+-]*$/;
const esc = (s) => String(s).replace(/&(?!(?:#\d+|#x[\da-f]+|[a-z]+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** "a:b;c:d" with only drawing and layout properties, and values without url(), expressions or escapes. */
export function cleanStyle(css) {
  return String(css).split(';').map((d) => d.split(':')).filter((p) => p.length === 2)
    .map(([k, v]) => [k.trim().toLowerCase(), v.trim()])
    .filter(([k, v]) => CSS_PROPS.has(k) && SAFE_VALUE.test(v) && !/url|expression|\\|@|javascript/i.test(v))
    .map(([k, v]) => `${k}:${v}`).join(';');
}
/** A diagram's <style>, every selector put under that diagram's id, only drawing properties. */
export function scopeCss(css, id) {
  const out = [];
  for (const m of String(css).replace(/@[^;{}]*;/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) { // at-rules (@import…) go
    const sels = m[1].split(',').map((s) => s.trim()).filter((s) => /^[\w.#\s>+~:-]+$/.test(s) && !/^@/.test(s));
    const decl = cleanStyle(m[2]);
    if (sels.length && decl) out.push(`${sels.map((s) => `#${id} ${s}`).join(',')}{${decl}}`);
  }
  return out.join('');
}

/** HTML rebuilt tag by tag from the allow-lists. `ns` keeps ids unique across a course (diagrams, markers, masks). */
export function cleanHtml(html, ns = 'l') {
  const src = String(html ?? '');
  let out = '';
  const stack = [];
  let skip = null; // a tag whose whole content is dropped, and how deep in it we are
  let svgId = null;
  let i = 0;
  ns = ns.replace(/[^\w-]/g, '');
  const ids = (v) => `${ns}-${String(v).replace(/[^\w-]/g, '')}`;
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    const text = lt < 0 ? src.slice(i) : src.slice(i, lt);
    if (text && !skip) out += stack.at(-1) === 'style' ? '' : esc(text);
    if (lt < 0) break;
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt); i = e < 0 ? src.length : e + 3; continue; }
    const m = /^<(\/?)([a-zA-Z][\w-]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/.exec(src.slice(lt));
    if (!m) { if (!skip) out += '&lt;'; i = lt + 1; continue; }
    i = lt + m[0].length;
    const [, close, rawName, rawAttrs] = m;
    const name = rawName.toLowerCase();
    if (skip) {
      if (name === skip.name) skip.depth += close ? -1 : (rawAttrs.trim().endsWith('/') ? 0 : 1);
      if (skip.depth <= 0) skip = null;
      continue;
    }
    const attrs = Object.fromEntries([...rawAttrs.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g)].map((a) => [a[1].toLowerCase(), a[3] ?? a[4] ?? a[5] ?? '']));
    const isWidget = name === 'div' && (attrs['data-w'] || attrs['data-widget'] || attrs['data-fn'] || /\b(wgt|widget)\b/.test(attrs.class || ''));
    if (!close && (DROP_WITH_CONTENT.has(name) || isWidget)) { if (!rawAttrs.trim().endsWith('/') && !VOID.has(name)) skip = { name, depth: 1 }; continue; }
    if (!TAGS.has(name)) continue; // unknown tag: drop the tag, keep its text
    if (close) {
      const at = stack.lastIndexOf(name);
      if (at < 0) continue;
      while (stack.length > at) { const t = stack.pop(); if (t === 'svg') svgId = null; out += `</${CASE[t] || t}>`; }
      continue;
    }
    if (name === 'style') { // only inside a diagram, scoped to it
      const end = src.toLowerCase().indexOf('</style>', i);
      const css = src.slice(i, end < 0 ? src.length : end);
      i = end < 0 ? src.length : end + 8;
      if (svgId) { const scoped = scopeCss(css, svgId); if (scoped) out += `<style>${scoped}</style>`; }
      continue;
    }
    let a = '';
    if (name === 'svg') { svgId = ids(`svg${cleanHtml.n = (cleanHtml.n || 0) + 1}`); a += ` id="${svgId}"`; }
    for (const [k, v0] of Object.entries(attrs)) {
      if (!ATTRS.has(k) || (k === 'id' && name === 'svg')) continue;
      let v = v0;
      if (k === 'style') { v = cleanStyle(v); if (!v) continue; }
      if (k === 'src') { if (name !== 'img' || !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v)) continue; }
      if (k === 'id') v = ids(v);
      if (/^(marker-(end|start|mid)|mask|clip-path)$/.test(k)) { const r = /^url\(#([\w-]+)\)$/.exec(v.trim()); if (!r) continue; v = `url(#${ids(r[1])})`; }
      if (/url\(|javascript:|expression/i.test(v) && !/^url\(#/.test(v)) continue;
      a += ` ${CASE[k] || k}="${esc(v)}"`;
    }
    if (name === 'img' && !/ src="/.test(a)) continue;
    const selfClose = rawAttrs.trim().endsWith('/');
    const tag = CASE[name] || name;
    out += `<${tag}${a}${SVG_VOID.has(name) ? '/>' : selfClose && !VOID.has(name) ? `></${tag}>` : '>'}`;
    if (!VOID.has(name) && !selfClose) stack.push(name);
  }
  while (stack.length) { const t = stack.pop(); out += `</${CASE[t] || t}>`; }
  return out;
}

const Q_KEYS = ['id', 'type', 'label', 'h', 'exam', 'unit', 'tol', 'atol', 'deg', 'polar', 'cx', 'ans'];
function cleanQ(q, ns) {
  const o = {};
  for (const k of Q_KEYS) if (q[k] !== undefined) o[k] = k === 'unit' || k === 'exam' || k === 'label' || k === 'h' ? cleanHtml(q[k], ns) : q[k];
  o.prompt = cleanHtml(q.prompt, ns);
  if (q.ctx) o.ctx = cleanHtml(q.ctx, ns);
  if (q.opts) o.opts = q.opts.map((x) => ({ t: cleanHtml(x.t, ns), ...(x.ok ? { ok: true } : {}), ...(x.why ? { why: cleanHtml(x.why, ns) } : {}) }));
  if (q.hints?.length) o.hints = q.hints.map((x) => cleanHtml(x, ns));
  if (q.sol) o.sol = cleanHtml(q.sol, ns);
  if (q.insight) o.insight = cleanHtml(q.insight, ns);
  return o;
}
const ex = (x, ns) => ({ title: cleanHtml(x.title, ns), prompt: cleanHtml(x.prompt, ns), steps: (x.steps || []).map((s) => cleanHtml(s, ns)) });
/** One course in the shape the app reads (docs/learn.md "Data"). Stage references (examples, traps) are resolved. */
export function cleanCourse(id, sets) {
  return sets.map((s) => {
    const ns = `${id}${s.id}`;
    return {
      id: s.id, title: cleanHtml(s.title, ns), tutorial: s.tutorial ? cleanHtml(s.tutorial, ns) : '', topics: (s.topics || []).map((t) => cleanHtml(t, ns)),
      weight: s.weight ? cleanHtml(s.weight, ns) : '', lede: s.lede ? cleanHtml(s.lede, ns) : '', big: s.big ? cleanHtml(s.big, ns) : '',
      summary: s.summary ? cleanHtml(s.summary, ns) : '',
      examQs: (s.examQs || []).map((q) => cleanQ(q, ns)), hwQs: (s.hwQs || []).map((q) => cleanQ(q, ns)),
      blocks: (s.blocks || []).map((b) => ({
        eyebrow: cleanHtml(b.eyebrow || '', ns).replace(/\s*·\s*\d+\s*דקות/, ''), title: cleanHtml(b.title || '', ns), intro: b.intro ? cleanHtml(b.intro, ns) : '',
        kind: b.examBlock || b.exam ? 'exam' : b.hw ? 'hw' : 'learn',
        idea: b.learn?.idea ? cleanHtml(b.learn.idea, ns) : '',
        check: b.check ? { title: cleanHtml(b.check.title || 'צ׳ק ליסט', ns), items: (b.check.items || []).map((x) => cleanHtml(x, ns)) } : null,
        stages: (b.stages || []).map((g) => ({
          id: String(g.id ?? ''), title: cleanHtml(g.title || g.gtitle || '', ns), mins: g.mins || 0, group: !!g.group, intro: g.intro ? cleanHtml(g.intro, ns) : '',
          html: g.html ? cleanHtml(g.html, ns) : '',
          ex: (g.ex || []).map((x) => (typeof x === 'number' ? b.learn?.examples?.[x] : x)).filter(Boolean).map((x) => ex(x, ns)),
          traps: (g.traps || []).map((x) => (typeof x === 'number' ? b.learn?.traps?.[x] : x)).filter(Boolean).map((x) => cleanHtml(x, ns)),
          deep: g.deep ? cleanHtml(g.deep, ns) : '', exam: g.exam ? cleanHtml(g.exam, ns) : '', tut: g.tut ? cleanHtml(g.tut, ns) : '',
          qs: [...(g.qs || []), ...(g.tq || [])].filter((x) => typeof x === 'string'),
          groups: (g.qgroups || []).map((x) => ({ title: cleanHtml(x[1] || '', ns), sub: cleanHtml(x[2] || '', ns), qs: (x[3] || []).filter((y) => typeof y === 'string') })),
        })),
        qs: (b.qs || []).filter((q) => q && q.id).map((q) => cleanQ(q, ns)),
      })),
    };
  });
}
const strip = (h) => String(h).replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'learn');
  fs.mkdirSync(out, { recursive: true });
  const index = { source: HUB_URL, importedAt: new Date().toISOString().slice(0, 10), courses: [] };
  for (const arg of process.argv.slice(2)) {
    const [id, file] = arg.split('=');
    if (!COURSES[id]) throw new Error(`unknown course ${id}`);
    const sets = cleanCourse(id, extractSets(fs.readFileSync(file, 'utf8')));
    fs.writeFileSync(path.join(out, `${id}.json`), JSON.stringify({ id, ...COURSES[id], sets }));
    const nq = sets.reduce((n, s) => n + s.examQs.length + s.hwQs.length + s.blocks.reduce((m, b) => m + b.qs.length, 0), 0);
    index.courses.push({ id, ...COURSES[id], questions: nq, weeks: sets.map((s) => ({ n: s.id, title: strip(s.title), topics: s.topics.map(strip), nq: s.examQs.length + s.hwQs.length + s.blocks.reduce((m, b) => m + b.qs.length, 0) })) });
    console.log(`${id}: ${sets.length} weeks, ${nq} questions`);
  }
  index.courses.sort((a, b) => Object.keys(COURSES).indexOf(a.id) - Object.keys(COURSES).indexOf(b.id));
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1));
}
