// Own day items that repeat every week (lib/dayplans.js, docs/timetable.md): Israel wall-clock across DST, skip one week,
// done per week, owned sessions (refId / kind), and the planner keeping off them when it is on.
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
process.env.SESSION_SECRET = 'dayplans-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-dayplans-'));

const { fakeFetch, DEMO_TOKEN } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { handleApi, getStore } = await import('../lib/app.js');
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
process.env.TZ = 'UTC'; // like a Vercel function: weekly items must still follow Israel time
const { expandPlans } = await import('../lib/dayplans.js');
const { zoned, wall } = await import('../lib/library.js');
const HOUR = 3600_000;
const weekly = (date, h0, h1, extra = {}) => ({ id: 'w1', title: 'חדר כושר', start: zoned(date, h0), end: zoned(date, h1), weekly: true, ...extra });

test('a weekly item keeps its Israel time across both DST changes', () => {
  const autumn = expandPlans([weekly('2026-10-20', 18, 19)], zoned('2026-10-19', 0), zoned('2026-11-11', 0));
  assert.deepEqual(autumn.map((o) => o.occ), ['2026-10-20', '2026-10-27', '2026-11-03', '2026-11-10']);
  for (const o of autumn) { assert.equal(wall(o.start).hour, 18); assert.equal(wall(o.start).minute, 0); assert.equal(wall(o.end).hour, 19); }
  const spring = expandPlans([weekly('2027-03-23', 18, 19)], zoned('2027-03-22', 0), zoned('2027-04-07', 0));
  assert.deepEqual(spring.map((o) => o.occ), ['2027-03-23', '2027-03-30', '2027-04-06']);
  for (const o of spring) assert.equal(wall(o.start).hour, 18);
});

test('a weekly item keeps its minutes', () => {
  const p = { id: 'w2', title: 'x', start: zoned('2026-10-20', 16) + 30 * 60000, end: zoned('2026-10-20', 17) + 45 * 60000, weekly: true };
  const [, second] = expandPlans([p], zoned('2026-10-19', 0), zoned('2026-11-01', 0));
  assert.deepEqual([wall(second.start).hour, wall(second.start).minute, wall(second.end).hour, wall(second.end).minute], [16, 30, 17, 45]);
});

test('skip and doneOn are per week', () => {
  const occ = expandPlans([weekly('2026-10-20', 18, 19, { skip: ['2026-10-27'], doneOn: ['2026-11-03'] })], zoned('2026-10-19', 0), zoned('2026-11-11', 0));
  assert.deepEqual(occ.map((o) => o.occ), ['2026-10-20', '2026-11-03', '2026-11-10']);
  assert.deepEqual(occ.map((o) => o.done), [false, true, false]);
});

test('one-off items pass through unchanged', () => {
  const p = { id: 'o1', title: 'x', start: zoned('2026-10-21', 10), end: zoned('2026-10-21', 11), done: true };
  const occ = expandPlans([p], zoned('2026-10-19', 0), zoned('2026-11-11', 0));
  assert.equal(occ.length, 1);
  assert.equal(occ[0].occ, null);
  assert.equal(occ[0].done, true);
  assert.equal(occ[0].start, p.start);
  assert.equal(expandPlans([p], zoned('2026-10-22', 0), zoned('2026-10-23', 0)).length, 0, 'outside the range');
});

test('nothing before the first occurrence', () => {
  const occ = expandPlans([weekly('2026-10-20', 18, 19)], zoned('2026-09-01', 0), zoned('2026-10-28', 0));
  assert.equal(occ[0].occ, '2026-10-20');
  assert.equal(occ.length, 2);
});

test('late in the evening the occurrence is named by its Israel date', () => {
  const p = { id: 'w3', title: 'x', start: zoned('2026-11-03', 23) + 30 * 60000, end: zoned('2026-11-03', 23) + 50 * 60000, weekly: true };
  const [o] = expandPlans([p], zoned('2026-11-03', 0), zoned('2026-11-04', 0));
  assert.equal(new Date(o.start).toISOString().slice(0, 10), '2026-11-03');
  assert.equal(o.occ, '2026-11-03');
  const late = { ...p, start: zoned('2026-11-04', 1), end: zoned('2026-11-04', 2) }; // 01:00 Israel = 23:00 UTC the day before
  assert.equal(expandPlans([late], zoned('2026-11-04', 0), zoned('2026-11-05', 0))[0].occ, '2026-11-04');
});

test('API: weekly and owned items are saved; one week can be skipped or marked done', async () => {
  const start = zoned('2026-12-08', 18);
  let r = await call('POST', '/api/dayPlans', { title: 'תרגיל 3', start, end: start + HOUR, weekly: true, refId: 'assign-1', kind: 'task' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const p = r.data.user.dayPlans.find((x) => x.title === 'תרגיל 3');
  assert.equal(p.weekly, true);
  assert.equal(p.refId, 'assign-1');
  assert.equal(p.kind, 'task');
  assert.equal((await call('POST', '/api/dayPlans', { title: 'x', start, end: start + HOUR, kind: 'bogus' })).status, 400);
  r = await call('PUT', `/api/dayPlans/${p.id}`, { skip: '2026-12-15' });
  assert.deepEqual(r.data.user.dayPlans.find((x) => x.id === p.id).skip, ['2026-12-15']);
  r = await call('PUT', `/api/dayPlans/${p.id}`, { occ: '2026-12-22', done: true });
  assert.deepEqual(r.data.user.dayPlans.find((x) => x.id === p.id).doneOn, ['2026-12-22']);
  assert.equal(r.data.user.dayPlans.find((x) => x.id === p.id).done, false, 'the series itself is not done');
  r = await call('PUT', `/api/dayPlans/${p.id}`, { occ: '2026-12-22', done: false });
  assert.deepEqual(r.data.user.dayPlans.find((x) => x.id === p.id).doneOn, []);
  assert.equal((await call('PUT', `/api/dayPlans/${p.id}`, { skip: '15.12' })).status, 400);
  assert.equal((await call('PUT', `/api/dayPlans/${p.id}`, { occ: '2026/12/22', done: true })).status, 400);
  await call('DELETE', `/api/dayPlans/${p.id}`);
});

test('items saved before weekly existed behave as before', async () => {
  const start = Date.now() + 2 * 86400_000;
  const r = await call('POST', '/api/dayPlans', { title: 'ישן', start, end: start + HOUR });
  const p = r.data.user.dayPlans.find((x) => x.title === 'ישן');
  assert.ok(!p.weekly && !p.skip && !p.doneOn);
  const done = await call('PUT', `/api/dayPlans/${p.id}`, { done: true });
  assert.equal(done.data.user.dayPlans.find((x) => x.id === p.id).done, true);
  await call('DELETE', `/api/dayPlans/${p.id}`);
});

test('the planner, when on, keeps study off every weekly occurrence', async () => {
  await call('PUT', '/api/settings', { autoPlan: true, timeZone: 'Asia/Jerusalem' });
  const today = wall(Date.now()).date;
  // 07:00–23:00 Israel every day of the week, as seven weekly items starting today
  for (let i = 0; i < 7; i++) {
    const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + i);
    const date = d.toISOString().slice(0, 10);
    await call('POST', '/api/dayPlans', { title: `חסום ${i}`, start: zoned(date, 7), end: zoned(date, 23), weekly: true });
  }
  const st = (await call('GET', '/api/state')).data;
  const days = new Set(st.plan.sessions.map((s) => wall(s.start).date));
  for (const s of st.plan.sessions) {
    const h = wall(s.start).hour;
    assert.ok(h < 7 || h >= 23, `study at ${wall(s.start).date} ${h}:00 is on a weekly item`);
  }
  assert.ok(days.size === 0 || [...days].every(Boolean));
  await call('PUT', '/api/settings', { autoPlan: false });
});
