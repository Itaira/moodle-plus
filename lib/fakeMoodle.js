// A tiny fake Moodle used for Demo mode and tests. It answers the same web-service
// calls lib/moodle.js makes, with realistic data relative to "now".

export const DEMO_TOKEN = 'dddddddddddddddddddddddddddddddd';
export const DEMO_TOKEN_2 = 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'; // a second student (tests of two people on one server)
const DAY = 86400;

function at(daysFromNow, hour, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, minute, 0, 0);
  return Math.floor(d.getTime() / 1000);
}

/** Next occurrence (or recent past) of weekday at hour, offset by `week` weeks. */
function weekly(weekday, hour, minute, week) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  d.setDate(d.getDate() - d.getDay() + weekday + week * 7);
  return Math.floor(d.getTime() / 1000);
}

// A fictional Hebrew EE semester (names are made up).
const COURSES = [
  { id: 101, shortname: 'מעגלים', fullname: 'מעגלים ומערכות ליניאריות', contacts: ['ד״ר נועה לוי'] },
  { id: 102, shortname: 'מרוכבות', fullname: 'פונקציות מרוכבות', contacts: ['פרופ׳ עמיר כהן', 'דנה שפירא'] },
  { id: 103, shortname: 'הסתברות', fullname: 'מבוא להסתברות וסטטיסטיקה', contacts: ['ד״ר יעל בן־דוד'] },
  { id: 104, shortname: 'קוונטים', fullname: 'פיזיקה קוונטית ומצב מוצק', contacts: ['פרופ׳ מיכאל רוזן'] },
];

const CLASSES = [
  { course: 101, name: 'הרצאה', day: 0, h: 10, m: 0, dur: 2, loc: 'וולפסון 206' },
  { course: 101, name: 'תרגול', day: 2, h: 14, m: 0, dur: 1, loc: 'כיתות הנדסה 011' },
  { course: 102, name: 'הרצאה', day: 1, h: 12, m: 0, dur: 2, loc: 'שרייבר 006' },
  { course: 102, name: 'תרגול', day: 3, h: 10, m: 0, dur: 1, loc: 'כיתות הנדסה 103' },
  { course: 103, name: 'הרצאה', day: 2, h: 10, m: 0, dur: 2, loc: 'וולפסון 118' },
  { course: 104, name: 'הרצאה', day: 4, h: 16, m: 0, dur: 2, loc: 'שנקר 104' },
];

function assignments() {
  return [
    { id: 1, cmid: 501, course: 101, name: 'תרגיל בית 3: התמרת לפלס', due: at(2, 23, 59), intro: '<p>לפתור את שאלות 1–6 מהדף המצורף. הגשה כקובץ PDF אחד.</p>' },
    { id: 2, cmid: 502, course: 102, name: 'תרגיל בית 2: משפט קושי', due: at(5, 23, 59), intro: '<p>שאלות 1–5. מותר להגיש בזוגות.</p>' },
    { id: 3, cmid: 503, course: 103, name: 'גיליון 4: הסתברות מותנית ובייס', due: at(9, 12, 0), intro: '<p>הסתברות מותנית ונוסחת בייס.</p>' },
    { id: 4, cmid: 504, course: 104, name: 'תרגיל 3: בור פוטנציאל סופי', due: at(13, 23, 59), intro: '<p>שאלות 1–4 מהפרק השלישי.</p>' },
    { id: 5, cmid: 505, course: 101, name: 'תרגיל בית 2: מעגלי RLC', due: at(-4, 23, 59), intro: '<p>הוגש.</p>' },
    // TAU Physics Lab style: a report with no due date (these used to be dropped by the sync)
    { id: 6, cmid: 506, course: 104, name: 'דוח מעבדה: אפקט פוטואלקטרי', due: 0, intro: '<p>להגיש עד שבוע אחרי המעבדה.</p>' },
  ];
}

// Submission rules per demo assignment (TAU's usual: one PDF, no drafts); #2 also takes text and two files; #3 keeps a
// draft until "submit for grading", with a statement to accept.
const FILE_RULES = (max, types) => [
  { plugin: 'file', subtype: 'assignsubmission', name: 'enabled', value: '1' }, { plugin: 'file', subtype: 'assignsubmission', name: 'maxfilesubmissions', value: String(max) },
  { plugin: 'file', subtype: 'assignsubmission', name: 'maxsubmissionsizebytes', value: '5242880' }, { plugin: 'file', subtype: 'assignsubmission', name: 'filetypeslist', value: types },
];
function assignConfig(id) {
  if (id === 2) return { configs: [...FILE_RULES(2, '.pdf,.docx'), { plugin: 'onlinetext', subtype: 'assignsubmission', name: 'enabled', value: '1' }], submissiondrafts: 0, requiresubmissionstatement: 0 };
  if (id === 3) return { configs: FILE_RULES(1, '.pdf'), submissiondrafts: 1, requiresubmissionstatement: 1 };
  return { configs: FILE_RULES(1, '.pdf'), submissiondrafts: 0, requiresubmissionstatement: 0 };
}
// What was handed in, per person and assignment (in memory: the demo and tests only), and the draft areas uploads fill.
const fakeSubs = new Map();   // `${token}|${assignid}` -> { status, files: [{ filename, filesize, buf }], text, at }
const fakeDrafts = new Map(); // itemid -> [{ filename, filesize, buf }]
let fakeItem = 700000;
export const _fakeSubs = fakeSubs;
function subStatus(token, aid, base) {
  const sub = fakeSubs.get(`${token}|${aid}`) || (Number(aid) === 5 ? { status: 'submitted', files: [{ filename: 'rlc.pdf', filesize: 3 }], text: '', at: at(-4, 22) } : null);
  return { lastattempt: { canedit: true, cansubmit: sub?.status === 'draft', locked: false, gradingstatus: 'notgraded', submission: {
    status: sub?.status || 'new', timemodified: sub ? Math.floor(sub.at) : 0,
    plugins: [{ type: 'file', fileareas: [{ area: 'submission_files', files: (sub?.files || []).map((f) => ({ filename: f.filename, filesize: f.filesize, mimetype: 'application/pdf', fileurl: `${base}/webservice/pluginfile.php/9/assignsubmission_file/submission_files/${aid}/${encodeURIComponent(f.filename)}` })) }] },
      { type: 'onlinetext', editorfields: [{ text: sub?.text || '' }] }],
  } } };
}

function file(name, course, n) {
  return {
    type: 'file', filename: name, filesize: 120000 + n * 7311, timemodified: at(-20 + n, 9),
    mimetype: 'text/plain', fileurl: `__BASE__/webservice/pluginfile.php/${course}/mod_resource/content/${n}/${encodeURIComponent(name)}`,
  };
}

function contents(courseId) {
  const c = COURSES.find((x) => x.id === courseId);
  const weeks = [1, 2, 3, 4].map((w) => ({
    id: courseId * 10 + w, section: w, name: `שבוע ${w}`, summary: `<p>הנושאים של שבוע ${w} ב${c.fullname}.</p>`,
    modules: [
      { id: courseId * 100 + w * 3, name: `שקפי הרצאה ${w}`, modname: 'resource', url: `__BASE__/mod/resource/view.php?id=${courseId * 100 + w * 3}`, contents: [file(`הרצאה ${w}.txt`, courseId, w * 3)] },
      { id: courseId * 100 + w * 3 + 1, name: `דף תרגול ${w}`, modname: 'resource', url: `__BASE__/mod/resource/view.php?id=${courseId * 100 + w * 3 + 1}`, contents: [file(`תרגול ${w}.txt`, courseId, w * 3 + 1)] },
      // the course's homework, as Moodle lists it among the materials: no files of its own (they come from the assignment)
      ...(w === 3 ? assignments().filter((a) => a.course === courseId).map((a) => ({ id: a.cmid, name: a.name, modname: 'assign', url: `__BASE__/mod/assign/view.php?id=${a.cmid}`, contents: [] })) : []),
      ...(w === 2 ? [{ id: courseId * 100 + 99, name: 'קריאה מומלצת (קישור חיצוני)', modname: 'url', url: `__BASE__/mod/url/view.php?id=${courseId * 100 + 99}`, contents: [{ type: 'url', filename: 'קריאה מומלצת', fileurl: 'https://he.wikipedia.org/wiki/Special:Random' }] }] : []),
    ],
  }));
  // Zoom links the way lecturers post them (lib/zoom.js): a link activity, and a link inside the section's text.
  const zoomGeneral = {
    101: '<p>סילבוס הקורס והודעות.</p><p>תרגול עם המתרגלת: <a href="https://tau-ac-il.zoom.us/j/97531086420?pwd=demo2">קישור לזום של התרגול</a></p>',
    102: '<p>סילבוס הקורס והודעות.</p><p>הרצאה – פרופ׳ עמיר כהן: <a href="https://tau-ac-il.zoom.us/j/86420975310">זום</a><br>תרגול – דנה שפירא: https://tau-ac-il.zoom.us/j/75319864200</p>',
  }[courseId];
  return [{ id: courseId * 10, section: 0, name: 'כללי', summary: zoomGeneral || '<p>סילבוס הקורס והודעות.</p>', modules: [
    ...(courseId === 101 ? [{ id: courseId * 100 + 90, name: 'זום ההרצאות', modname: 'url', url: `__BASE__/mod/url/view.php?id=${courseId * 100 + 90}`, contents: [{ type: 'url', filename: 'זום ההרצאות', fileurl: 'https://tau-ac-il.zoom.us/j/81234567890?pwd=demo1' }] }] : []),
    { id: courseId * 100, name: 'הודעות המרצה', modname: 'forum', url: `__BASE__/mod/forum/view.php?id=${courseId * 100}`, contents: [] },
    { id: courseId * 100 + 1, name: 'סילבוס', modname: 'resource', url: `__BASE__/mod/resource/view.php?id=${courseId * 100 + 1}`, contents: [file('סילבוס.txt', courseId, 1)] },
  ] }, ...weeks];
}

function discussions(courseId) {
  const items = {
    101: [['שינוי חדר להרצאה של יום ראשון', 'ביום ראשון הקרוב ההרצאה תתקיים בוולפסון 118.', -1], ['תרגיל בית 3 פורסם', 'תרגיל בית 3 זמין באתר. ההגשה בעוד שבועיים.', -6]],
    102: [['שעות קבלה הוזזו', 'השבוע שעות הקבלה יהיו ביום רביעי 15:00–16:00.', -2], ['הבהרה לתרגיל 2', 'בשאלה 3 מותר להשתמש במשפט ליוביל בלי הוכחה.', -3]],
    103: [['מועד מבחן האמצע', 'מבחן האמצע ייערך בעוד כשבועיים וחצי. החומר: פרקים 1–4.', -1]],
    104: [['ברוכים הבאים לקורס', 'לפני ההרצאה הראשונה כדאי לקרוא את פרק 1.', -12]],
  }[courseId] || [];
  return items.map(([subject, message, d], i) => ({
    id: courseId * 1000 + i, discussion: courseId * 1000 + i, name: subject, subject,
    message: `<p>${message}</p>`, userfullname: COURSES.find((c) => c.id === courseId).contacts[0],
    created: at(d, 11), timemodified: at(d, 11), pinned: i === 0 && courseId === 103,
  }));
}

function calendarEvents() {
  const events = [];
  let id = 9000;
  for (let week = -1; week <= 6; week++) {
    for (const k of CLASSES) {
      events.push({
        id: id++, name: `${COURSES.find((c) => c.id === k.course).shortname}: ${k.name}`, eventtype: 'course',
        courseid: k.course, timestart: weekly(k.day, k.h, k.m, week), timeduration: k.dur * 3600, location: k.loc, description: '',
      });
    }
  }
  events.push({ id: id++, name: 'מבחן אמצע בהסתברות', eventtype: 'course', courseid: 103, timestart: at(18, 9), timeduration: 3 * 3600, location: 'אולם הספורט', description: 'פרקים 1–4' });
  return events;
}

/** Handle one web-service call. Returns a JSON-serialisable value. */
export function handleFake(wsfunction, params, base) {
  const fix = (v) => JSON.parse(JSON.stringify(v).replaceAll('__BASE__', base));
  const ids = Object.keys(params).filter((k) => k.startsWith('courseids[')).map((k) => Number(params[k]));
  switch (wsfunction) {
    case 'core_webservice_get_site_info':
      return params.wstoken === DEMO_TOKEN_2
        ? { userid: 8, fullname: 'מאיה כהן', sitename: 'Moodle לדוגמה', functions: [] }
        : { userid: 7, fullname: 'נועם ישראלי', sitename: 'Moodle לדוגמה', functions: [] };
    case 'core_course_get_enrolled_courses_by_timeline_classification':
      if (params.classification && params.classification !== 'inprogress') return { courses: [] };
      return { courses: COURSES.map(({ contacts, ...c }, i) => ({ ...c, startdate: at(-30, 0), enddate: at(90, 0),
        coursecategory: i % 2 ? 'קורסי תשתית ובחירה' : 'קורסי חובה', hasprogress: true, progress: [4, 37, 62, 18][i % 4] })) };
    case 'core_course_get_courses_by_field':
      return { courses: COURSES.map((c) => ({ id: c.id, contacts: c.contacts.map((n, i) => ({ id: i, fullname: n })),
        // office hours on the course's own page (lib/zoom.js reads it)
        summary: c.id === 101 ? '<p>שעות קבלה של ד״ר נועה לוי: ימי ראשון 12:00, <a href="https://tau-ac-il.zoom.us/my/noa.levi.demo">בחדר הזום שלה</a>.</p>' : '' })) };
    case 'mod_assign_get_assignments':
      return fix({ courses: (ids.length ? ids : COURSES.map((c) => c.id)).map((cid) => ({
        id: cid,
        assignments: assignments().filter((a) => a.course === cid).map((a) => ({
          id: a.id, cmid: a.cmid, name: a.name, duedate: a.due, intro: a.intro, allowsubmissionsfromdate: a.due ? a.due - 14 * DAY : 0, cutoffdate: 0, ...assignConfig(a.id),
          // the homework sheet, as a lecturer attaches it (assignment 6 has none, like a lab report)
          introattachments: a.id === 6 ? [] : [{ ...file(`${a.name.split(':')[0]}.txt`, cid, 900 + a.id), fileurl: `__BASE__/webservice/pluginfile.php/${cid}/mod_assign/introattachment/0/${encodeURIComponent(`${a.name.split(':')[0]}.txt`)}` }],
          introfiles: [],
        })),
      })) });
    case 'mod_assign_get_submission_status':
      return subStatus(params.wstoken, params.assignid, base);
    case 'core_files_get_unused_draft_itemid':
      return { itemid: ++fakeItem, warnings: [] };
    case 'mod_assign_save_submission': {
      const aid = Number(params.assignmentid);
      const a = assignments().find((x) => x.id === aid);
      if (!a) return { exception: 'invalid_parameter_exception', errorcode: 'invalidrecord', message: 'Can not find data record in database table assign.' };
      const key = `${params.wstoken}|${aid}`;
      const prev = fakeSubs.get(key) || { files: [], text: '' };
      const itemid = params['plugindata[files_filemanager]'];
      const files = itemid ? (fakeDrafts.get(Number(itemid)) || []) : prev.files;
      const max = aid === 2 ? 2 : 1;
      if (files.length > max) return [{ item: 'assign', itemid: aid, warningcode: 'couldnotsavesubmission', message: `You can upload up to ${max} files.` }];
      fakeSubs.set(key, { status: assignConfig(aid).submissiondrafts ? 'draft' : 'submitted', files, text: params['plugindata[onlinetext_editor][text]'] ?? prev.text, at: Date.now() / 1000 });
      return [];
    }
    case 'mod_assign_submit_for_grading': {
      const key = `${params.wstoken}|${Number(params.assignmentid)}`;
      const sub = fakeSubs.get(key);
      if (!sub) return [{ item: 'assign', warningcode: 'couldnotsubmitforgrading', message: 'Nothing to submit.' }];
      if (assignConfig(Number(params.assignmentid)).requiresubmissionstatement && params.acceptsubmissionstatement !== '1') return [{ item: 'assign', warningcode: 'couldnotsubmitforgrading', message: 'You must accept the submission statement.' }];
      sub.status = 'submitted';
      return [];
    }
    case 'mod_quiz_get_quizzes_by_courses':
      return { quizzes: [
        { id: 31, course: 103, coursemodule: 601, name: 'בוחן שבועי 5', timeopen: at(-1, 8), timeclose: at(4, 23, 59), intro: '' },
        { id: 32, course: 104, coursemodule: 602, name: 'בוחן קצר על פרק 3', timeopen: at(5, 8), timeclose: at(11, 23, 59), intro: '' },
      ] };
    case 'core_calendar_get_action_events_by_timesort':
      return { events: [
        { id: 7001, name: 'בחירת שותף לפרויקט', activityname: 'בחירת שותף לפרויקט', modulename: 'choice', instance: 1, course: { id: 102 }, timesort: at(3, 18), url: `${base}/mod/choice/view.php?id=700` },
      ] };
    case 'core_calendar_get_calendar_events':
      return { events: calendarEvents(), warnings: [] };
    case 'core_course_get_contents':
      return fix(contents(Number(params.courseid)));
    case 'mod_forum_get_forums_by_courses':
      return COURSES.map((c) => ({ id: c.id + 5000, course: c.id, type: 'news', name: `הודעות ${c.shortname}` }));
    case 'mod_forum_get_forum_discussions':
      return { discussions: discussions(Number(params.forumid) - 5000) };
    case 'message_popup_get_popup_notifications':
      return { notifications: [
        { id: 1, subject: 'פורסם ציון: תרגיל בית 2: מעגלי RLC', smallmessage: 'ההגשה שלך נבדקה: 92/100', timecreated: at(-1, 15), read: false, contexturl: null },
        { id: 2, subject: 'ההגשה התקבלה', smallmessage: 'תרגיל בית 2: מעגלי RLC הוגש בהצלחה.', timecreated: at(-4, 22), read: true, contexturl: null },
        // A lecturer's forum post the way Moodle really sends it: a one-line summary, and the post itself framed like an e-mail.
        { id: 3, subject: 'מעגלים: תרגול השבוע עובר לזום', smallmessage: 'דנה שפירא פרסם/ה בפורום הודעות מעגלים', timecreated: at(-1, 19), read: false,
          contexturl: `${base}/mod/forum/discuss.php?d=9001`, fullmessageformat: 2,
          fullmessage: `מעגלים ומערכות ליניאריות -> פורומים -> הודעות -> תרגול השבוע עובר לזום\n${base}/mod/forum/discuss.php?d=9001\nתרגול השבוע עובר לזום\nמאת דנה שפירא - יום שני\n---------------------------------------------------------------------\nשלום לכולם,\n\nהתרגול של יום שלישי (16:00) יתקיים השבוע בזום ולא בכיתה.\nקישור: https://tau-ac-il.zoom.us/j/1234567890\nנא להביא את פתרון שאלה 4 מתרגיל 3.\n\nדנה\n---------------------------------------------------------------------\nאפשר לשנות את הגדרות המנוי לפורום: ${base}/mod/forum/index.php?id=101` },
      ] };
    default:
      return { exception: 'webservice_access_exception', errorcode: 'accessexception', message: `${wsfunction} is not available in demo mode` };
  }
}

export function fakeFileContent(path) {
  const name = decodeURIComponent(path.split('/').pop() || 'file');
  // The syllabus of course 103 carries its Zoom links, the way TAU courses usually do (lib/zoom.js reads it).
  const zoom = /\/103\/mod_resource\/content\/1\//.test(path) && name === 'סילבוס.txt'
    ? '\nהרצאות – ד״ר יעל בן־דוד: https://tau-ac-il.zoom.us/j/84213579246\nתרגולים: https://tau-ac-il.zoom.us/j/95318642077\n' : '';
  return `${name}\n\nזה קובץ לדוגמה ממצב ההדגמה.\nאחרי חיבור ה־Moodle שלך בהגדרות יופיעו כאן חומרי הקורס האמיתיים.\n${zoom}`;
}

export const DEMO_BASE = 'https://demo-moodle.invalid';

/** A fetch() stand-in that answers like a Moodle site, entirely in-process (demo mode). */
export function fakeFetch(base = DEMO_BASE) {
  return async (url, opts = {}) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/webservice/upload.php') && opts.body instanceof FormData) {
      const form = opts.body;
      if (form.get('token') !== DEMO_TOKEN && form.get('token') !== DEMO_TOKEN_2) return new Response(JSON.stringify({ error: 'Invalid token', errorcode: 'invalidtoken' }));
      const itemid = Number(form.get('itemid')) || ++fakeItem;
      const list = fakeDrafts.get(itemid) || [];
      for (const [k, v] of form) if (k.startsWith('file_') && typeof v === 'object') { const buf = Buffer.from(await v.arrayBuffer()); list.push({ filename: v.name, filesize: buf.length, buf }); }
      fakeDrafts.set(itemid, list);
      return new Response(JSON.stringify(list.map((f) => ({ itemid, filename: f.filename, filesize: f.filesize, component: 'user', filearea: 'draft' }))), { headers: { 'content-type': 'application/json' } });
    }
    const params = Object.fromEntries(new URLSearchParams(opts.body ? opts.body.toString() : ''));
    for (const [k, v] of u.searchParams) params[k] ??= v;
    const json = (v) => new Response(JSON.stringify(v), { headers: { 'content-type': 'application/json' } });
    if (u.pathname.endsWith('/login/token.php')) {
      return json(params.username === 'demo' && params.password === 'demo' ? { token: DEMO_TOKEN } : { error: 'Invalid login, please try again', errorcode: 'invalidlogin' });
    }
    if (u.pathname.endsWith('/webservice/rest/server.php')) {
      if (params.wstoken !== DEMO_TOKEN && params.wstoken !== DEMO_TOKEN_2) return json({ exception: 'moodle_exception', errorcode: 'invalidtoken', message: 'Invalid token - token not found' });
      return json(handleFake(params.wsfunction, params, base));
    }
    if (u.pathname.includes('/assignsubmission_file/')) { // a handed-in file: its real bytes
      const [, aid] = /submission_files\/(\d+)\//.exec(u.pathname) || [];
      const name = decodeURIComponent(u.pathname.split('/').pop());
      const f = [...fakeSubs.entries()].find(([k]) => k === `${u.searchParams.get('token')}|${aid}`)?.[1]?.files.find((x) => x.filename === name);
      return new Response(f?.buf || Buffer.from('%PDF-old'), { headers: { 'content-type': 'application/pdf' } });
    }
    if (u.pathname.includes('/webservice/pluginfile.php/')) {
      return new Response(fakeFileContent(u.pathname), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    return new Response('Not found', { status: 404 });
  };
}
