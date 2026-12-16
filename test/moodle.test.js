import test from 'node:test';
import assert from 'node:assert/strict';
import { MoodleClient, syncAll, normalizeBaseUrl, encodeParams, decodeLaunchToken, htmlToText, getToken, noticeBody, noticeCourse, categoryName } from '../lib/moodle.js';
import { handleFake, DEMO_TOKEN } from '../lib/fakeMoodle.js';
import { detectRecurring, expandEntries } from '../lib/timetable.js';

const BASE = 'https://moodle.example.ac.il';

// fetch stand-in that routes requests to the fake Moodle, optionally disabling functions.
function fakeFetch(disabled = new Set()) {
  return async (url, opts) => {
    const params = Object.fromEntries(new URLSearchParams(opts.body.toString()));
    let body;
    if (url.includes('/login/token.php')) {
      body = params.password === 'demo' ? { token: DEMO_TOKEN } : { error: 'Invalid login', errorcode: 'invalidlogin' };
    } else if (disabled.has(params.wsfunction)) {
      body = { exception: 'webservice_access_exception', errorcode: 'accessexception', message: 'Access control exception' };
    } else {
      body = handleFake(params.wsfunction, params, BASE);
    }
    return { ok: true, status: 200, json: async () => body };
  };
}

test('normalizeBaseUrl accepts the things people paste', () => {
  assert.equal(normalizeBaseUrl('moodle.example.ac.il'), BASE);
  assert.equal(normalizeBaseUrl('https://moodle.example.ac.il/my/'), BASE);
  assert.equal(normalizeBaseUrl('https://moodle.example.ac.il/login/index.php'), BASE);
  assert.equal(normalizeBaseUrl('https://lms.uni.edu/moodle/course/view.php?id=3'), 'https://lms.uni.edu/moodle');
});

test('encodeParams flattens arrays and nested objects', () => {
  const p = encodeParams({ courseids: [1, 2], events: { courseids: [3] }, options: { userevents: true } });
  assert.equal(p.get('courseids[0]'), '1');
  assert.equal(p.get('courseids[1]'), '2');
  assert.equal(p.get('events[courseids][0]'), '3');
  assert.equal(p.get('options[userevents]'), '1');
});

test('decodeLaunchToken reads SSO app launch links and raw tokens', () => {
  const tok = 'a'.repeat(32);
  const blob = Buffer.from(`sig:::${tok}:::priv`).toString('base64');
  assert.equal(decodeLaunchToken(`moodlemobile://token=${blob}`).token, tok);
  assert.equal(decodeLaunchToken(tok).token, tok);
  assert.throws(() => decodeLaunchToken('nonsense'));
});

test('htmlToText strips tags and decodes entities', () => {
  assert.equal(htmlToText('<p>Hi&nbsp;<b>there</b></p><p>x &amp; y</p>'), 'Hi there\nx & y');
});

test('getToken reports SSO hint on invalid login', async () => {
  await assert.rejects(getToken(BASE, 'u', 'wrong', fakeFetch()), /SSO/);
  assert.equal((await getToken(BASE, 'u', 'demo', fakeFetch())).token, DEMO_TOKEN);
});

test('full sync produces courses, lecturers, deadlines, materials and news', async () => {
  const data = await syncAll(new MoodleClient(BASE, DEMO_TOKEN, fakeFetch()));
  assert.equal(data.warnings.length, 0, data.warnings.join('\n'));
  assert.equal(data.courses.length, 4);
  assert.deepEqual(data.courses.find((c) => c.id === 102).contacts, ['פרופ׳ עמיר כהן', 'דנה שפירא']);
  const kinds = new Set(data.tasks.map((t) => t.kind));
  assert.ok(kinds.has('assign') && kinds.has('quiz') && kinds.has('event'));
  assert.equal(data.tasks.find((t) => t.id === 'assign-5').submitted, true);
  assert.ok(data.contents[101].some((s) => s.modules.some((m) => m.files.length)));
  assert.ok(data.news.some((n) => n.source === 'forum') && data.news.some((n) => n.source === 'notification'));
  assert.ok(data.calendarEvents.some((e) => e.location));
});

// 2026-11-16: an alert used to carry only Moodle's one-line summary ("X posted in Y"), so reading it meant opening Moodle.
test('a notification carries what it actually says, without the e-mail frame around it', async () => {
  const data = await syncAll(new MoodleClient(BASE, DEMO_TOKEN, fakeFetch()));
  const post = data.news.find((n) => n.id === 'notif-3');
  assert.match(post.message, /^שלום לכולם,/);
  assert.match(post.message, /zoom\.us\/j\/1234567890/);
  assert.match(post.message, /דנה$/);
  assert.ok(!/-{10,}|פורומים ->|הגדרות המנוי/.test(post.message), 'no breadcrumb, dashes or unsubscribe links');
  assert.equal(post.brief, 'דנה שפירא פרסם/ה בפורום הודעות מעגלים', 'the one-liner is kept: it says who wrote it');
  const grade = data.news.find((n) => n.id === 'notif-1');
  assert.equal(grade.message, 'ההגשה שלך נבדקה: 92/100', 'only a short text: that is the message');
  assert.equal(grade.brief, '');
});

// TAU allows no forum functions, so announcements come only as notifications; picking a course in הודעות showed
// nothing because every notification had courseId null (2026-12-14).
test('a notification knows its course, so הודעות can filter by course', async () => {
  const data = await syncAll(new MoodleClient(BASE, DEMO_TOKEN, fakeFetch(new Set(['mod_forum_get_forum_discussions', 'mod_forum_get_forum_discussions_paginated']))));
  assert.equal(data.news.find((n) => n.id === 'notif-3').courseId, 101, 'the forum post names its course');
  assert.equal(data.news.find((n) => n.id === 'notif-2').courseId, null, 'nothing points at a course: none is guessed');
});

test('noticeCourse: Moodle\'s own ids first, then the course\'s name', () => {
  const courses = [{ id: 101, shortname: 'מעגלים', fullname: 'מעגלים ומערכות ליניאריות' }, { id: 102, shortname: '0509284399-01', fullname: '0509284399 - אנליזה הרמונית0509284399 - Harmonic Analysis' }, { id: 103, shortname: 'פיזיקה 1', fullname: 'פיזיקה 1' }, { id: 104, shortname: 'פיזיקה 1א', fullname: 'פיזיקה 1א' }];
  const cm = new Map([[555, 102]]);
  assert.equal(noticeCourse({ customdata: '{"cmid":555,"instance":9}' }, courses, cm), 102, 'customdata cmid');
  assert.equal(noticeCourse({ customdata: { courseid: 103 } }, courses, cm), 103, 'customdata courseid');
  assert.equal(noticeCourse({ contexturl: 'https://m/course/view.php?id=104' }, courses, cm), 104, 'a course link');
  assert.equal(noticeCourse({ contexturl: 'https://m/mod/assign/view.php?id=555' }, courses, cm), 102, 'a module link');
  assert.equal(noticeCourse({ fullmessage: 'ניתן לשנות: https://m/mod/forum/index.php?id=101' }, courses, cm), 101, 'a forum index link takes the course id');
  assert.equal(noticeCourse({ contexturl: 'https://m/course/view.php?id=999' }, courses, cm), null, 'a course we do not have');
  assert.equal(noticeCourse({ subject: 'פורסם ציון באנליזה הרמונית' }, courses, cm), 102, 'the Hebrew course name in the text');
  assert.equal(noticeCourse({ subject: 'עדכון בפיזיקה 1א' }, courses, cm), 104, 'the longest name wins');
  assert.equal(noticeCourse({ subject: 'פורסם ציון' }, courses, cm), null);
});

test('noticeBody: html, a single line of dashes, and nothing at all', () => {
  const html = noticeBody({ smallmessage: 'ציון חדש', fullmessageformat: 1, fullmessage: '<p>קיבלת <b>95</b> בתרגיל 3.</p><p>כל הכבוד &amp; בהצלחה</p>' });
  assert.equal(html.message, 'קיבלת 95 בתרגיל 3.\nכל הכבוד & בהצלחה');
  assert.equal(html.brief, 'ציון חדש');
  assert.equal(noticeBody({ fullmessage: '', fullmessagehtml: '<div>רק <i>HTML</i></div>' }).message, 'רק HTML');
  assert.equal(noticeBody({ fullmessage: 'a < b ואז c > d' }).message, 'a < b ואז c > d', 'plain text is not read as tags');
  assert.equal(noticeBody({ fullmessage: 'כותרת\n--------------------\nהטקסט' }).message, 'כותרת\nהטקסט');
  assert.equal(noticeBody({ fullmessage: 'x\n----------\n\n----------\ny', smallmessage: 'קצר' }).message, 'x\n\ny', 'an empty frame: keep what there is');
  assert.deepEqual(noticeBody({ smallmessage: 'רק שורה אחת' }), { message: 'רק שורה אחת', brief: '' });
  assert.deepEqual(noticeBody({}), { message: '', brief: '' });
  assert.equal(noticeBody({ fullmessage: 'ש'.repeat(9000) }).message.length, 6000);
});

test('sync survives disabled functions and records warnings', async () => {
  const disabled = new Set(['mod_quiz_get_quizzes_by_courses', 'core_course_get_enrolled_courses_by_timeline_classification', 'message_popup_get_popup_notifications']);
  const fetchImpl = fakeFetch(disabled);
  // timeline classification disabled -> falls back to core_enrol_get_users_courses
  const orig = fetchImpl;
  const withEnrol = async (url, opts) => {
    const params = Object.fromEntries(new URLSearchParams(opts.body.toString()));
    if (params.wsfunction === 'core_enrol_get_users_courses') {
      return { ok: true, status: 200, json: async () => [{ id: 101, shortname: 'מעגלים', fullname: 'מעגלים ומערכות ליניאריות', enddate: 0 }] };
    }
    return orig(url, opts);
  };
  const data = await syncAll(new MoodleClient(BASE, DEMO_TOKEN, withEnrol));
  assert.equal(data.courses.length, 1);
  assert.ok(!data.tasks.some((t) => t.kind === 'quiz'));
  assert.ok(data.warnings.some((w) => w.startsWith('בחנים')));
  assert.ok(data.warnings.some((w) => w.startsWith('התראות')));
});

test('recurring classes are detected from the Moodle calendar', async () => {
  const data = await syncAll(new MoodleClient(BASE, DEMO_TOKEN, fakeFetch()));
  const found = detectRecurring(data.calendarEvents, data.courses);
  assert.equal(found.length, 6); // midterm is one-off, so excluded
  const lec = found.find((f) => f.courseId === 101 && f.type === 'lecture');
  assert.equal(lec.day, 0);
  assert.equal(lec.start, '10:00');
  assert.equal(lec.end, '12:00');
  assert.equal(lec.lecturer, 'ד״ר נועה לוי');
  assert.equal(found.find((f) => f.courseId === 101 && f.day === 2).type, 'tutorial');
  const occ = expandEntries([{ id: 'x', ...lec }], Date.now(), Date.now() + 14 * 86400_000);
  assert.equal(occ.length, 2);
});

test('bilingual TAU course names are shortened to the Hebrew name', async () => {
  const { cleanCourseName, isSystemContact } = await import('../lib/moodle.js');
  assert.equal(cleanCourseName('0509284399 - אנליזה הרמונית0509284399 - Harmonic Analysis'), 'אנליזה הרמונית');
  assert.equal(cleanCourseName('05092843 - אנליזה הרמונית05092843 - Harmonic Analysis'), 'אנליזה הרמונית');
  assert.equal(cleanCourseName('Linear Algebra 1'), 'Linear Algebra 1');
  assert.equal(cleanCourseName('0321111199 - Physics Lab'), 'Physics Lab');
  assert.ok(isSystemContact('TAU Digital') && !isSystemContact('עדי אריה'));
});

test('timeline events that point at an assignment we already have are not duplicated', async () => {
  const fetchImpl = async (url, opts) => {
    const params = Object.fromEntries(new URLSearchParams(opts.body.toString()));
    if (params.wsfunction === 'core_calendar_get_action_events_by_timesort') {
      // TAU-style: same activity as assignment 1 (cmid 501) but the instance id doesn't match the assignment id.
      return { ok: true, status: 200, json: async () => ({ events: [
        { id: 8001, name: 'dup', activityname: 'תרגיל בית 3: התמרת לפלס', modulename: 'assign', instance: 99999, course: { id: 101 }, timesort: 2e9, url: `${BASE}/mod/assign/view.php?id=501` },
        { id: 8002, name: 'other', activityname: 'פורום שבועי', modulename: 'forum', instance: 5, course: { id: 101 }, timesort: 2e9, url: `${BASE}/mod/forum/view.php?id=777` },
      ] }) };
    }
    return fakeFetch()(url, opts);
  };
  const data = await syncAll(new MoodleClient(BASE, DEMO_TOKEN, fetchImpl));
  assert.equal(data.tasks.filter((t) => t.title === 'תרגיל בית 3: התמרת לפלס').length, 1);
  assert.ok(data.tasks.some((t) => t.id === 'event-8002'));
});

test('current-semester courses that Moodle files as "past" (bad end date) are still synced', async () => {
  const now = Math.floor(Date.now() / 1000);
  const fetchImpl = async (url, opts) => {
    const params = Object.fromEntries(new URLSearchParams(opts.body.toString()));
    if (params.wsfunction === 'core_course_get_enrolled_courses_by_timeline_classification' && params.classification === 'past') {
      return { ok: true, status: 200, json: async () => ({ courses: [
        // TAU-style: started 3 weeks ago, "ended" 1 week ago → this semester, must be kept
        { id: 201, shortname: 'מערכות', fullname: 'מעגלים ומערכות ליניאריות', startdate: now - 21 * 86400, enddate: now - 7 * 86400 },
        // a real past course from an older semester → must stay out
        { id: 202, shortname: 'ישן', fullname: 'קורס מסמסטר קודם', startdate: now - 300 * 86400, enddate: now - 160 * 86400 },
      ] }) };
    }
    if (params.wsfunction === 'core_course_get_contents' && params.courseid === '201') {
      return { ok: true, status: 200, json: async () => [{ id: 1, section: 1, name: 'שבוע 1', summary: '', modules: [{ id: 9, name: 'סילבוס', modname: 'resource', url: `${BASE}/mod/resource/view.php?id=9`, contents: [{ type: 'file', filename: 'סילבוס.pdf', fileurl: `${BASE}/webservice/pluginfile.php/9/x/סילבוס.pdf`, filesize: 1 }] }] }] };
    }
    return fakeFetch()(url, opts);
  };
  const data = await syncAll(new MoodleClient(BASE, DEMO_TOKEN, fetchImpl));
  const ids = data.courses.map((c) => c.id);
  assert.ok(ids.includes(201), 'recent "past" course is synced');
  assert.ok(!ids.includes(202), 'old past course is not');
  assert.equal(ids.length, new Set(ids).size, 'no duplicates');
  assert.equal(data.contents[201]?.[0]?.modules?.[0]?.files?.length, 1, 'its materials are synced too');
});

// 2026-11-10: "the homework screen doesn't show all the assignments to submit".
test('assignments without a due date are synced, with their submission status', async () => {
  const fetchImpl = async (url, opts) => {
    const params = Object.fromEntries(new URLSearchParams(opts.body.toString()));
    if (params.wsfunction === 'mod_assign_get_assignments') {
      // TAU Physics Lab style: lab reports with no due date.
      return { ok: true, status: 200, json: async () => ({ courses: [{ id: 101, assignments: [
        { id: 1433, cmid: 58611, name: 'דוח מעבדה נפילה חופשית', duedate: 0, intro: '', allowsubmissionsfromdate: 0, cutoffdate: 0 },
        { id: 1434, cmid: 58614, name: 'דוח מעבדה אופטיקה', duedate: 0, intro: '', allowsubmissionsfromdate: 0, cutoffdate: 0 },
      ] }] }) };
    }
    if (params.wsfunction === 'mod_assign_get_submission_status') {
      return { ok: true, status: 200, json: async () => ({ lastattempt: { submission: { status: params.assignid === '1433' ? 'submitted' : 'new' } } }) };
    }
    return fakeFetch()(url, opts);
  };
  const data = await syncAll(new MoodleClient(BASE, DEMO_TOKEN, fetchImpl));
  const a = data.tasks.find((t) => t.id === 'assign-1433');
  const b = data.tasks.find((t) => t.id === 'assign-1434');
  assert.ok(a && b, 'both lab reports are synced');
  assert.equal(a.due, null);
  assert.equal(a.submitted, true, 'submitted one is known as submitted');
  assert.equal(b.submitted, false, 'open one is known as open');
});

test('the Moodle timeline is read past its 50-item page', async () => {
  const now = Math.floor(Date.now() / 1000);
  const fetchImpl = async (url, opts) => {
    const params = Object.fromEntries(new URLSearchParams(opts.body.toString()));
    if (params.wsfunction === 'core_calendar_get_action_events_by_timesort') {
      const all = Array.from({ length: 120 }, (_, i) => ({ id: 9000 + i, name: `item ${i}`, activityname: `item ${i}`, modulename: 'forum', instance: 500 + i, course: { id: 101 }, timesort: now + i * 3600, url: `${BASE}/mod/forum/view.php?id=${7000 + i}` }));
      const after = Number(params.aftereventid || 0);
      const start = after ? all.findIndex((e) => e.id === after) + 1 : 0;
      return { ok: true, status: 200, json: async () => ({ events: all.slice(start, start + Math.min(50, Number(params.limitnum) || 50)) }) };
    }
    return fakeFetch()(url, opts);
  };
  const data = await syncAll(new MoodleClient(BASE, DEMO_TOKEN, fetchImpl));
  assert.equal(data.tasks.filter((t) => t.kind === 'event' && /^item /.test(t.title)).length, 120);
});

test('a course category shows its Hebrew name, not Hebrew and English glued together', () => {
  // Moodle's two-language names: spans per language, or the text run together after the tags are stripped
  assert.equal(categoryName('<span lang="he" class="multilang">פיזיקה</span><span lang="en" class="multilang">Physics</span>'), 'פיזיקה');
  assert.equal(categoryName('{mlang he}קורסי תשתית ובחירה{mlang}{mlang en}Basic and General Courses{mlang}'), 'קורסי תשתית ובחירה');
  assert.equal(categoryName('קורסי תשתית ובחירהBasic and General Courses'), 'קורסי תשתית ובחירה');
  assert.equal(categoryName('פיזיקהPhysics'), 'פיזיקה');
  // left alone: one language, or both with a space or a separator on purpose
  assert.equal(categoryName('קורסי חובה'), 'קורסי חובה');
  assert.equal(categoryName('Physics'), 'Physics');
  assert.equal(categoryName('הנדסת חשמל - EE'), 'הנדסת חשמל - EE');
  assert.equal(categoryName('   '), null);
});
