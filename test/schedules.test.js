// Saved schedules (Main / Schedule 2 / … + Apply) and the TAU course catalogue used by the builder.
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
process.env.SESSION_SECRET = 'test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-sched-'));

const { transformCourses, searchCourses, courseLessons, _setCatalog } = await import('../lib/catalog.js');
const { sessionCookie } = await import('../lib/auth.js');
const SESSION = sessionCookie('testuser', false).split(';')[0];

const ARAZIM = {
  '05121201': {
    name: 'מבוא למערכות ומעגלים חשמליים',
    groups: [
      { group: '01', lecturer: 'ד"ר זיו עפר', lessons: [
        { day: 'ב', time: '16:00-18:00', building: 'כיתות הנדסה', room: '101', type: 'שיעור' },
        { day: 'ד', time: '16:00-18:00', building: 'סמואלי הנדסה', room: '001', type: 'שיעור' },
      ] },
      { group: '02', lecturer: 'מר גלעד הוד', lessons: [{ day: 'ד', time: '9:00-11:00', building: 'וולפסון - הנדסה', room: '238', type: 'תרגיל' }] },
      { group: '03', lecturer: null, lessons: [{ day: 'ש', time: '10:00-12:00', type: 'שיעור' }, { day: 'ה', time: 'bad', type: 'שיעור' }] },
    ],
  },
  '03661111': { name: 'חדו"א 1', groups: [{ group: '01', lecturer: 'פרופ׳ מערכות', lessons: [{ day: 'א', time: '08:00-10:00', type: 'שיעור' }] }] },
  '03669999': { name: 'empty', groups: [] },
};

test('catalogue: Arazim JSON becomes one row per weekly lesson', () => {
  const rows = transformCourses('2026a', ARAZIM);
  assert.equal(rows.length, 4); // Saturday and the malformed time are dropped, the empty course too
  const r = rows.find((x) => x.group === '02');
  assert.deepEqual(
    { code: r.courseCode, day: r.day, start: r.startTime, end: r.endTime, room: r.room, type: r.sectionType },
    { code: '0512-1201', day: 3, start: '09:00', end: '11:00', room: 'וולפסון - הנדסה 238', type: 'תרגיל' },
  );
  assert.match(r.id, /^2026a-0512-1201-02-תרגיל-ד-09:00$/);
});

test('catalogue: search returns distinct courses by name, code or lecturer; code returns every lesson', () => {
  const rows = [...transformCourses('2026a', ARAZIM), ...transformCourses('2026b', ARAZIM)];
  assert.deepEqual(searchCourses(rows, 'מבוא למערכות').map((c) => [c.courseCode, c.semesters]), [['0512-1201', ['2026a', '2026b']]]);
  assert.equal(searchCourses(rows, '05121201')[0].courseCode, '0512-1201');
  assert.equal(searchCourses(rows, 'גלעד')[0].courseCode, '0512-1201');
  assert.equal(searchCourses(rows, 'חדוא')[0].courseCode, '0366-1111'); // quotes/gershayim ignored
  assert.deepEqual(searchCourses(rows, 'x'), []);
  assert.equal(courseLessons(rows, '0512-1201').length, 6);
});

// --- API ---
let app;
let base;
async function call(method, p, body) {
  const res = await fetch(`${base}${p}`, { method, headers: { 'x-mo': '1', cookie: SESSION, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
}
before(async () => {
  const { handleApi } = await import('../lib/app.js');
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => app.close());

const cls = (o = {}) => ({ day: 1, start: '10:00', end: '12:00', title: 'מעגלים', type: 'lecture', ...o });

test('the existing timetable becomes "Main"; a new schedule starts blank', async () => {
  await call('POST', '/api/timetable', cls());
  let { data } = await call('GET', '/api/state');
  assert.deepEqual(data.schedules.map((s) => [s.name, s.active, s.entries.length]), [['Main', true, 1]]);

  const made = await call('POST', '/api/schedules', { name: 'Schedule 2' });
  assert.equal(made.status, 200);
  assert.ok(made.data.createdId);
  assert.deepEqual(made.data.schedules.map((s) => [s.name, s.active, s.entries.length]), [['Main', true, 1], ['Schedule 2', false, 0]]);
  assert.equal((await call('POST', '/api/schedules', { name: 'schedule 2' })).status, 400); // names are unique
  assert.equal((await call('POST', '/api/schedules', { name: '  ' })).status, 400);
});

test('editing a draft does not touch the timetable; Apply swaps it in and keeps Main', async () => {
  let { data } = await call('GET', '/api/state');
  const draft = data.schedules.find((s) => s.name === 'Schedule 2');
  const entries = [cls({ day: 2, start: '14:00', end: '16:00', title: 'אותות', catalogId: '2026a-x', courseCode: '0512-2001', color: '#2E5580' }), cls({ day: 4, start: '08:00', end: '10:00', type: 'tutorial' })];
  ({ data } = await call('PUT', `/api/schedules/${draft.id}`, { entries, name: 'סמסטר ב׳' }));
  assert.equal(data.user.timetable.length, 1);
  assert.equal(data.user.timetable[0].title, 'מעגלים');
  assert.equal(data.schedules.find((s) => s.id === draft.id).name, 'סמסטר ב׳');
  assert.equal((await call('PUT', `/api/schedules/${draft.id}`, { entries: [cls({ end: '09:00' })] })).status, 400); // end before start

  ({ data } = await call('POST', `/api/schedules/${draft.id}/apply`));
  assert.equal(data.user.activeSchedule, draft.id);
  assert.deepEqual(data.user.timetable.map((e) => e.title), ['אותות', 'מעגלים']);
  assert.equal(data.user.timetable[0].color, '#2E5580');
  assert.deepEqual(data.schedules.map((s) => [s.name, s.active, s.entries.length]), [['Main', false, 1], ['סמסטר ב׳', true, 2]]);
  // The applied schedule drives the week: its classes come back from /api/schedule.
  // Seven whole days from midnight, so every weekly class falls in the window exactly once. (Counted from "now", a class
  // that is running at this moment appears twice: today and a week from today. Seen on a Tuesday at 14:11.)
  const midnight = new Date().setHours(0, 0, 0, 0);
  const week = await call('GET', `/api/schedule?from=${midnight}&to=${midnight + 7 * 86400_000 - 1}`);
  assert.equal(week.data.classes.filter((c) => c.source === 'timetable').length, 2);

  // Editing the active one through the old per-class API still works, and Main is untouched.
  await call('POST', '/api/timetable', cls({ day: 0, title: 'חדש' }));
  ({ data } = await call('GET', '/api/state'));
  assert.equal(data.schedules.find((s) => s.name === 'Main').entries.length, 1);
  assert.equal(data.schedules.find((s) => s.active).entries.length, 3);

  // Switching back restores Main exactly.
  const main = data.schedules.find((s) => s.name === 'Main');
  ({ data } = await call('POST', `/api/schedules/${main.id}/apply`));
  assert.deepEqual(data.user.timetable.map((e) => e.title), ['מעגלים']);
  assert.equal(data.schedules.find((s) => s.id === draft.id).entries.length, 3);
});

test('the active schedule cannot be deleted; others can', async () => {
  let { data } = await call('GET', '/api/state');
  const active = data.schedules.find((s) => s.active);
  const other = data.schedules.find((s) => !s.active);
  assert.equal((await call('DELETE', `/api/schedules/${active.id}`)).status, 400);
  ({ data } = await call('DELETE', `/api/schedules/${other.id}`));
  assert.deepEqual(data.schedules.map((s) => s.name), ['Main']);
});

test('catalogue API searches the cached catalogue', async () => {
  _setCatalog({ lessons: transformCourses('2026a', ARAZIM), semesters: ['2026a'] });
  const { data } = await call('GET', `/api/catalog?q=${encodeURIComponent('מבוא')}`);
  assert.equal(data.courses[0].courseCode, '0512-1201');
  const { data: one } = await call('GET', '/api/catalog?code=0512-1201');
  assert.equal(one.lessons.length, 3);
});

test('catalogue picks this semester by date (Arazim names by end year, its currentSemester goes stale)', async () => {
  const { semesterFor, pickSemesters } = await import('../lib/catalog.js');
  const all = ['2025a', '2025b', '2026a', '2026b', '2027a', '2027b'];
  assert.equal(semesterFor(new Date('2026-12-09')), '2027a');
  assert.equal(semesterFor(new Date('2027-02-15')), '2027a');
  assert.equal(semesterFor(new Date('2027-04-01')), '2027b');
  assert.equal(semesterFor(new Date('2026-08-20')), '2027a');
  // Dec 2026 with Arazim still saying 2026a → this year's fall + spring, not last year's.
  assert.deepEqual(pickSemesters(all, '2026a', new Date('2026-12-09')), ['2027a', '2027b']);
  // Arazim ahead of the date wins; a not-yet-published semester falls back to the latest one.
  assert.deepEqual(pickSemesters(all, '2027b', new Date('2026-12-09')), ['2027b']);
  assert.deepEqual(pickSemesters(['2026a', '2026b'], '2026a', new Date('2026-12-09')), ['2026b']);
});
