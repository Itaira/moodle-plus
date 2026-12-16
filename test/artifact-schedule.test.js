// A weekly schedule read from a Claude artifact page (lib/artifact-schedule.js, docs/artifact-schedule.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readLiteral, CODE, parseSchedule, syncScheduleSource } from '../lib/artifact-schedule.js';
import { expandEntries } from '../lib/timetable.js';
import { FileStore } from '../lib/store.js';

const PAGE = (sessions = `[
  {id:"cx-tut", course:"cx", kind:"תרגול", day:1, start:"12:00", end:"13:00", room:"וולפסון 102", staff:"מר רוזן אבי",
    basis:{note:"עודכן", mailUrl:"https://mail.google.com/x"}},
  {id:"qp-oh", course:"qp", kind:"שעת קבלה", day:1, start:"11:00", end:"12:00", room:"חדר 146", staff:"מר כרמי מאור"},
  {id:"lab", course:"lab", kind:"מעבדה", day:4, start:"08:00", end:"12:00", room:"פיזיקה-שנקר", staff:"", group:"C",
    dates:Object.fromEntries(LAB_PLAN.map(([d,exp,room])=>[d,{exp,room}]))},
  {id:"bad", course:"cx", kind:"שיעור", day:9, start:"12:00", end:"13:00"}
]`) => `<!doctype html><html><head><title>runtime</title><script>const SESSIONS = "not this";</script></head><body>
<title>מערכת סמסטר א׳</title>
<script>
const COURSES = {
  cx:{name:"פונקציות מרוכבות", c:"--c-cx"},
  qp:{name:"פיזיקה קוואנטית ומצב מוצק", c:"--c-qp"},
  lab:{name:"מעבדה בפיזיקה", c:"--c-lab"}
};
// lab plan
const LAB_PLAN = [
  ["2026-12-03","מעגלים חשמליים","שנקר פיזיקה 201"], // this week
  ["2026-12-10","תנועה הרמונית","קפלון 101"]
];
const SESSIONS = ${sessions};
</script></body></html>`;

const MOODLE = [
  { id: 1, fullname: '05092844 - פונקציות מרוכבות05092844 - Complex Functions' },
  { id: 2, fullname: '03211111 - מעבדה בפיזיקה א 103211111 - Physics Laboratory A1' },
];

test('readLiteral: plain data comes back, code is skipped and never run', () => {
  const { value } = readLiteral(`{a:"x", 'b':[1,-2.5,true,null], c:\`t\`, d:alert(1), e:() => 1, f:"y" /* c */}`);
  assert.deepEqual({ ...value, d: undefined, e: undefined }, { a: 'x', b: [1, -2.5, true, null], c: 't', d: undefined, e: undefined, f: 'y' });
  assert.equal(value.d, CODE);
  assert.equal(value.e, CODE);
  assert.equal(readLiteral(`{__proto__:{x:1}}`).value.x, undefined);
});

test('parseSchedule: the page body\'s SESSIONS become timetable entries', () => {
  const { title, entries } = parseSchedule(PAGE(), MOODLE); // the SESSIONS in <head> (Claude's runtime) is not the page's
  assert.equal(title, 'מערכת סמסטר א׳');
  assert.equal(entries.length, 3, 'the session with day 9 is dropped');
  const [tut, oh, lab] = entries;
  assert.deepEqual(tut, { id: 'art-cx-tut', day: 1, start: '12:00', end: '13:00', title: 'פונקציות מרוכבות', type: 'tutorial',
    location: 'וולפסון 102', lecturer: 'מר רוזן אבי', courseId: 1, fromArtifact: true });
  assert.equal(oh.title, 'שעת קבלה · פיזיקה קוואנטית ומצב מוצק');
  assert.equal(oh.type, 'other');
  assert.equal(oh.courseId, null, 'no such Moodle course');
  assert.equal(lab.courseId, 2, '"מעבדה בפיזיקה" is part of the Moodle name');
  assert.equal(lab.group, 'C');
  assert.deepEqual(lab.dates, { '2026-12-03': { note: 'מעגלים חשמליים', location: 'שנקר פיזיקה 201' }, '2026-12-10': { note: 'תנועה הרמונית', location: 'קפלון 101' } });
});

test('parseSchedule: a page without a usable list throws (the timetable is then left alone)', () => {
  assert.throws(() => parseSchedule('<body><script>const X = 1;</script></body>'));
  assert.throws(() => parseSchedule(PAGE('[]')));
});

test('expandEntries: a class with dates meets only on them, in that date\'s room, with that date\'s experiment', () => {
  const lab = { id: 'l', day: 4, start: '08:00', end: '12:00', title: 'מעבדה בפיזיקה', location: 'פיזיקה-שנקר',
    dates: { '2026-12-03': { note: 'מעגלים חשמליים', location: 'שנקר 201' } } };
  const from = new Date(2026, 10, 29).getTime(); // Sunday 29.11 … three weeks
  const out = expandEntries([lab], from, from + 21 * 86400_000);
  assert.equal(out.length, 1);
  assert.equal(new Date(out[0].start).getDate(), 3);
  assert.equal(out[0].location, 'שנקר 201');
  assert.equal(out[0].title, 'מעבדה בפיזיקה · מעגלים חשמליים');
});

test('syncScheduleSource: imports, keeps hand-added classes, rewrites only when the page changes, survives failures', async () => {
  const store = new FileStore(fs.mkdtempSync(path.join(os.tmpdir(), 'mo-artsched-'))).forUser('cccccccccccccccc');
  let html = PAGE();
  let fail = false;
  const fetchImpl = async () => (fail ? { ok: false, status: 503, text: async () => '' } : { ok: true, text: async () => html });
  await store.update((s) => {
    s.moodle.courses = MOODLE;
    s.user.timetable = [{ id: 'mine', day: 0, start: '09:00', end: '10:00', title: 'שלי' }];
  });

  // No source: nothing happens.
  assert.equal((await syncScheduleSource(store, { fetchImpl })).user.timetable.length, 1);

  await store.update((s) => { s.scheduleSource = { url: 'https://claude.ai/artifact/x', frameUrl: 'https://f.example/_f/current/' }; });
  let s = await syncScheduleSource(store, { fetchImpl });
  assert.deepEqual(s.user.timetable.map((e) => e.id), ['mine', 'art-cx-tut', 'art-qp-oh', 'art-lab']);
  assert.equal(s.scheduleSource.count, 3);
  assert.equal(s.scheduleSource.error, null);

  // A hand edit of an imported class stays while the page is the same.
  await store.update((x) => { x.user.timetable.find((e) => e.id === 'art-qp-oh').location = 'חדר אחר'; });
  s = await syncScheduleSource(store, { fetchImpl });
  assert.equal(s.user.timetable.find((e) => e.id === 'art-qp-oh').location, 'חדר אחר');

  // The page changes (his Claude moved the office hour): the imported classes follow it, his own class stays.
  html = html.replace('room:"חדר 146"', 'room:"חדר 150"');
  s = await syncScheduleSource(store, { fetchImpl });
  assert.equal(s.user.timetable.find((e) => e.id === 'art-qp-oh').location, 'חדר 150');
  assert.ok(s.user.timetable.some((e) => e.id === 'mine'));

  // The page is down: the timetable is kept, the error is recorded.
  fail = true;
  s = await syncScheduleSource(store, { fetchImpl });
  assert.equal(s.user.timetable.length, 4);
  assert.match(s.scheduleSource.error, /503/);
});
