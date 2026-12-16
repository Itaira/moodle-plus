// Study rooms in the TAU Exact Sciences & Engineering library (https://scilib.tau.ac.il/study-rooms).
//
// The library runs Booked Scheduler 3.8.3 at schedule.tau.ac.il/scilib. Its official API is switched off, so this
// module does what the site's own booking page does: a form login, then JSON calls to Web/api/reservation.php
// (create / update / delete). The public schedule feed (no login) gives live availability.
//
// The rule that shapes everything: a booking can be saved only once its END is at most 7 days away. So 18:00–21:00
// next Wednesday can be saved whole only at 21:00 this Wednesday, but its first hour opens at 19:00. The engine
// therefore books the first hour the second it opens and extends the same booking hour by hour (an update, so it
// still counts as one booking). See docs/library.md.
//
// Credentials: each person's own university username and password, handed in by the caller (lib/app.js keeps them
// sealed in that person's data, or, for the owner, in LIBRARY_USER / LIBRARY_PASSWORD). This module never reads the
// environment and never stores or logs them.

export const LIB_BASE = 'https://schedule.tau.ac.il/scilib/Web/';
export const LIB_TZ = 'Asia/Jerusalem';
const SCHEDULE_ID = 3;
export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 21;
export const MAX_HOURS = 3;
export const AHEAD_DAYS = 7;
const HOUR = 3600_000;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

/** The 11 bookable resources (ids are the library system's own). */
export const ROOMS = [
  { id: 23, name: '013', floor: 'קומת הכניסה', seats: 3 },
  { id: 24, name: '014', floor: 'קומת הכניסה', seats: 3 },
  { id: 25, name: '015', floor: 'קומת הכניסה', seats: 3 },
  { id: 26, name: '016', floor: 'קומת הכניסה', seats: 3 },
  { id: 28, name: '018', floor: 'קומת הכניסה', seats: 5 },
  { id: 29, name: '019', floor: 'קומת הכניסה', seats: 5 },
  { id: 125, name: '108', floor: 'קומה עליונה', seats: 5 },
  { id: 126, name: '109', floor: 'קומה עליונה', seats: 5 },
  { id: 127, name: '110', floor: 'קומה עליונה', seats: 5 },
  { id: 128, name: '111', floor: 'קומה עליונה', seats: 5 },
  { id: 129, name: 'תא 1', floor: 'קומה עליונה', seats: 4, booth: true },
];
const ROOM_IDS = new Set(ROOMS.map((r) => r.id));
export const roomName = (id) => { const r = ROOMS.find((x) => x.id === id); return r ? (r.booth ? r.name : `חדר ${r.name}`) : `חדר ${id}`; };

export class LibraryError extends Error {
  constructor(message, code) { super(message); this.code = code; this.status = 502; } // 502: the library site, not this app
}

// ---------- Israel wall-clock time (independent of the server's and the student's time zone) ----------

const PARTS = new Intl.DateTimeFormat('en-CA', { timeZone: LIB_TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
export function wall(ms) {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute), asUtc: Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) };
}
/** 'YYYY-MM-DD' + hour (Israel) → epoch ms. */
export function zoned(date, hour) {
  const [y, m, d] = date.split('-').map(Number);
  const want = Date.UTC(y, m - 1, d, hour);
  let t = want;
  for (let i = 0; i < 3; i++) t = want - (wall(t).asUtc - Math.floor(t / 1000) * 1000);
  return t;
}
export const localDate = (ms) => wall(ms).date;
export function addDaysStr(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
export const dowOf = (date) => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const hourOf = (hm) => Number(String(hm).split(':')[0]);
const hm = (h) => `${String(h).padStart(2, '0')}:00`;
const DAYS_HE = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const dayLabel = (date) => { const [, m, d] = date.split('-').map(Number); return `יום ${DAYS_HE[dowOf(date)]} ${d}.${m}`; };

export const startMs = (b) => zoned(b.date, hourOf(b.start));
export const endMs = (b) => zoned(b.date, hourOf(b.end));
/** When a booking ending at `hour` on `date` can first be saved: the same wall-clock time, 7 days earlier. */
export const opensAt = (date, hour) => zoned(addDaysStr(date, -AHEAD_DAYS), hour);
/** The latest end hour that may be saved at time `at` (≤ the wanted end), or null while even the first hour is closed. */
export function allowedEndHour(b, at) {
  const s = hourOf(b.start);
  let best = null;
  for (let h = s + 1; h <= hourOf(b.end); h++) if (opensAt(b.date, h) <= at) best = h;
  return best;
}

// ---------- validation ----------

const bad = (msg) => Object.assign(new Error(msg), { status: 400 });
function cleanSpan(b) {
  const s = hourOf(b.start);
  const e = hourOf(b.end);
  if (!Number.isInteger(s) || !Number.isInteger(e) || s < OPEN_HOUR || e > CLOSE_HOUR || e <= s) throw bad(`אפשר להזמין בין ${hm(OPEN_HOUR)} ל־${hm(CLOSE_HOUR)}, בשעות עגולות.`);
  if (e - s > MAX_HOURS) throw bad(`הספרייה מאפשרת עד ${MAX_HOURS} שעות להזמנה.`);
  return { start: hm(s), end: hm(e) };
}
function cleanRooms(list) {
  const rooms = [...new Set((Array.isArray(list) ? list : []).map(Number))].filter((r) => ROOM_IDS.has(r));
  if (!rooms.length) throw bad('צריך לבחור לפחות חדר אחד.');
  return rooms;
}
export function cleanRule(b) {
  const day = Number(b.day);
  if (!Number.isInteger(day) || day < 0 || day > 4) throw bad('חדרי הלימוד פתוחים להזמנה בימים א׳ עד ה׳.');
  return { day, ...cleanSpan(b), rooms: cleanRooms(b.rooms), active: b.active !== false };
}
export function cleanBooking(b, now = Date.now()) {
  const date = String(b.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw bad('תאריך לא תקין.');
  if (dowOf(date) > 4) throw bad('חדרי הלימוד פתוחים להזמנה בימים א׳ עד ה׳.');
  const span = cleanSpan(b);
  if (zoned(date, hourOf(span.end)) <= now) throw bad('הזמן הזה כבר עבר.');
  return { date, ...span, rooms: cleanRooms(b.rooms) };
}

// ---------- state ----------

export function getLib(s) {
  const l = (s.user.library ||= {});
  l.rules ||= []; l.bookings ||= []; l.news ||= [];
  return l;
}
const rid = () => Math.random().toString(36).slice(2, 10);
const ACTIVE = new Set(['waiting', 'trying', 'booked']);

/** Weekly rules → concrete bookings for the next two weeks; old records are dropped. */
/**
 * One live booking a day (2026-11-25). The library allows one a day, but copies of the same day used to pile up: two
 * identical weekly rules, a rule added over a one-off, a one-off saved twice. Each copy then "adopted" the same
 * reservation (runLibrary adopt()), so the screen listed it two or three times; and copies without a room each tried
 * separately. Identical rules merge into the first; on a day, the live booking furthest along is kept and copies that
 * have no reservation, or the same one, go. A different reservation on the same day is never dropped (it is real).
 */
export function dedupe(lib) {
  const firstRule = new Map();
  for (const r of lib.rules) {
    const k = `${r.day}|${r.start}|${r.end}|${r.rooms.join(',')}`;
    const keep = firstRule.get(k);
    if (!keep) { firstRule.set(k, r); continue; }
    keep.active = keep.active || r.active;
    for (const b of lib.bookings) if (b.ruleId === r.id) b.ruleId = keep.id;
    r.merged = true;
  }
  if (lib.rules.some((r) => r.merged)) lib.rules = lib.rules.filter((r) => !r.merged);
  const byDate = new Map();
  for (const b of lib.bookings) if (ACTIVE.has(b.status)) byDate.set(b.date, [...(byDate.get(b.date) || []), b]);
  const rank = (b) => [b.ref ? 0 : 1, b.ref ? -hourOf(b.bookedEnd || b.start) : 0, b.ruleId ? 0 : 1, b.createdAt || 0];
  const order = (a, b) => { const x = rank(a); const y = rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return a.id < b.id ? -1 : 1; };
  const drop = new Set();
  for (const list of byDate.values()) {
    if (list.length < 2) continue;
    const [keep, ...rest] = list.sort(order);
    for (const b of rest) if (!b.ref || b.ref === keep.ref) drop.add(b.id);
  }
  if (drop.size) lib.bookings = lib.bookings.filter((b) => !drop.has(b.id));
}

export function ensureInstances(lib, now = Date.now()) {
  dedupe(lib);
  const today = localDate(now);
  for (const r of lib.rules) {
    if (!r.active) continue;
    for (let i = 0; i <= 14; i++) {
      const date = addDaysStr(today, i);
      if (dowOf(date) !== r.day || zoned(date, hourOf(r.start)) <= now) continue;
      // This rule's week exists (also when skipped or failed), or the day already has a live booking of any kind.
      if (lib.bookings.some((b) => b.date === date && (b.ruleId === r.id || ACTIVE.has(b.status)))) continue;
      lib.bookings.push({ id: rid(), ruleId: r.id, date, start: r.start, end: r.end, rooms: [...r.rooms], status: 'waiting', createdAt: now });
    }
  }
  const cutoff = addDaysStr(today, -14);
  lib.bookings = lib.bookings.filter((b) => b.date >= cutoff).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  lib.news = lib.news.filter((n) => n.time > now - 45 * 86400_000).slice(-60);
}

function notice(lib, b, now, subject, message, ok = true) {
  b.seq = (b.seq || 0) + 1;
  lib.news.push({
    id: `lib-${b.id}-${b.seq}`, source: 'library', courseId: null, subject, message, author: '', time: now, pinned: false, ok,
    url: b.ref ? `${LIB_BASE}reservation/?rn=${encodeURIComponent(b.ref)}` : `${LIB_BASE}schedule.php`, sourceRead: false,
  });
}
const span = (b, endHour = hourOf(b.end)) => `${b.start}–${hm(endHour)}`;

// ---------- the library site ----------

export class LibraryClient {
  constructor({ user = null, password = null, fetchImpl = fetch } = {}) {
    Object.assign(this, { user, password, fetchImpl, jar: {}, csrf: null, userId: null });
  }
  async req(path, { method = 'GET', body, headers = {} } = {}) {
    const res = await this.fetchImpl(new URL(path, LIB_BASE).href, {
      method, body, redirect: 'manual', signal: AbortSignal.timeout(25000),
      headers: { 'user-agent': UA, cookie: Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join('; '), ...headers },
    });
    for (const c of res.headers.getSetCookie?.() || []) {
      const kv = c.split(';')[0]; const i = kv.indexOf('=');
      if (i > 0) { const v = kv.slice(i + 1); if (v && v !== 'deleted') this.jar[kv.slice(0, i)] = v; else delete this.jar[kv.slice(0, i)]; }
    }
    return res;
  }
  /** Form login, then read the anti-forgery token and the user id from the booking page. */
  async login() {
    if (!this.user || !this.password) throw new LibraryError('חסרים פרטי ההתחברות לספרייה.', 'nocreds');
    await (await this.req('index.php')).text();
    const body = new URLSearchParams({ email: this.user, password: this.password, captcha: '', login: 'submit', resume: '' }).toString();
    await (await this.req('index.php', { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded' } })).text();
    const page = await (await this.req(`reservation/?rid=${ROOMS[0].id}&sid=${SCHEDULE_ID}`)).text();
    this.csrf = /const csrf = "([^"]+)"/.exec(page)?.[1] || null;
    this.userId = Number(/const userId = (\d+)/.exec(page)?.[1]) || null;
    if (!this.csrf || !this.userId) throw new LibraryError('ההתחברות לאתר הספרייה נכשלה. כדאי לבדוק את שם המשתמש והסיסמה.', 'login');
  }
  /** One small request on the warm connection, to measure the round trip (ms). */
  async ping() {
    const t = Date.now();
    await (await this.req('index.php', { method: 'HEAD' })).text().catch(() => '');
    return Date.now() - t;
  }
  /** Create or update one booking. → { ok, ref, kind: 'early' | 'quota' | 'conflict', error } */
  async save(action, { ref = null, roomId, start, end }) {
    const reservation = {
      referenceNumber: ref, ownerId: this.userId, resourceIds: [roomId], accessories: [], title: null, description: null,
      start: new Date(start).toISOString(), end: new Date(end).toISOString(),
      recurrence: { type: 'none', interval: 1, weekdays: null, monthlyType: null, weekOfMonth: null, terminationDate: null, repeatDates: [] },
      startReminder: null, endReminder: null, inviteeIds: [], coOwnerIds: [], participantIds: [], guestEmails: [], participantEmails: [],
      allowSelfJoin: false, attachments: [], requiresApproval: false, checkinDate: 0, checkoutDate: 0, termsAcceptedDate: null,
      attributeValues: [], meetingLink: null, displayColor: null,
    };
    const fd = new FormData();
    fd.append('request', JSON.stringify({ reservation, retryParameters: [], updateScope: 'full' }));
    fd.append('CSRF_TOKEN', this.csrf);
    fd.append('BROWSER_TIMEZONE', LIB_TZ);
    const res = await this.req(`api/reservation.php?action=${action}`, { method: 'POST', body: fd, headers: { 'x-csrf-token': this.csrf, accept: 'application/json' } });
    const data = (await res.json().catch(() => null))?.data;
    if (!data) throw new LibraryError(`אתר הספרייה החזיר תשובה לא צפויה (${res.status}).`, 'site');
    if (data.success) return { ok: true, ref: data.referenceNumber || ref };
    const error = (data.errors || []).join(' ').trim() || 'ההזמנה נדחתה';
    const kind = /this far in the future/i.test(error) ? 'early' : /limited to/i.test(error) ? 'quota' : 'conflict';
    return { ok: false, kind, error, known: kind !== 'conflict' || /conflict/i.test(error) }; // known: false = treated as "taken", but logged as "other"
  }
  /** My own bookings on one day (the signed-in schedule feed marks them). */
  async mine(date) {
    const res = await this.req('schedule.php?dr=reservations', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ beginDate: date, endDate: addDaysStr(date, 1), scheduleId: String(SCHEDULE_ID), MIN_CAPACITY: '', RESOURCE_TYPE_ID: '' }).toString(),
    });
    const data = await res.json().catch(() => null);
    return (data?.reservations || []).filter((r) => r.IsOwner && localDate(Number(r.StartDate) * 1000) === date)
      .map((r) => ({ ref: r.ReferenceNumber, roomId: Number(r.ResourceId), start: Number(r.StartDate) * 1000, end: Number(r.EndDate) * 1000 }));
  }
  async remove(ref) {
    const res = await this.req('api/reservation.php?api=delete', {
      method: 'POST', body: JSON.stringify({ referenceNumber: ref, scope: 'full', reason: '', browserTimezone: LIB_TZ }),
      headers: { 'content-type': 'application/json', 'x-csrf-token': this.csrf, accept: 'application/json' },
    });
    const data = (await res.json().catch(() => null))?.data;
    if (!data?.success) throw new LibraryError(`הספרייה לא ביטלה את ההזמנה${data?.errors?.length ? `: ${data.errors.join(' ')}` : '.'}`, 'site');
  }
}

/**
 * Taken time per room on one day, from the public schedule (no login). Only room and times are kept:
 * the feed also carries the names of the students who booked, which this app never stores or shows.
 */
export async function fetchBusy(date, fetchImpl = fetch) {
  const res = await fetchImpl(`${LIB_BASE}view-schedule.php?dr=reservations`, {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA },
    body: new URLSearchParams({ beginDate: date, endDate: addDaysStr(date, 1), scheduleId: String(SCHEDULE_ID), MIN_CAPACITY: '', RESOURCE_TYPE_ID: '' }).toString(),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(data?.reservations)) throw new LibraryError('אי אפשר לקרוא כרגע את לוח החדרים של הספרייה.', 'site');
  const d0 = zoned(date, 0);
  const d1 = zoned(addDaysStr(date, 1), 0);
  return data.reservations
    .map((r) => ({ roomId: Number(r.ResourceId), start: Number(r.StartDate) * 1000, end: Number(r.EndDate) * 1000, ref: r.ReferenceNumber }))
    .filter((r) => r.end > d0 && r.start < d1);
}
/** Per room: the hours (8..20) that are taken on `date`. */
export function busyHours(busy, date) {
  const out = {};
  for (const room of ROOMS) {
    out[room.id] = [];
    for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) {
      const a = zoned(date, h);
      if (busy.some((x) => x.roomId === room.id && x.start < a + HOUR && x.end > a)) out[room.id].push(h);
    }
  }
  return out;
}
/** How far (hour) a room is free from `fromHour`, capped at `toHour`; ignores the booking `ownRef`. */
function freeUntil(busy, b, roomId, fromHour, toHour) {
  let h = fromHour;
  while (h < toHour) {
    const a = zoned(b.date, h);
    if (busy.some((x) => x.roomId === roomId && x.ref !== b.ref && x.start < a + HOUR && x.end > a)) break;
    h++;
  }
  return h;
}

// ---------- the engine ----------

const realSleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const QUOTA_HE = 'הספרייה מגבילה להזמנה אחת ביום ולשתיים בשבוע.';
// On the hour (2026-11-25, after a 19:00 where every room went within 1.8 s while our one request waited 3.5 s for its
// answer): shots every SHOT_GAP ms without waiting for answers, starting SHOT_EARLY ms before they would land on the
// second, over WARM connections opened just before. Bounded so the library sees a short burst, not a flood.
// Only CREATES burst: the site refuses a copy of a reservation it already made (own conflict / one a day), so extra shots
// cost nothing. An UPDATE is accepted every time it lands after the opening, and each acceptance mails the student
// (2026-12-01: 16+ "Reservation updated" mails for one extension), so an extension is sent one request at a time, aimed
// LAND ms after the second; a "too early" answer is resent at once. New create shots stop once they would land more than
// WINDOW ms after the second: by then the early ones hold our place in the site's queue.
export const SHOT = { GAP: 15, EARLY: 150, IN_FLIGHT: 24, MAX: 200, WARM: 8, WINDOW: 300, LAND: 30 };

/**
 * One pass over the wanted bookings: book whatever the 7-day rule allows right now, and, when the top of the hour
 * is at most `lead` ms away, wait for that exact second and book / extend what opens then.
 *
 * `clock` and `sleep` are injectable for tests. `only` limits the pass to one booking id (used right after the
 * student adds or edits one). Never throws for site problems: the outcome is written into the booking and to הודעות,
 * and returned for the function log without names or content: `error` (a code) and `attempts` ({ result, late }, late =
 * seconds between the opening and the moment the request reached the library).
 */
export async function runLibrary({ store, makeClient = () => new LibraryClient(), feed = fetchBusy, clock = Date.now, sleep = realSleep, lead = 100_000, only = null, timed = true } = {}) {
  const t0 = clock();
  const s = await store.load();
  const lib = getLib(s);
  if (lib.runningUntil > t0 && !only) return { skipped: 'running' };
  ensureInstances(lib, t0);
  let news0 = lib.news.length;
  const touched = new Set();
  const changed = new Set(); // everything written by this pass
  const attempts = [];
  let error = null;
  const nextHour = Math.ceil((t0 + 1) / HOUR) * HOUR;
  const T = timed && nextHour - t0 <= lead ? nextHour : null;
  // Round trip to the library, measured on the warm connections just before the hour; null = no measurement. The burst
  // then assumes the worst (400 ms, so it starts early: early shots are harmless); a single extension assumes 0 (it lands
  // a little late rather than early, since an early answer costs a whole round trip before the resend).
  let rtt = null;

  // Nothing got booked before the time arrived.
  for (const b of lib.bookings) {
    if ((b.status === 'waiting' || b.status === 'trying') && startMs(b) <= t0) {
      b.status = 'failed'; b.note = 'עד תחילת הזמן לא התפנה אף אחד מהחדרים שבחרת.'; b.updatedAt = t0; touched.add(b.id);
      notice(lib, b, t0, `לא הוזמן חדר ל${dayLabel(b.date)}, ${span(b)}`, b.note, false);
    }
  }
  const curEnd = (b) => (b.ref ? hourOf(b.bookedEnd) : hourOf(b.start));
  const want = (b, at) => { const a = allowedEndHour(b, at); return a != null && a > curEnd(b) ? a : null; };
  const due = (b, at) => ACTIVE.has(b.status) && (!only || b.id === only) && endMs(b) > t0 && want(b, at);
  // On the hour only what opens at that second. A slot that was already open is handled with the public schedule in hand
  // (above the wait): asking blind would cost a request per room every hour, and delay the slot that really opens.
  const opening = (b) => due(b, T) && opensAt(b.date, curEnd(b) + 1) === T;
  const todo = lib.bookings.filter((b) => due(b, t0) || (T && due(b, T)));

  const writeBack = async (done = () => {}) => {
    const fresh = await store.update((x) => {
      const L = getLib(x);
      ensureInstances(L, clock());
      for (const b of lib.bookings) {
        if (!touched.has(b.id)) continue;
        const cur = L.bookings.find((y) => y.id === b.id);
        if (cur?.status === 'skipped' && !b.ref) continue; // skipped meanwhile, and nothing got booked
        if (cur) Object.assign(cur, b); else if (b.ref) L.bookings.push(b);
      }
      dedupe(L); // a copy that adopted the same reservation in this pass goes now, not on the next one
      L.news.push(...lib.news.slice(news0));
      if (lib.lastError !== undefined) L.lastError = lib.lastError;
      done(L);
    });
    for (const id of touched) changed.add(id);
    touched.clear();
    news0 = lib.news.length;
    return fresh;
  };
  const persist = async () => {
    const state = await writeBack((L) => { L.checkedAt = clock(); delete L.runningUntil; });
    return { state, did: changed.size, attempts, error };
  };
  if (!todo.length) return persist();

  if (!only) await store.update((x) => { getLib(x).runningUntil = t0 + 150_000; });
  let client;
  try {
    client = makeClient();
    await client.login();
    lib.lastError = null;
  } catch (e) {
    error = e instanceof LibraryError ? e.code : 'network';
    const msg = e instanceof LibraryError ? e.message : `אי אפשר להגיע לאתר הספרייה (${e.message}).`;
    if (lib.lastError !== msg) { lib.lastError = msg; for (const b of todo.slice(0, 1)) { notice(lib, b, clock(), 'ההזמנה האוטומטית בספרייה לא עובדת כרגע', msg, false); touched.add(b.id); } }
    return persist();
  }

  // One step for one booking: create it (first free room in the student's order) or extend it to `toHour`.
  // `until` (timed mode): keep retrying "too early" answers until then; the site's clock decides, not ours.
  const step = async (b, toHour, until = 0) => {
    touched.add(b.id);
    let s0 = startMs(b);
    const record = (result, endHour, at) => attempts.push({ result, late: Math.round((at - opensAt(b.date, endHour)) / 10) / 100 });
    const call = async (action, roomId, endHour) => {
      for (let n = 0; n < 40; n++) {
        const sent = clock();
        const r = await client.save(action, { ref: b.ref || null, roomId, start: s0, end: zoned(b.date, endHour) });
        if (r.ok || r.kind !== 'early' || clock() >= until) {
          record(r.ok ? 'ok' : r.known === false ? 'other' : r.kind, endHour, (sent + clock()) / 2);
          return r;
        }
        await sleep(0);
      }
      record('early', endHour, clock());
      return { ok: false, kind: 'early', error: 'עוד לא נפתח' };
    };
    const quota = (r) => {
      b.status = 'failed'; b.note = `${QUOTA_HE} (${r.error})`; b.updatedAt = clock();
      notice(lib, b, clock(), `הספרייה סירבה להזמנה ל${dayLabel(b.date)}`, b.note, false);
    };
    // Timed (on the hour): a shot every SHOT.GAP ms, not waiting for answers, at one room until it answers "taken", then
    // at the next room in the student's order. The first acceptance wins; if two shots were both accepted (the site
    // raced), the extra reservation is removed at once. A shot that fails outright (the site straining at the opening
    // second answers with an error page) is a miss, not a failed run. Answers "too early" just mean: keep shooting.
    const burst = async (action, rooms, endHour) => {
      const taken = new Set();
      const shots = [];
      const first = new Map(); // room -> its first real answer, for the log
      let win = null;
      let refused = null;
      let inFlight = 0;
      while (!win && !refused && shots.length < SHOT.MAX && clock() < until && clock() + (rtt ?? 400) / 2 <= T + SHOT.WINDOW) {
        const roomId = rooms.find((x) => !taken.has(x));
        if (roomId == null) break;
        if (inFlight < SHOT.IN_FLIGHT) {
          const sent = clock();
          inFlight++;
          shots.push(client.save(action, { ref: b.ref || null, roomId, start: s0, end: zoned(b.date, endHour) })
            .catch((e) => ({ ok: false, kind: 'miss', error: e.message }))
            .then((r) => {
              inFlight--;
              if (r.kind !== 'early' && r.kind !== 'miss' && !first.has(roomId)) first.set(roomId, { r, at: (sent + clock()) / 2 });
              if (r.ok) win ||= { r, roomId };
              else if (r.kind === 'quota') refused = r;
              else if (r.kind === 'conflict') taken.add(roomId);
              return { r, roomId };
            }));
        }
        await sleep(SHOT.GAP);
      }
      const all = await Promise.all(shots);
      const oks = all.filter((x) => x.r.ok);
      win ||= oks[0] || null;
      // Every room in the list gets asked: a room the burst did not hear "taken" from (it ran out of shots or time, or its
      // shots only got error pages) gets its own request now, in the student's order.
      for (const roomId of rooms) {
        if (win || refused || taken.has(roomId)) continue;
        const r = await call(action, roomId, endHour).catch((e) => ({ ok: false, kind: 'miss', error: e.message }));
        if (r.ok) win = { r, roomId };
        else if (r.kind === 'quota') refused = r;
        else if (r.kind === 'conflict') taken.add(roomId);
      }
      for (const x of oks) if (x.r.ref && x.r.ref !== win.r.ref) await client.remove(x.r.ref).catch(() => {});
      for (const { r, at } of first.values()) record(r.ok ? 'ok' : r.known === false ? 'other' : r.kind, endHour, at);
      if (win) return win;
      if (refused) return { r: refused };
      if (rooms.length && rooms.every((x) => taken.has(x))) return { r: { ok: false, kind: 'conflict', error: 'taken' } };
      record(all.length ? 'early' : 'miss', endHour, clock());
      return { r: { ok: false, kind: 'early', error: 'עוד לא נפתח' } };
    };
    if (b.ref) { // extend
      const blocked = () => {
        if (b.blocked) return;
        b.blocked = true; b.note = `לא ניתן להאריך: השעה הבאה ב${roomName(b.roomId)} נתפסה.`; b.updatedAt = clock();
        notice(lib, b, clock(), `ההזמנה ב${roomName(b.roomId)} לא הוארכה`, `מישהו אחר הזמין את השעה הבאה. נשאר לך ${b.start}–${b.bookedEnd} ב${dayLabel(b.date)}. הבדיקה ממשיכה כל שעה, למקרה שיתפנה.`, false);
      };
      if (!until) { // off-peak: look first, so a blocked extension costs the site nothing
        const busy = await feed(b.date).catch(() => null);
        if (busy) toHour = freeUntil(busy, b, b.roomId, curEnd(b), toHour);
        if (toHour <= curEnd(b)) { record('full', curEnd(b) + 1, clock()); return blocked(); }
      }
      if (until) await sleep(T + SHOT.LAND - (rtt ?? 0) / 2 - clock()); // one request, landing just after the second turns
      const r = await call('update', b.roomId, toHour);
      if (r.ok) {
        b.bookedEnd = hm(toHour); b.updatedAt = clock(); b.note = ''; delete b.blocked;
        if (toHour >= hourOf(b.end)) notice(lib, b, clock(), `ההזמנה הושלמה: ${roomName(b.roomId)}, ${dayLabel(b.date)}, ${span(b)}`, 'כל השעות שביקשת הוזמנו. לפי נהלי הספרייה המקום נשמר 20 דקות מתחילת הזמן.');
      } else if (r.kind === 'quota') quota(r);
      else if (r.kind === 'conflict') blocked();
      return;
    }
    // create
    const adopt = async () => {
      const own = (await client.mine(b.date).catch(() => [])).find((x) => x.start === s0);
      if (!own) return false;
      const endHour = wall(own.end).hour;
      Object.assign(b, { status: 'booked', ref: own.ref, roomId: own.roomId, bookedEnd: hm(endHour), updatedAt: clock(), note: '' });
      if (endHour > hourOf(b.end)) b.end = hm(endHour);
      notice(lib, b, clock(), `נמצאה הזמנה קיימת שלך: ${roomName(own.roomId)}, ${dayLabel(b.date)}, ${span(b, endHour)}`,
        endHour >= hourOf(b.end) ? 'ההזמנה כבר קיימת באתר הספרייה. מעכשיו היא מנוהלת מכאן.' : `ההזמנה כבר קיימת באתר הספרייה. מעכשיו היא מנוהלת מכאן ותוארך לבד עד ${b.end}.`);
      return true;
    };
    let order = b.rooms.map((roomId) => ({ roomId, end: toHour }));
    if (!until) {
      const busy = await feed(b.date).catch(() => null);
      if (busy) {
        // A week moved to a later start (all rooms taken at first): if a cancellation has freed an earlier hour since,
        // start from the earliest one that a room on the list has free again.
        if (b.wantedStart && !b.ref) {
          for (let h = hourOf(b.wantedStart); h < hourOf(b.start); h++) {
            if (b.rooms.some((roomId) => freeUntil(busy, b, roomId, h, h + 1) > h)) { b.start = hm(h); s0 = startMs(b); break; }
          }
        }
        order = b.rooms.map((roomId, i) => ({ roomId, i, end: freeUntil(busy, b, roomId, hourOf(b.start), toHour) }))
          .filter((x) => x.end > hourOf(b.start)).sort((x, y) => y.end - x.end || x.i - y.i);
        if (!order.length) record('full', hourOf(b.start) + 1, clock());
      }
    }
    const booked = (r, roomId, end) => {
      Object.assign(b, { status: 'booked', ref: r.ref, roomId, bookedEnd: hm(end), updatedAt: clock(), note: '' });
      const full = end >= hourOf(b.end);
      notice(lib, b, clock(), `הוזמן ${roomName(roomId)} ל${dayLabel(b.date)}, ${span(b, end)}`,
        full ? 'כל השעות שביקשת הוזמנו. לפי נהלי הספרייה המקום נשמר 20 דקות מתחילת הזמן.' : `ההזמנה תוארך לבד עד ${b.end}, שעה אחרי שעה, ברגע שכל שעה נפתחת להזמנה.`);
    };
    // "One a day": maybe the booking already exists (made on the library site, or by another copy of this app).
    // If it starts at the wanted hour, take it over instead of failing; later passes extend it as usual.
    const refusedQuota = async (r) => { if (!(await adopt())) quota(r); };
    if (until) {
      const { r, roomId } = await burst('create', b.rooms, toHour);
      if (r.ok) return booked(r, roomId, toHour);
      if (r.kind === 'quota') return refusedQuota(r);
      if (r.kind === 'early') return; // not open yet by the site's clock: the next pass tries again
    } else {
      for (const o of order) {
        const r = await call('create', o.roomId, o.end);
        if (r.ok) return booked(r, o.roomId, o.end);
        if (r.kind === 'quota') return refusedQuota(r);
        if (r.kind === 'early') return;
      }
    }
    // Every room on the list is taken at this start hour.
    if (b.status !== 'trying' && await adopt()) return; // "all taken" can include my own existing booking
    // Try the next hour as well (the owner's request, 2026-11-25): the week moves its start one hour later and keeps its
    // end, so 18–21 becomes 19–21; `wantedStart` remembers what was asked. Already open (a late or off-peak pass): book
    // it now. Not open yet: its own opening second does it, with the burst. Only the last hour left: keep watching it.
    const next = hourOf(b.start) + 1;
    if (next < hourOf(b.end)) {
      const lost = b.start;
      b.wantedStart ||= lost;
      Object.assign(b, { start: hm(next), status: 'waiting', updatedAt: clock() });
      b.note = `${lost} תפוס בכל החדרים שבחרת, אז מנסים מ־${b.start}.`;
      notice(lib, b, clock(), `${dayLabel(b.date)}: ${lost} תפוס, מנסים מ־${b.start}`, `כל החדרים שבחרת תפוסים ב־${lost}. האפליקציה תזמין מ־${b.start} עד ${b.end}, ברגע שהשעה נפתחת להזמנה.`, false);
      const open = until ? null : want(b, clock());
      return open ? step(b, open) : undefined;
    }
    if (b.status !== 'trying') {
      b.status = 'trying'; b.note = 'כל החדרים שבחרת תפוסים. הבדיקה ממשיכה כל שעה, למקרה שמישהו יבטל.'; b.updatedAt = clock();
      notice(lib, b, clock(), `לא נמצא חדר פנוי ל${dayLabel(b.date)}, ${span(b)}`, b.note, false);
    }
  };

  try {
    for (const b of todo) { const a = want(b, clock()); if (a && ACTIVE.has(b.status)) await step(b, a); }
    let later = T ? todo.filter(opening) : [];
    if (later.length) {
      // The wait is over a minute, and the student may cancel or edit meanwhile: save what this pass did so far, wait,
      // then decide from what is stored at that moment.
      if (touched.size) await writeBack();
      await sleep(T - 3500 - clock());
      const stored = getLib(await store.load());
      ensureInstances(stored, clock());
      lib.bookings = stored.bookings;
      later = lib.bookings.filter(opening);
    }
    if (later.length) {
      // Idle connections are closed after a few seconds, so warm one up just before the hour and measure the round trip on it.
      // A failed warm-up only loses the measurement, never the slot.
      // Several connections, so the shots do not each wait for a new secure connection.
      const warm = async () => (await Promise.all(Array.from({ length: SHOT.WARM }, () => client.ping().catch(() => 0)))).filter((x) => x > 0);
      await sleep(T - 2500 - clock());
      await warm();
      await sleep(T - 700 - clock());
      const pings = await warm();
      rtt = pings.length ? Math.min(400, ...pings) : null;
      await sleep(T - (rtt ?? 400) / 2 - SHOT.EARLY - clock()); // the first shots land just before the second turns
      for (const b of later) { const a = want(b, T); if (a && ACTIVE.has(b.status)) await step(b, a, T + 12_000); }
    }
  } catch (e) {
    error = e instanceof LibraryError ? e.code : 'network';
    lib.lastError = e instanceof LibraryError ? e.message : `תקלה מול אתר הספרייה (${e.message}).`;
  }
  return persist();
}

/** Cancel at the library (when something was booked) and mark the record. */
export async function cancelBooking({ store, id, makeClient = () => new LibraryClient(), clock = Date.now }) {
  const s = await store.load();
  const b = getLib(s).bookings.find((x) => x.id === id);
  if (!b) throw Object.assign(new Error('ההזמנה לא נמצאה.'), { status: 404 });
  if (b.ref && endMs(b) > clock()) {
    const client = makeClient();
    await client.login();
    await client.remove(b.ref);
  }
  return store.update((x) => {
    const L = getLib(x);
    const cur = L.bookings.find((y) => y.id === id);
    if (!cur) return;
    // A weekly rule's week stays as "skipped" so it is not created again; a one-off simply goes away.
    if (cur.ruleId && L.rules.some((r) => r.id === cur.ruleId)) Object.assign(cur, { status: 'skipped', ref: null, roomId: null, bookedEnd: null, note: '', updatedAt: clock() });
    else L.bookings = L.bookings.filter((y) => y.id !== id);
  });
}
