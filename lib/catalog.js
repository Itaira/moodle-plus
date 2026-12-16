// TAU course catalogue for the schedule builder ("בנה מערכת חדשה").
//
// Ported from the TAUy project (supabase/functions/tau-courses-search): the same public Arazim
// JSON (arazim-project.com/data, the source tau-plan.com uses), the current semester plus the
// next one, flattened into one row per weekly lesson and cached in memory for 6 hours.
// ~2 MB per semester on a cold start, then searches are in-memory.
//
// Differences from TAUy: the room keeps its building ("כיתות הנדסה 101"), and the API has two
// calls, a course-name search (distinct courses for the suggestion list) and all the lessons of
// one course. TAUy filtered a 100-row search result instead, which could cut groups off.

const ARAZIM = 'https://arazim-project.com/data';
const TTL = 6 * 3600_000;
const DAY_MAP = { 'א': 0, 'ב': 1, 'ג': 2, 'ד': 3, 'ה': 4, 'ו': 5 };

let cache = null; // { at, lessons, semesters }
let loading = null;

export const formatCode = (id) => (id.length === 8 ? `${id.slice(0, 4)}-${id.slice(4)}` : id);
const padTime = (t) => (/^\d:\d{2}$/.test(t) ? `0${t}` : t);

/** Arazim `courses-<sem>.json` → one row per weekly lesson. */
export function transformCourses(semester, data) {
  const out = [];
  const seen = new Set();
  for (const [courseId, course] of Object.entries(data || {})) {
    if (!course?.groups?.length) continue;
    const courseCode = formatCode(courseId);
    const courseName = String(course.name || courseCode).trim();
    for (const group of course.groups) {
      const lecturer = String(group.lecturer || '').trim();
      for (const lesson of group.lessons || []) {
        const day = DAY_MAP[lesson.day];
        if (day === undefined) continue;
        const [a, b] = String(lesson.time || '').split('-').map((x) => padTime(x.trim()));
        if (!/^\d{2}:\d{2}$/.test(a || '') || !/^\d{2}:\d{2}$/.test(b || '') || b <= a) continue;
        const sectionType = String(lesson.type || 'שיעור').trim();
        const id = `${semester}-${courseCode}-${group.group}-${sectionType}-${lesson.day}-${a}`.replace(/\s/g, '');
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({
          id, semester, courseCode, courseName, group: String(group.group || ''), sectionType,
          day, startTime: a, endTime: b, lecturer,
          room: [lesson.building, lesson.room].map((x) => String(x || '').trim()).filter(Boolean).join(' '),
        });
      }
    }
  }
  return out;
}

async function getJson(url, fetchImpl) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return res.json();
}

/**
 * Arazim names a semester by the year the academic year ENDS: 2027a = fall 2026 (exams Feb 2027),
 * 2027b = spring 2027. Its info.json `currentSemester` is not kept up to date (it still said 2026a
 * in Dec 2026, which is last year's timetable), so the semester comes from the date, and Arazim's
 * value only wins when it is later. Aug–Feb → the coming/current fall, Mar–Jul → spring.
 */
export function semesterFor(now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  if (m >= 8) return `${y + 1}a`;
  return m <= 2 ? `${y}a` : `${y}b`;
}

/** The semesters to load: the current one and the next, from the list Arazim publishes. */
export function pickSemesters(all, arazimCurrent, now = new Date()) {
  const byDate = semesterFor(now);
  const current = arazimCurrent && arazimCurrent > byDate ? arazimCurrent : byDate;
  let i = all.indexOf(current);
  if (i < 0) i = all.findLastIndex((s) => s < current); // that semester isn't published yet
  return i >= 0 ? all.slice(i, i + 2) : [];
}

async function load(fetchImpl, now = new Date()) {
  const info = await getJson(`${ARAZIM}/info.json`, fetchImpl);
  const all = Object.keys(info.semesters || {}).filter((s) => /^\d{4}[abc]$/.test(s)).sort();
  const wanted = pickSemesters(all, info.currentSemester, now);
  const lessons = [];
  const semesters = [];
  for (const sem of wanted) {
    try {
      lessons.push(...transformCourses(sem, await getJson(`${ARAZIM}/courses-${sem}.json`, fetchImpl)));
      semesters.push(sem);
    } catch (e) { console.warn(`catalog: ${e.message}`); }
  }
  if (!lessons.length) throw Object.assign(new Error('לא הצלחנו לטעון את קטלוג הקורסים של האוניברסיטה. אפשר לנסות שוב בעוד רגע.'), { status: 502 });
  return { at: Date.now(), lessons, semesters, current: semesters[0] };
}

/** The cached catalogue (loads it on first use). `fetchImpl` is for tests. */
export async function catalog(fetchImpl = fetch) {
  if (cache && Date.now() - cache.at < TTL) return cache;
  loading ||= load(fetchImpl).then((c) => { cache = c; return c; }).finally(() => { loading = null; });
  return loading;
}
export function _setCatalog(c) { cache = c ? { at: Date.now(), current: c.semesters?.[0], ...c } : null; }

const norm = (s) => String(s || '').toLowerCase().replace(/[״"'׳`-]/g, '').replace(/\s+/g, ' ').trim();

/** Distinct courses whose name, code or lecturer matches q (TAUy's order: name starts-with first). */
export function searchCourses(lessons, q, limit = 12) {
  const raw = String(q || '').trim();
  const nq = norm(raw);
  if (nq.length < 2) return [];
  const digits = raw.replace(/\D/g, '');
  const byCode = new Map();
  for (const l of lessons) {
    const n = norm(l.courseName);
    const hit = n.includes(nq) || (digits.length >= 3 && l.courseCode.replace(/\D/g, '').includes(digits)) || norm(l.lecturer).includes(nq);
    if (!hit) continue;
    let c = byCode.get(l.courseCode);
    if (!c) byCode.set(l.courseCode, (c = { courseCode: l.courseCode, courseName: l.courseName, semesters: [], lessons: 0, rank: n.startsWith(nq) ? 0 : n.includes(nq) ? 1 : 2 }));
    if (!c.semesters.includes(l.semester)) c.semesters.push(l.semester);
    c.lessons++;
  }
  return [...byCode.values()]
    .sort((a, b) => a.rank - b.rank || a.courseName.localeCompare(b.courseName, 'he'))
    .slice(0, limit)
    .map(({ rank, ...c }) => ({ ...c, semesters: c.semesters.sort() }));
}

/** Every lesson of one course, grouped later by the client (semester + group). */
export function courseLessons(lessons, code) {
  const want = String(code || '').replace(/\D/g, '');
  return lessons.filter((l) => l.courseCode.replace(/\D/g, '') === want)
    .sort((a, b) => a.semester.localeCompare(b.semester) || a.group.localeCompare(b.group, 'en', { numeric: true }) || a.day - b.day || a.startTime.localeCompare(b.startTime));
}
