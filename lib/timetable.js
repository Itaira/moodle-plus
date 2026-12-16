// Timetable helpers: weekly recurring classes -> concrete occurrences, and
// detection of recurring classes from Moodle calendar events.
import { parseHHMM, startOfDay } from './planner.js';

const DAY = 24 * 3600_000;

function at(dayStart, minutes) {
  const d = new Date(dayStart);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d.getTime();
}

function ymd(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hhmm(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Expand weekly entries into occurrences between from and to.
 * entry: { id, day (0-6), start 'HH:MM', end 'HH:MM', startDate?, endDate?, dates?: { 'YYYY-MM-DD': { note, location } } }
 * (`dates`: the class meets only on those days, e.g. a lab every other week.)
 */
export function expandEntries(entries, from, to, semester = {}) {
  const out = [];
  for (const e of entries) {
    const a = parseHHMM(e.start);
    const b = parseHHMM(e.end);
    if (a == null || b == null || b <= a) continue;
    const first = Math.max(from, e.startDate || semester.start || -Infinity);
    const last = Math.min(to, e.endDate ? e.endDate + DAY : semester.end ? semester.end + DAY : Infinity);
    for (let day = startOfDay(first); day < last; day = startOfDay(day + DAY + 7200_000)) {
      if (new Date(day).getDay() !== Number(e.day)) continue;
      // Meets only on some dates (a lab every other week): { 'YYYY-MM-DD': { note, location } }, each date's own room.
      const only = e.dates && typeof e.dates === 'object' ? e.dates[ymd(day)] : undefined;
      if (e.dates && !only) continue;
      const start = at(day, a);
      const end = at(day, b);
      if (end <= from || start >= to) continue;
      const o = { start, end, entryId: e.id, source: 'timetable', ...pick(e) };
      if (only?.location) o.location = only.location;
      if (only?.note) o.title = `${o.title} · ${only.note}`; // that date's experiment
      out.push(o);
    }
  }
  return out.sort((x, y) => x.start - y.start);
}

function pick(e) {
  return { title: e.title, type: e.type, courseId: e.courseId ?? null, location: e.location || '', lecturer: e.lecturer || '', color: e.color || null };
}

/** Moodle calendar events that look like scheduled class meetings (have a duration, not an activity deadline). */
export function classEventsFromCalendar(events = []) {
  return events
    .filter((ev) => ev.duration > 0 && !ev.modulename)
    .map((ev) => ({
      start: ev.start, end: ev.start + ev.duration, title: ev.name, type: 'moodle',
      courseId: ev.courseId ?? null, location: ev.location || '', lecturer: '', source: 'moodle', eventId: ev.id,
    }));
}

/**
 * Turn Moodle calendar class events into weekly timetable entries
 * (grouped by course + name + weekday + start/end).
 */
export function detectRecurring(events = [], courses = []) {
  const contacts = Object.fromEntries(courses.map((c) => [c.id, (c.contacts || []).join(', ')]));
  const groups = new Map();
  for (const ev of classEventsFromCalendar(events)) {
    const key = [ev.courseId, ev.title.trim().toLowerCase(), new Date(ev.start).getDay(), hhmm(ev.start), hhmm(ev.end)].join('|');
    const g = groups.get(key) || { ...ev, count: 0, first: ev.start, last: ev.start };
    g.count += 1;
    g.first = Math.min(g.first, ev.start);
    g.last = Math.max(g.last, ev.start);
    if (!g.location && ev.location) g.location = ev.location;
    groups.set(key, g);
  }
  // Only things that repeat are "classes"; one-off events still show in the week view.
  return [...groups.values()].filter((g) => g.count >= 2).map((g) => ({
    title: g.title,
    type: /tutorial|תרגול/i.test(g.title) ? 'tutorial' : /lab|מעבדה/i.test(g.title) ? 'lab' : 'lecture',
    courseId: g.courseId,
    day: new Date(g.first).getDay(),
    start: hhmm(g.first),
    end: hhmm(g.end), // every event in a group shares the same start/end time of day
    location: g.location,
    lecturer: contacts[g.courseId] || '',
    occurrences: g.count,
    fromMoodle: true,
  }));
}
