// Moodle Web Services client + full sync. See docs/moodle-sync.md.
// Uses the same "moodle_mobile_app" service the official Moodle app uses, so it
// works on any university Moodle where the mobile app works.

import { courseZoom, zoomInFile, zoomFileCandidates } from './zoom.js';

const DAY = 86400;
const CURRENT_SEMESTER_DAYS = 150; // a course that started within this many days belongs to the current semester

export class MoodleError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

/** Accept whatever the user pastes ("moodle.uni.ac.il", ".../my/", ".../login/index.php"). */
export function normalizeBaseUrl(input) {
  let s = String(input || '').trim();
  if (!s) throw new MoodleError('צריך להזין את כתובת ה־Moodle.', 'nourl');
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  const u = new URL(s);
  let path = u.pathname.replace(/\/(login|my|course|mod|user|admin|calendar|webservice)(\/.*)?$/i, '');
  path = path.replace(/\/index\.php$/i, '').replace(/\/+$/, '');
  return `${u.origin}${path}`;
}

/** Flatten nested params into Moodle's form encoding: a[0]=1, a[b][0]=2 … */
export function encodeParams(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') encodeParams(v, key, out);
    else out.append(key, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  }
  return out;
}

/**
 * Extract a token from the SSO "launch" redirect URL the Moodle app receives
 * (moodlemobile://token=BASE64), the raw base64 blob, or a plain token.
 */
export function decodeLaunchToken(input) {
  const s = String(input || '').trim();
  if (/^[a-f0-9]{32}$/i.test(s)) return { token: s };
  const m = /token=([A-Za-z0-9+/=_-]+)/.exec(s);
  const blob = m ? m[1] : s;
  try {
    const decoded = Buffer.from(blob.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const parts = decoded.split(':::');
    if (parts.length >= 2 && /^[a-f0-9]{32}$/i.test(parts[1])) return { token: parts[1], privateToken: parts[2] };
  } catch { /* fall through */ }
  throw new MoodleError('זה לא נראה כמו מפתח של Moodle או קישור moodlemobile://.', 'badtoken');
}

export async function getToken(baseUrl, username, password, fetchImpl = fetch) {
  const body = new URLSearchParams({ username, password, service: 'moodle_mobile_app' });
  const res = await fetchImpl(`${baseUrl}/login/token.php`, {
    method: 'POST', body, signal: AbortSignal.timeout(30000),
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
  });
  const data = await res.json().catch(() => null);
  if (!data) throw new MoodleError(`ה־Moodle ענה בשגיאה (HTTP ${res.status}). כדאי לבדוק שהכתובת נכונה.`, 'http');
  if (data.error || !data.token) {
    const hint = data.errorcode === 'invalidlogin'
      ? ' אם האוניברסיטה מחברת אותך דרך דף כניסה מרכזי (SSO), יש להשתמש בלשונית "כניסה אוניברסיטאית (SSO) / מפתח".'
      : '';
    throw new MoodleError(`${String(data.error || 'ההתחברות נכשלה').replace(/[.。]\s*$/, '')}.${hint}`, data.errorcode || 'login');
  }
  return { token: data.token, privateToken: data.privatetoken };
}

export class MoodleClient {
  constructor(baseUrl, token, fetchImpl = fetch) {
    this.baseUrl = baseUrl;
    this.token = token;
    this.fetch = fetchImpl;
    this.available = null; // Set of function names, from site info
  }

  async call(wsfunction, params = {}) {
    if (this.available && !this.available.has(wsfunction)) {
      throw new MoodleError(`${wsfunction} לא מופעל ב־Moodle הזה`, 'notavailable');
    }
    const body = encodeParams(params);
    body.set('wstoken', this.token);
    body.set('wsfunction', wsfunction);
    body.set('moodlewsrestformat', 'json');
    const res = await this.fetch(`${this.baseUrl}/webservice/rest/server.php?wsfunction=${wsfunction}`, {
      method: 'POST', body, signal: AbortSignal.timeout(45000),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    if (!res.ok) throw new MoodleError(`ה־Moodle החזיר שגיאת HTTP ${res.status}`, 'http');
    const data = await res.json();
    if (data && typeof data === 'object' && data.exception) {
      throw new MoodleError(data.message || data.errorcode, data.errorcode);
    }
    return data;
  }

  /**
   * Uploads files to the person's draft area (Moodle's webservice/upload.php, which the Moodle app uses too) and
   * returns the draft item id, to hand to mod_assign_save_submission. Files sent with the same `itemid` join it.
   * files: [{ buf, name, type }]
   */
  async upload(files, itemid = 0) {
    const form = new FormData();
    form.set('token', this.token);
    form.set('filearea', 'draft');
    form.set('itemid', String(itemid || 0));
    files.forEach((f, i) => form.append(`file_${i + 1}`, new Blob([f.buf], { type: f.type || 'application/octet-stream' }), f.name));
    const res = await this.fetch(`${this.baseUrl}/webservice/upload.php`, { method: 'POST', body: form, signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new MoodleError(`ה־Moodle החזיר שגיאת HTTP ${res.status}`, 'http');
    const data = await res.json();
    if (!Array.isArray(data) || !data[0]?.itemid) throw new MoodleError(data?.error || data?.message || 'ההעלאה ל־Moodle נכשלה.', data?.errorcode || 'upload');
    return data[0].itemid;
  }

  /** Adds the token to a pluginfile URL so the file can be downloaded. */
  fileUrl(url) {
    return `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(this.token)}`;
  }
}

// A course category's name as Moodle's "My courses" shows it to a Hebrew reader (2026-12-02): TAU names categories in
// both languages (multilang spans or {mlang} tags), and stripping the tags glued them into "פיזיקהPhysics". Keeps the
// Hebrew one; text that is already in one language, or spaced on purpose, is left as it is. null when empty.
export function categoryName(raw) {
  let s = String(raw || '');
  const pick = (re) => { const m = [...s.matchAll(re)]; return (m.find((x) => /^he/i.test(x[1])) || m[0])?.[2]; };
  const span = pick(/<span[^>]*\blang=["']?([\w-]+)["']?[^>]*class=["'][^"']*multilang[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi)
    ?? pick(/<span[^>]*class=["'][^"']*multilang[^"']*["'][^>]*\blang=["']?([\w-]+)["']?[^>]*>([\s\S]*?)<\/span>/gi)
    ?? pick(/\{mlang\s+([\w-]+)\}([\s\S]*?)\{mlang\}/gi);
  if (span != null) s = span;
  s = htmlToText(s).trim();
  const glued = /^(.*[\u0590-\u05FF][^A-Za-z\s]*)([A-Z][A-Za-z].*)$/.exec(s);
  if (glued && !/[A-Za-z]/.test(glued[1])) s = glued[1].trim();
  return s || null;
}

/** An assignment's submission rules, from mod_assign_get_assignments: files (how many, how big, which types), online
 * text, whether a draft must then be submitted for grading, and whether a statement must be accepted. */
export function submitRules(a) {
  const cfg = (plugin, name) => (a.configs || []).find((x) => x.subtype === 'assignsubmission' && x.plugin === plugin && x.name === name)?.value;
  return {
    file: cfg('file', 'enabled') === '1', maxFiles: Number(cfg('file', 'maxfilesubmissions')) || 1,
    maxBytes: Number(cfg('file', 'maxsubmissionsizebytes')) || 0, types: String(cfg('file', 'filetypeslist') || '').trim(),
    text: cfg('onlinetext', 'enabled') === '1', wordLimit: Number(cfg('onlinetext', 'wordlimit')) || 0,
    drafts: !!Number(a.submissiondrafts), statement: !!Number(a.requiresubmissionstatement), team: !!Number(a.teamsubmission),
  };
}

/** An assignment's own files (the homework sheet), from mod_assign_get_assignments: its attachments, then files placed
 * in its description (not pictures shown inside it). Moodle sends them only once the description is shown to students.
 * Same shape as a course material's files, so they open through /api/file. */
export function assignFiles(a) {
  const seen = new Set();
  return [...(a.introattachments || []), ...(a.introfiles || []).filter((f) => !/^image\//.test(f.mimetype || ''))]
    .filter((f) => f?.fileurl && f.filename && f.filename !== '.' && !seen.has(f.filename) && seen.add(f.filename))
    .slice(0, 10)
    .map((f) => ({ filename: f.filename, fileurl: f.fileurl, filesize: f.filesize || 0, timemodified: (f.timemodified || 0) * 1000, mimetype: f.mimetype || '', external: false }));
}

/** The person's submission now, from mod_assign_get_submission_status. */
export function submissionOut(r) {
  const la = r?.lastattempt || {};
  const sub = (la.teamsubmission?.status && la.teamsubmission.status !== 'new' ? la.teamsubmission : la.submission) || {};
  const plugins = sub.plugins || [];
  const files = plugins.filter((p) => p.type === 'file').flatMap((p) => (p.fileareas || []).flatMap((x) => x.files || []))
    .map((f) => ({ filename: f.filename, filesize: f.filesize || 0, fileurl: f.fileurl, mimetype: f.mimetype || '' }));
  const text = plugins.find((p) => p.type === 'onlinetext')?.editorfields?.[0]?.text || '';
  return {
    status: sub.status || 'new', modifiedAt: sub.timemodified ? sub.timemodified * 1000 : null, files, text: htmlToText(text),
    canEdit: la.canedit !== false, canSubmit: !!la.cansubmit, locked: !!la.locked,
    gradingStatus: la.gradingstatus || null, extensionDue: la.extensionduedate ? la.extensionduedate * 1000 : null,
  };
}

export function htmlToText(html) {
  if (!html) return '';
  return String(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}

/**
 * What a Moodle notification actually says. Moodle sends it three ways: `smallmessage` (one line, for a forum post no
 * more than "X posted in Y"), `fullmessage` (plain text) and `fullmessagehtml`. The full ones arrive framed like an
 * e-mail: a breadcrumb and a link, a line of dashes, the text itself, another line of dashes, unsubscribe links.
 * Returns { message, brief }: the text between the lines (or the whole thing when it has no such frame), and the
 * one-liner when it says something the text does not.
 */
/**
 * The course a notification is about, or null (2026-12-14). TAU allows no forum functions, so course announcements
 * arrive only as notifications, and with no course on them picking a course in הודעות showed nothing. Moodle's own ids
 * first (customdata, then links to the course or to one of its modules); then the course's name in the text, the
 * longest name that appears (so "פיזיקה 1א" beats "פיזיקה 1"). Only courses we have count; when nothing points at one,
 * no course is guessed.
 */
export function noticeCourse(n, courses, cmCourse = new Map()) {
  const known = new Map(courses.map((c) => [String(c.id), c.id]));
  const pick = (id) => (id == null ? null : known.get(String(id)) ?? null);
  let cd = n.customdata;
  if (typeof cd === 'string') { try { cd = JSON.parse(cd); } catch { cd = null; } }
  if (cd && typeof cd === 'object') {
    const c = pick(cd.courseid) ?? pick(cmCourse.get(Number(cd.cmid)));
    if (c != null) return c;
  }
  const links = [n.contexturl, n.fullmessage, n.fullmessagehtml, n.text].filter(Boolean).join('\n');
  // These pages take the course's id; a module's view.php takes the module's.
  for (const m of links.matchAll(/\/(?:course\/view|mod\/\w+\/index|grade\/report\/\w+\/index)\.php\?id=(\d+)/g)) {
    const c = pick(m[1]); if (c != null) return c;
  }
  for (const m of links.matchAll(/\/mod\/\w+\/view\.php\?id=(\d+)/g)) {
    const c = pick(cmCourse.get(Number(m[1]))); if (c != null) return c;
  }
  const text = [n.subject, n.smallmessage, n.fullmessage, n.fullmessagehtml && htmlToText(n.fullmessagehtml)].filter(Boolean).join('\n');
  let best = null;
  let tie = false;
  for (const c of courses) {
    const names = new Set([c.fullname, c.shortname, cleanCourseName(c.fullname), cleanCourseName(c.shortname)].map((x) => String(x || '').trim()).filter((x) => x.length >= 4));
    for (const name of names) {
      if (!text.includes(name)) continue;
      if (!best || name.length > best.name.length) { best = { id: c.id, name }; tie = false; } else if (name.length === best.name.length && c.id !== best.id) tie = true;
    }
  }
  return best && !tie ? best.id : null;
}

export function noticeBody(n) {
  const looksHtml = (t) => /<\/?(p|div|br|span|a|ul|ol|li|table|h\d|strong|em|b|i)\b[^>]*>/i.test(t);
  const plain = (t) => (Number(n.fullmessageformat) === 1 || looksHtml(t) ? htmlToText(t)
    : String(t).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim());
  const brief = htmlToText(n.smallmessage);
  let full = '';
  for (const src of [n.fullmessage, n.fullmessagehtml, n.text]) {
    if (src && (full = plain(src))) break;
  }
  const isRule = (l) => /^\s*[-_=*]{10,}\s*$/.test(l);
  const lines = full.split('\n');
  const rules = lines.flatMap((l, i) => (isRule(l) ? [i] : []));
  const tidy = (ls) => ls.filter((l) => !isRule(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  // Two lines of dashes or more: the text is between the first and the last. One: no telling which side it is, keep both.
  full = (rules.length >= 2 && tidy(lines.slice(rules[0] + 1, rules.at(-1)))) || tidy(lines);
  const message = (full || brief).slice(0, 6000);
  return { message, brief: brief && !message.includes(brief) ? brief.slice(0, 300) : '' };
}

async function pool(items, size, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const n = i++; out[n] = await fn(items[n], n); }
  }));
  return out;
}

/**
 * Pull everything we need from Moodle. Each step is isolated: if a university
 * disabled one web-service function, the rest still syncs and a warning is recorded.
 */
export async function syncAll(client, { now = Date.now(), zoomFiles: zoomSeen = {} } = {}) {
  const nowS = Math.floor(now / 1000);
  const warnings = [];
  const step = async (label, fn, fallback) => {
    try { return await fn(); } catch (e) {
      warnings.push(`${label}: ${e.message}`);
      return fallback;
    }
  };
  const base = client.baseUrl;

  const site = await client.call('core_webservice_get_site_info');
  if (Array.isArray(site.functions) && site.functions.length) {
    client.available = new Set(site.functions.map((f) => f.name));
  }
  const user = { id: site.userid, fullname: site.fullname, sitename: site.sitename, picture: site.userpictureurl };

  // Courses: prefer the "in progress" list the Moodle dashboard shows.
  let rawCourses = await step('קורסים נוכחיים', async () => {
    const r = await client.call('core_course_get_enrolled_courses_by_timeline_classification', { classification: 'inprogress', limit: 0, offset: 0 });
    return r.courses;
  }, null);
  // Universities sometimes set a wrong end date (TAU: courses that "end" two weeks after they start), so Moodle files a
  // course that is running this semester as "past". Keep "past" courses that started recently (this semester).
  const recentStart = (c) => c.startdate && c.startdate > nowS - CURRENT_SEMESTER_DAYS * DAY;
  if (!rawCourses) {
    const all = await client.call('core_enrol_get_users_courses', { userid: site.userid });
    rawCourses = all.filter((c) => !(c.enddate && c.enddate < nowS) || recentStart(c));
  } else {
    const past = await step('קורסים שסומנו כעבר', async () => {
      const r = await client.call('core_course_get_enrolled_courses_by_timeline_classification', { classification: 'past', limit: 0, offset: 0 });
      return r.courses || [];
    }, []);
    const have = new Set(rawCourses.map((c) => c.id));
    rawCourses = [...rawCourses, ...past.filter((c) => recentStart(c) && !have.has(c.id))];
  }
  const courseIds = rawCourses.map((c) => c.id);
  const contacts = {};
  const summaries = {}; // the course's own description (raw HTML): Zoom links often sit there (lib/zoom.js)
  if (courseIds.length) {
    await step('מרצים', async () => {
      const r = await client.call('core_course_get_courses_by_field', { field: 'ids', value: courseIds.join(',') });
      for (const c of r.courses || []) { contacts[c.id] = (c.contacts || []).map((x) => x.fullname); summaries[c.id] = c.summary || ''; }
    });
  }
  const courses = rawCourses.map((c) => ({
    id: c.id, shortname: c.shortname, fullname: htmlToText(c.fullname || c.displayname),
    startdate: c.startdate ? c.startdate * 1000 : null, enddate: c.enddate ? c.enddate * 1000 : null,
    contacts: contacts[c.id] || [], url: `${base}/course/view.php?id=${c.id}`,
    // As on Moodle's "My courses" (2026-11-26): the category's name and the completion progress (timeline list only;
    // null when Moodle does not track it for the course).
    category: typeof c.coursecategory === 'string' ? categoryName(c.coursecategory) : null,
    progress: c.hasprogress === false || c.progress == null || !Number.isFinite(Number(c.progress)) ? null : Math.max(0, Math.min(100, Math.round(Number(c.progress)))),
  }));

  // Deadlines
  const tasks = [];
  if (courseIds.length) {
    const assigns = await step('מטלות', async () => {
      const r = await client.call('mod_assign_get_assignments', { courseids: courseIds });
      return (r.courses || []).flatMap((c) => (c.assignments || []).map((a) => ({ ...a, courseId: c.id })));
    }, []);
    // Submission status for everything still relevant: recent/upcoming deadlines and assignments with no due date
    // (TAU's Physics Lab reports have none; they used to be dropped entirely, 2026-11-10).
    const recent = assigns.filter((a) => !a.duedate || a.duedate > nowS - 14 * DAY).slice(0, 100);
    // One retry: TAU occasionally fails a call while the sync has others in flight, and a lost status would show a
    // submitted assignment as still open.
    const status = (a) => client.call('mod_assign_get_submission_status', { assignid: a.id })
      .then((r) => r?.lastattempt?.submission?.status || r?.lastattempt?.teamsubmission?.status || null);
    const statuses = await pool(recent, 4, (a) => status(a).catch(() => status(a)).catch(() => null));
    const statusById = Object.fromEntries(recent.map((a, i) => [a.id, statuses[i]]));
    for (const a of assigns) {
      tasks.push({
        id: `assign-${a.id}`, kind: 'assign', moodleId: a.id, cmid: a.cmid, courseId: a.courseId,
        title: htmlToText(a.name), due: a.duedate ? a.duedate * 1000 : null,
        available: a.allowsubmissionsfromdate ? a.allowsubmissionsfromdate * 1000 : null,
        cutoff: a.cutoffdate ? a.cutoffdate * 1000 : null,
        description: htmlToText(a.intro).slice(0, 2000),
        submitted: statusById[a.id] ? statusById[a.id] === 'submitted' : null,
        url: `${base}/mod/assign/view.php?id=${a.cmid}`,
        submit: submitRules(a), // what a submission from the app may hold (docs/submit.md)
        files: assignFiles(a), // the homework sheet itself, opened from its panel and its row in the materials
      });
    }

    const quizzes = await step('בחנים', async () => {
      const r = await client.call('mod_quiz_get_quizzes_by_courses', { courseids: courseIds });
      return r.quizzes || [];
    }, []);
    for (const q of quizzes) {
      if (!q.timeclose) continue;
      tasks.push({
        id: `quiz-${q.id}`, kind: 'quiz', moodleId: q.id, cmid: q.coursemodule, courseId: q.course,
        title: htmlToText(q.name), due: q.timeclose * 1000, available: q.timeopen ? q.timeopen * 1000 : null,
        description: htmlToText(q.intro).slice(0, 2000), submitted: null,
        url: `${base}/mod/quiz/view.php?id=${q.coursemodule}`,
      });
    }
  }

  // Other "to-do" items from the Moodle timeline (workshops, lessons, choices…)
  // Dedupe against assignments/quizzes we already have, by instance id and by course-module page
  // (TAU's timeline events carry instance ids that don't match the assignment ids).
  const known = new Set(tasks.flatMap((t) => [`${t.kind}-${t.moodleId}`, `${t.kind}@${t.cmid}`]));
  const cmOf = (u) => { const m = /\/mod\/(\w+)\/view\.php\?id=(\d+)/.exec(u || ''); return m ? `${m[1]}@${m[2]}` : null; };
  await step('ציר הזמן', async () => {
    // Moodle returns at most 50 per call; page with aftereventid (a hidden course full of weekly forum/H5P items
    // used to fill the first page and push everything later off it).
    const events = [];
    for (let page = 0, after = 0; page < 10; page++) {
      const r = await client.call('core_calendar_get_action_events_by_timesort', { timesortfrom: nowS - 7 * DAY, limitnum: 50, ...(after ? { aftereventid: after } : {}) });
      const got = r.events || [];
      events.push(...got);
      if (got.length < 50) break;
      after = got[got.length - 1].id;
    }
    for (const ev of events) {
      if (known.has(`${ev.modulename}-${ev.instance}`) || known.has(cmOf(ev.url))) continue;
      tasks.push({
        id: `event-${ev.id}`, kind: 'event', courseId: ev.course?.id ?? ev.courseid ?? null,
        title: htmlToText(ev.activityname || ev.name), due: (ev.timesort || ev.timestart) * 1000,
        description: htmlToText(ev.description).slice(0, 2000), submitted: null, url: ev.url || null,
      });
    }
  });

  // Calendar (class meetings with a location, exams scheduled by lecturers, …)
  const calendarEvents = courseIds.length ? await step('יומן', async () => {
    const r = await client.call('core_calendar_get_calendar_events', {
      events: { courseids: courseIds },
      options: { userevents: 1, siteevents: 1, timestart: nowS - 7 * DAY, timeend: nowS + 150 * DAY },
    });
    return (r.events || []).map((e) => ({
      id: e.id, name: htmlToText(e.name), start: e.timestart * 1000, duration: (e.timeduration || 0) * 1000,
      courseId: e.courseid || null, modulename: e.modulename || null, eventtype: e.eventtype,
      location: e.location || '', description: htmlToText(e.description).slice(0, 1000),
    }));
  }, []) : [];

  // Course materials
  const contents = {};
  const zoom = {}; // course id -> its Zoom links, read from the raw HTML before it becomes plain text (lib/zoom.js)
  const zoomFilesNext = {}; // "<file url>|<modified>" -> the Zoom links in that file (the files of this sync only)
  await pool(courses, 3, async (c) => {
    await step(`חומרי לימוד: ${cleanCourseName(c.fullname)}`, async () => {
      const sections = await client.call('core_course_get_contents', { courseid: c.id });
      // Zoom links inside the course's opening files (a syllabus, a "links" PDF): each file is read once, and again
      // only when Moodle says it changed (zoomFiles, kept from the last sync).
      const fileLinks = [];
      for (const f of zoomFileCandidates(sections)) {
        const k = `${f.fileurl}|${f.timemodified}`;
        let links = zoomSeen?.[k];
        if (!links) {
          try {
            const res = await client.fetch(client.fileUrl(f.fileurl), { signal: AbortSignal.timeout(20_000) });
            links = res.ok ? (await zoomInFile(Buffer.from(await res.arrayBuffer()), f.filename, res.headers.get('content-type') || '')).slice(0, 10) : [];
          } catch { links = null; } // unreachable now: tried again next sync
        }
        if (links) zoomFilesNext[k] = links;
        for (const l of links || []) fileLinks.push({ ...l, where: f.where, item: f.item, filename: f.filename });
      }
      const z = courseZoom({ summary: summaries[c.id], sections, contacts: (contacts[c.id] || []).filter((n) => !isSystemContact(n)), files: fileLinks });
      if (z.length) zoom[c.id] = z;
      contents[c.id] = sections.map((s) => ({
        id: s.id, name: htmlToText(s.name) || `יחידה ${s.section}`, summary: htmlToText(s.summary).slice(0, 600),
        modules: (s.modules || []).filter((m) => m.uservisible !== false).map((m) => ({
          id: m.id, name: htmlToText(m.name), modname: m.modname, url: m.url || null,
          description: htmlToText(m.description).slice(0, 600),
          files: (m.contents || []).filter((f) => f.fileurl).map((f) => ({
            filename: f.filename, fileurl: f.fileurl, filesize: f.filesize || 0,
            timemodified: (f.timemodified || 0) * 1000, mimetype: f.mimetype || '', external: f.type === 'url',
          })),
        })),
      }));
    });
  });

  // A homework in the materials opened Moodle (its module has no files there); it gets the assignment's own files, so
  // the row opens the sheet itself (owner, 2026-12-13).
  const assignFilesByCm = new Map(tasks.filter((t) => t.kind === 'assign' && t.files?.length).map((t) => [t.cmid, t.files]));
  for (const secs of Object.values(contents)) {
    for (const m of secs.flatMap((x) => x.modules)) if (m.modname === 'assign' && !m.files.length && assignFilesByCm.has(m.id)) m.files = assignFilesByCm.get(m.id);
  }

  // News: announcement forums + Moodle notifications
  const news = [];
  if (courseIds.length) {
    const forums = await step('פורומי הודעות', async () => {
      const r = await client.call('mod_forum_get_forums_by_courses', { courseids: courseIds });
      return r.filter((f) => f.type === 'news');
    }, []);
    await pool(forums, 3, async (f) => {
      await step(`הודעות: ${htmlToText(f.name)}`, async () => {
        let r;
        try {
          r = await client.call('mod_forum_get_forum_discussions', { forumid: f.id, sortorder: 0, page: 0, perpage: 15 });
        } catch {
          r = await client.call('mod_forum_get_forum_discussions_paginated', { forumid: f.id, sortby: 'timemodified', sortdirection: 'DESC', page: 0, perpage: 15 });
        }
        for (const d of r.discussions || []) {
          news.push({
            id: `forum-${d.discussion || d.id}`, source: 'forum', courseId: f.course,
            subject: htmlToText(d.subject || d.name), message: htmlToText(d.message).slice(0, 4000),
            author: d.userfullname || '', time: (d.created || d.timemodified) * 1000, pinned: !!d.pinned,
            url: `${base}/mod/forum/discuss.php?d=${d.discussion || d.id}`,
          });
        }
      });
    });
  }
  // Which course a module belongs to, for notifications that point at a module (noticeCourse).
  const cmCourse = new Map();
  for (const [cid, secs] of Object.entries(contents)) for (const m of secs.flatMap((x) => x.modules)) cmCourse.set(m.id, cid);
  for (const t of tasks) if (t.cmid != null && t.courseId != null) cmCourse.set(t.cmid, t.courseId);
  await step('התראות', async () => {
    const r = await client.call('message_popup_get_popup_notifications', { useridto: site.userid, limit: 30, offset: 0 });
    for (const n of r.notifications || []) {
      news.push({
        id: `notif-${n.id}`, source: 'notification', courseId: noticeCourse(n, courses, cmCourse),
        subject: htmlToText(n.subject), ...noticeBody(n), // the whole text, so it can be read here (2026-11-16)
        author: '', time: n.timecreated * 1000, pinned: false, url: n.contexturl || null, moodleRead: !!n.read,
      });
    }
  });
  news.sort((a, b) => b.time - a.time);

  return { user, courses, tasks, calendarEvents, contents, zoom, zoomFiles: zoomFilesNext, news, warnings, syncedAt: now };
}

/**
 * Turn bilingual catalogue names into the first-language name, e.g. TAU's
 * "0509284399 - אנליזה הרמונית0509284399 - Harmonic Analysis" → "אנליזה הרמונית".
 */
export function cleanCourseName(name = '') {
  const s = String(name).trim();
  const m = /^(\d{5,})\s*-\s*(.+?)\s*\1\s*-\s*(.+)$/.exec(s);
  if (m) return m[2].trim();
  return s.replace(/^\d{5,}\s*-\s*/, '');
}

/** Moodle "contacts" often include system accounts; they're not lecturers. */
export const isSystemContact = (n) => /^(TAU Digital|Virtual TAU)$/i.test(String(n).trim());
