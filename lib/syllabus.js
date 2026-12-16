// A course's essentials for the (i) on קורסים (owner, 2026-12-01): the university's syllabus page (lecturer, e-mail,
// office hours, when and where, what the course covers, assignments, prerequisites, the detailed syllabus) and the
// Arazim catalogue (official exam dates, the teaching assistants). See docs/syllabus.md.
//
// Which course: Moodle's short name at TAU is the course number and the group, "0509284399" = 0509-2843, group 99
// (99 = every group). The semester comes from the course's start date: one starting in October 2026 is "2027a" in
// Arazim, and year=2026 (תשפ"ז) on the syllabus page.

const ARAZIM = 'https://arazim-project.com/data';
const SYLLABUS = 'https://www.ims.tau.ac.il/tal/syllabus/Syllabus_L.aspx';
const IMS = 'https://www.ims.tau.ac.il';
const TTL = 12 * 3600_000;

/** "0509284399 - …" → { code: '05092843', group: '99' }; null for what is not a TAU course (5900411001: a training). */
export function tauCode(shortname) {
  const m = /^\s*(0\d{7})(\d{2})(?!\d)/.exec(String(shortname || ''));
  return m ? { code: m[1], group: m[2] } : null;
}
export const fmtCode = (code) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** The semester a course runs in, from its start date (Israel time): Aug–Feb → the "a" of the academic year, else "b". */
export function semesterOf(startMs, now = Date.now()) {
  const d = new Date(startMs || now);
  const [y, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'numeric' }).formatToParts(d)
    .reduce((a, p) => (p.type === 'year' ? [Number(p.value), a[1]] : p.type === 'month' ? [a[0], Number(p.value)] : a), [0, 0]);
  const ay = m >= 8 ? y + 1 : y; // the academic year by its ending, as Arazim names it
  return { sem: `${ay}${m >= 8 || m <= 2 ? 'a' : 'b'}`, year: ay - 1 };
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const text = (h) => String(h || '')
  .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? m))
  .replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** The label → value cells of one stretch of the page. */
function cells(html) {
  const out = [];
  const re = /<small[^>]*data-table-cell-label[^>]*>([\s\S]*?)<\/small>\s*([\s\S]*?)(?=<\/div>)/gi;
  for (let m; (m = re.exec(html));) out.push({ k: text(m[1]), v: text(m[2]) });
  return out;
}

/** The syllabus page → its parts. found=false when the page says there is no syllabus. */
export function parseSyllabus(html) {
  const h = String(html || '');
  const found = !/id="no_recfound_or_error"[^>]*value="1"/i.test(h) && /data-table-cell-label/.test(h);
  if (!found) return { found: false };
  const main = /id="div_data"[\s\S]*?(?=id="div_error_no_data")/i.exec(h)?.[0] || '';
  const rows = main.split(/<div class="data-table-row/i).slice(1);
  const out = { found: true, unit: '', lecturers: [], sessions: [], content: '', fullUrl: null, tasks: [], taskNote: '', prereq: '' };
  const contacts = {};
  for (const r of rows) {
    const cs = cells(r);
    const target = /data-row="([^"]+)"/.exec(r)?.[1];
    if (target) { contacts[target] = { email: (cs.find((c) => /דוא"?ל|mail/i.test(c.k + c.v))?.v || '').replace(/^דוא"ל:\s*/, ''), hours: cs.find((c) => /שעות קבלה/.test(c.k))?.v || '' }; continue; }
    if (/course-time-location/.test(r.slice(0, 60))) {
      const get = (k) => cs.find((c) => c.k === k)?.v || '';
      const s = { mode: get('אופן ההוראה'), hours: get('שעות סמסטריאליות'), semester: get('סמסטר'), day: get('יום'), time: get('שעות'), building: get('בניין'), room: get('חדר').split('\n')[0] };
      if (s.day || s.time) out.sessions.push(s);
      continue;
    }
    for (const c of cs) if (c.k === 'יחידה אקדמית') out.unit = c.v.replace(/\s*-\s*\n/, ' · ').replace(/\n/g, ' ');
    // Lecturers: each cell "מרצה" may point at a contact row (data-target).
    const lre = /<small[^>]*>\s*(מרצה|מרצים|מתרגל)\s*<\/small>\s*<span>([\s\S]*?)<\/span>(?:\s*<a[^>]*data-target=["']?([\w-]+))?/gi;
    for (let m; (m = lre.exec(r));) out.lecturers.push({ role: text(m[1]), name: text(m[2]), target: m[3] || null });
  }
  out.lecturers = out.lecturers.map(({ target, ...l }) => ({ ...l, email: contacts[target]?.email || '', hours: contacts[target]?.hours || '' }));
  const seen = new Set(); // a lesson twice a week shows as two rows; the same row twice is one
  out.sessions = out.sessions.filter((s) => { const k = JSON.stringify(s); return !seen.has(k) && seen.add(k); });
  const toc = /id="div_dataToc"[^>]*>([\s\S]*?)<\/div>/i.exec(h)?.[1] || '';
  const link = /<a[^>]+href=["']([^"']+)["'][^>]*full-syllabus/i.exec(toc) || /<a[^>]+class=["']?full-syllabus[^>]*href=["']([^"']+)/i.exec(toc);
  if (link) out.fullUrl = new URL(link[1].replace(/&amp;/g, '&'), IMS).href;
  out.content = cut(text(toc.replace(/<h2[\s\S]*?<\/h2>/i, '').replace(/<a[\s\S]*?<\/a>/gi, '')), 4000);
  const mat = /id="div_data_Matalot"[\s\S]*?<\/section>/i.exec(h)?.[0] || '';
  const tcell = /מטלות הקורס\s*<\/small>([\s\S]*?)(?:<p class="disclaimer">([\s\S]*?)<\/p>)?\s*<\/div>/i.exec(mat);
  if (tcell) {
    out.tasks = [...tcell[1].matchAll(/<strong>([\s\S]*?)<\/strong>/gi)].map((m) => text(m[1])).filter(Boolean).slice(0, 12);
    out.taskNote = text(tcell[2] || '').replace(/\n/g, ' ');
  }
  const pcell = /קורסי קדם נדרשים\s*<\/small>([\s\S]*?)(?:<p class="disclaimer">|<\/div>)/i.exec(mat);
  if (pcell) out.prereq = cut(text(pcell[1].replace(/<\/span>/gi, ' ')).replace(/\s+/g, ' ').replace(/\s+\)/g, ')'), 800);
  return out;
}

/** The syllabus group: the person's own when Moodle names one, else the lecture's (Arazim), else 01. */
export function syllabusGroup(group, entry) {
  if (group && group !== '99') return group;
  const g = entry?.groups?.find((x) => x.lessons?.some((l) => /שיעור/.test(l.type || ''))) || entry?.groups?.[0];
  return g?.group || '01';
}

/** Teaching staff from Arazim: names with what they teach (שיעור / תרגיל / מעבדה), lecturers first. */
export function staffOf(entry) {
  const by = new Map();
  for (const g of entry?.groups || []) {
    for (const name of String(g.lecturer || '').split(/\s*,\s*/).filter(Boolean)) {
      const s = by.get(name) || { name, roles: new Set() };
      for (const l of g.lessons || []) if (l.type) s.roles.add(l.type.trim());
      by.set(name, s);
    }
  }
  const rank = (s) => (s.roles.has('שיעור') ? 0 : 1);
  return [...by.values()].sort((a, b) => rank(a) - rank(b)).slice(0, 12).map((s) => ({ name: s.name, roles: [...s.roles] }));
}

/** Arazim "25/01/2027" + "14:00" → ms, Israel time. */
export function examTime(date, hour) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(date || '').trim());
  if (!m) return null;
  const [hh, mm] = /^\d{1,2}:\d{2}$/.test(hour || '') ? hour.split(':').map(Number) : [9, 0];
  const guess = Date.UTC(+m[3], +m[2] - 1, +m[1], hh, mm);
  const off = (t) => { const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(t).reduce((a, x) => ({ ...a, [x.type]: x.value }), {}); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - t; };
  return guess - off(guess - off(guess));
}

const semCache = new Map(); // sem → { at, data } | { at, loading }
async function arazim(sem, fetchImpl) {
  const c = semCache.get(sem);
  if (c?.data && Date.now() - c.at < TTL) return c.data;
  if (c?.loading) return c.loading;
  const loading = fetchImpl(`${ARAZIM}/courses-${sem}.json`, { signal: AbortSignal.timeout(20000) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null)
    .then((data) => { semCache.set(sem, data ? { at: Date.now(), data } : { at: 0 }); return data; });
  semCache.set(sem, { at: 0, loading });
  return loading;
}
const pageCache = new Map(); // url → { at, out }

async function page(url, fetchImpl) {
  let c = pageCache.get(url);
  if (!c || Date.now() - c.at > TTL) {
    try {
      const r = await fetchImpl(url, { signal: AbortSignal.timeout(15000), headers: { 'accept-language': 'he' } });
      c = { at: Date.now(), out: r.ok ? parseSyllabus(await r.text()) : null };
    } catch { c = { at: Date.now() - TTL + 5 * 60_000, out: null }; } // a failure is retried after 5 minutes
    pageCache.set(url, c);
    if (pageCache.size > 300) pageCache.delete(pageCache.keys().next().value);
  }
  return c.out;
}

/** Everything the (i) shows for one Moodle course. Never throws for the university's sites: what failed is null. */
export async function courseInfo(course, fetchImpl = fetch) {
  const id = tauCode(course?.shortname);
  if (!id) return null;
  const { sem, year } = semesterOf(course.startdate);
  const data = await arazim(sem, fetchImpl);
  const entry = data?.[id.code] || null;
  const url = (g) => `${SYLLABUS}?lang=HE&course=${id.code}${g}&year=${year}`;
  let group = syllabusGroup(id.group, entry);
  let syllabus = await page(url(group), fetchImpl);
  const lecture = syllabusGroup('99', entry);
  if (syllabus && !syllabus.found && group !== lecture) { // a tutorial group often has no syllabus of its own
    const alt = await page(url(lecture), fetchImpl);
    if (alt?.found) { syllabus = alt; group = lecture; }
  }
  return {
    code: fmtCode(id.code), group, semester: sem, name: entry?.name || null, faculty: entry?.faculty || null,
    exams: (entry?.exams || []).map((e) => ({ moed: e.moed, type: e.type || '', at: examTime(e.date, e.hour) })).filter((e) => e.at),
    staff: staffOf(entry),
    syllabus, syllabusUrl: url(group), catalogOk: !!data,
  };
}
/** The syllabus's own topic list (the numbered or bulleted lines of "תוכן הקורס"), for תרשים התקדמות (docs/progress.md).
 *  Fewer than 3 such lines means the content is prose, not a list: []. */
export function topicsFrom(content) {
  const lines = String(content || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const pick = (re) => lines.filter((l) => re.test(l)).map((l) => l.replace(re, '').replace(/[.;,\s]+$/, '').trim()).filter((t) => t.length > 1);
  for (const re of [/^(?:שבוע|הרצאה|פרק|נושא)?\s*\d{1,2}\s*[.):\-–]\s*/, /^[-•·*▪◦●]\s*/]) {
    const out = pick(re);
    if (out.length >= 3) return out.slice(0, 60).map((t) => t.slice(0, 200));
  }
  return [];
}
export function _clearCaches() { semCache.clear(); pageCache.clear(); }
