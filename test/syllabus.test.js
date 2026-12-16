// The (i) on קורסים: the university syllabus page and the Arazim catalogue (lib/syllabus.js, docs/syllabus.md).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
delete process.env.VERCEL;
process.env.SESSION_SECRET = 'syl-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-syl-'));

const { fakeFetch, DEMO_TOKEN } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { handleApi, getStore, _setSyllabusFetch } = await import('../lib/app.js');
process.env.OWNER_MOODLE_UID = moodleUid(TAU_BASE, 7);

const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

let app;
let base;
let cookie;
before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  const res = await realFetch(`${base}/api/signin`, { method: 'POST', headers: { 'x-mo': '1', 'content-type': 'application/json' }, body: JSON.stringify({ token: DEMO_TOKEN }) });
  cookie = res.headers.get('set-cookie').split(';')[0];
});
after(() => { globalThis.fetch = realFetch; app.close(); });

async function call(method, p, body) {
  const res = await realFetch(`${base}${p}`, { method, headers: { 'x-mo': '1', cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const task = (st, id) => st.tasks.find((t) => t.id === id);
const { parseSyllabus, tauCode, semesterOf, examTime, syllabusGroup, staffOf, courseInfo, _clearCaches } = await import('../lib/syllabus.js');
const PAGE = fs.readFileSync(new URL('./fixtures/syllabus/harmonic.html', import.meta.url), 'utf8');

test('the syllabus page: lecturer with e-mail and hours, when and where, content, assignments, prerequisites', () => {
  const p = parseSyllabus(PAGE);
  assert.equal(p.found, true);
  assert.deepEqual(p.lecturers, [{ role: 'מרצה', name: 'ד"ר דני כהן לוי', email: 'lecturer@tauex.tau.ac.il', hours: 'בתאום מראש' }]);
  assert.deepEqual(p.sessions, [{ mode: 'שיעור', hours: '2', semester: 'א\' תשפ"ז', day: 'ב', time: '16:00-18:00', building: 'וולפסון - הנדסה מכנית', room: '001' }]);
  assert.match(p.unit, /הפקולטה להנדסה.*· קורסי תשתית ובחירה/);
  assert.match(p.content, /^תוכן הקורס:\n1\. מרחבי מכפלה פנימית/);
  assert.ok(!p.content.includes('\r') && !p.content.includes('לסילבוס המפורט'));
  assert.match(p.fullUrl, /^https:\/\/www\.ims\.tau\.ac\.il\/Tal\/Scans\/Syllabus_Download\.aspx\?kurs=05092843&syllabus=/);
  assert.deepEqual(p.tasks, ['בחינה סופית']);
  assert.match(p.taskNote, /ייתכנו מטלות נוספות/);
  assert.match(p.prereq, /^חשבון דיפ' ואינ \(05091843\) או /);
  assert.equal(parseSyllabus(PAGE.replace('id="no_recfound_or_error" value="0"', 'id="no_recfound_or_error" value="1"')).found, false);
  assert.equal(parseSyllabus('<html></html>').found, false);
});

test('course number, group, semester, exam time', () => {
  assert.deepEqual(tauCode('0509284399 - אנליזה הרמונית0509284399 - Harmonic Analysis'), { code: '05092843', group: '99' });
  assert.deepEqual(tauCode('0512283205'), { code: '05122832', group: '05' });
  assert.equal(tauCode('5900411001 - הדרכה'), null);
  assert.equal(tauCode('מעגלים'), null);
  assert.deepEqual(semesterOf(Date.UTC(2026, 9, 17)), { sem: '2027a', year: 2026 });
  assert.deepEqual(semesterOf(Date.UTC(2027, 2, 20)), { sem: '2027b', year: 2026 });
  assert.deepEqual(semesterOf(Date.UTC(2027, 0, 5)), { sem: '2027a', year: 2026 });
  assert.equal(new Date(examTime('25/01/2027', '14:00')).toISOString(), '2027-01-25T12:00:00.000Z'); // winter: +2
  assert.equal(new Date(examTime('01/07/2027', '09:00')).toISOString(), '2027-07-01T06:00:00.000Z'); // summer: +3
  assert.equal(examTime('', '09:00'), null);
  const entry = { groups: [{ group: '02', lecturer: 'מר א', lessons: [{ type: 'תרגיל' }] }, { group: '10', lecturer: 'ד"ר ב, ד"ר ג', lessons: [{ type: 'שיעור' }] }] };
  assert.equal(syllabusGroup('99', entry), '10');
  assert.equal(syllabusGroup('05', entry), '05');
  assert.equal(syllabusGroup('99', null), '01');
  assert.deepEqual(staffOf(entry).map((s) => s.name), ['ד"ר ב', 'ד"ר ג', 'מר א']);
});

const ARAZIM_27A = { '05092843': { name: 'אנליזה הרמונית', faculty: 'הנדסה/קורסי תשתית ובחירה',
  exams: [{ moed: 'א', date: '25/01/2027', hour: '14:00', type: 'בחינה סופית' }, { moed: 'ב', date: '23/02/2027', hour: '09:00', type: 'בחינה סופית' }],
  groups: [{ group: '01', lecturer: 'ד"ר מרצה', lessons: [{ day: 'ב', time: '16:00-18:00', type: 'שיעור' }] }, { group: '02', lecturer: 'מר מתרגל', lessons: [{ day: 'ד', time: '12:00-13:00', type: 'תרגיל' }] }] } };
function fakeSites(calls) {
  return async (url) => {
    calls.push(String(url));
    if (String(url).includes('courses-2027a.json')) return new Response(JSON.stringify(ARAZIM_27A));
    if (String(url).includes('Syllabus_L.aspx') && String(url).includes('course=0509284301')) return new Response(PAGE);
    if (String(url).includes('Syllabus_L.aspx')) return new Response(PAGE.replace('id="no_recfound_or_error" value="0"', 'id="no_recfound_or_error" value="1"'));
    return new Response('', { status: 404 });
  };
}

test('courseInfo: the lecture group\'s syllabus when the person\'s group has none, and the official exams', async () => {
  _clearCaches();
  const calls = [];
  const r = await courseInfo({ shortname: '0509284302', startdate: Date.UTC(2026, 9, 17) }, fakeSites(calls));
  assert.equal(r.code, '0509-2843');
  assert.equal(r.group, '01');
  assert.equal(r.syllabus.found, true);
  assert.deepEqual(r.exams.map((e) => [e.moed, new Date(e.at).toISOString()]), [['א', '2027-01-25T12:00:00.000Z'], ['ב', '2027-02-23T07:00:00.000Z']]);
  assert.deepEqual(r.staff.map((s) => s.name), ['ד"ר מרצה', 'מר מתרגל']);
  assert.ok(calls.some((u) => u.includes('course=0509284302&year=2026')), 'own group asked first');
  // A second call is served from the cache.
  const n = calls.length;
  await courseInfo({ shortname: '0509284302', startdate: Date.UTC(2026, 9, 17) }, fakeSites(calls));
  assert.equal(calls.length, n);
});

test('courseInfo: the university sites down → what there is, no throw', async () => {
  _clearCaches();
  const r = await courseInfo({ shortname: '0509284399', startdate: Date.UTC(2026, 9, 17) }, async () => { throw new Error('offline'); });
  assert.equal(r.syllabus, null);
  assert.equal(r.catalogOk, false);
  assert.deepEqual(r.exams, []);
});

test('the route: own courses only, and only university ones', async () => {
  _clearCaches();
  const calls = [];
  _setSyllabusFetch(fakeSites(calls));
  const st = (await call('GET', '/api/state')).data;
  const c = st.courses[0];
  assert.equal(c.tau, false, 'the demo courses have no TAU numbers');
  assert.equal((await call('GET', `/api/courses/${c.id}/info`)).status, 404);
  assert.equal((await call('GET', '/api/courses/999999/info')).status, 404);
  // Give one of the person's courses a TAU short name, as Moodle at TAU has them.
  const uid = moodleUid(TAU_BASE, 7);
  await getStore().forUser(uid).update((s) => { s.moodle.courses[0].shortname = '0509284399 - אנליזה הרמונית'; s.moodle.courses[0].startdate = Date.UTC(2026, 9, 17); });
  const r = await call('GET', `/api/courses/${c.id}/info`);
  assert.equal(r.status, 200);
  assert.equal(r.data.code, '0509-2843');
  assert.equal(r.data.syllabus.lecturers[0].email, 'lecturer@tauex.tau.ac.il');
  assert.equal((await call('GET', '/api/state')).data.courses[0].tau, true);
  _setSyllabusFetch(null);
});

// ---------- תרשים התקדמות (docs/progress.md) ----------
const { topicsFrom } = await import('../lib/syllabus.js');

test('topicsFrom: the syllabus\'s numbered content; prose gives nothing', () => {
  const t = topicsFrom(parseSyllabus(PAGE).content);
  assert.equal(t.length, 15);
  assert.equal(t[0], 'מרחבי מכפלה פנימית ומרחבים נורמיים, התכנסות בנורמה, שלמות');
  assert.equal(t[14], 'חלקןת הפונקציה וקצב דעיכת התמרת פורייה שלה');
  assert.deepEqual(topicsFrom('הקורס עוסק בהתמרות. יש בו הרבה דברים.'), []);
  assert.deepEqual(topicsFrom('• אחד\n• שניים\n• שלושה'), ['אחד', 'שניים', 'שלושה']);
  assert.deepEqual(topicsFrom('שבוע 1: מבוא\nשבוע 2: גבולות\nשבוע 3 - רציפות'), ['מבוא', 'גבולות', 'רציפות']);
});

test('the topics route: the syllabus first, else Moodle\'s topic names; own courses only', async () => {
  _clearCaches();
  _setSyllabusFetch(fakeSites([]));
  const uid = moodleUid(TAU_BASE, 7);
  const st = (await call('GET', '/api/state')).data;
  const [a, b] = st.courses;
  await getStore().forUser(uid).update((s) => {
    s.moodle.courses[0].shortname = '0509284399'; s.moodle.courses[0].startdate = Date.UTC(2026, 9, 17);
    s.moodle.contents[b.id] = [{ id: 1, name: 'כללי', modules: [] }, { id: 2, name: 'שבוע 1 - <b>מבוא</b>', modules: [] }, { id: 3, name: 'הודעות', modules: [] }, { id: 4, name: 'שבוע 2 - גבולות', modules: [] }];
  });
  const r = await call('GET', `/api/courses/${a.id}/topics`);
  assert.equal(r.data.from, 'syllabus');
  assert.equal(r.data.topics.length, 15);
  const m = await call('GET', `/api/courses/${b.id}/topics`);
  assert.deepEqual(m.data, { from: 'moodle', topics: ['שבוע 1 - מבוא', 'שבוע 2 - גבולות'] });
  assert.deepEqual((await call('GET', `/api/courses/${b.id}/topics?only=syllabus`)).data, { from: null, topics: [] }, 'only the syllabus: no Moodle names');
  assert.equal((await call('GET', '/api/courses/999999/topics')).status, 404);
  _setSyllabusFetch(null);
});

test('progress: saved per course in the person\'s own data, checked, and removed when emptied', async () => {
  const st = (await call('GET', '/api/state')).data;
  const cid = st.courses[0].id;
  const put = await call('PUT', `/api/progress/${cid}`, { topics: [{ id: 'a1', t: ' מבוא ', done: true }, { id: 'bad id!', t: 'גבולות' }, { t: '' }, { id: 'a1', t: 'כפול' }] });
  assert.equal(put.status, 200);
  const list = put.data.user.progress[cid];
  assert.equal(list.length, 2, 'empty and duplicate ids dropped');
  assert.deepEqual(list[0], { id: 'a1', t: 'מבוא', done: true });
  assert.match(list[1].id, /^[0-9a-f]{12}$/, 'a bad id is replaced');
  assert.equal(list[1].done, false);
  assert.equal((await call('PUT', `/api/progress/${cid}`, { topics: 'x' })).status, 400);
  assert.equal((await call('PUT', `/api/progress/${cid}`, { topics: Array.from({ length: 81 }, (_, i) => ({ t: `n${i}` })) })).status, 400);
  assert.equal((await call('PUT', '/api/progress/999999', { topics: [{ t: 'x' }] })).status, 404);
  const gone = await call('PUT', `/api/progress/${cid}`, { topics: [] });
  assert.deepEqual(gone.data.user.progress[cid], [], 'cleared on purpose is kept, so it is not filled in again');
});
