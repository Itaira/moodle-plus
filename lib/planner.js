// Study planner: turns deadlines, exams and free time into concrete study sessions.
//
// Strategy (see docs/planner.md):
//   1. Build free "slots" from the user's daily availability minus busy blocks (classes).
//   2. Split every piece of work into session-sized "units" with a release time and deadline.
//   3. Walk the slots in time order and give each one to the released unit with the
//      earliest soft deadline (Earliest-Deadline-First), honouring per-day caps.
//   Anything that cannot fit before its hard deadline is reported as at-risk.

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const DEFAULT_PLANNER_SETTINGS = {
  // Per weekday (0 = Sunday … 6 = Saturday). null = no studying that day.
  availability: {
    0: { start: '09:00', end: '21:00' },
    1: { start: '09:00', end: '21:00' },
    2: { start: '09:00', end: '21:00' },
    3: { start: '09:00', end: '21:00' },
    4: { start: '09:00', end: '21:00' },
    5: { start: '10:00', end: '14:00' },
    6: null,
  },
  sessionMin: 50,          // length of one focused study session
  breakMin: 10,            // gap between sessions
  maxDailyMin: 240,        // cap on planned study per day
  maxTaskSessionsPerDay: 2,// avoid spending a whole day on one task
  bufferHours: 24,         // try to finish homework this long before it is due
  horizonDays: 28,         // how far ahead to plan
  examSpreadDays: 14,      // start exam prep this many days before the exam
  weeklyReviewMin: 0,      // optional weekly review per course (0 = off)
  defaultEstimateMin: { assign: 180, quiz: 60, event: 60, custom: 120 },
};

const KIND_RANK = { assign: 0, custom: 0, quiz: 1, event: 1, exam: 2, review: 3 };

export function parseHHMM(s) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h > 24 || mm > 59) return null;
  return h * 60 + mm;
}

export function startOfDay(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function dayKey(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function atMinutes(dayStart, minutes) {
  // Use Date arithmetic so DST transitions land on the right wall-clock time.
  const d = new Date(dayStart);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d.getTime();
}

function ceilTo(ms, stepMin) {
  const step = stepMin * MIN;
  return Math.ceil(ms / step) * step;
}

/** Subtract busy intervals from [start, end). Returns sorted free intervals. */
export function subtractIntervals(start, end, busy) {
  let free = [[start, end]];
  for (const b of busy) {
    const next = [];
    for (const [s, e] of free) {
      if (b.end <= s || b.start >= e) { next.push([s, e]); continue; }
      if (b.start > s) next.push([s, b.start]);
      if (b.end < e) next.push([b.end, e]);
    }
    free = next;
  }
  return free.sort((a, b) => a[0] - b[0]);
}

/** Free study slots between `from` and `to`. */
export function buildSlots({ from, to, busy, settings }) {
  const s = { ...DEFAULT_PLANNER_SETTINGS, ...settings };
  const slots = [];
  const sessionMs = s.sessionMin * MIN;
  const breakMs = s.breakMin * MIN;
  for (let day = startOfDay(from); day < to; day = startOfDay(day + DAY + 2 * HOUR)) {
    const avail = s.availability?.[new Date(day).getDay()];
    if (!avail) continue;
    const a = parseHHMM(avail.start);
    const b = parseHHMM(avail.end);
    if (a == null || b == null || b <= a) continue;
    let winStart = atMinutes(day, a);
    const winEnd = Math.min(atMinutes(day, b), to);
    winStart = Math.max(winStart, ceilTo(from, 15));
    if (winEnd - winStart < sessionMs) continue;
    const dayBusy = busy.filter((x) => x.end > winStart && x.start < winEnd);
    for (const [fs, fe] of subtractIntervals(winStart, winEnd, dayBusy)) {
      for (let t = fs; t + sessionMs <= fe; t += sessionMs + breakMs) {
        slots.push({ start: t, end: t + sessionMs, day: dayKey(t) });
      }
    }
  }
  return slots;
}

function splitMinutes(total, sessionMin) {
  // Allow ~25% slack so a 60-minute task doesn't become two 50-minute sessions.
  const n = Math.max(1, Math.ceil(total / sessionMin - 0.25));
  return Array.from({ length: n }, (_, i) => i);
}

/** Break tasks, exams and reviews into schedulable units. */
export function buildUnits({ now, tasks = [], exams = [], courses = [], settings, horizonEnd }) {
  const s = { ...DEFAULT_PLANNER_SETTINGS, ...settings };
  const units = [];
  const bufferMs = s.bufferHours * HOUR;

  for (const t of tasks) {
    if (t.done || t.hidden || !t.due || t.due <= now) continue;
    const estimate = t.estimateMin ?? s.defaultEstimateMin[t.kind] ?? 120;
    const remaining = Math.max(0, estimate - (t.doneMin || 0));
    if (remaining <= 0) continue;
    const release = Math.max(now, t.available || 0);
    const soft = Math.max(release, t.due - bufferMs);
    splitMinutes(remaining, s.sessionMin).forEach((i) => units.push({
      key: `${t.id}#${i}`, refId: t.id, kind: t.kind || 'custom', title: t.title,
      courseId: t.courseId ?? null, release, soft, hard: t.due,
    }));
  }

  for (const ex of exams) {
    if (!ex.date || ex.date <= now) continue;
    const prepMin = Math.round((ex.prepHours ?? 10) * 60) - (ex.doneMin || 0);
    if (prepMin <= 0) continue;
    const idx = splitMinutes(prepMin, s.sessionMin);
    const spreadStart = Math.max(now, ex.date - s.examSpreadDays * DAY);
    // Last session should land no later than the evening before the exam.
    const lastDay = Math.max(spreadStart, startOfDay(ex.date) - 1);
    const span = Math.max(0, lastDay - spreadStart);
    idx.forEach((i) => {
      // Stagger releases so prep is spaced out instead of crammed.
      const release = spreadStart + Math.floor((span * i) / idx.length);
      // Prep that starts beyond the planning horizon is planned later, when its window comes into range.
      if (horizonEnd && release >= horizonEnd) return;
      units.push({
        key: `${ex.id}#${i}`, refId: ex.id, kind: 'exam',
        title: ex.title || 'הכנה למבחן', courseId: ex.courseId ?? null,
        release, windowStart: spreadStart, soft: lastDay, hard: ex.date,
      });
    });
  }

  if (s.weeklyReviewMin > 0) {
    for (const c of courses) {
      if (c.hidden) continue;
      for (let w = startOfDay(now); w < horizonEnd; w += 7 * DAY) {
        const weekEnd = Math.min(w + 7 * DAY, horizonEnd);
        splitMinutes(s.weeklyReviewMin, s.sessionMin).forEach((i) => units.push({
          key: `review-${c.id}-${dayKey(w)}#${i}`, refId: `review-${c.id}`, kind: 'review',
          title: `חזרה שבועית: ${c.shortname || c.fullname}`, courseId: c.id,
          release: Math.max(now, w), soft: weekEnd, hard: weekEnd, optional: true,
        }));
      }
    }
  }
  return units;
}

function better(a, b) {
  if (!b) return true;
  if (a.soft !== b.soft) return a.soft < b.soft;
  if (KIND_RANK[a.kind] !== KIND_RANK[b.kind]) return KIND_RANK[a.kind] < KIND_RANK[b.kind];
  return a.key < b.key;
}

/**
 * Build the full plan.
 * @returns {{sessions: object[], status: Record<string, object>, warnings: string[], from: number, to: number}}
 */
export function buildPlan({ now = Date.now(), tasks = [], exams = [], courses = [], busy = [], settings = {} }) {
  const s = { ...DEFAULT_PLANNER_SETTINGS, ...settings };
  const deadlines = [
    ...tasks.filter((t) => !t.done && !t.hidden && t.due > now).map((t) => t.due),
    ...exams.filter((e) => e.date > now).map((e) => e.date),
  ];
  const horizonEnd = Math.min(
    now + s.horizonDays * DAY,
    Math.max(now + 7 * DAY, ...deadlines),
  );
  const slots = buildSlots({ from: now, to: horizonEnd, busy, settings: s });
  const units = buildUnits({ now, tasks, exams, courses, settings: s, horizonEnd });

  const pending = new Set(units);
  const dayMin = {};
  const taskDay = {};
  const sessions = [];

  const pass = () => {
    for (const slot of slots) {
      if (slot.used || (dayMin[slot.day] || 0) + s.sessionMin > s.maxDailyMin) continue;
      let pick = null;
      for (const u of pending) {
        if (u.release > slot.start || u.hard < slot.end) continue;
        if ((taskDay[`${u.refId}|${slot.day}`] || 0) >= s.maxTaskSessionsPerDay) continue;
        if (better(u, pick)) pick = u;
      }
      if (!pick) continue;
      pending.delete(pick);
      slot.used = true;
      dayMin[slot.day] = (dayMin[slot.day] || 0) + s.sessionMin;
      taskDay[`${pick.refId}|${slot.day}`] = (taskDay[`${pick.refId}|${slot.day}`] || 0) + 1;
      sessions.push({
        start: slot.start, end: slot.end, refId: pick.refId, kind: pick.kind,
        title: pick.title, courseId: pick.courseId, late: slot.end > pick.soft,
      });
    }
  };
  pass();
  // Exam-prep staggering is only a preference: anything it left unplaced may use any earlier
  // free slot inside the exam's prep window (e.g. when the days just before the exam are days off),
  // but never earlier than the window itself.
  let retry = false;
  for (const u of pending) if (u.kind === 'exam' && u.release > u.windowStart) { u.release = Math.max(now, u.windowStart); retry = true; }
  if (retry) pass();
  sessions.sort((a, b) => a.start - b.start);

  const status = {};
  for (const u of units) {
    const st = (status[u.refId] ||= { units: 0, planned: 0, late: 0, unplaced: 0, finishBy: null, kind: u.kind });
    st.units += 1;
  }
  for (const se of sessions) {
    const st = status[se.refId];
    st.planned += 1;
    if (se.late) st.late += 1;
    st.finishBy = Math.max(st.finishBy || 0, se.end);
  }
  const warnings = [];
  for (const u of pending) status[u.refId].unplaced += 1;
  for (const [refId, st] of Object.entries(status)) {
    st.state = st.unplaced > 0 ? 'at-risk' : st.late > 0 ? 'tight' : 'on-track';
    if (st.unplaced > 0 && st.kind !== 'review') {
      const title = units.find((u) => u.refId === refId)?.title;
      const hours = ((st.unplaced * s.sessionMin) / 60).toFixed(1);
      warnings.push(`“${title}”: בערך ${hours} שעות עבודה לא נכנסות לפני המועד. כדאי לפנות זמן או להוריד את ההערכה.`);
    }
  }
  return { sessions, status, warnings, from: now, to: horizonEnd };
}
