// HTTP API, shared by the local server (server.js) and the Vercel function (api/index.js).
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, emptyMoodle, isUid } from './store.js';
import { userStore, ownerUid } from './users.js';
import { seal, open as unseal, sealReady } from './secretbox.js';
import { TEXT_MAX, MEDIA_MAX, KEEP, MEDIA_BUDGET, CAPTION_MAX, PAGE, RATE, newId, isMsgId, sniffMedia, cleanText, quoteOf, roomOverflow, mediaMeta, chatOut, parseRange, CONV_MEDIA_BUDGET, CONV_MAX_MEMBERS, CONV_PER_PERSON } from './chat.js';
import { MoodleClient, MoodleError, decodeLaunchToken, syncAll, cleanCourseName, isSystemContact, submissionOut, submitRules } from './moodle.js';
import { buildPlan } from './planner.js';
import { expandEntries, classEventsFromCalendar, detectRecurring } from './timetable.js';
import { syncScheduleSource } from './artifact-schedule.js';
import { applyClassChanges } from './classchanges.js';
import { fakeFetch, DEMO_TOKEN, DEMO_BASE } from './fakeMoodle.js';
import { sessionCookie, currentUser, clearCookie, sessionSecretReady } from './auth.js';
import { moodleUid, TAU_BASE } from './identity.js';
import { catalog, searchCourses, courseLessons } from './catalog.js';
import { courseInfo, tauCode, topicsFrom } from './syllabus.js';
import { SUMS_BUDGET, SUM_MAX, PART, PENDING_TTL, sniffSummary, cleanName, cleanTitle, usedBytes, partsOf, sumOut } from './sums.js';
import { gmailConfigured, authUrl, exchangeCode, fetchInbox, revoke } from './gmail.js';
import { FIELDS, LEVELS, AREAS } from './jobs/classify.js';
import { READERS } from './jobs/readers/index.js';
import { allSources } from './jobs/sources.js';
import { runScan, applyDetail } from './jobs/scan.js';
import { loadSnapshot, loadDesc, saveScan, saveDesc, tryLock, unlock, isLocked } from './jobs/storage.js';
import { expandPlans, DATE_RE } from './dayplans.js';
import { queueTick } from './library-trigger.js';
import { pushConfigured, pushPublicKey, pushPrefs, cleanSub, addSub, pushPass, sendAll, pushNote, PUSH_KINDS } from './push.js';
import { SHARE_MAX, shareItems } from './libshare.js';
import { isZoomUrl, stableZoom, meetingId, zoomFromPaste } from './zoom.js';
import { ZOOM_SEED } from './zoom-seed.js';
import { buildNews, newsBatchStart, newsBatchStep, newsBatchCancel } from './news.js';
import { avatarSvg } from './avatar.js';
import { practiceItems } from './practice.js';
import { track, deviceOf, buildStats, EVENT_TYPES, KEEP_DAYS } from './analytics.js';
import { driveFolder, isDriveId, DRIVE_ROOT } from './drive.js';
import { ROOMS, OPEN_HOUR, CLOSE_HOUR, MAX_HOURS, getLib, ensureInstances, cleanRule, cleanBooking, runLibrary, cancelBooking, fetchBusy, busyHours, startMs, endMs, zoned, roomName, localDate, LibraryClient, LibraryError } from './library.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DAY = 86400_000;
const COLORS = ['#4f6bed', '#d9534f', '#2e9d6b', '#c27c0e', '#8e5bd6', '#1a9bb0', '#c2477f', '#6b7a8f'];
const ON_VERCEL = !!process.env.VERCEL;

// The ROOT store. Signed-in requests never use it directly: handleApi gives every handler `ctx.store`, the signed-in
// person's own scope (lib/users.js). The root is for the users index, the crons, and the public routes, which must
// first establish whose data they act on.
let storeInstance = null;
export function getStore() {
  storeInstance ||= createStore({ dataDir: process.env.DATA_DIR || path.join(ROOT, 'data') });
  return storeInstance;
}

// ---------- time zone ----------
// Serverless machines run in UTC; plans must use the student's wall-clock time.
function applyTimeZone(s) {
  const tz = s.user.settings.timeZone;
  if (!tz || process.env.TZ === tz) return;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); process.env.TZ = tz; } catch { /* invalid zone: ignore */ }
}

// ---------- domain helpers ----------

function courseList(s) {
  return s.moodle.courses.map((c, i) => ({
    ...c,
    fullname: cleanCourseName(c.fullname),
    shortname: cleanCourseName(c.shortname),
    contacts: (c.contacts || []).filter((n) => !isSystemContact(n)),
    color: s.user.courseSettings[c.id]?.color || COLORS[i % COLORS.length],
    hidden: !!s.user.courseSettings[c.id]?.hidden,
    tau: !!tauCode(c.shortname), // a university course: the (i) on קורסים has a syllabus to show
  }));
}

// A due date the person set on a Moodle item (TAU lab reports have none; any other date can be moved too). It is kept
// as taskOverrides[id] = { due, dueBase }, dueBase being Moodle's date at the time (null: none). It counts only while
// Moodle still says dueBase: when the lecturer sets or moves the date in Moodle, Moodle's new date wins again.
function dueOf(t, o) {
  if (t.source !== 'moodle' || !Number.isFinite(o.due) || (o.dueBase ?? null) !== (t.due ?? null)) return { moodleDue: t.source === 'moodle' ? t.due ?? null : undefined, dueEdited: false };
  return { due: o.due, moodleDue: t.due ?? null, dueEdited: true };
}
const DUE_MIN = Date.UTC(2000, 0, 1);
const DUE_MAX = Date.UTC(2100, 0, 1);
/** A due date from the client: a time in ms, sane, or a 400. */
function cleanDue(v) {
  const n = Number(v);
  if (v === null || v === '' || !Number.isFinite(n) || n < DUE_MIN || n > DUE_MAX) throw Object.assign(new Error('מועד לא תקין.'), { status: 400 });
  return n;
}

function mergedTasks(s) {
  const ov = s.user.taskOverrides;
  const def = s.user.settings.defaultEstimateMin;
  const fromMoodle = s.moodle.tasks.map((t) => ({ ...t, source: 'moodle' }));
  const custom = s.user.customTasks.map((t) => ({ ...t, kind: 'custom', source: 'custom' }));
  const pins = new Set(s.user.priority || []);
  return [...fromMoodle, ...custom].map((t) => {
    const o = ov[t.id] || {};
    return {
      ...t,
      ...dueOf(t, o),
      estimateMin: o.estimateMin ?? t.estimateMin ?? def[t.kind] ?? 120,
      doneMin: o.doneMin ?? t.doneMin ?? 0,
      done: o.done ?? t.done ?? t.submitted === true,
      hidden: o.hidden ?? false,
      pinned: pins.has(t.id), // in the person's priority list (user.priority, the order is theirs)
    };
  }).sort((a, b) => (!a.due - !b.due) || a.due - b.due); // no due date (TAU lab reports) last
}

function practiceOut(s) {
  const ov = s.user.taskOverrides || {};
  return practiceItems(s.moodle.contents).map((x) => ({ ...x, done: !!ov[x.id]?.done }));
}

function classOccurrences(s, from, to) {
  const tt = applyClassChanges(expandEntries(s.user.timetable, from, to, s.user.settings.semester || {}), s.user.timetable, s.user.classChanges, from, to);
  // Moodle class events not already covered by a timetable entry at the same time.
  const taken = new Set(tt.map((o) => `${o.courseId}|${o.start}`));
  const fromMoodle = classEventsFromCalendar(s.moodle.calendarEvents)
    .filter((e) => e.end > from && e.start < to && !taken.has(`${e.courseId}|${e.start}`));
  return [...tt, ...fromMoodle].sort((a, b) => a.start - b.start);
}

function computePlan(s, now = Date.now()) {
  const settings = s.user.settings;
  // Paused unless the person turned it on (owner, 2026-12-02): people place their own sessions.
  if (!settings.autoPlan) return { sessions: [], status: {}, warnings: [], from: now, to: null, paused: true };
  const courses = courseList(s);
  const hidden = new Set(courses.filter((c) => c.hidden).map((c) => c.id));
  const busy = [
    ...classOccurrences(s, now, now + (settings.horizonDays + 1) * DAY).filter((o) => !o.cancelled), // a cancelled class is free time
    ...s.user.exams.map((e) => ({ start: e.date, end: e.date + (e.durationMin || 180) * 60000 })),
    ...expandPlans(s.user.dayPlans, now, now + (settings.horizonDays + 1) * DAY).map((p) => ({ start: p.start, end: p.end })),
    ...libraryBlocks(s).map((p) => ({ start: p.start, end: p.end })),
  ];
  return buildPlan({
    now,
    tasks: mergedTasks(s).filter((t) => !hidden.has(t.courseId)),
    exams: s.user.exams.filter((e) => !hidden.has(e.courseId)),
    courses: courses.filter((c) => !c.hidden),
    busy,
    settings,
  });
}

// Library study rooms (lib/library.js) as blocks on the day: wanted and booked ones. Like the student's own day items,
// the planner keeps auto-planned study off them. A booking that could not be extended shows only what was booked.
const LIB_LIVE = new Set(['waiting', 'trying', 'booked']);
function libraryBlocks(s) {
  return (s.user.library?.bookings || []).filter((b) => LIB_LIVE.has(b.status)).map((b) => {
    const partial = b.ref && b.bookedEnd !== b.end;
    return {
      id: `lib-${b.id}`, bookingId: b.id, lib: true, status: b.status, roomId: b.roomId || null, ref: b.ref || null,
      start: startMs(b), end: b.ref && b.blocked ? zoned(b.date, Number(b.bookedEnd.split(':')[0])) : endMs(b),
      title: b.ref ? `${roomName(b.roomId)} · ספרייה` : 'חדר לימוד · ספרייה',
      state: b.ref ? (partial ? `הוזמן עד ${b.bookedEnd}` : 'הוזמן') : 'עוד לא הוזמן',
      courseId: null, done: false,
    };
  });
}

const EXAM_RE = /exam|midterm|final|בחינה|מבחן|בוחן/i;
function examSuggestions(s) {
  const have = new Set(s.user.exams.map((e) => e.moodleEventId).filter(Boolean));
  const dismissed = new Set(s.user.dismissedExamSuggestions || []);
  return s.moodle.calendarEvents
    .filter((e) => !e.modulename && e.start > Date.now() && EXAM_RE.test(e.name) && !have.has(e.id) && !dismissed.has(e.id))
    .map((e) => ({ moodleEventId: e.id, title: e.name, courseId: e.courseId, date: e.start, durationMin: Math.round(e.duration / 60000) || 180, location: e.location }));
}

// ---------- saved schedules ("Main", "Schedule 2", …) ----------
// The active schedule's classes live in user.timetable (everything else — today, week, planner —
// reads only that), and its record keeps entries: null. The others keep their own entries.
// Apply swaps them. Before the first schedule exists, the current timetable becomes "Main".
const MAX_SCHEDULES = 20;
const MAX_ENTRIES = 200;
function ensureSchedules(s) {
  const u = s.user;
  if (!Array.isArray(u.schedules) || !u.schedules.length) {
    u.schedules = [{ id: 'main', name: 'Main', entries: null, created: Date.now() }];
    u.activeSchedule = 'main';
  }
  if (!u.schedules.some((x) => x.id === u.activeSchedule)) {
    u.activeSchedule = u.schedules[0].id;
    u.timetable = u.schedules[0].entries || [];
    u.schedules[0].entries = null;
  }
  return u.schedules;
}
const schedErr = (msg, status = 400) => Object.assign(new Error(msg), { status });
function scheduleName(raw, s, selfId = null) {
  const name = String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!name) throw schedErr('צריך לתת למערכת שם.');
  if (s.user.schedules.some((x) => x.id !== selfId && x.name.toLowerCase() === name.toLowerCase())) throw schedErr(`כבר יש מערכת בשם ״${name}״.`);
  return name;
}
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const TYPES = new Set(['lecture', 'tutorial', 'lab', 'seminar', 'other']);
const str = (v, n = 200) => String(v ?? '').trim().slice(0, n);
/** One weekly class from the client, keeping only known fields. */
function cleanEntry(e) {
  const day = Number(e?.day);
  if (!Number.isInteger(day) || day < 0 || day > 6 || !HM.test(e.start) || !HM.test(e.end) || e.end <= e.start) throw schedErr('שיעור עם יום או שעות לא תקינים.');
  const out = {
    id: /^[\w-]{1,40}$/.test(e.id || '') ? e.id : id(),
    day, start: e.start, end: e.end,
    title: str(e.title), type: TYPES.has(e.type) ? e.type : 'other',
    location: str(e.location), lecturer: str(e.lecturer),
    courseId: e.courseId == null || e.courseId === '' ? null : Number.isFinite(Number(e.courseId)) ? Number(e.courseId) : null,
  };
  for (const k of ['catalogId', 'courseCode', 'group', 'semester', 'sectionType']) if (e[k]) out[k] = str(e[k], 120);
  if (/^#[0-9a-f]{6}$/i.test(e.color || '')) out.color = e.color;
  for (const k of ['fromMoodle', 'fromScreenshot', 'fromArtifact']) if (e[k]) out[k] = true;
  if (e.dates && typeof e.dates === 'object' && !Array.isArray(e.dates)) { // a class on some dates only (lib/timetable.js)
    out.dates = Object.fromEntries(Object.entries(e.dates).filter(([d]) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 60)
      .map(([d, v]) => [d, { note: str(v?.note), location: str(v?.location) }]));
  }
  for (const k of ['startDate', 'endDate']) if (Number.isFinite(e[k])) out[k] = e[k];
  if (Array.isArray(e.skipDates)) out.skipDates = e.skipDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 60);
  return out;
}
function cleanEntries(list) {
  if (!Array.isArray(list)) throw schedErr('רשימת שיעורים לא תקינה.');
  if (list.length > MAX_ENTRIES) throw schedErr(`עד ${MAX_ENTRIES} שיעורים במערכת אחת.`);
  return list.map(cleanEntry);
}
function schedulesOut(s) {
  ensureSchedules(s);
  return s.user.schedules.map((x) => ({ id: x.id, name: x.name, active: x.id === s.user.activeSchedule, entries: x.id === s.user.activeSchedule ? s.user.timetable : x.entries || [] }));
}

// The signed-in person's Moodle photo, when they have their own (not Moodle's grey default): its address in the form
// that accepts the app token. The browser never gets that address, only /api/me/photo.
function photoSource(s) {
  const conn = s.connection;
  if (!conn || conn.demo || !s.moodle.user?.picture) return null;
  let t;
  try { t = new URL(s.moodle.user.picture); } catch { return null; }
  if (t.origin !== new URL(conn.baseUrl).origin || !t.pathname.includes('/pluginfile.php/')) return null;
  if (!t.pathname.includes('/webservice/pluginfile.php/')) t.pathname = t.pathname.replace('/pluginfile.php/', '/webservice/pluginfile.php/');
  return t.href;
}

function libraryOut(s, ctx) {
  const acct = libraryAccount(ctx.uid, s);
  return {
    configured: !!acct && !acct.broken, rooms: ROOMS, hours: { open: OPEN_HOUR, close: CLOSE_HOUR, max: MAX_HOURS },
    // Who the bookings are made as: a masked username only. The password never leaves the server.
    account: acct ? { user: maskUser(acct.user), source: acct.source } : null,
    accountBroken: !!acct?.broken, // saved, but the server key has changed since: it has to be entered again
    canSave: sealReady() && ctx.uid !== DEMO_UID,
    blocks: libraryBlocks(s), lastError: getLib(s).lastError || null, checkedAt: getLib(s).checkedAt || null,
  };
}

// Gmail stays dormant for everyone but the owner (the spec's non-goal): the public OAuth callback cannot prove which
// browser started a flow, so it must not be something one person can aim at another.
const gmailOffered = (ctx) => gmailConfigured() && ctx.uid === ownerUid();

// The app polish (docs/app-polish.md: offline app, push notifications, motion, the new look). Opened to everyone by the
// owner on 2026-11-26. POLISH_FOR_EVERYONE=0 (then a deploy) takes it back to the owner and PREVIEW_UIDS
// (comma-separated ids) only; everyone else then gets the earlier app.
const polishForAll = () => process.env.POLISH_FOR_EVERYONE !== '0';
function previewUids() { return [...new Set([ownerUid(), ...(process.env.PREVIEW_UIDS || '').split(',').map((x) => x.trim())].filter(isUid))]; }
const previewOn = (uid) => !!uid && (polishForAll() || previewUids().includes(uid));
// The owner's later trials (S.lab: courses, themes, חדשות, avatars, …), opened to everyone on 2026-11-26.
// LAB_FOR_EVERYONE=0 (then a deploy) takes them back to the owner and PREVIEW_UIDS.
const labOn = (uid) => !!uid && (process.env.LAB_FOR_EVERYONE !== '0' ? previewOn(uid) : previewUids().includes(uid));
// What a push pass reads from a person's state (lib/push.js). Reads only: getLib() would write defaults into s.
const pushView = (s) => ({ tasks: mergedTasks(s), courses: courseList(s), libNews: s.user.library?.news || [], tz: s.user.settings.timeZone });
const pushNow = (store, opts) => pushPass(store, pushView, opts).catch((e) => { console.warn('[push]', e.message); return { sent: 0 }; });

function publicState(s, ctx) {
  applyTimeZone(s);
  const preview = previewOn(ctx.uid);
  const lab = labOn(ctx.uid); // the later trials, for everyone since 2026-11-26 (LAB_FOR_EVERYONE=0: owner only)
  return {
    schedules: schedulesOut(s),
    connection: s.connection ? { baseUrl: s.connection.baseUrl, demo: !!s.connection.demo, error: s.connection.error || null } : null,
    syncing: syncing.has(ctx.uid),
    hosted: { auth: true, maxUpload: getStore().maxUpload, cloud: getStore().kind !== 'file' },
    // Preview (docs/app-polish.md "Lighter"): the course-materials tree is ~80% of the state, so it is not sent with every
    // answer; the materials screen fetches it from /api/contents once per sync (contentsRev).
    moodle: { ...s.moodle, tasks: undefined, courses: undefined, zoomFiles: undefined, ...(preview ? { contents: undefined, contentsRev: String(s.moodle.syncedAt || 0) } : {}) },
    courses: courseList(s),
    tasks: mergedTasks(s),
    // Homework not handed in, found in the course materials (lib/practice.js); done is kept like a task's.
    practice: practiceOut(s),
    plan: computePlan(s),
    examSuggestions: examSuggestions(s),
    gmail: { configured: gmailOffered(ctx), connected: !!s.gmail?.refreshToken, email: s.gmail?.email || null, error: s.gmail?.error || null, syncedAt: s.gmail?.syncedAt || null },
    mail: s.gmail?.refreshToken ? s.gmail.messages || [] : [],
    library: libraryOut(s, ctx),
    // Library bookings shared with friends and by them (docs/library-share.md); null = not read yet on this server.
    libShares: shareView.get(ctx.uid) || null,
    // Zoom links the people of each course added, for this person's courses (docs/zoom.md); null = not read yet.
    zoomShared: zoomSharedOut(s, ctx),
    timetableSuggestions: detectRecurring(s.moodle.calendarEvents, s.moodle.courses)
      .filter((d) => !s.user.timetable.some((t) => t.courseId === d.courseId && Number(t.day) === d.day && t.start === d.start)),
    isOwner: !!ownerUid() && ctx.uid === ownerUid(), // the person who runs the app: the one feedback goes to (docs/feedback.md)
    social: { last: chatLast?.id ?? null, // newest chat message this server knows of (for the unread dot); null = unknown
      // the newest message of each of the person's private chats (null = unknown), for the same dot and the list of chats
      rooms: convCache ? Object.fromEntries(convCache.list.filter((c) => c.members.includes(ctx.uid) && c.last && c.last.uid !== ctx.uid).map((c) => [c.id, c.last.id])) : null },
    profile: s.moodle.user ? { uid: ctx.uid, name: s.moodle.user.fullname, photoUrl: photoSource(s) ? `/api/me/photo?v=${crypto.createHash('sha256').update(s.moodle.user.picture).digest('hex').slice(0, 8)}` : null } : null,
    // The Claude connector link exists or not; the link itself only comes from GET /api/claude, on request.
    claude: s.claudeLink ? { on: true, createdAt: s.claudeLink.createdAt, lastUsedAt: s.claudeLink.lastUsedAt || null } : { on: false },
    preview, lab,
    // Devices are counted, never listed: an endpoint is an address that can push to that phone.
    push: preview ? { configured: pushConfigured(), publicKey: pushPublicKey(), devices: s.push?.subs?.length || 0, prefs: pushPrefs(s) } : null,
    user: s.user,
  };
}

// ---------- Moodle sync ----------

const syncing = new Map(); // uid -> the running sync of that person (one at a time each; people never wait for each other)
export function clientFor(conn) {
  return conn.demo ? new MoodleClient(conn.baseUrl, conn.token, fakeFetch(conn.baseUrl)) : new MoodleClient(conn.baseUrl, conn.token);
}

// University Gmail: recent inbox → s.gmail.messages. Never throws; a failure is recorded in s.gmail.error.
export async function syncGmail(store) {
  const s = await store.load();
  if (!s.gmail?.refreshToken) return s;
  try {
    const items = await fetchInbox(s.gmail.refreshToken, { email: s.gmail.email });
    return await store.update((x) => { if (x.gmail) Object.assign(x.gmail, { messages: items, syncedAt: Date.now(), error: null }); });
  } catch (e) {
    console.warn('gmail sync:', e.message);
    return store.update((x) => { if (x.gmail) x.gmail.error = e.message; });
  }
}

/** Sync one person's Moodle (and Gmail) into their own store. A second call while one runs joins it. */
export function syncNow(uid, store, why = 'manual') {
  if (syncing.has(uid)) return syncing.get(uid);
  const t0 = Date.now();
  let failed = null;
  const run = (async () => {
    try {
      const { connection: conn, gmail, moodle: prev } = await store.load();
      if (!conn && !gmail?.refreshToken) throw new MoodleError('עדיין אין חיבור ל־Moodle.', 'notconnected');
      let moodleError = null;
      if (conn) {
        try {
          const data = await syncAll(clientFor(conn), { zoomFiles: prev?.zoomFiles || {} }); // files already read for Zoom links
          await store.update((s) => { s.moodle = data; if (s.connection) s.connection.error = null; });
        } catch (e) {
          await store.update((s) => { if (s.connection) s.connection.error = e.message; });
          moodleError = e;
        }
      }
      let st = await syncGmail(store);
      if (st.scheduleSource) st = await syncScheduleSource(store); // their schedule page on Claude (Friend A, docs/artifact-schedule.md)
      if (st.push?.subs?.length && (await pushNow(store)).sent) st = await store.load(); // new announcements, the evening digest
      if (moodleError) throw moodleError;
      return st;
    } catch (e) {
      failed = e;
      throw e;
    } finally {
      syncing.delete(uid);
      // The admin panel's log: who, why (manual, signin, auto, push, claude, admin), how long, and what failed.
      if (uid !== DEMO_UID) await note({ t: 'sync', uid, why, ok: !failed, ms: Date.now() - t0, msg: failed?.message });
    }
  })();
  syncing.set(uid, run);
  return run;
}

/**
 * Background sync for everyone (the daily cron on Vercel, the 15-minute timer locally): each person in the users
 * index whose data is older than their own "auto sync every N hours" (0 = off). Three people at a time; no new
 * person is started after `budgetMs`, the rest are picked up when they open the app.
 */
export async function syncDueUsers({ now = Date.now(), budgetMs = 90_000 } = {}) {
  const root = getStore();
  const t0 = Date.now();
  const out = { synced: [], failed: [], skipped: 0 };
  // The owner is included even before their first visit after the upgrade (userStore brings their data along).
  const queue = [...new Set([ownerUid(), ...(await root.users()).map((u) => u.uid)].filter(isUid))];
  const worker = async () => {
    for (let uid = queue.shift(); uid; uid = queue.shift()) {
      if (Date.now() - t0 > budgetMs) { out.skipped++; continue; }
      try {
        const store = await userStore(root, uid);
        const s = await store.load();
        const hours = Number(s.user.settings.autoSyncHours) || 0;
        const due = (s.connection || s.gmail?.refreshToken) && hours && (!s.moodle.syncedAt || now - s.moodle.syncedAt > hours * 3600_000);
        if (!due) { out.skipped++; continue; }
        await syncNow(uid, store, 'auto');
        out.synced.push(uid);
      } catch (e) {
        out.failed.push(uid);
        console.warn(`sync ${uid}: ${e.message}`);
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return out;
}

// The demo (local runs only): a made-up student in the scope "demo". Not in the users index, so no cron visits it.
const DEMO_UID = 'demo';
async function connectDemo() {
  const store = getStore().forUser(DEMO_UID);
  const conn = { baseUrl: DEMO_BASE, token: DEMO_TOKEN, privateToken: null, demo: true };
  await clientFor(conn).call('core_webservice_get_site_info'); // validate before saving
  await store.update((s) => {
    if (s.connection?.baseUrl !== DEMO_BASE) s.moodle = emptyMoodle();
    s.connection = conn;
  });
  return { uid: DEMO_UID, store };
}

// ---------- whose library login ----------
// Booking a room needs the person's university username and password (the library has no token sign-in). Each person
// enters their own in the app; it is kept in THEIR data as state.libraryCred = { user, enc, savedAt }, the password
// sealed with the server key (lib/secretbox.js). It is top-level on purpose: publicState sends state.user whole to the
// browser, and this must never go there. The owner may instead keep theirs in the server's environment
// (LIBRARY_USER / LIBRARY_PASSWORD), which counts for the owner's id and nobody else.

/** { user, password, source: 'saved' | 'env' }, or { broken: true, user } when a saved one cannot be opened, or null. */
function libraryAccount(uid, s) {
  const saved = s?.libraryCred;
  let broken = null;
  if (saved?.user && saved.enc) {
    try { return { user: saved.user, password: unseal(saved.enc), source: 'saved' }; } catch { broken = { broken: true, user: saved.user, source: 'saved' }; }
  }
  // The owner's server login also covers a saved one that can no longer be opened, so their booking never stops quietly.
  if (uid && uid === ownerUid() && process.env.LIBRARY_USER && process.env.LIBRARY_PASSWORD) {
    return { user: process.env.LIBRARY_USER, password: process.env.LIBRARY_PASSWORD, source: 'env' };
  }
  return broken;
}
/** A login that can be used right now, or null. */
function libraryCreds(uid, s) {
  const a = libraryAccount(uid, s);
  return a && !a.broken ? a : null;
}
const maskUser = (u) => `${String(u).slice(0, 2)}•••`;

// Tests point the library client at a fake site and a fake clock.
let libEnv = {};
export const _setLibraryEnv = (o) => { libEnv = o || {}; };
const libClient = (creds) => () => new LibraryClient({ user: creds?.user ?? null, password: creds?.password ?? null, ...(libEnv.fetchImpl ? { fetchImpl: libEnv.fetchImpl } : {}) });
const libTiming = () => (libEnv.clock ? { clock: libEnv.clock, sleep: libEnv.sleep } : {});
const libRun = (o) => runLibrary({ ...o, ...libTiming(), ...(libEnv.fetchImpl ? { feed: (date) => fetchBusy(date, libEnv.fetchImpl) } : {}) });

// ---------- HTTP plumbing ----------

function send(res, status, data, headers = {}) {
  const isJson = typeof data === 'object' && !Buffer.isBuffer(data);
  res.writeHead(status, { 'content-type': isJson ? 'application/json' : 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(isJson ? JSON.stringify(data) : data);
}

function readBody(req, limit = 1_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) chunks.length = 0; else chunks.push(c); // too big: keep reading (and forget it), so the answer below can be delivered
    });
    req.on('end', () => (size > limit ? reject(Object.assign(new Error(`הקובץ גדול מדי (עד ${(limit / 1048576).toFixed(1).replace(/\.0$/, '')} MB)`), { status: 413 })) : resolve(Buffer.concat(chunks))));
    req.on('error', reject);
  });
}

async function json(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { throw Object.assign(new Error('בקשה לא תקינה'), { status: 400 }); }
}

const id = () => crypto.randomBytes(6).toString('hex');
const routes = [];
const route = (method, pattern, handler, opts = {}) => routes.push({ method, pattern, re: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), handler, ...opts });
const update = (ctx, fn) => ctx.store.update(fn).then((s) => publicState(s, ctx));
const isHttps = (req) => (req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https';

// ---------- API ----------

// Sign in with your own TAU Moodle launch token (never a password). The session cookie carries the user id.
route('POST', '/api/signin', async (req, url, p, res) => {
  // Another site must not be able to sign this browser into ITS account (the person might then save things into it).
  if (req.headers['x-mo'] !== '1') return send(res, 403, { error: 'Missing header' });
  if (!sessionSecretReady()) return send(res, 500, { error: 'השרת עוד לא הוגדר: חסר SESSION_SECRET.', code: 'noconfig' });
  const { token } = await json(req);
  let creds;
  const failSignin = async (why, msg) => note({ t: 'signin_fail', why, msg, ...deviceOf(req.headers['user-agent'], req.headers['x-mo-d']) });
  try { creds = decodeLaunchToken(token); } catch (e) { await failSignin('badtoken', e.message); return send(res, 400, { error: e.message, code: 'badtoken' }); }
  let site;
  try { site = await new MoodleClient(TAU_BASE, creds.token).call('core_webservice_get_site_info'); } catch (e) {
    await failSignin('tokeninvalid', e.message);
    return send(res, 400, { error: 'ה־Moodle לא קיבל את המפתח. כדאי ליצור מפתח חדש ולנסות שוב.', code: 'tokeninvalid' });
  }
  if (!site || site.userid == null) { await failSignin('tokeninvalid', 'no user id'); return send(res, 400, { error: 'ה־Moodle לא קיבל את המפתח. כדאי ליצור מפתח חדש ולנסות שוב.', code: 'tokeninvalid' }); }
  // Open to any TAU Moodle account: everyone gets their own scope, so nobody can land in someone else's data.
  const uid = moodleUid(TAU_BASE, site.userid);
  const store = await userStore(getStore(), uid); // for the owner this also brings the single-user data along
  const before = await getStore().getUser(uid).catch(() => null);
  await store.update((s) => {
    if (s.connection?.baseUrl !== TAU_BASE) s.moodle = emptyMoodle();
    s.connection = { baseUrl: TAU_BASE, token: creds.token, privateToken: creds.privateToken || null, demo: false };
    // Someone signing in for the first time gets the welcome and the tour, once, on the Mac layout (docs/intro.md).
    if (!before && !s.user.settings.intro) s.user.settings.intro = 'pending';
  });
  const d = deviceOf(req.headers['user-agent'], req.headers['x-mo-d']);
  await getStore().putUser(uid, { baseUrl: TAU_BASE, name: site.fullname || null, lastSignInAt: Date.now(), signIns: (Number(before?.signIns) || 0) + 1, seenAt: Date.now(), ...d });
  await note({ t: 'signin', uid, ...d, why: before ? 'again' : 'new' });
  const out = publicState(await syncNow(uid, store, 'signin'), { uid, store });
  if (!ownerUid()) out.ownerUid = uid; // lets the owner pin their id (docs/deploy.md)
  send(res, 200, out, { 'set-cookie': sessionCookie(uid, isHttps(req)) });
}, { public: true });
route('POST', '/api/logout', (req, url, p, res) => send(res, 200, { ok: true }, { 'set-cookie': clearCookie(isHttps(req)) }), { public: true });

// What a background run did, as one line in the function log: counts only, never names or content. The hosted request log
// shows a run's status but not its answer, so without this line "200" cannot be told from "200, and nothing answered".
const cronDone = async (name, out) => {
  console.log(`[cron/${name}] ${JSON.stringify(out)}`);
  await note({ t: 'cron', job: name, ok: out?.ok !== false && !out?.error && !out?.failed, out }); // the admin panel's log
  return out;
};

// Daily background sync (Vercel Cron sends `Authorization: Bearer $CRON_SECRET`).
route('GET', '/api/cron/sync', async (req, url, p, res) => {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return send(res, 401, { error: 'Unauthorized' });
  const out = await syncDueUsers();
  return cronDone('sync', { ok: true, synced: out.synced.length, failed: out.failed.length, skipped: out.skipped });
}, { public: true });

route('GET', '/api/state', async (req, url, p, res, ctx) => {
  const [s] = await Promise.all([ctx.store.load(), chatPeek().catch(() => null), convAll().catch(() => null), sharesFor(ctx.uid).catch(() => null), zoomAll().catch(() => null), noteVisit(req, ctx)]);
  // The tag leaves out what moves with the clock alone (the plan's "from", an unsaved schedule's "created").
  return sendTagged(req, res, publicState(s, ctx), (d) => ({ ...d, plan: d.plan && { ...d.plan, from: 0 }, user: { ...d.user, schedules: (d.user.schedules || []).map(({ created, ...x }) => x) } }));
});
// The course-materials tree on its own (preview: publicState leaves it out). Changes only with a sync.
route('GET', '/api/contents', async (req, url, p, res, ctx) => {
  const s = await ctx.store.load();
  return sendTagged(req, res, { rev: String(s.moodle.syncedAt || 0), contents: s.moodle.contents || {} });
});
// An answer with an ETag; the same ETag back means nothing changed: 304 and no body (the 5-minute check while the app
// is open usually ends here, and the app then skips redrawing too).
function sendTagged(req, res, data, stable = (d) => d) {
  const body = JSON.stringify(data);
  const tag = `"${crypto.createHash('sha1').update(JSON.stringify(stable(data))).digest('base64url')}"`;
  if (req.headers['if-none-match'] === tag) { res.writeHead(304, { etag: tag, 'cache-control': 'no-store' }); res.end(); return; }
  res.writeHead(200, { 'content-type': 'application/json', etag: tag, 'cache-control': 'no-store' });
  res.end(body);
}

route('GET', '/api/schedule', async (req, url, p, res, ctx) => {
  const s = await ctx.store.load();
  applyTimeZone(s);
  const from = Number(url.searchParams.get('from')) || Date.now();
  const to = Number(url.searchParams.get('to')) || from + 7 * DAY;
  return { classes: classOccurrences(s, from, to) };
});

route('POST', '/api/connect', async (req, url, p, res) => {
  // Public so the local demo can start from the sign-in screen.
  if (req.headers['x-mo'] !== '1') return send(res, 403, { error: 'Missing header' });
  const body = await json(req);
  // Real sign-in is only /api/signin; the demo is local-only and lives in its own scope.
  if (!body.demo) return send(res, 403, { error: 'ההתחברות ל־Moodle נעשית דרך מסך הכניסה (POST /api/signin).', code: 'usesignin' });
  if (process.env.VERCEL) return send(res, 403, { error: 'מצב הדגמה זמין רק בהרצה מקומית.', code: 'nodemo' });
  const demo = await connectDemo();
  const out = publicState(await syncNow(demo.uid, demo.store), demo);
  // The demo has no sign-in step: hand out a session for the demo scope so it passes the gate.
  send(res, 200, out, sessionSecretReady() ? { 'set-cookie': sessionCookie(demo.uid, isHttps(req)) } : {});
}, { public: true });
route('POST', '/api/disconnect', (req, url, p, res, ctx) => update(ctx, (s) => { s.connection = null; s.moodle = emptyMoodle(); }));
route('POST', '/api/sync', async (req, url, p, res, ctx) => publicState(await syncNow(ctx.uid, ctx.store), ctx));

route('PUT', '/api/settings', async (req, url, p, res, ctx) => {
  const body = await json(req);
  return update(ctx, (s) => { s.user.settings = { ...s.user.settings, ...body }; });
});

// Zoom links added to a course by the people in it (docs/zoom.md). Shared with everyone in the app who has the course in
// their own Moodle (owner 2026-12-14: "add those links to everyone who has this course"), like the shared summaries:
// one person pastes the course's list once and the whole class has it. A shared log, store.shared('zoomlinks'), one entry
// per meeting: { id, cid, url, role, who, label, uid, by, at }. Who added it is always the session; only they (or the
// app's owner) can change or remove it. The same meeting added again is one entry; a pasted list refreshes what it says.
// (Before this, links were kept per person in s.user.zoomLinks; those still show, to their owner only.)
const ZOOM_ROLES = new Set(['lecture', 'tutorial', 'office', '']);
const ZOOM_MAX = 40; // links on one course
const zoomBox = () => getStore().shared('zoomlinks');
let zoomCache = null; // { at, list }: every shared link, remembered for a few seconds (read on every app state)
export const _resetZoom = () => { zoomCache = null; };
async function zoomAll(fresh = false) {
  if (!fresh && zoomCache && Date.now() - zoomCache.at < 15_000) return zoomCache.list;
  const list = (await zoomBox().logList()).filter((e) => e && e.cid && isZoomUrl(e.url));
  zoomCache = { at: Date.now(), list };
  return list;
}
// Links built into the app for some courses (lib/zoom-seed.js), read once per course and lecturers list.
const seedCache = new Map();
function seedLinks(c) {
  const name = `${c.fullname || ''} ${c.shortname || ''}`;
  const out = [];
  ZOOM_SEED.forEach((sd, i) => {
    if (!sd.match.test(name) || (sd.until && Date.now() > Date.parse(`${sd.until}T23:59:59Z`))) return;
    const contacts = (c.contacts || []).filter((n) => !isSystemContact(n));
    const k = `${i}|${contacts.join('|')}`;
    if (!seedCache.has(k)) seedCache.set(k, zoomFromPaste(sd.text, contacts));
    out.push(...seedCache.get(k));
  });
  return out;
}
/** The shared links of this person's own courses, as the app shows them. Read from the cache (null: not read yet). */
function zoomSharedOut(s, ctx) {
  if (!zoomCache) return null;
  const mine = new Set(s.moodle.courses.map((c) => String(c.id)));
  const out = {};
  for (const e of zoomCache.list) {
    if (!mine.has(e.cid)) continue;
    (out[e.cid] ||= []).push({ id: e.id, url: e.url, role: e.role || '', who: e.who || null, label: e.label || null, by: e.by || null, at: e.at, mine: e.uid === ctx.uid, canEdit: e.uid === ctx.uid || ctx.uid === ownerUid() });
  }
  // The built-in ones, unless someone in the course already added the same meeting.
  for (const c of s.moodle.courses) {
    const cid = String(c.id);
    const have = new Set((out[cid] || []).map((e) => meetingId(e.url) || e.url));
    for (const z of seedLinks(c)) {
      const k = meetingId(z.url) || z.url;
      if (have.has(k)) continue;
      have.add(k);
      (out[cid] ||= []).push({ id: `seed-${k}`, url: z.url, role: z.role || '', who: z.who || null, label: z.label || null, by: null, at: 0, mine: false, canEdit: false, seed: true });
    }
  }
  return out;
}
function cleanZoom(b) {
  const url = stableZoom(String(b?.url || '').trim());
  if (!isZoomUrl(url)) throw Object.assign(new Error('זה לא קישור של Zoom. מדביקים קישור שמתחיל ב־https:// ונגמר ב־zoom.us/…'), { status: 400, code: 'badurl' });
  const role = String(b?.role ?? '');
  if (!ZOOM_ROLES.has(role)) throw Object.assign(new Error('סוג לא מוכר.'), { status: 400, code: 'badrole' });
  const one = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n) || null;
  return { url: url.slice(0, 500), role, who: one(b?.who, 80), label: one(b?.label, 120) };
}
async function zoomCourseOf(ctx, cid) {
  const s = await ctx.store.load();
  const c = s.moodle.courses.find((x) => String(x.id) === String(cid));
  if (!c) throw Object.assign(new Error('הקורס לא נמצא.'), { status: 404, code: 'nocourse' });
  return { s, c };
}
// One link ({ url, role, who }), or a pasted block ({ text, role?, who? }): a course's list "label: link", Zoom's own
// list (labels on the line above), or a staff table; each link with its label, role and person (lib/zoom.js
// zoomFromPaste). A role or person picked in the form counts when the text holds one link. `zoomAdded` / `zoomUpdated`.
route('POST', '/api/courses/:cid/zoom', async (req, url, p, res, ctx) => {
  if (ctx.uid === DEMO_UID && process.env.VERCEL) throw Object.assign(new Error('בהדגמה אי אפשר להוסיף.'), { status: 403, code: 'demo' });
  const b = await json(req);
  const { s, c } = await zoomCourseOf(ctx, p.cid);
  const by = s.moodle.user?.fullname || null;
  let found;
  if (typeof b?.text === 'string') {
    found = zoomFromPaste(b.text.slice(0, 200_000), (c.contacts || []).filter((n) => !isSystemContact(n)));
    if (!found.length) throw Object.assign(new Error('לא נמצא קישור של Zoom בטקסט.'), { status: 400, code: 'nolinks' });
    if (found.length === 1) found = [{ ...found[0], ...(ZOOM_ROLES.has(String(b.role ?? 'auto')) ? { role: String(b.role) } : {}), ...(b.who ? { who: b.who } : {}) }];
  } else found = [b];
  const box = zoomBox();
  const cid = String(p.cid);
  const here = (await zoomAll(true)).filter((e) => e.cid === cid);
  const have = new Map(here.map((e) => [meetingId(e.url) || e.url, e]));
  let added = 0, updated = 0, count = here.length;
  for (const f of found) {
    const z = cleanZoom(f);
    const k = meetingId(z.url) || z.url;
    const was = have.get(k);
    if (was) { // already shared: a pasted list refreshes what it says (the link and who added it stay)
      if (typeof b?.text === 'string') { await box.logAdd(was.id, { ...was, role: z.role, who: z.who ?? was.who, label: z.label ?? was.label }); updated++; }
      continue;
    }
    if (count >= ZOOM_MAX) throw Object.assign(new Error(`אפשר עד ${ZOOM_MAX} קישורים לקורס.`), { status: 400, code: 'toomany' });
    const e = { id: newId(), cid, ...z, uid: ctx.uid, by, at: Date.now() };
    await box.logAdd(e.id, e);
    have.set(k, e); count++; added++;
  }
  await zoomAll(true);
  return { ...publicState(await ctx.store.load(), ctx), zoomAdded: added, zoomUpdated: updated };
});
async function zoomEntry(ctx, cid, zid) {
  await zoomCourseOf(ctx, cid);
  const e = isMsgId(zid) ? await zoomBox().logGet(zid) : null;
  if (!e || e.cid !== String(cid)) throw Object.assign(new Error('הקישור לא נמצא.'), { status: 404, code: 'nozoom' });
  if (e.uid !== ctx.uid && ctx.uid !== ownerUid()) throw Object.assign(new Error('רק מי שהוסיף את הקישור יכול לשנות אותו.'), { status: 403, code: 'notyours' });
  return e;
}
route('PUT', '/api/courses/:cid/zoom/:zid', async (req, url, p, res, ctx) => {
  const z = cleanZoom(await json(req));
  if (!isMsgId(p.zid)) { // a link from before sharing, kept on the person's own account
    return update(ctx, (s) => {
      const it = (s.user.zoomLinks?.[p.cid] || []).find((x) => x.id === p.zid);
      if (!it) throw Object.assign(new Error('הקישור לא נמצא.'), { status: 404, code: 'nozoom' });
      Object.assign(it, z, { label: z.label ?? it.label ?? null });
    });
  }
  const e = await zoomEntry(ctx, p.cid, p.zid);
  await zoomBox().logAdd(e.id, { ...e, ...z, label: z.label ?? e.label ?? null }); // the edit form does not show the label: it stays
  await zoomAll(true);
  return publicState(await ctx.store.load(), ctx);
});
route('DELETE', '/api/courses/:cid/zoom/:zid', async (req, url, p, res, ctx) => {
  if (!isMsgId(p.zid)) return update(ctx, (s) => { if (s.user.zoomLinks?.[p.cid]) s.user.zoomLinks[p.cid] = s.user.zoomLinks[p.cid].filter((x) => x.id !== p.zid); });
  const e = await zoomEntry(ctx, p.cid, p.zid);
  await zoomBox().logDel(e.id);
  await zoomAll(true);
  return publicState(await ctx.store.load(), ctx);
});
route('PUT', '/api/courses/:cid', async (req, url, p, res, ctx) => {
  const body = await json(req);
  return update(ctx, (s) => { s.user.courseSettings[p.cid] = { ...s.user.courseSettings[p.cid], ...body }; });
});

// The priority list (Friend B's feedback, 2026-12-01): tasks pinned to the top of היום, in the person's own order, with or
// without a due date. user.priority holds task ids; a pin on a task that is gone is dropped when the list is next saved.
function setPinned(s, tid, on) {
  const list = (s.user.priority ||= []).filter((x) => x !== tid);
  if (on) list.push(tid);
  s.user.priority = list;
}
route('PUT', '/api/priority', async (req, url, p, res, ctx) => {
  const { ids } = await json(req);
  if (!Array.isArray(ids) || ids.length > 500 || !ids.every((x) => typeof x === 'string')) throw Object.assign(new Error('רשימה לא תקינה.'), { status: 400 });
  return update(ctx, (s) => {
    const have = new Set(mergedTasks(s).map((t) => t.id));
    const old = (s.user.priority || []).filter((x) => have.has(x));
    const keep = new Set(old); // only reorders: what was not pinned is not pinned by this
    const next = [...new Set(ids)].filter((x) => keep.has(x));
    s.user.priority = [...next, ...old.filter((x) => !next.includes(x))];
  });
});

// ---------- handing in homework from the app (docs/submit.md, owner 2026-12-04: "let me publish homework straight from
// moodle+ instead of going in the moodle site every time") ----------
// The same three steps the Moodle app takes, with the person's own token: files go to their draft area
// (webservice/upload.php), mod_assign_save_submission attaches them (and any online text), and where the assignment
// keeps drafts, mod_assign_submit_for_grading hands it in. The browser never sees the token: files pass through here,
// one request each (Vercel takes up to ~4.5 MB a request). Only the person's own assignments, from their last sync.
const subErr = (msg, status = 400, code = 'submit') => Object.assign(new Error(msg), { status, code });
async function assignOf(ctx, aid) {
  const s = await ctx.store.load();
  const t = /^\d{1,10}$/.test(aid) ? (s.moodle.tasks || []).find((x) => x.kind === 'assign' && String(x.moodleId) === aid) : null;
  if (!t) throw subErr('המטלה לא נמצאה. אולי צריך לסנכרן.', 404, 'noassign');
  if (!s.connection) throw subErr('אין חיבור ל־Moodle.', 400, 'notconnected');
  return { s, t, client: clientFor(s.connection) };
}
const typeOk = (types, name) => {
  const list = String(types || '').split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter((x) => x.startsWith('.'));
  return !list.length || list.some((ext) => name.toLowerCase().endsWith(ext));
};
const subFileName = (v) => String(v || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim().slice(0, 180);
route('GET', '/api/assign/:aid', async (req, url, p, res, ctx) => {
  const { t, client } = await assignOf(ctx, p.aid);
  const sub = submissionOut(await client.call('mod_assign_get_submission_status', { assignid: Number(p.aid) }));
  // Their files open through /api/file, like the course materials (the token stays here).
  return { rules: t.submit || null, submission: { ...sub, files: sub.files.map(({ fileurl, ...f }) => ({ ...f, fileurl })) } };
});
// One file into the draft area: the body is the file; ?name=, and ?item= to join the files already sent.
route('POST', '/api/assign/:aid/files', async (req, url, p, res, ctx) => {
  const { t, client } = await assignOf(ctx, p.aid);
  const rules = t.submit || {};
  if (rules.file === false) throw subErr('המטלה הזאת לא מקבלת קבצים.');
  const name = subFileName(url.searchParams.get('name'));
  if (!name) throw subErr('לקובץ אין שם.');
  if (!typeOk(rules.types, name)) throw subErr(`המטלה מקבלת רק ${rules.types}.`, 400, 'badtype');
  const buf = await readBody(req, getStore().maxUpload);
  if (!buf.length) throw subErr('הקובץ ריק.');
  if (rules.maxBytes && buf.length > rules.maxBytes) throw subErr('הקובץ גדול ממה שהמטלה מקבלת.', 413, 'toobig');
  const item = Number(url.searchParams.get('item')) || 0;
  const itemid = await client.upload([{ buf, name, type: String(req.headers['content-type'] || '').split(';')[0] }], item);
  return { itemid };
});
// Attach and hand in. { itemid?, keep?: [filename], text?, final?, accept?, removeAll? }. Moodle replaces the whole set
// of files on each save, so `keep` (files already handed in that stay) are copied into the new draft first; the app
// sends every current file the person did not remove.
route('POST', '/api/assign/:aid/save', async (req, url, p, res, ctx) => {
  const { t, client } = await assignOf(ctx, p.aid);
  const rules = t.submit || submitRules({});
  const b = await json(req);
  const aid = Number(p.aid);
  let itemid = Number(b.itemid) || 0;
  const keep = Array.isArray(b.keep) ? b.keep.map(String).slice(0, 20) : [];
  const t0 = Date.now();
  try {
    if (keep.length) {
      const now = submissionOut(await client.call('mod_assign_get_submission_status', { assignid: aid }));
      for (const f of now.files.filter((x) => keep.includes(x.filename))) {
        const r = await client.fetch(client.fileUrl(f.fileurl), { signal: AbortSignal.timeout(60_000) });
        if (!r.ok) throw subErr(`לא הצלחנו לשמור את ${f.filename} שכבר הוגש.`, 502);
        itemid = await client.upload([{ buf: Buffer.from(await r.arrayBuffer()), name: f.filename, type: f.mimetype }], itemid);
      }
    }
    // Nothing new (only "submit for grading" of a draft): no save, which would replace the files with an empty set.
    const text = rules.text && typeof b.text === 'string';
    if (itemid || text || b.removeAll) {
      const plugindata = {};
      // The files are the whole set from now on: the new ones plus the kept ones (none at all: an empty draft area).
      if (rules.file !== false) plugindata.files_filemanager = itemid || (await client.call('core_files_get_unused_draft_itemid')).itemid;
      if (text) {
        const draft = (await client.call('core_files_get_unused_draft_itemid')).itemid;
        plugindata.onlinetext_editor = { text: b.text.slice(0, 100_000).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\n/g, '<br>'), format: 1, itemid: draft };
      }
      const warn = await client.call('mod_assign_save_submission', { assignmentid: aid, plugindata });
      if (Array.isArray(warn) && warn.length) throw subErr(`Moodle לא שמר את ההגשה: ${warn.map((w) => w.message).join(' ')}`, 422, 'moodle');
    } else if (!b.final) throw subErr('לא נבחר קובץ.', 400, 'nothing');
    if (b.final && rules.drafts) {
      if (rules.statement && !b.accept) throw subErr('צריך לאשר את הצהרת ההגשה.', 400, 'statement');
      const w2 = await client.call('mod_assign_submit_for_grading', { assignmentid: aid, acceptsubmissionstatement: b.accept ? 1 : 0 });
      if (Array.isArray(w2) && w2.length) throw subErr(`Moodle לא קיבל את ההגשה: ${w2.map((w) => w.message).join(' ')}`, 422, 'moodle');
    }
    const sub = submissionOut(await client.call('mod_assign_get_submission_status', { assignid: aid }));
    const st = await ctx.store.update((s) => { const x = (s.moodle.tasks || []).find((y) => y.id === t.id); if (x) x.submitted = sub.status === 'submitted'; });
    if (ctx.uid !== DEMO_UID) await note({ t: 'submit', uid: ctx.uid, ok: true, why: sub.status, ms: Date.now() - t0 });
    return { submission: sub, state: publicState(st, ctx) };
  } catch (e) {
    if (ctx.uid !== DEMO_UID) await note({ t: 'submit', uid: ctx.uid, ok: false, ms: Date.now() - t0, msg: e.message });
    throw e;
  }
});

// Several homework sheets marked done (or not) at once: "סימון הכול כבוצע" for a course (lib/practice.js).
route('POST', '/api/practice/done', async (req, url, p, res, ctx) => {
  const { ids, done } = await json(req);
  if (!Array.isArray(ids) || ids.length > 300 || ids.some((x) => typeof x !== 'string' || !/^prac-\d+(-\d+)?$/.test(x))) throw Object.assign(new Error('בקשה לא תקינה'), { status: 400 });
  return update(ctx, (s) => { for (const id of ids) s.user.taskOverrides[id] = { ...s.user.taskOverrides[id], done: !!done }; });
});
route('PUT', '/api/tasks/:tid', async (req, url, p, res, ctx) => {
  const { due, resetDue, dueBase, pinned, ...body } = await json(req);
  return update(ctx, (s) => {
    if (pinned !== undefined) {
      if (!mergedTasks(s).some((t) => t.id === p.tid)) throw Object.assign(new Error('המשימה לא נמצאה.'), { status: 404 });
      setPinned(s, p.tid, !!pinned);
    }
    const custom = s.user.customTasks.find((t) => t.id === p.tid);
    if (custom) { Object.assign(custom, body, due !== undefined ? { due: due === null ? null : cleanDue(due) } : {}); return; }
    if (!Object.keys(body).length && due === undefined && !resetDue) return;
    const o = { ...s.user.taskOverrides[p.tid], ...body };
    if (resetDue) { delete o.due; delete o.dueBase; }
    else if (due !== undefined) {
      const t = s.moodle.tasks.find((x) => x.id === p.tid);
      if (!t) throw Object.assign(new Error('המשימה לא נמצאה.'), { status: 404 });
      Object.assign(o, { due: cleanDue(due), dueBase: t.due ?? null });
    }
    s.user.taskOverrides[p.tid] = o;
  });
});
route('POST', '/api/tasks', async (req, url, p, res, ctx) => {
  const b = await json(req);
  const title = String(b.title || '').trim().slice(0, 300);
  if (!title) throw Object.assign(new Error('למשימה צריך שם.'), { status: 400 });
  // A due date is optional (Friend B, 2026-12-01): without one the task is not planned, it waits in the lists (and in the
  // priority list when pinned) until it gets one.
  const due = b.due == null || b.due === '' ? null : cleanDue(b.due);
  return update(ctx, (s) => {
    const tid = `custom-${id()}`;
    s.user.customTasks.push({ id: tid, title, courseId: b.courseId ?? null, due, estimateMin: b.estimateMin ?? null, description: b.description || '', done: false });
    if (b.pin) setPinned(s, tid, true);
  });
});
route('DELETE', '/api/tasks/:tid', (req, url, p, res, ctx) => update(ctx, (s) => {
  s.user.customTasks = s.user.customTasks.filter((t) => t.id !== p.tid);
  setPinned(s, p.tid, false);
}));

function crud(collection, required) {
  route('POST', `/api/${collection}`, async (req, url, p, res, ctx) => {
    const b = await json(req);
    for (const f of required) if (b[f] === undefined || b[f] === '') throw Object.assign(new Error(`חסר שדה: ${f}`), { status: 400 });
    return update(ctx, (s) => { s.user[collection].push({ ...b, id: id() }); });
  });
  route('PUT', `/api/${collection}/:xid`, async (req, url, p, res, ctx) => {
    const b = await json(req);
    return update(ctx, (s) => { const x = s.user[collection].find((e) => e.id === p.xid); if (x) Object.assign(x, b, { id: x.id }); });
  });
  route('DELETE', `/api/${collection}/:xid`, (req, url, p, res, ctx) => update(ctx, (s) => { s.user[collection] = s.user[collection].filter((e) => e.id !== p.xid); }));
}
crud('timetable', ['day', 'start', 'end']);
crud('exams', ['date']);

// My own blocks on a day ("+" on today's schedule). The planner treats them as busy time.
function dayPlanFields(b, partial = false) {
  const out = {};
  if ('title' in b || !partial) { const t = String(b.title || '').trim().slice(0, 200); if (!t) throw Object.assign(new Error('צריך לכתוב מה מתכננים.'), { status: 400 }); out.title = t; }
  if ('start' in b || !partial) out.start = Number(b.start);
  if ('end' in b || !partial) out.end = Number(b.end);
  if ('courseId' in b) out.courseId = b.courseId == null || b.courseId === '' ? null : Number(b.courseId);
  if ('done' in b && !('occ' in b)) out.done = !!b.done;
  // owner, 2026-12-02: weekly items, and sessions placed for a homework or an exam (docs/timetable.md)
  if ('weekly' in b) out.weekly = !!b.weekly;
  if ('refId' in b) out.refId = b.refId == null || b.refId === '' ? null : String(b.refId).slice(0, 100);
  if ('kind' in b) {
    if (b.kind != null && b.kind !== 'task' && b.kind !== 'exam') throw Object.assign(new Error('סוג לא מוכר.'), { status: 400 });
    out.kind = b.kind ?? null;
  }
  for (const k of ['skip', 'occ']) {
    if (k in b && !DATE_RE.test(String(b[k]))) throw Object.assign(new Error('תאריך לא תקין.'), { status: 400 });
  }
  return out;
}
function checkSpan(p) {
  if (!Number.isFinite(p.start) || !Number.isFinite(p.end) || p.end <= p.start || p.end - p.start > DAY) throw Object.assign(new Error('שעת הסיום צריכה להיות אחרי שעת ההתחלה.'), { status: 400 });
}
route('POST', '/api/dayPlans', async (req, url, p, res, ctx) => {
  const plan = { courseId: null, done: false, ...dayPlanFields(await json(req)) };
  checkSpan(plan);
  return update(ctx, (s) => { (s.user.dayPlans ||= []).push({ ...plan, id: id() }); });
});
route('PUT', '/api/dayPlans/:xid', async (req, url, p, res, ctx) => {
  const body = await json(req);
  const b = dayPlanFields(body, true);
  return update(ctx, (s) => {
    const x = (s.user.dayPlans || []).find((e) => e.id === p.xid);
    if (!x) return;
    checkSpan({ ...x, ...b });
    Object.assign(x, b);
    if (body.skip) x.skip = [...new Set([...(x.skip || []), body.skip])];
    if (body.occ) x.doneOn = body.done ? [...new Set([...(x.doneOn || []), body.occ])] : (x.doneOn || []).filter((d) => d !== body.occ);
  });
});
route('DELETE', '/api/dayPlans/:xid', (req, url, p, res, ctx) => update(ctx, (s) => { s.user.dayPlans = (s.user.dayPlans || []).filter((e) => e.id !== p.xid); }));

route('POST', '/api/timetable/import', async (req, url, p, res, ctx) => {
  const { items } = await json(req);
  return update(ctx, (s) => { for (const it of items || []) s.user.timetable.push({ ...it, id: id(), fromMoodle: true }); });
});
// Schedules: create (blank), rename / replace classes, delete, apply (make it drive the app).
route('POST', '/api/schedules', async (req, url, p, res, ctx) => {
  const b = await json(req);
  let createdId = null;
  const st = await update(ctx, (s) => {
    ensureSchedules(s);
    if (s.user.schedules.length >= MAX_SCHEDULES) throw schedErr(`אפשר לשמור עד ${MAX_SCHEDULES} מערכות.`);
    createdId = `s-${id()}`;
    s.user.schedules.push({ id: createdId, name: scheduleName(b.name, s), entries: b.entries ? cleanEntries(b.entries) : [], created: Date.now() });
  });
  return { ...st, createdId };
});
route('PUT', '/api/schedules/:sid', async (req, url, p, res, ctx) => {
  const b = await json(req);
  return update(ctx, (s) => {
    ensureSchedules(s);
    const x = s.user.schedules.find((y) => y.id === p.sid);
    if (!x) throw schedErr('המערכת לא נמצאה.', 404);
    if ('name' in b) x.name = scheduleName(b.name, s, x.id);
    if ('entries' in b) {
      const list = cleanEntries(b.entries);
      if (x.id === s.user.activeSchedule) s.user.timetable = list; else x.entries = list;
    }
  });
});
route('DELETE', '/api/schedules/:sid', (req, url, p, res, ctx) => update(ctx, (s) => {
  ensureSchedules(s);
  if (p.sid === s.user.activeSchedule) throw schedErr('אי אפשר למחוק את המערכת הפעילה. קודם מחילים מערכת אחרת.');
  s.user.schedules = s.user.schedules.filter((y) => y.id !== p.sid);
}));
route('POST', '/api/schedules/:sid/apply', (req, url, p, res, ctx) => update(ctx, (s) => {
  ensureSchedules(s);
  const next = s.user.schedules.find((y) => y.id === p.sid);
  if (!next) throw schedErr('המערכת לא נמצאה.', 404);
  if (next.id === s.user.activeSchedule) return;
  const cur = s.user.schedules.find((y) => y.id === s.user.activeSchedule);
  cur.entries = s.user.timetable;
  s.user.timetable = next.entries || [];
  next.entries = null;
  s.user.activeSchedule = next.id;
}));

// University course catalogue (TAU, via Arazim): ?q= → matching courses; ?code= → all lessons of one course.
route('GET', '/api/catalog', async (req, url, p, res, ctx) => {
  const c = await catalog();
  const code = url.searchParams.get('code');
  if (code) return { lessons: courseLessons(c.lessons, code), current: c.current };
  return { courses: searchCourses(c.lessons, url.searchParams.get('q')), semesters: c.semesters, current: c.current };
});

// A course's essentials for the (i) on קורסים (lib/syllabus.js, docs/syllabus.md): the university's syllabus page and the
// Arazim catalogue, for one of the person's own Moodle courses.
let syllabusFetch = (u, o) => fetch(u, o);
export function _setSyllabusFetch(f) { syllabusFetch = f || ((u, o) => fetch(u, o)); }
route('GET', '/api/courses/:cid/info', async (req, url, p, res, ctx) => {
  const s = await ctx.store.load();
  const c = s.moodle.courses.find((x) => String(x.id) === p.cid);
  if (!c) throw Object.assign(new Error('הקורס לא נמצא.'), { status: 404 });
  const info = await courseInfo(c, syllabusFetch);
  if (!info) throw Object.assign(new Error('זה לא קורס עם מספר קורס של האוניברסיטה.'), { status: 404 });
  return info;
});

// תרשים התקדמות (docs/progress.md): each course's topics, ticked off by the person. The list is theirs (user.progress);
// /topics only suggests one to start from: the syllabus's numbered content, else the names of Moodle's topics.
const GENERIC_SEC = /^(general|כללי|הודעות|מבוא לקורס|תכנית הקורס|סילבוס|מידע כללי|news|announcements|topic \d+|נושא \d+)$/i;
route('GET', '/api/courses/:cid/topics', async (req, url, p, res, ctx) => {
  const s = await ctx.store.load();
  const c = s.moodle.courses.find((x) => String(x.id) === p.cid);
  if (!c) throw Object.assign(new Error('הקורס לא נמצא.'), { status: 404 });
  const info = tauCode(c.shortname) ? await courseInfo(c, syllabusFetch).catch(() => null) : null;
  const fromSyl = topicsFrom(info?.syllabus?.content);
  if (fromSyl.length) return { from: 'syllabus', topics: fromSyl };
  if (url.searchParams.get('only') === 'syllabus') return { from: null, topics: [] }; // filling in on its own: the syllabus or nothing
  const secs = (s.moodle.contents[c.id] || []).slice(1).map((x) => String(x.name || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((n) => n && !GENERIC_SEC.test(n)).slice(0, 60).map((n) => n.slice(0, 200));
  return { from: secs.length ? 'moodle' : null, topics: secs };
});
// ללמוד (docs/learn.md): which study questions the person has solved and which lessons they marked as understood.
// user.learn = { "<course>:<key>": 1 }; the content itself is static (public/learn/), only this mark is theirs.
const LEARN_KEY = /^[a-z]{2,12}:[A-Za-z0-9_.:-]{1,48}$/;
route('PUT', '/api/learn', async (req, url, p, res, ctx) => {
  const b = await json(req);
  const keys = (Array.isArray(b?.keys) ? b.keys : [b?.k]).map(String);
  if (!keys.length || keys.length > 50 || keys.some((k) => !LEARN_KEY.test(k))) throw Object.assign(new Error('סימון לא תקין.'), { status: 400 });
  return update(ctx, (s) => {
    s.user.learn ||= {};
    for (const k of keys) if (b.on === false) delete s.user.learn[k]; else s.user.learn[k] = 1;
    if (Object.keys(s.user.learn).length > 6000) throw Object.assign(new Error('יותר מדי סימונים.'), { status: 400 });
  });
});
route('PUT', '/api/progress/:cid', async (req, url, p, res, ctx) => {
  const b = await json(req);
  if (!Array.isArray(b.topics) || b.topics.length > 80) throw Object.assign(new Error('רשימת נושאים לא תקינה.'), { status: 400 });
  const seen = new Set();
  const topics = b.topics.map((x) => ({ id: /^[a-z0-9]{1,24}$/i.test(String(x?.id || '')) ? String(x.id) : id(), t: String(x?.t || '').trim().slice(0, 200), done: !!x?.done,
    ...(Number.isInteger(x?.w) && x.w > 0 && x.w <= 60 ? { w: x.w } : {}) })) // w: the study week a topic belongs to (docs/learn.md)
    .filter((x) => x.t && !seen.has(x.id) && seen.add(x.id));
  return update(ctx, (s) => {
    if (!s.moodle.courses.some((x) => String(x.id) === p.cid)) throw Object.assign(new Error('הקורס לא נמצא.'), { status: 404 });
    s.user.progress ||= {};
    s.user.progress[p.cid] = topics; // [] = cleared on purpose: the screen does not fill it from the syllabus again
  });
});

// ---------- shared summaries (lib/sums.js, docs/summaries.md) ----------
// Summaries people share per course, seen by everyone enrolled in that course (the course is in their own Moodle data).
// Like the chat it is a shared log, store.shared('sums'), one entry per file: { id, cid, uid, by, title, name, size,
// type, kind, parts, got, at, pending }, the file in PART-sized pieces "<id>p<i>". Who shared it is always the session.
const sumsBox = () => getStore().shared('sums');
let sumsBudget = SUMS_BUDGET;
export const _setSumsBudget = (n) => { sumsBudget = n || SUMS_BUDGET; };
const sumErr = (msg, status, code) => Object.assign(new Error(msg), { status, code });
async function sumCourse(ctx, cid) {
  const s = await ctx.store.load();
  if (!s.moodle.courses.some((x) => String(x.id) === String(cid))) throw sumErr('הקורס לא נמצא.', 404, 'nocourse');
  return s;
}
async function sumDrop(box, e) {
  for (let i = 0; i < (e.parts || 0); i++) await box.delFile(`${e.id}p${i}`).catch(() => {});
  await box.logDel(e.id);
}
/** Every entry, after removing uploads that were left half way for over an hour. */
async function sumsAll(box) {
  const out = [];
  for (const e of await box.logList()) {
    if (e.pending && Date.now() - e.at > PENDING_TTL) await sumDrop(box, e).catch(() => {}); else out.push(e);
  }
  return out;
}
route('GET', '/api/courses/:cid/sums', async (req, url, p, res, ctx) => {
  await sumCourse(ctx, p.cid);
  const all = await sumsAll(sumsBox());
  return {
    sums: all.filter((e) => !e.pending && e.cid === String(p.cid)).sort((a, b) => b.at - a.at).map((e) => sumOut(e, ctx.uid, ownerUid())),
    used: usedBytes(all), budget: sumsBudget, max: SUM_MAX,
  };
});
// Starting an upload: its name, title and size. The answer says how to send it (PUT the pieces in order).
route('POST', '/api/courses/:cid/sums', async (req, url, p, res, ctx) => {
  if (ctx.uid === DEMO_UID) throw sumErr('בהדגמה אי אפשר לשתף סיכומים.', 403, 'demo');
  const s = await sumCourse(ctx, p.cid);
  const by = s.moodle.user?.fullname;
  if (!by) throw sumErr('כדי לשתף צריך להיות מחוברים ל־Moodle.', 403, 'noname');
  const b = await json(req);
  const size = Number(b?.size);
  if (!Number.isInteger(size) || size < 4) throw sumErr('קובץ ריק.', 400, 'badsize');
  if (size > SUM_MAX) throw sumErr(`אפשר לשתף קובץ של עד ${SUM_MAX / 1e6} MB.`, 413, 'toobig');
  const box = sumsBox();
  const all = await sumsAll(box);
  if (usedBytes(all) + size > sumsBudget) throw sumErr('המקום לסיכומים באפליקציה מלא. אפשר למחוק סיכום ישן, או לשתף קישור לדרייב.', 507, 'full');
  if (all.filter((e) => e.uid === ctx.uid && e.pending).length >= 3) throw sumErr('יש כבר העלאות בדרך. אפשר לנסות שוב בעוד רגע.', 429, 'busy');
  const name = cleanName(b?.name);
  const e = { id: newId(), cid: String(p.cid), uid: ctx.uid, by, title: cleanTitle(b?.title, name), name, size, type: null, kind: null, parts: partsOf(size), got: 0, at: Date.now(), pending: true };
  await box.logAdd(e.id, e);
  return { id: e.id, part: PART, parts: e.parts };
});
route('PUT', '/api/courses/:cid/sums/:sid/:i', async (req, url, p, res, ctx) => {
  const box = sumsBox();
  const e = isMsgId(p.sid) ? await box.logGet(p.sid) : null;
  if (!e || !e.pending || e.uid !== ctx.uid || e.cid !== String(p.cid)) throw sumErr('ההעלאה לא נמצאה.', 404, 'noupload');
  const i = Number(p.i);
  if (i !== e.got) throw sumErr('חלק לא בסדר.', 409, 'order');
  const buf = await readBody(req, PART);
  const want = i < e.parts - 1 ? PART : e.size - PART * (e.parts - 1);
  if (buf.length !== want) { await sumDrop(box, e); throw sumErr('הקובץ הגיע חלקי. אפשר לנסות שוב.', 400, 'badpart'); }
  if (i === 0) {
    const what = sniffSummary(buf, e.name);
    if (!what) { await sumDrop(box, e); throw sumErr('אפשר לשתף PDF, תמונה, Word, PowerPoint או Excel.', 415, 'badtype'); }
    Object.assign(e, { type: what.type, kind: what.kind });
  }
  await box.putFile(`${e.id}p${i}`, buf);
  e.got = i + 1;
  if (e.got === e.parts) { e.pending = false; e.at = Date.now(); }
  await box.logAdd(e.id, e);
  return e.pending ? { done: false, got: e.got } : { done: true, sum: sumOut(e, ctx.uid, ownerUid()) };
});
route('GET', '/api/courses/:cid/sums/:sid', async (req, url, p, res, ctx) => {
  await sumCourse(ctx, p.cid);
  const box = sumsBox();
  const e = isMsgId(p.sid) ? await box.logGet(p.sid) : null;
  if (!e || e.pending || e.cid !== String(p.cid)) return send(res, 404, { error: 'לא נמצא' });
  const inline = e.kind === 'pdf' || e.kind === 'image';
  res.writeHead(200, {
    'content-type': e.type, 'content-length': e.size, 'cache-control': 'private, max-age=86400',
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox",
    'content-disposition': `${inline && !url.searchParams.get('download') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(e.name)}`,
  });
  for (let i = 0; i < e.parts; i++) {
    const part = await box.getFile(`${e.id}p${i}`);
    if (!part) break; // a piece went missing: the length tells the browser it is cut short
    res.write(part);
  }
  res.end();
});
route('DELETE', '/api/courses/:cid/sums/:sid', async (req, url, p, res, ctx) => {
  const box = sumsBox();
  const e = isMsgId(p.sid) ? await box.logGet(p.sid) : null;
  if (!e || e.cid !== String(p.cid)) throw sumErr('הסיכום לא נמצא.', 404, 'gone');
  if (e.uid !== ctx.uid && ctx.uid !== ownerUid()) throw sumErr('אפשר למחוק רק סיכומים ששיתפת.', 403, 'notyours');
  await sumDrop(box, e);
  return { ok: true };
});

// University Gmail (OAuth, read-only). The callback is public: the one-time `state` ("<uid>.<random>", stored in that
// person's data when they pressed "connect", valid 10 minutes) is what ties it to them. This matters on iPhone, where a
// home-screen app and Safari don't share cookies, so the return from Google may arrive without the session cookie.
const originOf = (req) => `${isHttps(req) ? 'https' : 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}`;
const gmailRedirect = (req) => process.env.GOOGLE_REDIRECT_URI || `${originOf(req)}/api/gmail/callback`;
const toSettings = (res, q) => send(res, 302, '', { location: `/#/settings?gmail=${encodeURIComponent(q)}` });
route('GET', '/api/gmail/connect', async (req, url, p, res, ctx) => {
  if (!gmailOffered(ctx)) return toSettings(res, 'notconfigured');
  const state = `${ctx.uid}.${crypto.randomBytes(24).toString('hex')}`;
  await ctx.store.update((s) => { s.gmailPending = { state, exp: Date.now() + 10 * 60_000 }; });
  send(res, 302, '', { location: authUrl({ redirectUri: gmailRedirect(req), state, loginHint: url.searchParams.get('hint') || undefined }) });
});
route('GET', '/api/gmail/callback', async (req, url, p, res) => {
  if (url.searchParams.get('error')) return toSettings(res, 'denied');
  const uid = String(url.searchParams.get('state') || '').split('.')[0];
  if (!isUid(uid) || uid !== ownerUid()) return toSettings(res, 'state');
  const ctx = { uid, store: await userStore(getStore(), uid) }; // whose it is; proven by the secret half of `state` below
  const s = await ctx.store.load();
  const pend = s.gmailPending;
  const got = Buffer.from(String(url.searchParams.get('state') || ''));
  const want = Buffer.from(String(pend?.state || ''));
  if (!pend || pend.exp < Date.now() || got.length !== want.length || !crypto.timingSafeEqual(got, want)) return toSettings(res, 'state');
  try {
    const r = await exchangeCode(String(url.searchParams.get('code') || ''), gmailRedirect(req));
    const old = s.gmail?.refreshToken;
    await ctx.store.update((x) => { x.gmail = { email: r.email, refreshToken: r.refreshToken, connectedAt: Date.now(), messages: [], error: null }; delete x.gmailPending; });
    if (old && old !== r.refreshToken) await revoke(old);
    await syncGmail(ctx.store);
    return toSettings(res, 'ok');
  } catch (e) {
    await ctx.store.update((x) => { delete x.gmailPending; });
    return toSettings(res, e.code || 'error');
  }
}, { public: true });
route('POST', '/api/gmail/disconnect', async (req, url, p, res, ctx) => {
  const s = await ctx.store.load();
  if (s.gmail?.refreshToken) await revoke(s.gmail.refreshToken);
  return update(ctx, (x) => { x.gmail = null; });
});
route('POST', '/api/gmail/sync', async (req, url, p, res, ctx) => publicState(await syncGmail(ctx.store), ctx));

// ---------- library study rooms (lib/library.js, docs/library.md) ----------
// Weekly rules and one-off bookings live in user.library; the hourly trigger (/api/cron/library) does the booking.
const libErr = (msg, status = 400) => Object.assign(new Error(msg), { status });
/** After a change: book right away whatever the 7-day rule already allows. Site trouble never fails the request. */
async function libraryAfterChange(ctx) {
  shareLive.delete(ctx.uid); // friends this person shares with see the change at once (on this server)
  const creds = libraryCreds(ctx.uid, await ctx.store.load());
  if (creds) await libRun({ store: ctx.store, makeClient: libClient(creds), timed: false }).catch((e) => console.warn('library:', e.message));
  await pushNow(ctx.store, { quiet: true }); // they are looking at it: remembered as told, not pushed
  return publicState(await ctx.store.load(), ctx);
}
// The library allows one booking a day, so one weekly rule a weekday (a second one could never be booked; it only made copies).
const DAY_HE = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const sameDayRule = (day) => `כבר יש הזמנה קבועה ליום ${DAY_HE[day]}. הספרייה מאפשרת הזמנה אחת ביום, אז משנים את הקיימת.`;
const dropUnbooked = (lib, ruleId) => { lib.bookings = lib.bookings.filter((b) => !(b.ruleId === ruleId && !b.ref && (b.status === 'waiting' || b.status === 'trying'))); };

route('GET', '/api/library/availability', async (req, url, p, res, ctx) => {
  const date = String(url.searchParams.get('date') || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw libErr('תאריך לא תקין.');
  return { date, taken: busyHours(await fetchBusy(date), date) };
});
route('POST', '/api/library/rules', async (req, url, p, res, ctx) => {
  const r = cleanRule(await json(req));
  await ctx.store.update((s) => {
    const lib = getLib(s);
    if (lib.rules.length >= 10) throw libErr('אפשר לשמור עד 10 הזמנות קבועות.');
    if (lib.rules.some((x) => x.day === r.day)) throw libErr(sameDayRule(r.day));
    lib.rules.push({ id: id(), ...r, created: Date.now() });
    ensureInstances(lib);
  });
  return libraryAfterChange(ctx);
});
route('PUT', '/api/library/rules/:rid', async (req, url, p, res, ctx) => {
  const body = await json(req);
  await ctx.store.update((s) => {
    const lib = getLib(s);
    const r = lib.rules.find((x) => x.id === p.rid);
    if (!r) throw libErr('ההזמנה הקבועה לא נמצאה.', 404);
    const next = cleanRule({ ...r, ...body });
    if (lib.rules.some((x) => x.id !== r.id && x.day === next.day)) throw libErr(sameDayRule(next.day));
    Object.assign(r, next);
    dropUnbooked(lib, r.id); // the coming weeks are rebuilt from the new rule (weeks already booked stay as they are)
    ensureInstances(lib);
  });
  return libraryAfterChange(ctx);
});
route('DELETE', '/api/library/rules/:rid', (req, url, p, res, ctx) => update(ctx, (s) => {
  const lib = getLib(s);
  lib.rules = lib.rules.filter((x) => x.id !== p.rid);
  dropUnbooked(lib, p.rid);
  lib.bookings = lib.bookings.filter((b) => !(b.ruleId === p.rid && b.status === 'skipped'));
  for (const b of lib.bookings) if (b.ruleId === p.rid) b.ruleId = null; // booked weeks stay, as one-off bookings
}));
route('POST', '/api/library/bookings', async (req, url, p, res, ctx) => {
  const b = cleanBooking(await json(req));
  await ctx.store.update((s) => {
    const lib = getLib(s);
    if (lib.bookings.some((x) => x.date === b.date && LIB_LIVE.has(x.status))) throw libErr('כבר יש הזמנה ליום הזה. הספרייה מאפשרת הזמנה אחת ביום.');
    lib.bookings.push({ id: id(), ruleId: null, ...b, status: 'waiting', createdAt: Date.now() });
    ensureInstances(lib);
  });
  return libraryAfterChange(ctx);
});
// Adjust one week (hours / rooms) before it is booked, or bring back a skipped week.
route('PUT', '/api/library/bookings/:bid', async (req, url, p, res, ctx) => {
  const body = await json(req);
  await ctx.store.update((s) => {
    const lib = getLib(s);
    const b = lib.bookings.find((x) => x.id === p.bid);
    if (!b) throw libErr('ההזמנה לא נמצאה.', 404);
    if (b.ref) throw libErr('ההזמנה כבר בוצעה בספרייה. כדי לשנות אותה מבטלים ומוסיפים חדשה.');
    if (body.restore) { if (b.status === 'skipped' || b.status === 'failed') Object.assign(b, { status: 'waiting', note: '' }); return; }
    Object.assign(b, cleanBooking({ ...b, ...body, date: b.date }), { status: 'waiting', note: '', custom: true });
  });
  return libraryAfterChange(ctx);
});
route('DELETE', '/api/library/bookings/:bid', async (req, url, p, res, ctx) => (shareLive.delete(ctx.uid), publicState(await cancelBooking({ store: ctx.store, id: p.bid, makeClient: libClient(libraryCreds(ctx.uid, await ctx.store.load())), ...(libEnv.clock ? { clock: libEnv.clock } : {}) }), ctx)));
// The person's own library login. The password goes one way: in, sealed, and never out again.
route('PUT', '/api/library/account', async (req, url, p, res, ctx) => {
  if (ctx.uid === DEMO_UID) throw Object.assign(libErr('בנתוני ההדגמה אין הזמנת חדרים.'), { code: 'nokey' });
  if (!sealReady()) throw Object.assign(libErr('השרת הזה עוד לא יכול לשמור פרטי התחברות לספרייה.'), { code: 'nokey' });
  const b = await json(req);
  const user = String(b.user ?? '').trim();
  const password = String(b.password ?? '');
  if (!user || !password || user.length > 200 || password.length > 200) throw Object.assign(libErr('צריך שם משתמש וסיסמה של האוניברסיטה.'), { code: 'badinput' });
  try { await libClient({ user, password })().login(); } catch (e) { // check it at the library before keeping it
    if (e instanceof LibraryError && e.code === 'login') throw Object.assign(libErr('הספרייה לא קיבלה את שם המשתמש והסיסמה. כדאי לבדוק ולנסות שוב.'), { code: 'badlogin' });
    throw Object.assign(libErr('אי אפשר להגיע לאתר הספרייה כרגע, אז הפרטים לא נשמרו. כדאי לנסות שוב בעוד כמה דקות.', 502), { code: 'libdown' });
  }
  await ctx.store.update((s) => { s.libraryCred = { user, enc: seal(password), savedAt: Date.now() }; getLib(s).lastError = null; });
  await getStore().putUser(ctx.uid, { hasLibrary: true });
  return libraryAfterChange(ctx);
});
route('DELETE', '/api/library/account', async (req, url, p, res, ctx) => {
  const st = await update(ctx, (s) => { s.libraryCred = null; });
  if (ctx.uid !== DEMO_UID) await getStore().putUser(ctx.uid, { hasLibrary: false });
  return st;
});
route('POST', '/api/library/check', async (req, url, p, res, ctx) => {
  if (!libraryCreds(ctx.uid, await ctx.store.load())) throw libErr('פרטי ההתחברות לספרייה עוד לא הוגדרו.');
  return libraryAfterChange(ctx);
});
// ---------- sharing library bookings with friends (lib/libshare.js, docs/library-share.md) ----------
// Mutual (owner 2026-12-14: "one sharing request; when the friend approves, both see each other's bookings"). Someone
// asks; the friend approves (a button in הודעות and on the card in your chat together) or declines; from then on both
// see each other's coming bookings, until either stops. Nothing is shared without both saying yes.
//   requests  store.shared('libreqs'):   { id, from, fromName, to, toName, at }
//   pairs     store.shared('libshares'): { id, a, aName, b, bName, by (who asked), at }
// The friend's bookings are read live from their own state (remembered 30 s per person; a person's own changes clear
// it at once on this server). Nobody's own data is ever written by someone else.
const shareBox = () => getStore().shared('libshares');
const reqBox = () => getStore().shared('libreqs');
const REQ_TTL = 14 * 86400_000;
let shareCache = null;            // { at, list }: the pairs, remembered for a few seconds (read on every app state)
let reqCache = null;              // { at, list }: the open requests
const shareLive = new Map();      // uid -> { at, items }
const shareView = new Map();      // uid -> { friends, asks, asked }: what publicState shows; filled by sharesFor()
export const _resetShares = () => { shareCache = null; reqCache = null; shareLive.clear(); shareView.clear(); };
const shareErr = (msg, status, code) => Object.assign(new Error(msg), { status, code });
const isPair = (e) => e && isUid(e.a) && isUid(e.b);
const inPair = (e, uid) => e.a === uid || e.b === uid;
const otherIn = (e, uid) => (e.a === uid ? { uid: e.b, name: e.bName } : { uid: e.a, name: e.aName });
async function reqsAll(fresh = false) {
  if (!fresh && reqCache && Date.now() - reqCache.at < 15_000) return reqCache.list;
  const list = (await reqBox().logList()).filter((e) => e && isUid(e.from) && isUid(e.to));
  reqCache = { at: Date.now(), list };
  return list;
}
async function sharesAll(fresh = false) {
  if (!fresh && shareCache && Date.now() - shareCache.at < 15_000) return shareCache.list;
  const raw = await shareBox().logList();
  // The first version (2026-12-14, a few hours) shared one way. Such a share becomes a request from the one who
  // shared: they said yes, and the friend has not been asked yet.
  const old = raw.filter((e) => e && isUid(e.from) && isUid(e.to) && e.mode);
  if (old.length) {
    const reqs = await reqsAll(true);
    for (const e of old) {
      if (!reqs.some((r) => r.from === e.from && r.to === e.to)) await reqBox().logAdd(e.id, { id: e.id, from: e.from, fromName: e.fromName, to: e.to, toName: e.toName, at: e.at });
      await shareBox().logDel(e.id).catch(() => {});
    }
    reqCache = null;
  }
  const list = raw.filter(isPair);
  shareCache = { at: Date.now(), list };
  return list;
}
async function liveItems(uid, fresh = false) {
  const c = shareLive.get(uid);
  if (!fresh && c && Date.now() - c.at < 30_000) return c.items;
  const s = await getStore().forUser(uid).load().catch(() => null);
  const items = shareItems(s?.user?.library);
  shareLive.set(uid, { at: Date.now(), items });
  return items;
}
/** The friends this person shares with (and their bookings), and the requests to and from them. */
async function sharesFor(uid, fresh = false) {
  const pairs = (await sharesAll(fresh)).filter((e) => inPair(e, uid));
  let reqs = await reqsAll(fresh);
  const old = reqs.filter((e) => (e.from === uid || e.to === uid) && Date.now() - e.at > REQ_TTL);
  if (old.length) { for (const e of old) await reqBox().logDel(e.id).catch(() => {}); reqCache = null; reqs = reqs.filter((e) => !old.includes(e)); }
  const view = {
    friends: (await Promise.all(pairs.map(async (e) => {
      const o = otherIn(e, uid);
      return { id: e.id, uid: o.uid, name: o.name || 'מישהו', at: e.at, askedByMe: e.by === uid, items: await liveItems(o.uid, fresh) };
    }))).sort((a, b) => a.name.localeCompare(b.name, 'he')),
    asks: reqs.filter((e) => e.to === uid).map((e) => ({ id: e.id, from: e.from, fromName: e.fromName || 'מישהו', at: e.at })).sort((a, b) => b.at - a.at),
    asked: reqs.filter((e) => e.from === uid).map((e) => ({ id: e.id, to: e.to, toName: e.toName || 'מישהו', at: e.at })).sort((a, b) => b.at - a.at),
  };
  shareView.set(uid, view);
  return view;
}
/** A message from this person in their chat of two with `other` (made if they have none). Never fails the caller. */
async function dmSend(ctx, name, other, text, card = null) {
  try {
    const mine = await convMine(ctx.uid, true);
    let c = mine.find((x) => x.members.length === 2 && !x.title && x.members.includes(other));
    if (!c) {
      if (mine.length >= CONV_PER_PERSON || (await convMine(other, true)).length >= CONV_PER_PERSON) return null;
      c = await convSave({ id: newId(), members: [ctx.uid, other], title: null, by: ctx.uid, at: Date.now(), last: null });
    }
    const room = convRoom(c.id);
    await chatMakeRoom(room, 0, CONV_MEDIA_BUDGET);
    const r = await chatAdd(ctx, name, { text, card }, room, convBase(c.id));
    await convTouch(c.id, r.msg);
    return c.id;
  } catch (e) { console.warn('library share chat:', e.message); return null; }
}
const REQ_TEXT = 'רוצה שנשתף זה עם זה את ההזמנות שלנו בחדרי הלימוד בספרייה? ככה נראה מתי ובאיזה חדר כל אחד, ולא נזמין פעמיים לאותן שעות.';
const YES_TEXT = 'אישרתי. מעכשיו אנחנו רואים זה את ההזמנות של זה בספרייה.'; // no path with an arrow: it scrambles inside Hebrew text
/** Both said yes: the pair, the request gone, a reply in the chat, a push to the one who asked. */
async function sharePair(ctx, name, r) {
  const pairs = await sharesAll(true);
  if (!pairs.some((e) => inPair(e, r.from) && inPair(e, r.to))) {
    const e = { id: newId(), a: r.from, aName: r.fromName, b: r.to, bName: name, by: r.from, at: Date.now() };
    await shareBox().logAdd(e.id, e);
  }
  await reqBox().logDel(r.id).catch(() => {});
  for (const x of (await reqsAll(true)).filter((x) => x.from === r.to && x.to === r.from)) await reqBox().logDel(x.id).catch(() => {}); // a crossing ask
  shareCache = null; reqCache = null;
  shareLive.delete(r.from); shareLive.delete(r.to);
  await dmSend(ctx, name, r.from, YES_TEXT);
  await pushNote(getStore().forUser(r.from), 'library', { title: `${name} אישר/ה את שיתוף החדרים`, body: 'מעכשיו אתם רואים זה את ההזמנות של זה', url: '/#/library', tag: `libpair:${r.id}` });
}
async function shareName(ctx) {
  const s = await ctx.store.load();
  const name = s.moodle.user?.fullname;
  if (!name) throw shareErr('כדי לשתף צריך להיות מחוברים ל־Moodle.', 403, 'noname');
  return { s, name };
}
// Asking. Asking someone who already asked you is a yes from both: you share at once.
route('POST', '/api/library/requests', async (req, url, p, res, ctx) => {
  if (ctx.uid === DEMO_UID) throw shareErr('בהדגמה אי אפשר לשתף.', 403, 'demo');
  const b = await json(req);
  const to = String(b?.to || '');
  const people = new Map((await convPeople()).map((u) => [u.uid, u.name]));
  if (to === ctx.uid || !isUid(to) || !people.has(to)) throw shareErr('האדם לא נמצא באפליקציה.', 400, 'badto');
  const { s, name } = await shareName(ctx);
  if ((await sharesAll(true)).some((e) => inPair(e, ctx.uid) && inPair(e, to))) throw shareErr(`את/ה ו${people.get(to)} כבר משתפים.`, 409, 'already');
  const reqs = await reqsAll(true);
  const theirs = reqs.find((e) => e.from === to && e.to === ctx.uid);
  if (theirs) { await sharePair(ctx, name, theirs); await sharesFor(ctx.uid, true); return publicState(s, ctx); }
  const was = reqs.find((e) => e.from === ctx.uid && e.to === to);
  if (was && Date.now() - was.at < 12 * 3600_000) throw shareErr('כבר ביקשת. אפשר לבקש שוב מחר.', 429, 'asked');
  if (!was && reqs.filter((e) => e.from === ctx.uid).length >= SHARE_MAX) throw shareErr('יש לך יותר מדי בקשות פתוחות.', 400, 'toomany');
  const at = Date.now();
  const e = { id: was?.id || newId(at), from: ctx.uid, fromName: name, to, toName: people.get(to), at };
  await reqBox().logAdd(e.id, e);
  reqCache = null;
  await dmSend(ctx, name, to, REQ_TEXT, { type: 'libshare', req: e.id });
  await pushNote(getStore().forUser(to), 'library', { title: `${name} רוצה לשתף איתך את חדרי הלימוד`, body: 'אפשר לאשר בהודעות או בצ׳אט', url: '/#/news', tag: `libreq:${e.id}:${at}` });
  await sharesFor(ctx.uid, true);
  return publicState(s, ctx);
});
route('POST', '/api/library/requests/:rid/approve', async (req, url, p, res, ctx) => {
  const r = isMsgId(p.rid) ? await reqBox().logGet(p.rid) : null;
  if (!r || r.to !== ctx.uid) throw shareErr('הבקשה כבר לא פעילה.', 404, 'noreq');
  const { s, name } = await shareName(ctx);
  await sharePair(ctx, name, r);
  await sharesFor(ctx.uid, true);
  return publicState(s, ctx);
});
// Withdrawing a request (the one who asked) or "לא עכשיו" (the friend).
route('DELETE', '/api/library/requests/:rid', async (req, url, p, res, ctx) => {
  const e = isMsgId(p.rid) ? await reqBox().logGet(p.rid) : null;
  if (!e || (e.from !== ctx.uid && e.to !== ctx.uid)) throw shareErr('הבקשה לא נמצאה.', 404, 'noreq');
  await reqBox().logDel(e.id);
  reqCache = null;
  await sharesFor(ctx.uid, true);
  return publicState(await ctx.store.load(), ctx);
});
// Stopping: either of the two; it stops for both.
route('DELETE', '/api/library/shares/:sid', async (req, url, p, res, ctx) => {
  const e = isMsgId(p.sid) ? await shareBox().logGet(p.sid) : null;
  if (!isPair(e) || !inPair(e, ctx.uid)) throw shareErr('השיתוף לא נמצא.', 404, 'noshare');
  await shareBox().logDel(e.id);
  shareCache = null;
  await sharesFor(ctx.uid, true);
  return publicState(await ctx.store.load(), ctx);
});
// Two triggers (docs/library.md "How it runs"): the hourly schedule, which starts up to 15 minutes after the hour, books
// whatever is already open and queues the other one; and that queued tick, 75 s before the hour, which books as it turns.
// One call serves everyone with a library login. The owner goes first and alone, so their booking still fires on the
// exact second; the others follow together, a few seconds late at most (the owner's decision, 2026-11-12). Each
// person is booked from their own data with their own login, and one person's trouble never stops the rest.
const libraryPerson = async (root, uid) => {
  const store = await userStore(root, uid);
  const creds = libraryCreds(uid, await store.load());
  return creds ? { store, creds } : null;
};
const libraryCron = async (req, url, p, res) => {
  const ok = [process.env.LIBRARY_CRON_SECRET, process.env.CRON_SECRET].filter(Boolean).some((k) => req.headers.authorization === `Bearer ${k}`);
  if (!ok) return send(res, 401, { error: 'Unauthorized' });
  if (url.searchParams.get('probe')) { // health check with the owner's login: can this server read the schedule and sign in? Books nothing.
    const owner = ownerUid();
    const me = owner && await libraryPerson(getStore(), owner);
    if (!me) return { skipped: 'not configured' };
    const out = { reach: false, login: false };
    try { out.reach = (await fetchBusy(localDate(Date.now()))).length >= 0; } catch (e) { out.reachError = e.message; }
    try { await libClient(me.creds)().login(); out.login = true; } catch (e) { out.loginError = e.message; }
    return out;
  }
  // Queue first, and alongside: a run that fails or times out must not take the next hour's trigger with it.
  const queued = ON_VERCEL || libEnv.send ? queueTick((libEnv.clock || Date.now)(), libEnv.send) : null;
  const out = await runLibraryHour();
  if (queued) out.queued = await queued;
  await cronDone('library', out);
  const { errors, attempts, ...answer } = out; // those two are for the log
  return answer;
};
/** One pass for everyone with a library login. The answer is counts and timings only: it goes to the function log. */
export async function runLibraryHour() {
  const root = getStore();
  const owner = ownerUid();
  const tally = { did: 0, users: 0, failed: 0, errors: {}, attempts: [] };
  const ran = [];
  const runFor = async (uid) => {
    try {
      const me = await libraryPerson(root, uid);
      if (!me) return;
      tally.users++;
      ran.push(me.store);
      const run = await libRun({ store: me.store, makeClient: libClient(me.creds) });
      tally.did += run.did ?? 0;
      tally.attempts.push(...(run.attempts || []));
      const code = run.error || run.skipped; // a refused login, the site down, or another run holding the lock
      if (code) tally.errors[code] = (tally.errors[code] || 0) + 1;
    } catch (e) {
      tally.failed++;
      console.warn(`library ${uid}: ${e.message}`);
    }
  };
  if (owner) await runFor(owner);
  // Everyone else in the index. Whether they have a login is read from their own data (`who`), not from the index's
  // hasLibrary hint, so a lost hint can never mean a booking that silently does not happen.
  const others = (await root.users().catch((e) => { tally.failed++; console.warn(`library index: ${e.message}`); return []; }))
    .map((u) => u.uid).filter((uid) => isUid(uid) && uid !== owner);
  await Promise.all(others.map(runFor));
  // Notifications only after everyone's booking is done, so they never delay a shot on the hour.
  const pushed = (await Promise.all(ran.map((st) => pushNow(st)))).reduce((n, r) => n + (r.sent || 0), 0);
  if (pushed) tally.pushed = pushed;
  if (!tally.users && !tally.failed) return { skipped: 'not configured' };
  return { ok: true, ...tally };
}
/** What api/library-tick.js runs. */
export const runLibraryTick = async () => cronDone('library-tick', await runLibraryHour());
route('GET', '/api/cron/library', libraryCron, { public: true });
route('POST', '/api/cron/library', libraryCron, { public: true });

// ---------- push notifications (lib/push.js, docs/app-polish.md); for everyone with the polish ----------
const previewOnly = (ctx) => { if (!previewOn(ctx.uid)) throw Object.assign(new Error('התראות עוד לא פתוחות לכולם.'), { status: 403, code: 'notpreview' }); };
const pushReady = (ctx) => {
  previewOnly(ctx);
  if (!pushConfigured()) throw Object.assign(new Error('השרת עוד לא הוגדר להתראות (חסרים מפתחות VAPID).'), { status: 503, code: 'nopush' });
};
route('POST', '/api/push/subscribe', async (req, url, p, res, ctx) => {
  pushReady(ctx);
  const sub = cleanSub((await json(req)).subscription);
  return update(ctx, (s) => { addSub(s, sub, { ua: req.headers['user-agent'] || '' }); });
});
route('DELETE', '/api/push/subscribe', async (req, url, p, res, ctx) => {
  previewOnly(ctx);
  const { endpoint } = await json(req);
  return update(ctx, (s) => { if (s.push) s.push.subs = (s.push.subs || []).filter((d) => d.endpoint !== endpoint); });
});
route('PUT', '/api/push/prefs', async (req, url, p, res, ctx) => {
  previewOnly(ctx);
  const body = await json(req);
  return update(ctx, (s) => {
    s.push ||= { subs: [], prefs: {}, seen: {} };
    s.push.prefs = { ...s.push.prefs };
    for (const k of PUSH_KINDS) if (typeof body[k] === 'boolean') s.push.prefs[k] = body[k];
  });
});
route('POST', '/api/push/test', async (req, url, p, res, ctx) => {
  pushReady(ctx);
  const s = await ctx.store.load();
  if (!s.push?.subs?.length) throw Object.assign(new Error('אין עדיין מכשיר שמקבל התראות.'), { status: 400 });
  return sendAll(ctx.store, s.push.subs, [{ title: 'Moodle+', body: 'ההתראות עובדות 🎉', url: '/#/settings', tag: 'test', kind: 'test' }]);
});
// Hourly (Vercel Schedule "push-hourly", at :30): for each person with a device, a fresh Moodle sync when the last is
// older than 50 minutes (new announcements; the sync itself pushes), else just a pass (the evening digest). Everyone
// known to the app is looked at; only people who turned notifications on (a device saved) cost a sync.
route('GET', '/api/cron/push', async (req, url, p, res) => {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return send(res, 401, { error: 'Unauthorized' });
  const out = { ok: true, people: 0, synced: 0, told: 0, failed: 0 };
  if (!pushConfigured()) return cronDone('push', { ...out, skipped: 'not configured' });
  const uids = polishForAll()
    ? [...new Set([ownerUid(), ...(await getStore().users().catch(() => [])).map((u) => u.uid)].filter(isUid))]
    : previewUids();
  // Today's news edition, read once for the run: the morning notification (everyone with the trials, labOn).
  const today = await newsGet(newsDay()).catch(() => null);
  const daily = today?.stories?.length && !newsStale(today) ? { date: today.date, lead: today.stories[0].title } : null;
  for (const uid of uids) {
    try {
      const store = await userStore(getStore(), uid);
      const s = await store.load();
      if (!s.push?.subs?.length) continue;
      out.people++;
      const before = Object.keys(s.push.seen || {}).length;
      if (s.connection && (!s.moodle.syncedAt || Date.now() - s.moodle.syncedAt > 50 * 60_000)) {
        await syncNow(uid, store, 'push').catch((e) => console.warn(`push sync ${uid}: ${e.message}`));
        out.synced++;
        out.told += Object.keys((await store.load()).push?.seen || {}).length - before; // new keys, pushed or (rarely) only marked
      } else out.told += (await pushNow(store)).sent || 0;
      if (daily && labOn(uid)) {
        out.told += (await pushPass(store, (x) => ({ ...pushView(x), daily })).catch((e) => { console.warn('[push daily]', e.message); return { sent: 0 }; })).sent || 0;
      }
    } catch (e) { out.failed++; console.warn(`push ${uid}: ${e.message}`); }
  }
  return cronDone('push', out);
}, { public: true });

// ---------- חדשות: the daily news digest (lib/news.js, docs/news.md); for everyone (labOn) ----------
// One edition per Israeli date, shared by everyone, kept in the shared scope "news" as a file d<YYYYMMDD>. Made by the
// morning schedule, or on first opening that day. A lock keeps two openings from paying for two editions, and a date
// gets at most NEWS_TRIES builds (each one is two Claude calls).
const newsScope = () => getStore().shared('news');
const ilDate = (ms = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(ms);
const ilHour = (ms) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hourCycle: 'h23' }).format(ms));
// The news day starts at 06:00 Israel time, not at midnight (owner 2026-11-27, 01:06: opening חדשות after midnight made a
// thin 1 a.m. edition, which the 06:15 run then kept). Before 06:00 it is still yesterday's edition.
const newsDay = (ms = Date.now()) => ilDate(ms - 6 * 3600_000);
// An edition made between midnight and 05:00 on its own date is not a morning edition: the morning run replaces it.
// A batch edition is the morning run (its feeds are read at 05:00).
const newsStale = (ed) => !ed || (!ed.batch && ilDate(ed.generatedAt) === ed.date && ilHour(ed.generatedAt) < 5);
const newsFile = (date) => `d${date.replaceAll('-', '')}`;
const NEWS_TRIES = 4;
const NEWS_LOCK_MS = 4 * 60_000;
let newsBuildFor = null; // a build running in this instance, so a second request waits for it instead of starting one
async function newsGet(date) { const b = await newsScope().getFile(newsFile(date)); return b ? JSON.parse(b.toString('utf8')) : null; }
async function newsLatest(days = 4) {
  for (let i = 0; i < days; i++) { const d = ilDate(Date.now() - i * 86_400_000); const e = await newsGet(d); if (e) return e; }
  return null;
}
// The stories of the 3 editions before `date`, newest first, each with the date it first ran: lib/news.js reuses their
// Hebrew text when the same article is chosen again, and tells the choosing step what readers already saw.
async function newsPrevious(date, days = 3) {
  const out = [];
  for (let i = 1; i <= days; i++) {
    const d = new Date(Date.parse(`${date}T12:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10);
    const ed = await newsGet(d).catch(() => null);
    for (const s of ed?.stories || []) out.push({ ...s, ranOn: s.ranOn || ed.date });
  }
  return out;
}
async function newsMeta(date) { const b = await newsScope().getFile(`m${newsFile(date)}`); return b ? JSON.parse(b.toString('utf8')) : { tries: 0, lockAt: 0, error: null }; }
const newsPutMeta = (date, m) => newsScope().putFile(`m${newsFile(date)}`, Buffer.from(JSON.stringify(m)));
// The morning edition goes through the Message Batches API (half price; owner 2026-12-05). Its job waits in the file
// j<YYYYMMDD> between runs of the schedule; while it is younger than NEWS_BATCH_WAIT nobody starts a second, full-price
// build, and after that the batch is cancelled and the edition is made at once.
const NEWS_BATCH_WAIT = 2 * 3600_000;
const newsJobFile = (date) => `j${newsFile(date)}`;
async function newsJob(date) { const b = await newsScope().getFile(newsJobFile(date)).catch(() => null); return b ? JSON.parse(b.toString('utf8')) : null; }
const newsPutJob = (date, job) => newsScope().putFile(newsJobFile(date), Buffer.from(JSON.stringify(job)));
const newsDropJob = (date) => newsScope().delFile(newsJobFile(date)).catch(() => {});
const newsJobLive = (job) => job && Date.now() - job.startedAt < NEWS_BATCH_WAIT;
async function newsSave(date, ed, meta) {
  await newsScope().putFile(newsFile(date), Buffer.from(JSON.stringify(ed)));
  await newsPutMeta(date, { tries: (meta?.tries || 0) + 1, lockAt: 0, error: null });
  console.log(`[news] ${date}: ${ed.stories.length} stories from ${ed.headlines} headlines (${ed.feedsOk} feeds)${ed.batch ? ' by batch' : ''}, ${ed.reused} reused, tokens ${ed.usage.input}/${ed.usage.output}`);
}
// One run of the morning schedule at a time: on the Hobby plan each run may come up to 15 minutes late, so two can land
// seconds apart, and both would hand in (and pay for) the same batch. The store has no atomic "take the lock", so a run
// writes its own token, waits a moment and reads it back: only the run whose token is still there goes on. A claim
// older than NEWS_TURN_MS is left over from a run that died and does not count.
const NEWS_TURN_MS = 5 * 60_000;
const NEWS_TURN_SETTLE_MS = 800;
async function newsTurn(date) {
  const f = `k${newsFile(date)}`;
  const held = (await newsScope().getFile(f).catch(() => null))?.toString('utf8');
  if (held && Date.now() - Number(held.split(' ')[0]) < NEWS_TURN_MS) return null;
  const me = `${Date.now()} ${Math.random().toString(36).slice(2)}`;
  await newsScope().putFile(f, Buffer.from(me));
  await new Promise((r) => setTimeout(r, NEWS_TURN_SETTLE_MS));
  if ((await newsScope().getFile(f))?.toString('utf8') !== me) return null;
  return () => newsScope().delFile(f).catch(() => {});
}
/** One look by the morning schedule: hand the batch in, wait, move it on, or finish. Falls back to newsBuild. */
async function newsBatchRun(date) {
  let job = await newsJob(date);
  try {
    if (!job) {
      const meta = await newsMeta(date);
      if (meta.tries >= NEWS_TRIES) return { status: 'failed', error: meta.error };
      job = { date, ...(await newsBatchStart({ previous: await newsPrevious(date) })) };
      await newsPutJob(date, job);
      return { status: 'started' };
    }
    if (!newsJobLive(job)) {
      await newsBatchCancel(job);
      await newsDropJob(date);
      console.warn(`[news] ${date}: the batch took over ${NEWS_BATCH_WAIT / 3600_000}h; making the edition at once`);
      return newsBuild(date);
    }
    const r = await newsBatchStep(job);
    if (r.job) {
      if (r.job.stage !== job.stage) await newsPutJob(date, r.job);
      return { status: r.job.stage === job.stage ? 'waiting' : 'writing' };
    }
    await newsSave(date, { date, ...r.edition }, await newsMeta(date));
    await newsDropJob(date);
    return { status: 'ok', edition: r.edition };
  } catch (e) {
    console.warn(`[news] ${date} batch: ${e.message}; making the edition at once`);
    if (job?.batchId) await newsBatchCancel(job);
    await newsDropJob(date);
    return newsBuild(date);
  }
}
async function newsBuild(date) {
  if (newsBuildFor?.date === date) return newsBuildFor.run;
  if (newsJobLive(await newsJob(date))) return { status: 'building' };
  const run = (async () => {
    const meta = await newsMeta(date);
    if (Date.now() - (meta.lockAt || 0) < NEWS_LOCK_MS) return { status: 'building' };
    if (meta.tries >= NEWS_TRIES) return { status: 'failed', error: meta.error || 'לא הצלחנו להכין את החדשות היום.' };
    await newsPutMeta(date, { ...meta, tries: (meta.tries || 0) + 1, lockAt: Date.now() });
    try {
      const ed = { date, ...(await buildNews({ previous: await newsPrevious(date) })) };
      await newsSave(date, ed, meta);
      return { status: 'ok', edition: ed };
    } catch (e) {
      console.warn(`[news] ${date}: ${e.message}`);
      await newsPutMeta(date, { tries: meta.tries + 1, lockAt: 0, error: e.message });
      return { status: 'failed', error: e.message };
    }
  })().finally(() => { if (newsBuildFor?.date === date) newsBuildFor = null; });
  newsBuildFor = { date, run };
  return run;
}
const labOnly = (ctx) => { if (!labOn(ctx.uid)) throw Object.assign(new Error('עוד לא זמין.'), { status: 403 }); };
route('GET', '/api/daily-news', async (req, url, p, res, ctx) => {
  labOnly(ctx);
  const date = newsDay();
  const got = await newsGet(date);
  const today = newsStale(got) ? null : got;
  const meta = today ? null : await newsMeta(date);
  return {
    date, configured: !!process.env.ANTHROPIC_API_KEY, edition: today || (await newsLatest()),
    building: !today && (Date.now() - (meta?.lockAt || 0) < NEWS_LOCK_MS || newsJobLive(await newsJob(date))),
    failed: !today && meta?.tries >= NEWS_TRIES ? meta.error || true : null,
  };
});
route('POST', '/api/daily-news/build', async (req, url, p, res, ctx) => {
  labOnly(ctx);
  if (!process.env.ANTHROPIC_API_KEY) throw Object.assign(new Error('חסר מפתח ה־API של Claude בשרת (ANTHROPIC_API_KEY).'), { status: 503 });
  const date = newsDay();
  const have = await newsGet(date);
  if (have && !newsStale(have)) return { status: 'ok', edition: have };
  return newsBuild(date);
});
// הדרייב המלא (lib/drive.js, docs/drive.md): one folder of the degree's shared Drive, by its path of ids from the top (?f=a.b.c).
route('GET', '/api/drive', async (req, url, p, res, ctx) => {
  labOnly(ctx);
  // `f`, not `path`: vercel.json's rewrite (/api/:path*) passes its own `path` (here "drive") and overrode ours (2026-11-27).
  const raw = String(url.searchParams.get('f') || '');
  const ids = raw.split('.').filter(Boolean);
  if (ids.some((x) => !isDriveId(x))) {
    console.warn(`[drive] refused path ${JSON.stringify(raw.slice(0, 200))}`); // the owner saw "תיקייה לא מוכרת" on 2026-11-27
    throw Object.assign(new Error('תיקייה לא מוכרת.'), { status: 404 });
  }
  return driveFolder([DRIVE_ROOT, ...ids]); // the app sends the ids below the top
});
// Morning (vercel.json "news-daily": every 15 minutes, 05:00–08:45 Israel time; 15 is the Hobby plan's shortest, and
// each run may come up to 15 minutes late): the coming day's edition is made through the batch, so it is ready before
// anyone opens it. The first run hands it in, later runs look once each (newsTurn keeps them one at a time). Runs that
// only waited, found the edition done or found another run busy are logged to the console, not the admin log.
route('GET', '/api/cron/news', async (req, url, p, res) => {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return send(res, 401, { error: 'Unauthorized' });
  if (!process.env.ANTHROPIC_API_KEY) return cronDone('news', { ok: true, skipped: 'no ANTHROPIC_API_KEY' });
  const now = Date.now();
  const date = ilHour(now) >= 4 ? ilDate(now) : newsDay(now); // from 04:00 the coming news day (it opens at 06:00)
  if (!newsStale(await newsGet(date))) { console.log(`[cron/news] ${date} already made`); return { ok: true, date, already: true }; }
  const release = await newsTurn(date);
  if (!release) { console.log(`[cron/news] ${date} busy`); return { ok: true, date, status: 'busy' }; }
  let r;
  try { r = await newsBatchRun(date); } finally { await release(); }
  if (r.status === 'waiting' || r.status === 'building') { console.log(`[cron/news] ${date} ${r.status}`); return { ok: true, date, status: r.status }; }
  return cronDone('news', { ok: !['failed'].includes(r.status), date, status: r.status, stories: r.edition?.stories.length || 0, error: r.error || null });
}, { public: true });

route('POST', '/api/exams/dismiss', async (req, url, p, res, ctx) => {
  const { moodleEventId } = await json(req);
  return update(ctx, (s) => { (s.user.dismissedExamSuggestions ||= []).push(moodleEventId); });
});

route('PUT', '/api/notes/:cid', async (req, url, p, res, ctx) => {
  const { text } = await json(req);
  await ctx.store.update((s) => { s.user.notes[p.cid] = String(text ?? ''); });
  return { ok: true };
});

route('POST', '/api/news/read', async (req, url, p, res, ctx) => {
  const { ids, read = true } = await json(req);
  await ctx.store.update((s) => { for (const n of ids || []) { if (read) s.user.newsRead[n] = true; else delete s.user.newsRead[n]; } });
  return { ok: true };
});

route('POST', '/api/star', async (req, url, p, res, ctx) => {
  const { key, starred } = await json(req);
  await ctx.store.update((s) => { if (starred) s.user.starred[key] = true; else delete s.user.starred[key]; });
  return { ok: true };
});

// Personal uploads (summaries, scans, …)
route('POST', '/api/uploads/:cid', async (req, url, p, res, ctx) => {
  const { store } = ctx;
  const name = decodeURIComponent(req.headers['x-filename'] || 'file').replace(/[/\\]/g, '_').slice(0, 180);
  const buf = await readBody(req, store.maxUpload);
  const fid = id();
  await store.putFile(fid, buf);
  return update(ctx, (s) => { (s.user.uploads[p.cid] ||= []).push({ id: fid, name, size: buf.length, time: Date.now(), type: req.headers['content-type'] || 'application/octet-stream' }); });
});
route('GET', '/api/uploads/:cid/:fid', async (req, url, p, res, ctx) => {
  const s = await ctx.store.load();
  const meta = (s.user.uploads[p.cid] || []).find((u) => u.id === p.fid);
  const buf = meta && await ctx.store.getFile(meta.id);
  if (!buf) return send(res, 404, { error: 'לא נמצא' });
  res.writeHead(200, { 'content-type': meta.type, 'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(meta.name)}`, 'cache-control': 'private, no-store' });
  res.end(buf);
});
route('DELETE', '/api/uploads/:cid/:fid', async (req, url, p, res, ctx) => {
  const mine = ((await ctx.store.load()).user.uploads[p.cid] || []).some((u) => u.id === p.fid);
  if (mine) await ctx.store.delFile(p.fid);
  return update(ctx, (s) => { s.user.uploads[p.cid] = (s.user.uploads[p.cid] || []).filter((u) => u.id !== p.fid); });
});

// My Moodle photo for the profile control. Only real pictures are passed on; anything else is a 404 and the app shows initials.
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
async function sendPhoto(res, s) {
  const src = photoSource(s);
  if (!src) return send(res, 404, { error: 'אין תמונה' }, { 'cache-control': 'private, max-age=600' });
  const client = clientFor(s.connection);
  const upstream = await client.fetch(client.fileUrl(src), { signal: AbortSignal.timeout(20000) }).catch(() => null);
  const type = (upstream?.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  // A refusal is remembered by the browser for a while, so the app does not ask Moodle again on every screen.
  if (!upstream?.ok || !PHOTO_TYPES.has(type)) return send(res, 404, { error: 'אין תמונה' }, { 'cache-control': 'private, max-age=600' });
  const buf = Buffer.from(await upstream.arrayBuffer());
  if (buf.length > 2_000_000) return send(res, 404, { error: 'אין תמונה' });
  res.writeHead(200, { 'content-type': type, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff' });
  res.end(buf);
}
route('GET', '/api/me/photo', async (req, url, p, res, ctx) => sendPhoto(res, await ctx.store.load()));
// A person's avatar; signed-in people only. The photo they uploaded themselves (2026-12-03, owner: "an option to change
// to your own profile pic you upload instead of the auto default one"), else their cartoon (lib/avatar.js), made from
// their id. The app asks for /api/avatar/<uid>?v=<version> (S.user.avatarV for oneself, `avatars` in the chat answers
// for others), so a new photo is a new address and the long cache never shows an old one.
// The photo is checked by its bytes on the way in and out (JPEG, PNG or WebP only); the cartoon is an SVG the app's own
// code drew. Both are served with a strict policy.
route('GET', '/api/avatar/:uid', async (req, url, p, res) => {
  if (!isUid(p.uid)) return send(res, 404, { error: 'אין' });
  const own = await getStore().forUser(p.uid).getFile(AVATAR_FILE).catch(() => null);
  const what = own && sniffMedia(own);
  if (what?.kind === 'image') {
    res.writeHead(200, { 'content-type': what.type, 'content-length': own.length, 'cache-control': 'private, max-age=604800', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" });
    return res.end(own);
  }
  res.writeHead(200, { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'private, max-age=604800', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" });
  res.end(avatarSvg(p.uid));
});
// Upload one's own avatar: the picture itself as the body. The app crops and shrinks it first (a 320px square JPEG,
// tens of KB); the server takes up to AVATAR_MAX. Others see it next to one's chat messages, like the cartoon.
const AVATAR_FILE = 'avatar';
const AVATAR_MAX = 400_000;
let avatarCache = null; // { at, map: { uid: version } }: who has their own photo, for the chat answers (users registry)
export const _resetAvatars = () => { avatarCache = null; };
async function avatarVersions() {
  if (avatarCache && Date.now() - avatarCache.at < 30_000) return avatarCache.map;
  const map = {};
  for (const u of await getStore().users().catch(() => [])) if (isUid(u?.uid) && typeof u.av === 'string') map[u.uid] = u.av;
  avatarCache = { at: Date.now(), map };
  return map;
}
route('POST', '/api/me/avatar', async (req, url, p, res, ctx) => {
  if (ctx.uid === DEMO_UID) throw Object.assign(new Error('בהדגמה אי אפשר להחליף תמונה.'), { status: 403, code: 'demo' });
  const buf = await readBody(req, AVATAR_MAX);
  if (sniffMedia(buf)?.kind !== 'image') throw Object.assign(new Error('אפשר להעלות רק תמונה (JPEG, PNG או WebP).'), { status: 400, code: 'badmedia' });
  const v = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
  await ctx.store.putFile(AVATAR_FILE, buf);
  await getStore().putUser(ctx.uid, { av: v });
  avatarCache = null;
  return update(ctx, (s) => { s.user.avatarV = v; });
});
route('DELETE', '/api/me/avatar', async (req, url, p, res, ctx) => {
  await ctx.store.delFile(AVATAR_FILE);
  if (ctx.uid !== DEMO_UID) await getStore().putUser(ctx.uid, { av: null });
  avatarCache = null;
  return update(ctx, (s) => { s.user.avatarV = null; });
});

// ---------- feedback to the person who runs the app (docs/feedback.md) ----------
// Anyone signed in may write; only the owner (OWNER_MOODLE_UID) can read or remove what was written. Like the chat it is
// a shared log, and who a note is from is always the session, never anything the request says.
const feedbackBox = () => getStore().shared('feedback');
const FEEDBACK_KEEP = 300;       // newest notes kept
const FEEDBACK_RATE = 5;         // notes one person may send in ten minutes (per server instance: a brake, not a wall)
const feedbackSent = new Map();  // uid -> times of their recent notes
export const _resetFeedback = () => feedbackSent.clear();
const isOwner = (ctx) => !!ownerUid() && ctx.uid === ownerUid();
const ownerOnly = (ctx) => { if (!isOwner(ctx)) throw Object.assign(new Error('רק מי שמנהל את האפליקציה רואה את המשוב.'), { status: 403, code: 'notowner' }); };
route('POST', '/api/feedback', async (req, url, p, res, ctx) => {
  const text = cleanText((await json(req))?.text);
  if (text == null) throw Object.assign(new Error(`משוב צריך להיות בין תו אחד ל־${TEXT_MAX} תווים.`), { status: 400, code: 'badtext' });
  const now = Date.now();
  const mine = (feedbackSent.get(ctx.uid) || []).filter((t) => now - t < 600_000);
  if (mine.length >= FEEDBACK_RATE) throw Object.assign(new Error('שלחת כמה משובים ברצף. אפשר לשלוח עוד בעוד כמה דקות.'), { status: 429, code: 'slow' });
  feedbackSent.set(ctx.uid, [...mine, now]);
  const box = feedbackBox();
  const note = { id: newId(now), uid: ctx.uid, name: (await ctx.store.load()).moodle.user?.fullname || null, at: now, text };
  await box.logAdd(note.id, note);
  try { for (const old of (await box.logList()).slice(0, -FEEDBACK_KEEP)) await box.logDel(old.id); } catch (e) { console.warn(`feedback tidy: ${e.message}`); }
  return { ok: true };
});
route('GET', '/api/feedback', async (req, url, p, res, ctx) => {
  ownerOnly(ctx);
  return { items: (await feedbackBox().logList()).map(({ id, name, at, text }) => ({ id, name, at, text })).reverse() }; // newest first
});
route('DELETE', '/api/feedback/:fid', async (req, url, p, res, ctx) => {
  ownerOnly(ctx);
  if (!isMsgId(p.fid) || !(await feedbackBox().logGet(p.fid))) throw Object.assign(new Error('המשוב לא נמצא.'), { status: 404, code: 'gone' });
  await feedbackBox().logDel(p.fid);
  return { ok: true };
});

// ---------- the group chat (lib/chat.js, docs/social.md) ----------
// One room for everyone who is signed in. This is the one place where a request deliberately works on data that is
// not the person's own: the shared log store.shared('chat'). Who a message is from is always the session (ctx.uid)
// and the name in that person's own Moodle data, never anything the request says.
const chatRoom = () => getStore().shared('chat');
const chatErr = (msg, status, code) => Object.assign(new Error(msg), { status, code });
let chatKeep = KEEP;
let chatBudget = MEDIA_BUDGET;
let chatLast = null;          // { id, at }: the newest message, remembered for a few seconds
const chatSent = new Map();   // uid -> times of their recent messages (per server instance; a brake, not a wall)
export const _setChatKeep = (n) => { chatKeep = n || KEEP; };
export const _setChatBudget = (n) => { chatBudget = n || MEDIA_BUDGET; };
export const _resetChat = () => { chatSent.clear(); chatLast = null; };
async function chatPeek() {
  if (chatLast && Date.now() - chatLast.at < 15_000) return;
  const newest = (await chatRoom().logList({ limit: 10 })).filter((e) => !e.t).at(-1);
  chatLast = { id: newest?.id ?? null, at: Date.now() };
}
/** May this person post right now, and under which name? Asked before anything of theirs is read or stored. */
async function chatGate(ctx) {
  const now = Date.now();
  const mine = (chatSent.get(ctx.uid) || []).filter((t) => now - t < 60_000);
  if (mine.length >= RATE) throw chatErr('יותר מדי הודעות בדקה אחת. אפשר להמשיך בעוד רגע.', 429, 'slow');
  chatSent.set(ctx.uid, [...mine, now]);
  const name = (await ctx.store.load()).moodle.user?.fullname;
  if (!name) throw chatErr('כדי לכתוב כאן צריך להיות מחוברים ל־Moodle.', 403, 'noname');
  return name;
}
/** Make room for one more message (lib/chat.js roomOverflow). Tidying never fails a send. */
async function chatMakeRoom(room, incoming = 0, budget = chatBudget) {
  try {
    for (const old of roomOverflow(await room.logList(), { keep: chatKeep, budget: Math.min(budget, chatBudget), incoming })) {
      await room.logDel(old.id);
      if (old.media?.fid) await room.delFile(old.media.fid).catch(() => {});
    }
  } catch (e) { console.warn(`chat tidy: ${e.message}`); }
}
async function chatAdd(ctx, name, { text, replyTo, media = null, card = null }, room = chatRoom(), base = '/api/chat') {
  const now = Date.now();
  const answered = isMsgId(replyTo) ? await room.logGet(replyTo) : null;
  // card: an action the app shows under the text (a library share request: approve / not now). Only the server sets it.
  const msg = { id: newId(now), uid: ctx.uid, name, at: now, text, replyTo: answered && !answered.t ? quoteOf(answered) : null, media, ...(card ? { card } : {}) };
  await room.logAdd(msg.id, msg);
  if (room === chatRoom()) chatLast = { id: msg.id, at: now };
  return { message: chatOut(msg, base), msg };
}
route('GET', '/api/chat', async (req, url, p, res, ctx) => {
  const after = url.searchParams.get('after');
  const before = url.searchParams.get('before');
  for (const v of [after, before]) if (v != null && !isMsgId(v)) throw chatErr('בקשה לא תקינה', 400, 'badid');
  const room = chatRoom();
  // Since a point: everything new, including notes that a message was removed. Otherwise: one page of messages
  // (the newest 200 entries are normally plenty for a page; if they are mostly removal notes, look at everything).
  let entries = await room.logList(after ? { after } : { before: before || undefined, limit: 200 });
  if (!after && entries.length === 200 && entries.filter((e) => !e.t).length <= PAGE) entries = await room.logList({ before: before || undefined });
  const msgs = entries.filter((e) => !e.t);
  return {
    messages: (after ? msgs : msgs.slice(-PAGE)).map((m) => chatOut(m)),
    deleted: after ? entries.filter((e) => e.t === 'del').map((e) => e.target) : [],
    cursor: entries.at(-1)?.id ?? after ?? null,
    more: !after && msgs.length > PAGE,
    me: ctx.uid, canModerate: ctx.uid === ownerUid(), avatars: await avatarVersions(),
  };
});
route('POST', '/api/chat', async (req, url, p, res, ctx) => {
  const b = await json(req);
  const text = cleanText(b?.text);
  if (text == null) throw chatErr(`הודעה צריכה להיות בין תו אחד ל־${TEXT_MAX} תווים.`, 400, 'badtext');
  const name = await chatGate(ctx);
  await chatMakeRoom(chatRoom());
  return { message: (await chatAdd(ctx, name, { text, replyTo: b.replyTo })).message };
});
// A photo, a GIF or a voice recording: the body is the file itself. A short caption rides in the x-caption header
// (URI-encoded; not in the address, so it stays out of request logs); what it answers and its size, in the address.
route('POST', '/api/chat/media', async (req, url, p, res, ctx) => {
  const name = await chatGate(ctx);
  let caption;
  try { caption = decodeURIComponent(String(req.headers['x-caption'] || '')); } catch { caption = null; }
  const text = caption == null || caption.length > CAPTION_MAX ? null : cleanText(caption, { allowEmpty: true });
  if (text == null) throw chatErr(`הטקסט שליד תמונה או הקלטה יכול להיות עד ${CAPTION_MAX} תווים.`, 400, 'badtext');
  const buf = await readBody(req, MEDIA_MAX);
  const what = sniffMedia(buf);
  if (!what) throw chatErr('אפשר לשלוח כאן רק תמונה, GIF או הקלטה קולית.', 400, 'badmedia');
  const room = chatRoom();
  await chatMakeRoom(room, buf.length);
  const fid = newId();
  await room.putFile(fid, buf);
  try {
    return { message: (await chatAdd(ctx, name, { text, replyTo: url.searchParams.get('reply'), media: { ...what, fid, size: buf.length, ...mediaMeta(url.searchParams) } })).message };
  } catch (e) { // the message was not added: do not keep its file
    await room.delFile(fid).catch(() => {});
    throw e;
  }
});
route('DELETE', '/api/chat/:mid', async (req, url, p, res, ctx) => {
  const room = chatRoom();
  const msg = isMsgId(p.mid) ? await room.logGet(p.mid) : null;
  if (!msg || msg.t) throw chatErr('ההודעה לא נמצאה.', 404, 'gone');
  if (msg.uid !== ctx.uid && ctx.uid !== ownerUid()) throw chatErr('אפשר למחוק רק הודעות שלך.', 403, 'notyours');
  await room.logDel(msg.id);
  if (msg.media?.fid) await room.delFile(msg.media.fid).catch(() => {});
  // A note in the log, so screens that already show the message learn to drop it (and who removed it is on record).
  const note = { id: newId(), t: 'del', target: msg.id, by: ctx.uid, at: Date.now() };
  await room.logAdd(note.id, note);
  chatLast = null;
  // "Deleted for everyone" includes the quote of it inside replies.
  for (const e of await room.logList()) {
    if (!e.t && e.replyTo?.id === msg.id) await room.logAdd(e.id, { ...e, replyTo: { id: msg.id, name: '', text: '', kind: null, gone: true } });
  }
  return { ok: true };
});
route('GET', '/api/chat/media/:fid', async (req, url, p, res, ctx) => sendMedia(req, res, isMsgId(p.fid) ? await chatRoom().getFile(p.fid) : null));
function sendMedia(req, res, buf) {
  const what = buf && sniffMedia(buf); // checked again on the way out: only a real picture or recording is ever served
  if (!what) return send(res, 404, { error: 'לא נמצא' });
  const head = {
    'content-type': what.type, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=31536000, immutable',
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'content-disposition': 'inline',
  };
  const range = parseRange(req.headers.range, buf.length); // iPhones fetch recordings in ranges
  if (range === false) { res.writeHead(416, { 'content-range': `bytes */${buf.length}` }); return res.end(); }
  if (!range) { res.writeHead(200, { ...head, 'content-length': buf.length }); return res.end(buf); }
  res.writeHead(206, { ...head, 'content-range': `bytes ${range[0]}-${range[1]}/${buf.length}`, 'content-length': range[1] - range[0] + 1 });
  res.end(buf.subarray(range[0], range[1] + 1));
}
// Another member's Moodle photo, shown next to their messages.
route('GET', '/api/chat/photo/:uid', async (req, url, p, res, ctx) => {
  // Only for people whose messages are in the room right now: the answer must not tell who else uses the app.
  const wrote = isUid(p.uid) && (await chatRoom().logList()).some((e) => !e.t && e.uid === p.uid);
  if (!wrote) return send(res, 404, { error: 'אין תמונה' }, { 'cache-control': 'private, max-age=600' });
  return sendPhoto(res, await getStore().forUser(p.uid).load());
});

// ---------- private chats (docs/social.md "Private chats", 2026-12-01) ----------
// Besides the room everyone shares, anyone may open a chat with people they pick from the app's users (a search, like
// WhatsApp): one other person, or several with a name. A conversation is its own shared scope, shared('c<id>'), with
// the same log and files as the group room and the same rules for messages and media; which conversations exist and
// who is in each lives in the registry shared('convos'), one log entry per conversation:
//   { id, members: [uid], title, by, at, last: { id, at, uid, name, text, kind } | null }
// Only members can read, write or see that a conversation exists; anyone else gets the same 404 as for no conversation.
const convReg = () => getStore().shared('convos');
const convRoom = (cid) => getStore().shared(`c${cid}`);
const convBase = (cid) => `/api/convos/${cid}/chat`;
let convCache = null; // { at, list }: the registry, remembered for a few seconds (it is read on every app state)
export const _resetConvos = () => { convCache = null; };
async function convAll(fresh = false) {
  if (!fresh && convCache && Date.now() - convCache.at < 15_000) return convCache.list;
  const list = (await convReg().logList()).filter((e) => Array.isArray(e.members));
  convCache = { at: Date.now(), list };
  return list;
}
const convMine = async (uid, fresh) => (await convAll(fresh)).filter((c) => c.members.includes(uid));
async function convOf(ctx, cid) {
  const c = isMsgId(cid) ? await convReg().logGet(cid) : null;
  if (!c || !Array.isArray(c.members) || !c.members.includes(ctx.uid)) throw chatErr('השיחה לא נמצאה.', 404, 'noconv');
  return c;
}
/** The people in the app someone can start a chat with: everyone with a name, but not the demo and not themselves. */
async function convPeople() {
  return (await getStore().users()).filter((u) => u.uid && u.uid !== DEMO_UID && u.name).map((u) => ({ uid: u.uid, name: String(u.name).slice(0, 80) }));
}
async function convOut(c, me) {
  const names = new Map((await convPeople()).map((u) => [u.uid, u.name]));
  return { id: c.id, title: c.title || null, at: c.at, last: c.last || null, by: c.by,
    members: c.members.map((uid) => ({ uid, name: names.get(uid) || 'מישהו', me: uid === me })) };
}
async function convSave(c) { await convReg().logAdd(c.id, c); convCache = null; return c; }
const lastOf = (msg) => ({ id: msg.id, at: msg.at, uid: msg.uid, name: msg.name, text: Array.from(msg.text || '').slice(0, 80).join(''), kind: msg.media?.kind || null });
async function convTouch(cid, msg) { // the newest message, for the list of chats (read fresh: members may have changed)
  const c = await convReg().logGet(cid);
  if (c) await convSave({ ...c, last: lastOf(msg) });
}
const UNREAD_CAP = 99; // shown as "99+"
/** How many messages from others came after `seen` (the newest one this device has shown). No mark: everything. */
async function unreadIn(room, seen, me) {
  const entries = await room.logList(isMsgId(seen) ? { after: seen } : {});
  return Math.min(UNREAD_CAP + 1, entries.filter((e) => !e.t && e.uid !== me).length);
}
async function convMembers(raw, me) {
  if (!Array.isArray(raw)) throw chatErr('צריך לבחור עם מי.', 400, 'badmembers');
  const known = new Set((await convPeople()).map((u) => u.uid));
  const ids = [...new Set(raw.map(String))].filter((u) => u !== me);
  if (!ids.length || ids.some((u) => !isUid(u) || !known.has(u))) throw chatErr('אחד האנשים לא נמצא באפליקציה.', 400, 'badmembers');
  return ids;
}
const convTitle = (v) => (v == null ? null : String(v).replace(/\s+/g, ' ').trim().slice(0, 60) || null);

route('GET', '/api/people', async (req, url, p, res, ctx) => ({ people: (await convPeople()).filter((u) => u.uid !== ctx.uid).sort((a, b) => a.name.localeCompare(b.name, 'he')), avatars: await avatarVersions() }));
// The list of chats. `seen` (JSON { general | <conversation id>: newest message id this device has shown }) asks for
// unread counts like WhatsApp's; the group room comes with its newest message for the preview. A device without a
// mark for the group room gets no count there (it would be the whole history), only the dot.
route('GET', '/api/convos', async (req, url, p, res, ctx) => {
  let seen = {};
  try { const v = JSON.parse(url.searchParams.get('seen') || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) seen = v; } catch { /* no counts */ }
  const mine = await convMine(ctx.uid, true);
  const out = await Promise.all(mine.map(async (c) => ({ ...(await convOut(c, ctx.uid)), unread: c.last && c.last.uid !== ctx.uid && c.last.id > String(seen[c.id] || '') ? await unreadIn(convRoom(c.id), seen[c.id], ctx.uid) : 0 })));
  const room = chatRoom();
  const newest = (await room.logList({ limit: 10 })).filter((e) => !e.t).at(-1) || null;
  const gSeen = seen.general;
  return {
    convos: out.sort((a, b) => (b.last?.at || b.at) - (a.last?.at || a.at)), me: ctx.uid, avatars: await avatarVersions(),
    general: { last: newest ? lastOf(newest) : null, unread: newest && isMsgId(gSeen) && newest.id > gSeen && newest.uid !== ctx.uid ? await unreadIn(room, gSeen, ctx.uid) : 0 },
  };
});
route('POST', '/api/convos', async (req, url, p, res, ctx) => {
  if (ctx.uid === DEMO_UID) throw chatErr('בהדגמה אי אפשר לפתוח שיחות.', 403, 'demo');
  const b = await json(req);
  const others = await convMembers(b?.members, ctx.uid);
  const title = convTitle(b?.title);
  if (others.length + 1 > CONV_MAX_MEMBERS) throw chatErr(`אפשר עד ${CONV_MAX_MEMBERS} אנשים בשיחה.`, 400, 'toomany');
  const mine = await convMine(ctx.uid, true);
  if (others.length === 1 && !title) { // one to one: the same two people always get the same chat
    const same = mine.find((c) => c.members.length === 2 && !c.title && c.members.includes(others[0]));
    if (same) return { convo: await convOut(same, ctx.uid) };
  }
  if (mine.length >= CONV_PER_PERSON) throw chatErr('יש לך יותר מדי שיחות. אפשר לצאת מאחת ישנה.', 400, 'toomany');
  const c = await convSave({ id: newId(), members: [ctx.uid, ...others], title, by: ctx.uid, at: Date.now(), last: null });
  return { convo: await convOut(c, ctx.uid) };
});
route('PUT', '/api/convos/:cid', async (req, url, p, res, ctx) => {
  const c = await convOf(ctx, p.cid);
  const b = await json(req);
  const add = b?.add ? await convMembers(b.add, ctx.uid) : [];
  const members = [...new Set([...c.members, ...add])];
  if (members.length > CONV_MAX_MEMBERS) throw chatErr(`אפשר עד ${CONV_MAX_MEMBERS} אנשים בשיחה.`, 400, 'toomany');
  const next = { ...c, members, title: 'title' in (b || {}) ? convTitle(b.title) : c.title };
  return { convo: await convOut(await convSave(next), ctx.uid) };
});
// Leaving: the person is taken out; the last one out takes the conversation, its messages and files with them.
route('DELETE', '/api/convos/:cid', async (req, url, p, res, ctx) => {
  const c = await convOf(ctx, p.cid);
  const members = c.members.filter((u) => u !== ctx.uid);
  if (members.length) { await convSave({ ...c, members }); return { ok: true }; }
  const room = convRoom(c.id);
  for (const e of await room.logList()) { await room.logDel(e.id); if (e.media?.fid) await room.delFile(e.media.fid).catch(() => {}); }
  await convReg().logDel(c.id);
  convCache = null;
  return { ok: true };
});
route('GET', '/api/convos/:cid/chat', async (req, url, p, res, ctx) => {
  const c = await convOf(ctx, p.cid);
  const after = url.searchParams.get('after');
  const before = url.searchParams.get('before');
  for (const v of [after, before]) if (v != null && !isMsgId(v)) throw chatErr('בקשה לא תקינה', 400, 'badid');
  const entries = await convRoom(c.id).logList(after ? { after } : { before: before || undefined });
  const msgs = entries.filter((e) => !e.t);
  return {
    messages: (after ? msgs : msgs.slice(-PAGE)).map((m) => chatOut(m, convBase(c.id))),
    deleted: after ? entries.filter((e) => e.t === 'del').map((e) => e.target) : [],
    cursor: entries.at(-1)?.id ?? after ?? null,
    more: !after && msgs.length > PAGE,
    me: ctx.uid, canModerate: false, convo: await convOut(c, ctx.uid), avatars: await avatarVersions(),
  };
});
route('POST', '/api/convos/:cid/chat', async (req, url, p, res, ctx) => {
  const c = await convOf(ctx, p.cid);
  const b = await json(req);
  const text = cleanText(b?.text);
  if (text == null) throw chatErr(`הודעה צריכה להיות בין תו אחד ל־${TEXT_MAX} תווים.`, 400, 'badtext');
  const name = await chatGate(ctx);
  const room = convRoom(c.id);
  await chatMakeRoom(room, 0, CONV_MEDIA_BUDGET);
  const r = await chatAdd(ctx, name, { text, replyTo: b.replyTo }, room, convBase(c.id));
  await convTouch(c.id, r.msg);
  return { message: r.message };
});
route('POST', '/api/convos/:cid/chat/media', async (req, url, p, res, ctx) => {
  const c = await convOf(ctx, p.cid);
  const name = await chatGate(ctx);
  let caption;
  try { caption = decodeURIComponent(String(req.headers['x-caption'] || '')); } catch { caption = null; }
  const text = caption == null || caption.length > CAPTION_MAX ? null : cleanText(caption, { allowEmpty: true });
  if (text == null) throw chatErr(`הטקסט שליד תמונה או הקלטה יכול להיות עד ${CAPTION_MAX} תווים.`, 400, 'badtext');
  const buf = await readBody(req, MEDIA_MAX);
  const what = sniffMedia(buf);
  if (!what) throw chatErr('אפשר לשלוח כאן רק תמונה, GIF או הקלטה קולית.', 400, 'badmedia');
  const room = convRoom(c.id);
  await chatMakeRoom(room, buf.length, CONV_MEDIA_BUDGET);
  const fid = newId();
  await room.putFile(fid, buf);
  try {
    const r = await chatAdd(ctx, name, { text, replyTo: url.searchParams.get('reply'), media: { ...what, fid, size: buf.length, ...mediaMeta(url.searchParams) } }, room, convBase(c.id));
    await convTouch(c.id, r.msg);
    return { message: r.message };
  } catch (e) { await room.delFile(fid).catch(() => {}); throw e; }
});
route('DELETE', '/api/convos/:cid/chat/:mid', async (req, url, p, res, ctx) => {
  const c = await convOf(ctx, p.cid);
  const room = convRoom(c.id);
  const msg = isMsgId(p.mid) ? await room.logGet(p.mid) : null;
  if (!msg || msg.t) throw chatErr('ההודעה לא נמצאה.', 404, 'gone');
  if (msg.uid !== ctx.uid) throw chatErr('אפשר למחוק רק הודעות שלך.', 403, 'notyours');
  await room.logDel(msg.id);
  if (msg.media?.fid) await room.delFile(msg.media.fid).catch(() => {});
  const note = { id: newId(), t: 'del', target: msg.id, by: ctx.uid, at: Date.now() };
  await room.logAdd(note.id, note);
  for (const e of await room.logList()) {
    if (!e.t && e.replyTo?.id === msg.id) await room.logAdd(e.id, { ...e, replyTo: { id: msg.id, name: '', text: '', kind: null, gone: true } });
  }
  if (c.last?.id === msg.id) await convSave({ ...(await convReg().logGet(c.id)), last: { ...c.last, text: '', kind: null, gone: true } });
  return { ok: true };
});
route('GET', '/api/convos/:cid/chat/media/:fid', async (req, url, p, res, ctx) => {
  const c = await convOf(ctx, p.cid).catch(() => null);
  const buf = c && isMsgId(p.fid) ? await convRoom(c.id).getFile(p.fid) : null;
  return sendMedia(req, res, buf);
});

// Proxy Moodle files so the token never reaches the browser.
route('GET', '/api/file', async (req, url, p, res, ctx) => {
  const { connection: conn } = await ctx.store.load();
  const target = url.searchParams.get('url') || '';
  if (!conn) return send(res, 400, { error: 'אין חיבור ל־Moodle' });
  let t;
  try { t = new URL(target); } catch { return send(res, 400, { error: 'כתובת לא תקינה' }); }
  if (t.origin !== new URL(conn.baseUrl).origin) return send(res, 403, { error: 'אפשר לפתוח רק קבצים מה־Moodle שלך' });
  const client = clientFor(conn);
  const upstream = await client.fetch(client.fileUrl(target), { signal: AbortSignal.timeout(120000) });
  if (!upstream.ok) return send(res, upstream.status, { error: `ה־Moodle החזיר שגיאה ${upstream.status}` });
  const name = url.searchParams.get('name') || decodeURIComponent(t.pathname.split('/').pop());
  res.writeHead(200, {
    'content-type': upstream.headers.get('content-type') || 'application/octet-stream',
    'content-disposition': `${url.searchParams.get('download') ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(name)}`,
    'cache-control': 'private, no-store',
  });
  for await (const chunk of upstream.body) res.write(chunk);
  res.end();
});

// ---------- Claude connector (lib/mcp.js, docs/claude-connector.md) ----------
// A person's own link, /api/mcp/<uid>.<secret>, added in Claude as a custom connector. The link IS the key: whoever has
// it can read that person's Moodle+ data (never the Moodle token, library login or Gmail). It lives top-level in their
// state as claudeLink = { secret, createdAt, lastUsedAt }, not in state.user, so publicState never sends it; GET
// /api/claude hands it to its owner when they ask to copy it. A new link replaces the old one; removing it turns it off.
const LINK_RE = /^([a-z0-9]{1,32})\.([0-9a-f]{48})$/;
const linkOrigin = (req) => (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : originOf(req));
const claudeOut = (req, uid, link) => (link ? { link: `${linkOrigin(req)}/api/mcp/${uid}.${link.secret}`, createdAt: link.createdAt, lastUsedAt: link.lastUsedAt || null } : { link: null });
const sameSecret = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(String(a)).digest(), crypto.createHash('sha256').update(String(b)).digest());

route('GET', '/api/claude', async (req, url, p, res, ctx) => claudeOut(req, ctx.uid, (await ctx.store.load()).claudeLink));
route('POST', '/api/claude', async (req, url, p, res, ctx) => {
  if (ctx.uid === DEMO_UID) throw Object.assign(new Error('לנתוני ההדגמה אין קישור ל־Claude.'), { status: 400 });
  const s = await ctx.store.update((x) => { x.claudeLink = { secret: crypto.randomBytes(24).toString('hex'), createdAt: Date.now(), lastUsedAt: null }; });
  return { ...publicState(s, ctx), ...claudeOut(req, ctx.uid, s.claudeLink) };
});
route('DELETE', '/api/claude', (req, url, p, res, ctx) => update(ctx, (s) => { s.claudeLink = null; }));

const mcpRoute = async (req, url, p, res) => {
  const m = LINK_RE.exec(p.key || '');
  const store = m && await userStore(getStore(), m[1]);
  const link = store && (await store.load()).claudeLink;
  // A wrong, old or removed link looks exactly like an address that does not exist.
  if (!link?.secret || !sameSecret(link.secret, m[2])) return send(res, 404, { error: 'כתובת לא מוכרת' });
  const uid = m[1];
  if (!link.lastUsedAt || Date.now() - link.lastUsedAt > 3600_000) { // shown in Settings; written at most once an hour
    await store.update((s) => { if (s.claudeLink?.secret === link.secret) s.claudeLink.lastUsedAt = Date.now(); }).catch(() => {});
  }
  // A refused request is logged with its shape only (method, headers that matter, the error), never its content or the
  // link: Vercel's request log shows "400" and nothing else, which is how a friend's failing connection went unexplained.
  const shape = { uid, http: req.method, version: req.headers['mcp-protocol-version'] || null, accept: req.headers.accept || null, type: req.headers['content-type'] || null, encoding: req.headers['content-encoding'] || null };
  const refused = (status, error) => console.warn(`[mcp] refused ${JSON.stringify({ status, ...shape, error })}`);
  let body;
  if (req.method === 'POST') {
    const buf = await readBody(req);
    shape.bytes = buf.length;
    try { body = buf.length ? JSON.parse(buf.toString('utf8')) : undefined; } catch {
      refused(400, 'body is not JSON');
      return send(res, 400, { jsonrpc: '2.0', error: { code: -32700, message: 'Parse error' }, id: null });
    }
    shape.methods = (Array.isArray(body) ? body : [body]).map((m) => m?.method || (m?.result !== undefined ? 'response' : '?')).slice(0, 5);
  }
  // A newer client may name a protocol version this SDK does not know yet, and the SDK refuses every such request with
  // 400. The answers are the same shape, so treat it as the version agreed at initialize (the SDK's default) instead.
  const { SUPPORTED_PROTOCOL_VERSIONS } = await import('@modelcontextprotocol/sdk/types.js');
  if (shape.version && !SUPPORTED_PROTOCOL_VERSIONS.includes(shape.version)) {
    console.warn(`[mcp] unknown protocol version ${JSON.stringify(shape.version)}: served as the default`);
    delete req.headers['mcp-protocol-version'];
    // The SDK builds its request from the raw header list (pairs of name, value), so it has to go there too.
    const raw = [];
    for (let i = 0; i < req.rawHeaders.length; i += 2) if (req.rawHeaders[i].toLowerCase() !== 'mcp-protocol-version') raw.push(req.rawHeaders[i], req.rawHeaders[i + 1]);
    req.rawHeaders.length = 0;
    req.rawHeaders.push(...raw);
  }
  // Catch the SDK's own refusals (406, 415, 400 …) for the log line above.
  const parts = [];
  const keep = (c) => { if (res.statusCode >= 400 && c && typeof c !== 'function') parts.push(Buffer.from(c)); };
  const write = res.write.bind(res);
  const end = res.end.bind(res);
  res.write = (chunk, ...rest) => { keep(chunk); return write(chunk, ...rest); };
  res.end = (chunk, ...rest) => {
    keep(chunk);
    if (res.statusCode >= 400) {
      let error = null;
      try { error = JSON.parse(Buffer.concat(parts).toString('utf8')).error?.message || null; } catch { /* not JSON */ }
      refused(res.statusCode, error);
    }
    return end(chunk, ...rest);
  };
  const { serveMcp } = await import('./mcp.js');
  await serveMcp(req, res, body, {
    load: async () => { const s = await store.load(); applyTimeZone(s); return s; },
    sync: () => syncNow(uid, store, 'claude'),
    update: (fn) => store.update(fn),
    view: { courseList, mergedTasks, computePlan, classOccurrences, examSuggestions, libraryBlocks },
    cleanClass: cleanEntry,
    files: {
      link: (fileurl, name) => fileLink(req, uid, link.secret, fileurl, name),
      zipLink: (courseId, sectionId, name) => zipLink(req, uid, link.secret, courseId, sectionId, name),
      get: async (fileurl) => {
        const { connection: conn } = await store.load();
        const upstream = await moodleFile(conn, fileurl, 60_000);
        const size = Number(upstream.headers.get('content-length') || 0);
        if (size > MCP_FILE_MAX) { upstream.body?.cancel().catch(() => {}); throw new Error(`file is ${Math.round(size / 1048576)} MB`); }
        const buf = Buffer.from(await upstream.arrayBuffer());
        return { buf, type: upstream.headers.get('content-type') || '' };
      },
    },
  });
};
for (const method of ['POST', 'GET', 'DELETE']) route(method, '/api/mcp/:key', mcpRoute, { public: true });

// Course files for the connector (2026-12-08). Claude hands the person a link per file, /api/mcp-file/<uid>.<expiry>.<sig>
// ?u=<Moodle file>&n=<name>, which downloads it with no sign-in. The signature is keyed by the person's connector secret,
// so a new or removed connector link ends every file link, and the secret itself never appears in a chat.
const FILE_LINK_TTL = 24 * 3600_000;
const MCP_FILE_MAX = 40 * 1048576; // what get_file will read into memory to give Claude its text
const FILE_KEY_RE = /^([a-z0-9]{1,32})\.(\d{10,14})\.([0-9a-f]{40})$/;
const fileSig = (secret, uid, exp, fileurl, name) => crypto.createHmac('sha256', secret).update(`file|${uid}|${exp}|${fileurl}|${name}`).digest('hex').slice(0, 40);
function fileLink(req, uid, secret, fileurl, name, now = Date.now()) {
  const exp = now + FILE_LINK_TTL;
  return `${linkOrigin(req)}/api/mcp-file/${uid}.${exp}.${fileSig(secret, uid, exp, fileurl, name)}?u=${encodeURIComponent(fileurl)}&n=${encodeURIComponent(name)}`;
}
/** A file from the person's own Moodle (never any other site), fetched with their token. Throws with a status. */
async function moodleFile(conn, target, timeout) {
  const fail = (status, msg) => Object.assign(new Error(msg), { status });
  if (!conn) throw fail(400, 'no Moodle connection');
  let t;
  try { t = new URL(target); } catch { throw fail(400, 'bad file address'); }
  if (t.origin !== new URL(conn.baseUrl).origin) throw fail(403, 'not a file of this Moodle');
  const client = clientFor(conn);
  const upstream = await client.fetch(client.fileUrl(target), { signal: AbortSignal.timeout(timeout) });
  if (!upstream.ok) throw fail(upstream.status, `Moodle answered ${upstream.status}`);
  return upstream;
}
// One zip of a whole course or one section (2026-12-08): /api/mcp-zip/<uid>.<expiry>.<sig>?c=<course>&s=<section id>&n=<name>,
// signed like the file links. The files are those of the person's materials at download time, fetched one by one and
// written as they come (stored, not compressed, like the app's own topic zip), so the function never holds more than a few.
const ZIP_MAX = 400 * 1048576; // the app's own limit for one download
const zipSig = (secret, uid, exp, c, sec, name) => crypto.createHmac('sha256', secret).update(`zip|${uid}|${exp}|${c}|${sec}|${name}`).digest('hex').slice(0, 40);
function zipLink(req, uid, secret, courseId, sectionId, name, now = Date.now()) {
  const exp = now + FILE_LINK_TTL;
  const sec = sectionId == null ? '' : String(sectionId);
  return `${linkOrigin(req)}/api/mcp-zip/${uid}.${exp}.${zipSig(secret, uid, exp, String(courseId), sec, name)}?c=${encodeURIComponent(courseId)}${sec ? `&s=${encodeURIComponent(sec)}` : ''}&n=${encodeURIComponent(name)}`;
}
route('GET', '/api/mcp-zip/:key', async (req, url, p, res) => {
  const m = FILE_KEY_RE.exec(p.key || '');
  const [c, sec, name] = ['c', 's', 'n'].map((k) => url.searchParams.get(k) || '');
  const store = m && Number(m[2]) > Date.now() && await userStore(getStore(), m[1]);
  const s = store && await store.load();
  const secret = s?.claudeLink?.secret;
  if (!secret || !crypto.timingSafeEqual(Buffer.from(m[3]), Buffer.from(zipSig(secret, m[1], m[2], c, sec, name)))) {
    return send(res, 404, { error: 'הקישור לא תקף (תוקפו 24 שעות). בקשו מ־Claude קישור חדש.' });
  }
  const { crc32, zipName } = await import('../public/zip.js');
  const taken = new Set();
  const list = (s.moodle.contents[c] || []).filter((x) => !sec || String(x.id) === sec).flatMap((x) => x.modules.flatMap((mod) => mod.files
    .filter((f) => /\/pluginfile\.php\//.test(f.fileurl || ''))
    .map((f) => ({ f, name: zipName(f.filename, taken, sec ? '' : x.name) }))));
  if (!list.length) return send(res, 404, { error: 'אין קבצים להורדה כאן.' });
  const total = list.reduce((n, x) => n + (x.f.filesize || 0), 0);
  if (total > ZIP_MAX) return send(res, 413, { error: `${Math.round(total / 1048576)} MB זה יותר מדי להורדה אחת. בקשו מ־Claude יחידה אחת בכל פעם.` });

  res.writeHead(200, {
    'content-type': 'application/zip',
    'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${zipName(name || 'Moodle', new Set())}.zip`)}`,
    'cache-control': 'private, no-store',
    'referrer-policy': 'no-referrer',
  });
  const out = (buf) => (res.write(buf) ? null : new Promise((r) => res.once('drain', r)));
  const enc = new TextEncoder();
  const central = [];
  const failed = [];
  let off = 0;
  const put = async (fileName, data, time) => {
    const n = enc.encode(fileName);
    const d = new Date(time || Date.now());
    const dosT = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dosD = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(dosT, 10); lh.writeUInt16LE(dosD, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(dosT, 12); ch.writeUInt16LE(dosD, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, n);
    off += 30 + n.length + data.length;
    await out(lh); await out(Buffer.from(n)); await out(data);
  };
  // Fetch up to three ahead, write in order.
  const fetchOne = async ({ f }) => {
    try { return Buffer.from(await (await moodleFile(s.connection, f.fileurl, 120_000)).arrayBuffer()); } catch { return null; }
  };
  const ahead = list.slice(0, 3).map(fetchOne);
  for (let i = 0; i < list.length; i++) {
    if (i + 3 < list.length) ahead.push(fetchOne(list[i + 3]));
    const data = await ahead[i];
    ahead[i] = null;
    if (data) await put(list[i].name, data, list[i].f.timemodified); else failed.push(list[i].f.filename);
  }
  if (failed.length) await put(zipName('קבצים שלא ירדו.txt', taken), Buffer.from(`${failed.join('\n')}\n`));
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  await out(cd);
  res.end(end);
}, { public: true });

route('GET', '/api/mcp-file/:key', async (req, url, p, res) => {
  const m = FILE_KEY_RE.exec(p.key || '');
  const fileurl = url.searchParams.get('u') || '';
  const name = url.searchParams.get('n') || '';
  const store = m && Number(m[2]) > Date.now() && await userStore(getStore(), m[1]);
  const s = store && await store.load();
  const secret = s?.claudeLink?.secret;
  // Wrong, expired, or from a connector link that was since replaced: the same 404 as an address that does not exist.
  if (!secret || !crypto.timingSafeEqual(Buffer.from(m[3]), Buffer.from(fileSig(secret, m[1], m[2], fileurl, name)))) {
    return send(res, 404, { error: 'הקישור לא תקף (תוקפו 24 שעות). בקשו מ־Claude קישור חדש.' });
  }
  let upstream;
  try { upstream = await moodleFile(s.connection, fileurl, 120_000); } catch (e) { return send(res, e.status || 502, { error: e.message }); }
  res.writeHead(200, {
    'content-type': upstream.headers.get('content-type') || 'application/octet-stream',
    'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name || decodeURIComponent(new URL(fileurl).pathname.split('/').pop()))}`,
    'cache-control': 'private, no-store',
    'referrer-policy': 'no-referrer',
  });
  for await (const chunk of upstream.body) res.write(chunk);
  res.end();
}, { public: true });

// ---------- job openings for electrical engineers (lib/jobs/*, docs/jobs.md) ----------
// The list is the same for everyone, so it lives in the shared scope "jobs", not in anyone's own data. It is filled
// by a scan: once a day by the cron below, and on request when the screen finds it old.
const JOBS_STALE_MS = 26 * 3600_000;   // the screen asks for a scan when the list is older than this
const JOBS_MIN_GAP_MS = 6 * 3600_000;  // …and nobody but the owner may scan more often than this
const JOBS_BUDGET_MS = 240_000;        // a scan stops asking for descriptions after this (the function may run 300 s)
const jobsErr = (msg, status, code) => Object.assign(new Error(msg), { status, code });
let jobsDeps = null;
/** Tests replace the sources, the readers and the network. */
export const _setJobsDeps = (deps) => { jobsDeps = deps; };
const jobsEnv = () => ({ sources: allSources(), readers: READERS, fetch: globalThis.fetch, budgetMs: JOBS_BUDGET_MS, runScan, ...jobsDeps });
const publicJob = ({ ref, locFull, ...job }) => job;

async function jobsOut(snapshot, ctx) {
  const env = jobsEnv();
  const byId = new Map(env.sources.map((s) => [s.id, s]));
  return {
    scannedAt: snapshot?.scannedAt ?? null,
    stale: !snapshot || Date.now() - snapshot.scannedAt > JOBS_STALE_MS,
    scanning: await isLocked(getStore(), Date.now()),
    canForce: ctx.uid === ownerUid(),
    jobs: (snapshot?.jobs || []).map(publicJob),
    companies: snapshot?.companies || {},
    sources: Object.entries(snapshot?.sources || {}).map(([id, s]) => ({ id, company: byId.get(id)?.company || id, ok: s.ok, everOk: s.lastOk != null, generated: !!byId.get(id)?.generated, count: s.count, error: s.error })),
    fields: FIELDS, levels: LEVELS, areas: AREAS,
  };
}

/** One scan, under the lock. Returns the new snapshot, or null when another scan is running. */
async function jobsScan() {
  const root = getStore();
  if (!(await tryLock(root, Date.now()))) return null;
  try {
    const { runScan: run, ...env } = jobsEnv();
    const [prev, prevDesc] = await Promise.all([loadSnapshot(root), loadDesc(root)]);
    const out = await run({ prev, prevDesc, ...env, now: Date.now() });
    await saveScan(root, out);
    return out.snapshot;
  } finally { await unlock(root).catch(() => {}); }
}

route('GET', '/api/jobs', async (req, url, p, res, ctx) => jobsOut(await loadSnapshot(getStore()), ctx));

route('POST', '/api/jobs/scan', async (req, url, p, res, ctx) => {
  const last = await loadSnapshot(getStore());
  if (last && ctx.uid !== ownerUid() && Date.now() - last.scannedAt < JOBS_MIN_GAP_MS) throw jobsErr('המשרות נסרקו לא מזמן.', 429, 'toosoon');
  const snapshot = await jobsScan();
  if (!snapshot) throw jobsErr('סריקה כבר רצה.', 409, 'busy');
  return jobsOut(snapshot, ctx);
});

route('GET', '/api/jobs/:jid', async (req, url, p, res, ctx) => {
  const root = getStore();
  const job = /^[0-9a-f]{16}$/.test(p.jid) ? (await loadSnapshot(root))?.jobs.find((j) => j.id === p.jid) : null;
  if (!job) throw jobsErr('המשרה כבר לא ברשימה.', 404, 'gone');
  const stored = (await loadDesc(root))[job.id];
  if (stored) return { job: publicJob(job), description: stored };
  // The scan had no time for this one (or its source refused then): ask now, once, and keep the answer.
  const env = jobsEnv();
  const source = env.sources.find((s) => s.id === job.src);
  const reader = source && env.readers[source.kind];
  let description = null;
  if (reader?.detail) {
    try {
      description = applyDetail(job, await reader.detail(source, job, { fetch: env.fetch })) || null;
      if (description) await saveDesc(root, { ...(await loadDesc(root)), [job.id]: description });
    } catch { /* shown without a description; the link still works */ }
  }
  return { job: publicJob(job), description };
});

// Daily (Vercel Cron, `Authorization: Bearer $CRON_SECRET`, like /api/cron/sync).
route('GET', '/api/cron/jobs', async (req, url, p, res) => {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return send(res, 401, { error: 'Unauthorized' });
  const began = Date.now();
  const snapshot = await jobsScan();
  if (!snapshot) return cronDone('jobs', { ok: false, busy: true });
  const states = Object.values(snapshot.sources);
  return cronDone('jobs', { ok: true, jobs: snapshot.jobs.length, sourcesOk: states.filter((s) => s.ok).length, sourcesFailed: states.filter((s) => !s.ok).length, seconds: Math.round((Date.now() - began) / 1000) });
}, { public: true });

// ---------- the owner's admin panel and analytics (lib/analytics.js, docs/admin.md, 2026-12-03) ----------
// Owner only (OWNER_MOODLE_UID): everyone else gets the same 403 as for the feedback box. The top half is the admin
// (health, background jobs, actions, the people), the bottom half the numbers and the log. Nothing secret is sent:
// no tokens, passwords, links or push addresses, only whether each thing is set up and how it is going.
const BOOT = Date.now();
const anBox = () => getStore().shared('analytics');
function note(ev) { return track(anBox(), ev); }
const visitNoted = new Map(); // uid -> when this server instance last wrote their visit
const VISIT_GAP = 30 * 60_000; // one "visit" per person per half hour of use
async function noteVisit(req, ctx) {
  if (ctx.uid === DEMO_UID || Date.now() - (visitNoted.get(ctx.uid) || 0) < VISIT_GAP) return;
  visitNoted.set(ctx.uid, Date.now());
  try {
    const u = await getStore().getUser(ctx.uid);
    if (u && Date.now() - (u.seenAt || 0) < VISIT_GAP) return; // another instance wrote it
    const d = deviceOf(req.headers['user-agent'], req.headers['x-mo-d']);
    await getStore().putUser(ctx.uid, { seenAt: Date.now(), ...d });
    await note({ t: 'visit', uid: ctx.uid, ...d });
  } catch (e) { console.warn('[analytics] visit:', e.message); }
}
const CRON_JOBS = [ // the background jobs and when they run (vercel.json), Israel time in winter
  { job: 'library', l: 'חדרי ספרייה', when: 'כל שעה עגולה' }, { job: 'library-tick', l: 'ספרייה (תור)', when: 'כל שעה עגולה' },
  { job: 'push', l: 'התראות', when: 'כל שעה ב־:30' }, { job: 'sync', l: 'סנכרון יומי', when: '06:00' },
  { job: 'news', l: 'חדשות', when: '06:15' }, { job: 'jobs', l: 'משרות', when: '05:00' },
];
async function mapLimit(xs, n, fn) {
  const out = new Array(xs.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { for (let k = i++; k < xs.length; k = i++) out[k] = await fn(xs[k]); }));
  return out;
}
function personOut(u, s, events) {
  const mine = events.filter((e) => e.uid === u.uid);
  const week = mine.filter((e) => e.at >= Date.now() - 7 * DAY);
  const lastVisit = mine.filter((e) => e.t === 'visit').at(-1)?.at || 0;
  const syncs = mine.filter((e) => e.t === 'sync');
  const lastFail = syncs.filter((e) => !e.ok).at(-1) || null;
  const acct = s ? libraryAccount(u.uid, s) : null;
  return {
    uid: u.uid, name: u.name || null, owner: u.uid === ownerUid(),
    createdAt: u.createdAt || null, lastSignInAt: u.lastSignInAt || null, signIns: u.signIns || 0,
    seenAt: Math.max(u.seenAt || 0, lastVisit, u.lastSignInAt || 0) || null,
    dev: u.dev || null, browser: u.browser || null, app: u.app || null,
    devices: [...new Set(mine.map((e) => e.dev).filter(Boolean))],
    visits7: week.filter((e) => e.t === 'visit').length,
    syncs7: week.filter((e) => e.t === 'sync').length, syncFails7: week.filter((e) => e.t === 'sync' && !e.ok).length,
    lastSyncFail: lastFail && { at: lastFail.at, msg: lastFail.msg || '' },
    errors7: week.filter((e) => e.t === 'error').length,
    loaded: !!s,
    moodle: s && { connected: !!s.connection, error: s.connection?.error || null, syncedAt: s.moodle?.syncedAt || null,
      courses: (s.moodle?.courses || []).length, tasks: (s.moodle?.tasks || []).length, autoSyncHours: Number(s.user?.settings?.autoSyncHours) || 0 },
    gmail: s?.gmail ? { connected: !!s.gmail.refreshToken, error: s.gmail.error || null, syncedAt: s.gmail.syncedAt || null } : null,
    library: acct ? { broken: !!acct.broken, lastError: getLib(s).lastError || null } : null,
    claude: s?.claudeLink ? { createdAt: s.claudeLink.createdAt || null, lastUsedAt: s.claudeLink.lastUsedAt || null } : null,
    push: s?.push?.subs?.length || 0,
    avatar: !!s?.user?.avatarV, planner: !!s?.user?.settings?.autoPlan,
    timetable: (s?.user?.timetable || []).length, ownTasks: (s?.user?.tasks || []).length,
    schedulePage: s?.scheduleSource ? { checkedAt: s.scheduleSource.checkedAt || null, error: s.scheduleSource.error || null, count: s.scheduleSource.count || 0 } : null,
    palette: s?.user?.settings?.palette || null,
  };
}
async function adminHealth(events) {
  const root = getStore();
  const last = (job) => events.filter((e) => e.t === 'cron' && e.job === job).at(-1) || null;
  const [edition, snapshot] = await Promise.all([newsGet(newsDay()).catch(() => null), loadSnapshot(root).catch(() => null)]);
  return {
    store: root.kind, node: process.version, bootAt: BOOT,
    deploy: { env: process.env.VERCEL_ENV || 'local', url: process.env.VERCEL_URL || null, region: process.env.VERCEL_REGION || null, id: process.env.VERCEL_DEPLOYMENT_ID || null },
    env: [
      ['SESSION_SECRET', 'כניסה (עוגיות)', sessionSecretReady()], ['OWNER_MOODLE_UID', 'מנהל', !!ownerUid()], ['CRON_SECRET', 'משימות רקע', !!process.env.CRON_SECRET],
      ['ANTHROPIC_API_KEY', 'Claude (חדשות)', !!process.env.ANTHROPIC_API_KEY], ['GOOGLE_CLIENT_ID', 'Gmail', gmailConfigured()],
      ['VAPID', 'התראות', pushConfigured()], ['LIBRARY_ENC_KEY', 'ספרייה', sealReady()],
    ].map(([key, l, ok]) => ({ key, l, ok })),
    flags: [['POLISH_FOR_EVERYONE', polishForAll()], ['LAB_FOR_EVERYONE', process.env.LAB_FOR_EVERYONE !== '0']].map(([key, on]) => ({ key, on })),
    crons: CRON_JOBS.map((c) => { const e = last(c.job); return { ...c, at: e?.at || null, ok: e ? e.ok !== false : null, out: e?.out || null }; }),
    news: edition ? { date: edition.date, stories: edition.stories?.length || 0, generatedAt: edition.generatedAt || null, stale: newsStale(edition), usage: edition.usageBy || null } : null,
    jobs: snapshot ? { scannedAt: snapshot.scannedAt || null, count: snapshot.jobs?.length || 0 } : null,
  };
}
route('GET', '/api/admin', async (req, url, p, res, ctx) => {
  ownerOnly(ctx);
  const root = getStore();
  const [reg, events, chat, convos] = await Promise.all([root.users().catch(() => []), anBox().logList(), chatRoom().logList().catch(() => []), convAll(true).catch(() => [])]);
  const people = reg.filter((u) => isUid(u?.uid) && u.uid !== DEMO_UID);
  const users = await mapLimit(people, 6, async (u) => personOut(u, await root.forUser(u.uid).load().catch(() => null), events));
  users.sort((a, b) => (b.seenAt || 0) - (a.seenAt || 0));
  const chatTimes = chat.filter((e) => !e.t).map((e) => e.at);
  const stats = buildStats({ events, users, chatTimes });
  stats.chat = { messages: chatTimes.length, convos: convos.length, privateMembers: new Set(convos.flatMap((c) => c.members)).size };
  return { at: Date.now(), users, stats, health: await adminHealth(events), log: events.slice(-500).reverse(), logTotal: events.length, types: EVENT_TYPES, keepDays: KEEP_DAYS, avatars: await avatarVersions() };
});
// Older log entries (the list shows the newest 500 at first).
route('GET', '/api/admin/log', async (req, url, p, res, ctx) => {
  ownerOnly(ctx);
  const before = url.searchParams.get('before');
  if (before != null && !isMsgId(before)) throw Object.assign(new Error('בקשה לא תקינה'), { status: 400 });
  return { log: (await anBox().logList({ before: before || undefined, limit: 500 })).reverse() };
});
// Actions. Each one is in the log as `admin`, with what it did.
const adminAct = async (ctx, what, run) => {
  ownerOnly(ctx);
  const t0 = Date.now();
  try {
    const out = await run();
    await note({ t: 'admin', uid: ctx.uid, why: what, ok: true, ms: Date.now() - t0 });
    return out;
  } catch (e) {
    await note({ t: 'admin', uid: ctx.uid, why: what, ok: false, ms: Date.now() - t0, msg: e.message });
    throw e;
  }
};
route('POST', '/api/admin/sync-due', (req, url, p, res, ctx) => adminAct(ctx, 'sync-due', async () => {
  const out = await syncDueUsers();
  return { synced: out.synced.length, failed: out.failed.length, skipped: out.skipped };
}));
route('POST', '/api/admin/users/:uid/sync', (req, url, p, res, ctx) => adminAct(ctx, 'sync-user', async () => {
  if (!isUid(p.uid) || p.uid === DEMO_UID || !(await getStore().getUser(p.uid))) throw Object.assign(new Error('המשתמש לא נמצא.'), { status: 404 });
  const st = await syncNow(p.uid, await userStore(getStore(), p.uid), 'admin');
  return { ok: true, syncedAt: st.moodle?.syncedAt || null };
}));
route('POST', '/api/admin/news', (req, url, p, res, ctx) => adminAct(ctx, 'news', async () => {
  if (!process.env.ANTHROPIC_API_KEY) throw Object.assign(new Error('חסר ANTHROPIC_API_KEY בשרת.'), { status: 503 });
  const date = newsDay();
  const have = await newsGet(date);
  if (have && !newsStale(have)) return { status: 'already', stories: have.stories?.length || 0 };
  const r = await newsBuild(date);
  return { status: r.status, stories: r.edition?.stories?.length || 0, error: r.error || null };
}));
route('POST', '/api/admin/jobs', (req, url, p, res, ctx) => adminAct(ctx, 'jobs', async () => {
  const snap = await jobsScan();
  return snap ? { ok: true, jobs: snap.jobs.length } : { ok: false, busy: true };
}));

// ---------- entry point ----------

/**
 * Handle an /api/* request. `allowedHosts` (local mode) blocks DNS-rebinding;
 * the x-mo header blocks cross-site form posts; the session cookie gates every non-public route.
 */
export async function handleApi(req, res, { allowedHosts = null } = {}) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  // Vercel rewrites /api/* to the single function and passes the original path in __p.
  const pathname = url.searchParams.get('__p') || url.pathname;
  let hit = null; // the route and person, for the admin panel's error log
  try {
    if (allowedHosts && !allowedHosts.has(req.headers.host)) return send(res, 403, { error: 'Forbidden host' });
    if (ON_VERCEL && !sessionSecretReady()) return send(res, 503, { error: 'צריך להגדיר את משתנה הסביבה SESSION_SECRET ב־Vercel כדי להגן על הנתונים, ואז לפרוס מחדש.' });
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.re.exec(pathname);
      if (!m) continue;
      // Every non-public handler gets ctx = { uid, store }: the signed-in person and their own data, nothing else.
      let ctx;
      hit = { path: `${req.method} ${r.pattern}` };
      if (!r.public) {
        const uid = currentUser(req);
        if (!isUid(uid)) return send(res, 401, { error: 'צריך להתחבר', code: 'auth' });
        if (req.method !== 'GET' && req.headers['x-mo'] !== '1') return send(res, 403, { error: 'Missing header' });
        hit.uid = uid;
        ctx = { uid, store: await userStore(getStore(), uid) };
      }
      const out = await r.handler(req, url, m.groups || {}, res, ctx);
      if (!res.headersSent && out !== undefined) send(res, 200, out);
      return;
    }
    return send(res, 404, { error: 'כתובת לא מוכרת' });
  } catch (e) {
    if (!(e instanceof MoodleError) && !e.status) {
      console.error(e);
      await note({ t: 'error', uid: hit?.uid, path: hit?.path || `${req.method} ${pathname.slice(0, 80)}`, msg: e.message });
    }
    if (!res.headersSent) send(res, e.status || (e instanceof MoodleError ? 422 : 500), { error: e.message, code: e.code });
    else res.end();
  }
}
