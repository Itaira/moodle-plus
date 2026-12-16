// Claude connector: one person's Moodle+ data as an MCP server (docs/claude-connector.md).
//
// The person copies their own link from Settings (/api/mcp/<uid>.<secret>) and adds it in Claude as a custom connector.
// app.js checks the link and hands this file a loader for THAT person's data only; nothing here can reach anyone else's.
// Stateless: every request builds a fresh server, answers, and is done (fits a serverless function).
// Loaded lazily by app.js, so the SDK costs nothing to requests that are not for the connector.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import * as z from 'zod';
import { expandPlans } from './dayplans.js';
import { cleanChanges, CHANGE_TYPES } from './classchanges.js';
import { fileKind, fileText } from './filetext.js';

const DAY = 86400_000;
const DEFAULT_TZ = 'Asia/Jerusalem';

/** "2026-11-27 23:59 Fri" in the person's time zone, or null. What Claude reads; it does not have to convert anything. */
export function when(ms, tz = DEFAULT_TZ) {
  if (!Number.isFinite(ms)) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  }).formatToParts(ms).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} ${p.weekday}`;
}

/** Midnight (in the process's zone, which app.js has set to the person's) of a YYYY-MM-DD, or of today. */
function dayStart(ymd, now = Date.now()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || '');
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const CLASS_TYPES = ['lecture', 'tutorial', 'lab', 'seminar', 'other']; // as app.js cleanEntry
const MAX_CLASSES = 50;        // per add_classes call
const MAX_CLASSES_TOTAL = 200; // in one schedule (app.js MAX_ENTRIES)
const clip = (t, n) => (t && t.length > n ? `${t.slice(0, n)}…` : t || '');
const result = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 1) }] });
const READ = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
/** A class's one-off change, as Claude reads it. */
const changeOut = (o) => ({
  ...(o.cancelled ? { cancelled: true } : {}), ...(o.extra ? { extraSession: true } : {}), ...(o.moved ? { movedHere: true } : {}),
  ...(o.change ? { change: o.change.label, changeNote: o.change.note || null } : {}),
  ...(o.notices?.length ? { notices: o.notices.map((n) => n.note) } : {}),
});

/**
 * The tools, over one person's data.
 * `load()` returns their state with the time zone applied; `view` holds app.js's own computations (the same ones the
 * screens use, so Claude sees what the app shows); `sync()` refreshes from Moodle; `update(fn)` changes their state
 * (only user.timetable, the active schedule's weekly classes, and user.classChanges); `cleanClass(entry)` is the app's
 * own check of one weekly class (app.js cleanEntry: throws on a bad day or time, keeps known fields only).
 */
const TEXT_PAGE = 60_000;          // characters of a file's text per get_file answer (more: call again with offset)
const EMBED_MAX = 2.5 * 1048576;   // a PDF or picture larger than this is offered as a link only (answers must stay under 4.5 MB)

export function buildServer({ load, sync, view, update, files, cleanClass }) {
  const server = new McpServer(
    { name: 'moodle-plus', title: 'Moodle+', version: '1.0.0' },
    {
      instructions: 'Moodle+ is one Tel Aviv University student\'s organiser: their courses, weekly timetable, homework and '
        + 'quizzes from Moodle, exams, the study plan the app built, announcements, and course materials. Course names, '
        + 'announcements and notes are mostly in Hebrew. Every time is already in the student\'s own time zone '
        + '("YYYY-MM-DD HH:MM Day"). Data comes from the last Moodle sync (see get_overview); call sync_moodle if it is old. '
        + 'Course files: every file in get_course_materials has a downloadUrl the student can open or download (valid 24 hours); '
        + 'and each course and section has a downloadAllUrl: ONE link that downloads all its files as a zip, the easiest way '
        + 'to give the student many files at once. get_file reads one file\'s contents. '
        + 'Tools that change the student\'s data: add_classes, update_class and remove_class edit their weekly timetable; '
        + 'sync_class_changes replaces their list of one-off class changes. Read get_timetable first, and tell the student '
        + 'what you changed.',
    },
  );

  // Common lookups for one request.
  const ctx = async () => {
    const s = await load();
    const tz = s.user.settings.timeZone || DEFAULT_TZ;
    const courses = view.courseList(s);
    const byId = new Map(courses.map((c) => [String(c.id), c]));
    const hidden = new Set(courses.filter((c) => c.hidden).map((c) => String(c.id)));
    const courseName = (id) => (id == null ? null : byId.get(String(id))?.fullname || null);
    return { s, tz, courses, hidden, courseName, at: (ms) => when(ms, tz) };
  };
  const taskOut = (t, c) => ({
    id: t.id, title: t.title, course: c.courseName(t.courseId), kind: t.kind,
    due: c.at(t.due), ...(t.dueEdited ? { dueSetByStudent: true, moodleDue: c.at(t.moodleDue) } : {}), done: !!t.done, ...(t.pinned ? { pinnedToPriority: true } : {}), submitted: t.submitted ?? null,
    estimateHours: Math.round((t.estimateMin / 60) * 10) / 10, url: t.url || null,
  });
  const examOut = (e, c) => ({
    title: e.title || c.courseName(e.courseId) || 'Exam', course: c.courseName(e.courseId), date: c.at(e.date),
    durationMin: e.durationMin || null, location: e.location || null, prepHours: e.prepHours ?? null,
  });
  const weeklyOut = (e, c) => ({
    id: e.id, day: DAYS[e.day], start: e.start, end: e.end, title: e.title, type: e.type, course: c.courseName(e.courseId),
    courseId: e.courseId ?? null, location: e.location || null, lecturer: e.lecturer || null,
    ...(e.dates ? { onlyOn: Object.keys(e.dates) } : {}), ...(e.fromArtifact ? { fromSchedulePage: true } : {}),
  });

  server.registerTool('get_overview', {
    title: 'Overview',
    description: 'Start here. Who the student is, when Moodle was last synced, their courses, today\'s classes, open deadlines in '
      + 'the next 14 days, upcoming exams, and how many announcements are unread.',
    inputSchema: {},
    annotations: READ,
  }, async () => {
    const c = await ctx();
    const now = Date.now();
    const today = dayStart(null, now);
    const open = view.mergedTasks(c.s).filter((t) => !t.done && !t.hidden && !c.hidden.has(String(t.courseId)) && t.due && t.due > now && t.due < now + 14 * DAY);
    const unread = c.s.moodle.news.filter((n) => !c.s.user.newsRead[n.id] && !n.moodleRead && !c.hidden.has(String(n.courseId))).length;
    return result({
      student: c.s.moodle.user?.fullname || null,
      university: c.s.moodle.user?.sitename || null,
      now: c.at(now), timeZone: c.tz,
      lastSync: c.s.moodle.syncedAt ? c.at(c.s.moodle.syncedAt) : 'never',
      moodleConnected: !!c.s.connection, moodleError: c.s.connection?.error || null,
      courses: c.courses.filter((x) => !x.hidden).map((x) => ({ id: x.id, name: x.fullname })),
      todaysClasses: view.classOccurrences(c.s, today, today + DAY).map((o) => ({ title: o.title, course: c.courseName(o.courseId), start: c.at(o.start), end: c.at(o.end), location: o.location || null, ...changeOut(o) })),
      openDeadlinesNext14Days: open.map((t) => taskOut(t, c)),
      upcomingExams: c.s.user.exams.filter((e) => e.date > now).sort((a, b) => a.date - b.date).map((e) => examOut(e, c)),
      unreadAnnouncements: unread,
    });
  });

  server.registerTool('list_courses', {
    title: 'Courses',
    description: 'The student\'s courses this semester: id (used by other tools), name, short name, lecturers, Moodle page, and whether they hid it in the app.',
    inputSchema: {},
    annotations: READ,
  }, async () => {
    const c = await ctx();
    return result(c.courses.map((x) => ({ id: x.id, name: x.fullname, shortName: x.shortname, lecturers: x.contacts, url: x.url || null, hiddenInApp: x.hidden })));
  });

  server.registerTool('get_timetable', {
    title: 'Timetable',
    description: 'The weekly class timetable (each class with its id, used by update_class, remove_class and sync_class_changes), and every class, own plan and library room booking between two dates, with one-off changes applied (cancelled, moved, extra).',
    inputSchema: {
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('First day, YYYY-MM-DD. Default: today.'),
      days: z.number().int().min(1).max(60).optional().describe('How many days. Default 7.'),
    },
    annotations: READ,
  }, async ({ from, days = 7 }) => {
    const c = await ctx();
    const a = dayStart(from);
    const b = a + days * DAY;
    const inRange = (x) => x.end > a && x.start < b;
    const items = [
      ...view.classOccurrences(c.s, a, b).map((o) => ({ kind: 'class', classId: o.entryId || null, title: o.title, type: o.type, course: c.courseName(o.courseId), start: o.start, end: o.end, location: o.location || null, lecturer: o.lecturer || null, ...changeOut(o) })),
      ...expandPlans(c.s.user.dayPlans, a, b).map((p) => ({ kind: 'own plan', title: p.title, course: c.courseName(p.courseId), start: p.start, end: p.end, done: !!p.done, weekly: !!p.weekly })),
      ...view.libraryBlocks(c.s).filter(inRange).map((p) => ({ kind: 'library room', title: p.title, start: p.start, end: p.end, status: p.status })),
    ].sort((x, y) => x.start - y.start).map((x) => ({ ...x, start: c.at(x.start), end: c.at(x.end) }));
    const weekly = (c.s.user.timetable || []).slice().sort((x, y) => x.day - y.day || x.start.localeCompare(y.start))
      .map((e) => weeklyOut(e, c));
    return result({ from: c.at(a), to: c.at(b), weekly, items });
  });

  server.registerTool('list_assignments', {
    title: 'Homework and deadlines',
    description: 'Assignments, quizzes and other Moodle deadlines, plus the student\'s own to-dos, soonest first. Each has its due time, '
      + 'whether it is done or submitted, the student\'s time estimate, and its Moodle link.',
    inputSchema: {
      status: z.enum(['open', 'done', 'all']).optional().describe('open (default): not done yet. done: finished. all: both.'),
      courseId: z.number().int().optional().describe('Only this course (ids from list_courses).'),
      daysAhead: z.number().int().min(1).max(365).optional().describe('Only items due within this many days (items with no due date are kept).'),
      includeDescription: z.boolean().optional().describe('Include each item\'s description text. Default false.'),
    },
    annotations: READ,
  }, async ({ status = 'open', courseId, daysAhead, includeDescription = false }) => {
    const c = await ctx();
    const now = Date.now();
    const list = view.mergedTasks(c.s).filter((t) => !t.hidden && !c.hidden.has(String(t.courseId)))
      .filter((t) => (status === 'all' ? true : status === 'done' ? t.done : !t.done))
      .filter((t) => courseId == null || String(t.courseId) === String(courseId))
      .filter((t) => !daysAhead || !t.due || t.due < now + daysAhead * DAY)
      .filter((t) => status !== 'open' || !t.due || t.due > now - 7 * DAY); // long-overdue leftovers are noise
    return result(list.map((t) => ({ ...taskOut(t, c), ...(includeDescription ? { description: clip(t.description, 1500) } : {}) })));
  });

  server.registerTool('list_exams', {
    title: 'Exams',
    description: 'The student\'s exams (date, length, place, planned preparation), and exams found on the Moodle calendar that they have not added yet.',
    inputSchema: { includePast: z.boolean().optional().describe('Also exams already over. Default false.') },
    annotations: READ,
  }, async ({ includePast = false }) => {
    const c = await ctx();
    const now = Date.now();
    return result({
      exams: c.s.user.exams.filter((e) => includePast || e.date > now).sort((a, b) => a.date - b.date).map((e) => examOut(e, c)),
      foundOnMoodleNotAdded: view.examSuggestions(c.s).map((e) => examOut(e, c)),
    });
  });

  server.registerTool('get_study_plan', {
    title: 'Study plan',
    description: 'The day-by-day study plan Moodle+ built: which homework or exam to work on in which free slot, whether each item is '
      + 'on track, tight or at risk, and warnings about work that does not fit before its deadline.',
    inputSchema: { days: z.number().int().min(1).max(30).optional().describe('How many days ahead to show. Default 7.') },
    annotations: READ,
  }, async ({ days = 7 }) => {
    const c = await ctx();
    const plan = view.computePlan(c.s);
    if (plan.paused) return result({ paused: true, note: 'The automatic planner is off for this person; their own study sessions are in get_timetable.', sessions: [], items: [], warnings: [] });
    const end = Date.now() + days * DAY;
    const titles = new Map([...view.mergedTasks(c.s).map((t) => [t.id, t.title]), ...c.s.user.exams.map((e) => [e.id, e.title || c.courseName(e.courseId)])]);
    return result({
      sessions: plan.sessions.filter((x) => x.start < end).map((x) => ({ start: c.at(x.start), end: c.at(x.end), work: x.title, course: c.courseName(x.courseId), kind: x.kind, afterSoftDeadline: !!x.late })),
      items: Object.entries(plan.status).map(([id, st]) => ({ item: titles.get(id) || id, kind: st.kind, state: st.state, sessionsPlanned: st.planned, sessionsNotPlaced: st.unplaced, finishBy: c.at(st.finishBy) })),
      warnings: plan.warnings,
    });
  });

  server.registerTool('list_announcements', {
    title: 'Announcements',
    description: 'Course announcements (news forums) and Moodle notifications, newest first, with their full text.',
    inputSchema: {
      courseId: z.number().int().optional().describe('Only this course (ids from list_courses).'),
      unreadOnly: z.boolean().optional().describe('Only ones the student has not read. Default false.'),
      limit: z.number().int().min(1).max(100).optional().describe('How many. Default 20.'),
    },
    annotations: READ,
  }, async ({ courseId, unreadOnly = false, limit = 20 }) => {
    const c = await ctx();
    const list = c.s.moodle.news
      .filter((n) => !c.hidden.has(String(n.courseId)))
      .filter((n) => courseId == null || String(n.courseId) === String(courseId))
      .filter((n) => !unreadOnly || (!c.s.user.newsRead[n.id] && !n.moodleRead))
      .slice(0, limit);
    return result(list.map((n) => ({
      subject: n.subject, course: c.courseName(n.courseId), from: n.author || null, time: c.at(n.time),
      kind: n.source, read: !!(c.s.user.newsRead[n.id] || n.moodleRead), text: clip(n.message, 4000), url: n.url || null,
    })));
  });

  server.registerTool('get_course_materials', {
    title: 'Course materials',
    description: 'One course\'s Moodle page: its sections, the activities and files in each (names, types, sizes), the student\'s '
      + 'own summary for the course, and the names of files they uploaded. Each Moodle file has a downloadUrl: a direct download '
      + 'link (valid 24 hours, no sign-in needed) to give the student when they want the file. The course and each section '
      + 'with files also have downloadAllUrl: one link that downloads all their files as a single zip (give this when the '
      + 'student wants many files or a whole week/topic). To read a file\'s contents, call get_file.',
    inputSchema: { courseId: z.number().int().describe('Course id from list_courses.') },
    annotations: READ,
  }, async ({ courseId }) => {
    const c = await ctx();
    const name = c.courseName(courseId);
    if (!name) return { ...result({ error: 'No such course. Use list_courses for the ids.' }), isError: true };
    const hasFiles = (sec) => sec.modules.some((m) => m.files.some((f) => /\/pluginfile\.php\//.test(f.fileurl || '')));
    const raw = c.s.moodle.contents[courseId] || [];
    const sections = raw.map((sec) => ({
      section: sec.name, summary: sec.summary || null,
      ...(files && hasFiles(sec) ? { downloadAllUrl: files.zipLink(courseId, sec.id, `${name} - ${sec.name}`) } : {}),
      items: sec.modules.map((m) => ({
        name: m.name, type: m.modname, url: m.url, description: m.description || null,
        files: m.files.map((f) => ({ name: f.filename, sizeKB: Math.round(f.filesize / 1024), modified: c.at(f.timemodified), ...(files && /^https?:/.test(f.fileurl || '') && !/\/pluginfile\.php\//.test(f.fileurl) ? { externalUrl: f.fileurl } : files ? { downloadUrl: files.link(f.fileurl, f.filename) } : {}) })),
      })),
    })).filter((sec) => sec.items.length || sec.summary);
    return result({
      course: name,
      ...(files && raw.some(hasFiles) ? { downloadAllUrl: files.zipLink(courseId, null, name) } : {}),
      sections,
      mySummary: c.s.user.notes[courseId] || null,
      myUploads: (c.s.user.uploads[courseId] || []).map((u) => ({ name: u.name, sizeKB: Math.round(u.size / 1024), added: c.at(u.time) })),
    });
  });

  server.registerTool('get_file', {
    title: 'Read or download a course file',
    description: 'One file from a course\'s Moodle page (get_course_materials lists them): a download link for the student '
      + '(valid 24 hours), and its contents for you to read. Text, Word (.docx), PowerPoint (.pptx) and Excel (.xlsx) files come '
      + 'back as text; a PDF as text when it can be extracted, otherwise as the PDF itself; a picture as an image. Long text comes '
      + 'in parts: call again with the nextOffset given. To hand the student several files, give them the downloadAllUrl '
      + '(a zip) or each file\'s downloadUrl from get_course_materials instead of calling this for each.',
    inputSchema: {
      courseId: z.number().int().describe('Course id from list_courses.'),
      file: z.string().min(1).max(300).describe('The file\'s name as get_course_materials lists it (or the activity\'s name).'),
      offset: z.number().int().min(0).optional().describe('Where to continue reading long text (nextOffset from the previous answer).'),
    },
    annotations: { ...READ, openWorldHint: true },
  }, async ({ courseId, file, offset = 0 }) => {
    const c = await ctx();
    const name = c.courseName(courseId);
    if (!name) return { ...result({ error: 'No such course. Use list_courses for the ids.' }), isError: true };
    if (!files) return { ...result({ error: 'Files cannot be opened for this account.' }), isError: true };
    const all = (c.s.moodle.contents[courseId] || []).flatMap((sec) => sec.modules.flatMap((m) => m.files
      .filter((f) => /\/pluginfile\.php\//.test(f.fileurl || '')).map((f) => ({ ...f, section: sec.name, item: m.name }))));
    const want = file.trim().toLowerCase();
    const found = all.filter((f) => f.filename.toLowerCase() === want);
    const pick = found.length ? found : all.filter((f) => f.item.toLowerCase() === want).length
      ? all.filter((f) => f.item.toLowerCase() === want)
      : all.filter((f) => f.filename.toLowerCase().includes(want) || f.item.toLowerCase().includes(want));
    if (pick.length !== 1 && !found.length) {
      return { ...result({ error: pick.length ? 'More than one file matches: give the exact name.' : 'No such file in this course. Use get_course_materials for the names.',
        ...(pick.length ? { matches: pick.slice(0, 20).map((f) => ({ name: f.filename, section: f.section, item: f.item })) } : {}) }), isError: true };
    }
    const f = pick[0];
    const meta = { course: name, section: f.section, item: f.item, name: f.filename, sizeKB: Math.round(f.filesize / 1024),
      downloadUrl: files.link(f.fileurl, f.filename), linkValidFor: '24 hours' };
    let got;
    try { got = await files.get(f.fileurl); } catch (e) {
      return { ...result({ ...meta, error: `Could not fetch the file from Moodle (${e.message}). The download link may still work.` }), isError: true };
    }
    const kind = fileKind(f.filename, got.type);
    const text = await fileText(got.buf, f.filename, got.type);
    if (text != null) {
      const part = text.slice(offset, offset + TEXT_PAGE);
      const next = offset + TEXT_PAGE < text.length ? offset + TEXT_PAGE : null;
      return result({ ...meta, kind, totalChars: text.length, offset, ...(next != null ? { nextOffset: next } : {}), text: part });
    }
    const b64 = got.buf.length <= EMBED_MAX ? got.buf.toString('base64') : null;
    if (kind === 'image' && b64) {
      return { content: [{ type: 'text', text: JSON.stringify(meta, null, 1) }, { type: 'image', data: b64, mimeType: /^image\//.test(got.type) ? got.type.split(';')[0] : `image/${/\.png$/i.test(f.filename) ? 'png' : 'jpeg'}` }] };
    }
    if (kind === 'pdf' && b64) {
      return { content: [{ type: 'text', text: JSON.stringify({ ...meta, kind, note: 'The PDF itself is attached (its text could not be extracted here).' }, null, 1) },
        { type: 'resource', resource: { uri: meta.downloadUrl, mimeType: 'application/pdf', blob: b64 } }] };
    }
    return result({ ...meta, kind, note: kind === 'other'
      ? 'This kind of file cannot be read here. Give the student the download link.'
      : 'The file is too large to send to Claude. Give the student the download link (they can upload it into the chat).' });
  });

  server.registerTool('get_my_notes', {
    title: 'My course summaries',
    description: 'The summaries / notes the student wrote in Moodle+ for each course.',
    inputSchema: {},
    annotations: READ,
  }, async () => {
    const c = await ctx();
    return result(Object.entries(c.s.user.notes).filter(([, t]) => String(t || '').trim())
      .map(([id, text]) => ({ course: c.courseName(id) || `course ${id}`, courseId: Number(id) || id, text })));
  });

  // ---------- writing the weekly timetable (2026-12-15) ----------
  // The active schedule's classes (user.timetable), the same list the app's מערכת screen edits. Each class is checked by
  // the app's own cleanEntry, so nothing Claude sends can store a field the app does not know.
  const classFields = {
    day: z.enum(DAYS).describe('Day of the week the class meets.'),
    start: z.string().regex(HM_RE).describe('HH:MM, 24-hour, e.g. "10:00".'),
    end: z.string().regex(HM_RE).describe('HH:MM, after start.'),
    title: z.string().min(1).max(200).describe('What the class is called, usually the course name in Hebrew.'),
    type: z.enum(CLASS_TYPES).optional().describe('lecture | tutorial (תרגול) | lab (מעבדה) | seminar | other. Default lecture.'),
    courseId: z.number().int().nullish().describe('The course (ids from list_courses), so the class shows with that course. null: no course.'),
    location: z.string().max(200).nullish().describe('Building and room, e.g. "שרייבר 006".'),
    lecturer: z.string().max(200).nullish().describe('Lecturer or teaching assistant.'),
  };
  const toMin = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
  const overlap = (x, y) => Number(x.day) === Number(y.day) && toMin(x.start) < toMin(y.end) && toMin(y.start) < toMin(x.end);
  const sameClass = (x, y) => Number(x.day) === Number(y.day) && x.start === y.start && x.end === y.end
    && (x.courseId != null && y.courseId != null ? String(x.courseId) === String(y.courseId) : x.title.trim() === y.title.trim());
  const describe = (e) => `${DAYS[e.day]} ${e.start}-${e.end} ${e.title}`;
  /** The fields Claude sent, as the app stores them (day as 0-6). Missing fields stay out, for update_class. */
  const fromArgs = (x) => {
    const out = {};
    if (x.day !== undefined) out.day = DAYS.indexOf(x.day);
    for (const k of ['start', 'end', 'title', 'type']) if (x[k] !== undefined) out[k] = x[k];
    for (const k of ['location', 'lecturer']) if (x[k] !== undefined) out[k] = x[k] ?? '';
    if (x.courseId !== undefined) out.courseId = x.courseId ?? null;
    return out;
  };
  const badCourse = (c, x) => x.courseId != null && !c.courses.some((k) => String(k.id) === String(x.courseId));
  const PAGE_NOTE = 'This class came from the student\'s schedule page on Claude: the change stays until that page itself changes, then the page\'s version comes back.';

  server.registerTool('add_classes', {
    title: 'Add classes to the timetable',
    description: 'Adds weekly classes to the student\'s timetable (one, or a whole week at once). Each class repeats every week '
      + 'of the semester. A class already in the timetable (same day and hours, same course or title) is skipped, so calling '
      + 'again is safe. Answers with each added class\'s id and any overlaps with other classes.',
    inputSchema: { classes: z.array(z.object(classFields)).min(1).max(MAX_CLASSES) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ classes }) => {
    const c = await ctx();
    const added = [];
    const skipped = [];
    const s = await update((st) => {
      const list = st.user.timetable ||= [];
      for (const x of classes) {
        const want = { type: 'lecture', ...fromArgs(x) };
        if (toMin(want.end) <= toMin(want.start)) { skipped.push({ class: describe(want), reason: 'end is not after start' }); continue; }
        if (badCourse(c, want)) { skipped.push({ class: describe(want), reason: `no course with id ${want.courseId} (see list_courses)` }); continue; }
        const dup = list.find((e) => sameClass(e, want));
        if (dup) { skipped.push({ class: describe(want), reason: 'already in the timetable', id: dup.id }); continue; }
        if (list.length >= MAX_CLASSES_TOTAL) { skipped.push({ class: describe(want), reason: `the timetable is full (${MAX_CLASSES_TOTAL} classes)` }); continue; }
        let e;
        try { e = cleanClass(want); } catch { skipped.push({ class: describe(want), reason: 'bad day or hours' }); continue; }
        list.push(e);
        added.push(e);
      }
    });
    return result({
      ok: added.length > 0 || skipped.every((x) => x.reason === 'already in the timetable'),
      added: added.map((e) => weeklyOut(e, c)),
      skipped,
      overlaps: added.flatMap((e) => s.user.timetable.filter((o) => o.id !== e.id && overlap(o, e)).map((o) => `${describe(e)} overlaps ${describe(o)}`)),
    });
  });

  server.registerTool('update_class', {
    title: 'Change a class in the timetable',
    description: 'Changes one weekly class in the student\'s timetable: its day, hours, title, type, course, room or lecturer. '
      + 'Give only the fields that change. classId is an id from get_timetable\'s weekly list. For a change on one date only '
      + '(cancelled this week, moved once), use sync_class_changes instead.',
    inputSchema: { classId: z.string().max(60).describe('get_timetable weekly[].id'), ...Object.fromEntries(Object.entries(classFields).map(([k, v]) => [k, v.optional()])) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ classId, ...fields }) => {
    const c = await ctx();
    const change = fromArgs(fields);
    if (!Object.keys(change).length) return { ...result({ error: 'Nothing to change: give at least one field.' }), isError: true };
    if (badCourse(c, change)) return { ...result({ error: `No course with id ${change.courseId} (see list_courses).` }), isError: true };
    let out = null;
    let err = null;
    const s = await update((st) => {
      const list = st.user.timetable || [];
      const i = list.findIndex((e) => e.id === classId);
      if (i < 0) { err = `No class with id "${classId}" (see get_timetable weekly).`; return; }
      const next = { ...list[i], ...change };
      if (toMin(next.end) <= toMin(next.start)) { err = 'end must be after start.'; return; }
      try { list[i] = cleanClass(next); } catch { err = 'Bad day or hours.'; return; }
      out = list[i];
    });
    if (err) return { ...result({ error: err }), isError: true };
    return result({
      ok: true, class: weeklyOut(out, c),
      overlaps: s.user.timetable.filter((o) => o.id !== out.id && overlap(o, out)).map((o) => `overlaps ${describe(o)}`),
      ...(out.fromArtifact ? { note: PAGE_NOTE } : {}),
    });
  });

  server.registerTool('remove_class', {
    title: 'Remove a class from the timetable',
    description: 'Removes one weekly class from the student\'s timetable for the whole semester, with its one-off changes. '
      + 'classId is an id from get_timetable\'s weekly list. To skip it on one date only, use sync_class_changes (cancel).',
    inputSchema: { classId: z.string().max(60).describe('get_timetable weekly[].id') },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, async ({ classId }) => {
    const c = await ctx();
    let gone = null;
    let changes = 0;
    await update((s) => {
      gone = (s.user.timetable || []).find((e) => e.id === classId) || null;
      if (!gone) return;
      s.user.timetable = s.user.timetable.filter((e) => e.id !== classId);
      const before = (s.user.classChanges || []).length;
      s.user.classChanges = (s.user.classChanges || []).filter((x) => x.classId !== classId);
      changes = before - s.user.classChanges.length;
    });
    if (!gone) return { ...result({ error: `No class with id "${classId}" (see get_timetable weekly).` }), isError: true };
    return result({ ok: true, removed: weeklyOut(gone, c), oneOffChangesRemoved: changes, ...(gone.fromArtifact ? { note: PAGE_NOTE } : {}) });
  });

  server.registerTool('sync_class_changes', {
    title: 'Mirror class changes',
    description: 'Replaces the student\'s whole list of one-off class changes (cancelled, moved, extra session, notice) with the '
      + 'list given, so the app shows exactly these. Send the FULL current list every time (an empty list clears them): a change '
      + 'left out is removed. classId is a class id from get_timetable\'s weekly list, or the schedule page\'s session id (e.g. '
      + '"cx-tut"). date is the day the class was meant to meet (for "extra": the day of the added session). Changes that do not fit '
      + 'are skipped and listed in the answer; the rest are saved.',
    inputSchema: {
      changes: z.array(z.object({
        classId: z.string().max(60).describe('Class id (get_timetable weekly[].id) or the schedule page\'s session id.'),
        type: z.enum(CHANGE_TYPES).describe('cancel | move (other day, time or room) | extra (an added session) | info (a notice, no time change)'),
        date: z.string().describe('YYYY-MM-DD: the original date of the class (for extra: the date of the added session).'),
        newDate: z.string().nullish().describe('move: YYYY-MM-DD of the new day, if the day changes.'),
        newStart: z.string().nullish().describe('HH:MM, if the time changes (move, extra).'),
        newEnd: z.string().nullish().describe('HH:MM.'),
        newRoom: z.string().nullish().describe('New room, if it changes.'),
        title: z.string().nullish().describe('extra: a short Hebrew label, e.g. "תרגול השלמה".'),
        note: z.string().nullish().describe('One short Hebrew sentence: what changed.'),
        source: z.string().nullish().describe('Where it came from, e.g. the mail subject and date.'),
        mailUrl: z.string().nullish().describe('Link to the mail (https://mail.google.com/...).'),
        confidence: z.enum(['high', 'low']).nullish(),
      }).passthrough()).max(300),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  }, async ({ changes }) => {
    let res;
    await update((s) => {
      res = cleanChanges(changes, s.user.timetable || []);
      s.user.classChanges = res.changes;
    });
    return result({ ok: true, saved: res.changes.length, skipped: res.skipped });
  });

  server.registerTool('list_class_changes', {
    title: 'Class changes',
    description: 'The one-off class changes the app currently shows (as last sent with sync_class_changes).',
    inputSchema: {},
    annotations: READ,
  }, async () => {
    const c = await ctx();
    return result(c.s.user.classChanges || []);
  });

  server.registerTool('sync_moodle', {
    title: 'Sync from Moodle',
    description: 'Fetch fresh data from the university Moodle now (takes up to a minute). Use when get_overview shows an old lastSync.',
    inputSchema: {},
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async () => {
    try {
      await sync();
    } catch (e) {
      return { ...result({ ok: false, error: e.message }), isError: true };
    }
    const c = await ctx();
    return result({ ok: true, lastSync: c.at(c.s.moodle.syncedAt), courses: c.courses.length, deadlines: c.s.moodle.tasks.length, announcements: c.s.moodle.news.length, warnings: c.s.moodle.warnings });
  });

  return server;
}

/** Answer one MCP request (Streamable HTTP, stateless, JSON answers). */
export async function serveMcp(req, res, body, deps) {
  if (req.method !== 'POST') { // no server-sent stream and no sessions in a stateless server
    res.writeHead(405, { allow: 'POST', 'content-type': 'application/json' });
    return res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null }));
  }
  const server = buildServer(deps);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
}
