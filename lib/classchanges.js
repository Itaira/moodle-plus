// One-off changes to timetable classes: cancelled, moved (another day, time or room), an extra session, or a notice
// (docs/artifact-schedule.md). First source: Friend A's schedule page, which reads his university mails and sends its whole
// list of changes here through the Claude connector (sync_class_changes), so Moodle+ mirrors it, deletions included.
//
// user.classChanges: [{ id, classId, type, date, newDate?, newStart?, newEnd?, newRoom?, title?, note?, source?, mailUrl?, low? }]
// `classId` is a timetable entry id; `date` (YYYY-MM-DD) is the day the class was meant to meet (for "extra": the day
// of the added session).

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX = 300;
export const CHANGE_TYPES = ['cancel', 'move', 'extra', 'info'];
const DAYS_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const clip = (v, n = 300) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

function ymdOf(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Local midnight of a YYYY-MM-DD plus HH:MM (the process zone is the person's, set by app.js). */
function at(ymd, hm) {
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, mi] = hm.split(':').map(Number);
  return new Date(y, m - 1, d, h, mi).getTime();
}
// A calendar date's weekday and label do not depend on the zone, so these use UTC.
const utc = (ymd) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const weekdayOf = (ymd) => utc(ymd).getUTCDay();
const dayLabel = (ymd) => { const d = utc(ymd); return `${DAYS_HE[d.getUTCDay()]} ${d.getUTCDate()}.${d.getUTCMonth() + 1}`; };

/** The entry a change names: its own id, or the schedule page's session id (imported as `art-<id>`). */
export function findEntry(entries, classId) {
  const id = String(classId || '');
  return entries.find((e) => e.id === id) || entries.find((e) => e.id === `art-${id}`) || null;
}

/** Checks a list from outside and keeps only known fields. Returns { changes, skipped: [{ index, why }] }. */
export function cleanChanges(list, entries) {
  const changes = [];
  const skipped = [];
  const seen = new Set();
  (Array.isArray(list) ? list : []).slice(0, MAX).forEach((x, index) => {
    const skip = (why) => skipped.push({ index, why });
    if (!x || typeof x !== 'object') return skip('not an object');
    const e = findEntry(entries, x.classId ?? x.sessionId);
    if (!e) return skip(`no class with id "${clip(String(x.classId ?? x.sessionId ?? ''), 40)}"`);
    if (!CHANGE_TYPES.includes(x.type)) return skip(`type must be one of ${CHANGE_TYPES.join(', ')}`);
    if (!YMD.test(x.date || '')) return skip('date must be YYYY-MM-DD');
    // The class must actually meet that day (not needed for an extra session, which is a new date).
    if (x.type !== 'extra' && (e.dates ? !e.dates[x.date] : weekdayOf(x.date) !== Number(e.day))) {
      return skip(`${e.id} does not meet on ${x.date}`);
    }
    const c = { classId: e.id, type: x.type, date: x.date };
    if (x.newDate != null && x.newDate !== '') { if (!YMD.test(x.newDate)) return skip('newDate must be YYYY-MM-DD'); if (x.newDate !== x.date) c.newDate = x.newDate; }
    for (const k of ['newStart', 'newEnd']) if (x[k] != null && x[k] !== '') { if (!HM.test(x[k])) return skip(`${k} must be HH:MM`); c[k] = x[k]; }
    const start = c.newStart || e.start;
    const end = c.newEnd || e.end;
    if (end <= start) return skip('the end is not after the start');
    for (const [k, n] of [['newRoom', 120], ['title', 80], ['note', 300], ['source', 160]]) if (clip(x[k], n)) c[k] = clip(x[k], n);
    if (typeof x.mailUrl === 'string' && x.mailUrl.startsWith('https://mail.google.com/')) c.mailUrl = x.mailUrl.slice(0, 400);
    if (x.confidence === 'low' || x.low === true) c.low = true;
    const key = `${c.classId}|${c.date}|${c.type}|${c.newDate || ''}|${c.newStart || ''}`;
    if (seen.has(key)) return skip('duplicate');
    seen.add(key);
    c.id = `chg-${changes.length + 1}`;
    changes.push(c);
  });
  return { changes, skipped };
}

/** The label a changed class carries on every screen. */
function label(c, e) {
  if (c.type === 'cancel') return 'בוטל';
  if (c.type === 'extra') return c.title || 'שיעור נוסף';
  if (c.type === 'info') return 'הודעה';
  if (c.newDate) return `הוזז מיום ${dayLabel(c.date)}`;
  if (c.newStart && c.newStart !== e.start) return 'שעה חדשה';
  return 'חדר חדש';
}
const info = (c, e, extra = {}) => ({ type: c.type, label: label(c, e), note: c.note || '', source: c.source || '', mailUrl: c.mailUrl || '', low: !!c.low, ...extra });

/**
 * Applies the changes to the occurrences of timetable classes between from and to (from expandEntries).
 * Cancelled classes stay, marked `cancelled` (shown struck through, not busy); a class moved to another day stays as
 * `cancelled` with "הועבר ל…" and appears on its new day; extra sessions are added.
 */
export function applyClassChanges(occ, entries, changes, from, to) {
  if (!Array.isArray(changes) || !changes.length) return occ;
  const byEntry = new Map(entries.map((e) => [e.id, e]));
  const out = [];
  for (const o of occ) {
    if (o.source !== 'timetable') { out.push(o); continue; }
    const ds = ymdOf(o.start);
    const mine = changes.filter((c) => c.classId === o.entryId && c.date === ds);
    const ch = mine.find((c) => c.type === 'cancel') || mine.find((c) => c.type === 'move');
    const notes = mine.filter((c) => c.type === 'info');
    const e = byEntry.get(o.entryId);
    let x = { ...o };
    if (notes.length) x.notices = notes.map((c) => info(c, e));
    if (ch?.type === 'cancel') x = { ...x, cancelled: true, change: info(ch, e) };
    else if (ch?.type === 'move' && ch.newDate) x = { ...x, cancelled: true, change: { ...info(ch, e), label: `הועבר ליום ${dayLabel(ch.newDate)}${ch.newStart ? ` ${ch.newStart}` : ''}` } };
    else if (ch?.type === 'move') {
      x = { ...x, change: info(ch, e) };
      if (ch.newStart) x.start = at(ds, ch.newStart);
      if (ch.newEnd) x.end = at(ds, ch.newEnd);
      if (ch.newRoom) x.location = ch.newRoom;
    }
    out.push(x);
  }
  // Moved in from another day, and extra sessions: new occurrences.
  for (const c of changes) {
    const e = byEntry.get(c.classId);
    if (!e) continue;
    const ds = c.type === 'move' && c.newDate ? c.newDate : c.type === 'extra' ? c.date : null;
    if (!ds) continue;
    const start = at(ds, c.newStart || e.start);
    const end = at(ds, c.newEnd || e.end);
    if (end <= from || start >= to) continue;
    const base = e.dates?.[c.date];
    out.push({
      start, end, entryId: e.id, source: 'timetable', title: e.title, type: e.type, courseId: e.courseId ?? null,
      location: c.newRoom || base?.location || e.location || '', lecturer: e.lecturer || '', color: e.color || null,
      change: info(c, e), [c.type === 'extra' ? 'extra' : 'moved']: true,
    });
  }
  return out.sort((a, b) => a.start - b.start);
}
