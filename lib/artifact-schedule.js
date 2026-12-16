// A person's weekly schedule kept on a Claude artifact page (docs/artifact-schedule.md). Friend A's page (2026-12-03) holds
// COURSES, SESSIONS and LAB_PLAN as JavaScript literals and is edited by his own Claude as his mails change it. On every
// sync we fetch the published page, read those literals as plain data (nothing of the page ever runs here: a small
// literal reader, no eval), and when the result differs from last time, replace the imported classes in his timetable.
// Only a person whose state has `scheduleSource` set is touched; nobody else's sync does anything new.
import crypto from 'node:crypto';

const MAX_BYTES = 2_000_000;

/** Reads one JS literal (object, array, string, number, true/false/null) at `i`. Anything that is code (a call, a
 * variable, an arrow) is skipped to the end of its value and comes back as `CODE`, so the page's logic never runs. */
export const CODE = Symbol('code');
export function readLiteral(src, i = 0) {
  const ws = () => {
    for (;;) {
      while (/\s/.test(src[i] || '')) i++;
      if (src.startsWith('//', i)) { const n = src.indexOf('\n', i); i = n < 0 ? src.length : n; continue; }
      if (src.startsWith('/*', i)) { const n = src.indexOf('*/', i); i = n < 0 ? src.length : n + 2; continue; }
      return;
    }
  };
  const str = () => {
    const q = src[i++];
    let out = '';
    while (i < src.length && src[i] !== q) {
      if (src[i] === '\\') {
        const c = src[i + 1];
        const map = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"', '`': '`' };
        if (c === 'u' && /^[0-9a-f]{4}$/i.test(src.slice(i + 2, i + 6))) { out += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16)); i += 6; continue; }
        out += map[c] ?? c; i += 2; continue;
      }
      if (q === '`' && src.startsWith('${', i)) throw new Error('template');
      out += src[i++];
    }
    if (src[i] !== q) throw new Error('unterminated string');
    i++;
    return out;
  };
  // Skips one value that is code: up to the next , ] } at depth 0, stepping over strings and brackets.
  const skip = () => {
    let depth = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '"' || c === "'" || c === '`') { try { str(); } catch { skipTemplate(); } continue; }
      if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) { if (!depth) return CODE; depth--; } else if (c === ',' && !depth) return CODE;
      i++;
    }
    return CODE;
  };
  const skipTemplate = () => { // a template with ${…}: find its closing backtick
    for (i++; i < src.length && src[i] !== '`'; i++) if (src[i] === '\\') i++;
    i++;
  };
  const value = () => {
    ws();
    const c = src[i];
    if (c === '"' || c === "'") return str();
    if (c === '`') { const at = i; try { return str(); } catch { i = at; return skip(); } }
    if (c === '[') {
      i++; const out = [];
      for (;;) {
        ws(); if (src[i] === ']') { i++; return out; }
        out.push(value()); ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === ']') { i++; return out; }
        throw new Error(`bad array at ${i}`);
      }
    }
    if (c === '{') {
      i++; const out = {};
      for (;;) {
        ws(); if (src[i] === '}') { i++; return out; }
        let key;
        if (src[i] === '"' || src[i] === "'") key = str();
        else { const m = /^[A-Za-z_$][\w$]*|^\d+/.exec(src.slice(i, i + 64)); if (!m) throw new Error(`bad key at ${i}`); key = m[0]; i += key.length; }
        ws(); if (src[i] !== ':') throw new Error(`bad object at ${i}`); i++;
        const v = value();
        if (key !== '__proto__' && key !== 'constructor' && key !== 'prototype') out[key] = v;
        ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === '}') { i++; return out; }
        throw new Error(`bad object at ${i}`);
      }
    }
    const m = /^-?\d+(\.\d+)?/.exec(src.slice(i, i + 32));
    if (m && !/[\w$.(]/.test(src[i + m[0].length] || '')) { i += m[0].length; return Number(m[0]); }
    for (const [w, v] of [['true', true], ['false', false], ['null', null]]) {
      if (src.startsWith(w, i) && !/[\w$.(]/.test(src[i + w.length] || '')) { i += w.length; return v; }
    }
    return skip();
  };
  const v = value();
  return { value: v, end: i };
}

/** The value of `const NAME = <literal>` in the page, or undefined. */
function constLiteral(html, name) {
  const m = new RegExp(`\\bconst\\s+${name}\\s*=\\s*`).exec(html);
  if (!m) return undefined;
  return readLiteral(html, m.index + m[0].length).value;
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const clip = (v, n = 200) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const KIND_TYPE = { 'שיעור': 'lecture', 'הרצאה': 'lecture', 'תרגול': 'tutorial', 'מעבדה': 'lab', 'סמינר': 'seminar' };
const norm = (s) => String(s || '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The page's sessions as timetable entries (`fromArtifact: true`, stable ids `art-<session id>`). Throws when the page
 * has no SESSIONS list, so a broken fetch never empties a timetable. */
export function parseSchedule(page, moodleCourses = []) {
  const html = page.slice(Math.max(0, page.indexOf('<body'))); // the page itself, not Claude's frame runtime in <head>
  const sessions = constLiteral(html, 'SESSIONS');
  if (!Array.isArray(sessions) || !sessions.length) throw new Error('בעמוד אין רשימת שיעורים (SESSIONS).');
  const courses = constLiteral(html, 'COURSES');
  const labPlan = constLiteral(html, 'LAB_PLAN');
  const title = (/<title>([^<]{1,120})<\/title>/.exec(html)?.[1] || '').trim();
  const courseName = (k) => clip(courses && typeof courses === 'object' && courses[k]?.name) || clip(k);
  const moodleId = (name) => {
    const n = norm(name);
    if (!n) return null;
    const hit = moodleCourses.find((c) => norm(c.fullname || c.name).includes(n));
    return hit ? hit.id : null;
  };
  const planDates = Array.isArray(labPlan)
    ? Object.fromEntries(labPlan.filter((r) => Array.isArray(r) && YMD.test(r[0])).map(([d, exp, room]) => [d, { note: clip(exp), location: clip(room) }]))
    : null;
  const out = [];
  for (const s of sessions.slice(0, 60)) {
    if (!s || typeof s !== 'object') continue;
    const day = Number(s.day);
    if (!Number.isInteger(day) || day < 0 || day > 6 || !HM.test(s.start) || !HM.test(s.end) || s.end <= s.start) continue;
    const name = courseName(s.course);
    const kind = clip(s.kind, 40);
    const e = {
      id: `art-${String(s.id || out.length).replace(/[^\w-]/g, '').slice(0, 30)}`,
      day, start: s.start, end: s.end,
      title: KIND_TYPE[kind] ? name : `${kind} · ${name}`,
      type: KIND_TYPE[kind] || 'other',
      location: clip(s.room), lecturer: clip(s.staff),
      courseId: moodleId(name),
      fromArtifact: true,
    };
    if (clip(s.group, 20)) e.group = clip(s.group, 20);
    // Meets only on some dates (the lab): a plain {date: {exp, room}} object, else LAB_PLAN when the page builds it in code.
    let dates = null;
    if (s.dates && typeof s.dates === 'object' && s.dates !== CODE) {
      dates = Object.fromEntries(Object.entries(s.dates).filter(([d]) => YMD.test(d)).map(([d, v]) => [d, { note: clip(v?.exp), location: clip(v?.room) }]));
    } else if (s.dates === CODE && planDates) dates = planDates;
    if (dates) e.dates = dates;
    out.push(e);
  }
  if (!out.length) throw new Error('לא נמצאו בעמוד שיעורים תקינים.');
  return { title, entries: out };
}

export async function fetchPage(url, { fetchImpl = fetch, timeoutMs = 15_000 } = {}) {
  const res = await fetchImpl(url, { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'text/html' } });
  if (!res.ok) throw new Error(`העמוד ענה ${res.status}`);
  const html = await res.text();
  if (html.length > MAX_BYTES) throw new Error('העמוד גדול מדי');
  return html;
}

const hashOf = (entries) => crypto.createHash('sha256').update(JSON.stringify(entries)).digest('hex').slice(0, 16);

/** Puts the page's classes in place of the earlier imported ones, keeping everything the person added by hand. */
export function applyEntries(user, entries) {
  user.timetable = [...(user.timetable || []).filter((e) => !e.fromArtifact), ...entries];
}

/**
 * One sync of the schedule page into the person's timetable. Never throws; the outcome is in s.scheduleSource.
 * Rewrites the imported classes only when the page's classes changed since the last time, so a hand edit stays
 * until the page itself changes.
 */
export async function syncScheduleSource(store, opts = {}) {
  const s0 = await store.load();
  const src = s0.scheduleSource;
  if (!src?.frameUrl) return s0;
  try {
    const html = await fetchPage(src.frameUrl, opts);
    const { title, entries } = parseSchedule(html, s0.moodle?.courses || []);
    const hash = hashOf(entries);
    return await store.update((s) => {
      const cur = s.scheduleSource;
      if (!cur) return;
      if (cur.hash !== hash) { applyEntries(s.user, entries); cur.hash = hash; cur.changedAt = Date.now(); }
      Object.assign(cur, { title, checkedAt: Date.now(), error: null, count: entries.length });
    });
  } catch (e) {
    console.warn('schedule page:', e.message);
    return store.update((s) => { if (s.scheduleSource) Object.assign(s.scheduleSource, { error: String(e.message).slice(0, 200), checkedAt: Date.now() }); });
  }
}
