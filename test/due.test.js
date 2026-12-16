// Own due dates on Moodle items (lib/app.js dueOf, docs/planner.md "Own due dates"): set one on a lab report that has
// none, move any other, go back to Moodle's; a new date in Moodle wins over the person's.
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
process.env.SESSION_SECRET = 'due-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-due-'));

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
const task = (st, id) => st.tasks.find((t) => t.id === id);
const LAB = 'assign-6'; // "דוח מעבדה": no due date in Moodle
const HW = 'assign-1';
const inDays = (n) => { const d = new Date(); d.setHours(23, 59, 0, 0); return d.getTime() + n * 86400_000; };

test('a lab report with no date gets one, and the plan schedules it', async () => {
  const st0 = (await call('PUT', '/api/settings', { autoPlan: true })).data;
  assert.equal(task(st0, LAB).due, null);
  assert.equal(task(st0, LAB).dueEdited, false);
  assert.equal(st0.plan.status[LAB], undefined, 'no date: not planned');

  const due = inDays(6);
  const r = await call('PUT', `/api/tasks/${LAB}`, { due });
  assert.equal(r.status, 200);
  const t = task(r.data, LAB);
  assert.equal(t.due, due);
  assert.equal(t.dueEdited, true);
  assert.equal(t.moodleDue, null);
  assert.ok(r.data.plan.status[LAB]?.planned > 0, 'now it is planned');
});

test('any Moodle date can be moved, and moved back', async () => {
  const before = task((await call('GET', '/api/state')).data, HW);
  const moved = before.due + 2 * 86400_000;
  const r = await call('PUT', `/api/tasks/${HW}`, { due: moved });
  assert.equal(task(r.data, HW).due, moved);
  assert.equal(task(r.data, HW).moodleDue, before.due);
  const back = await call('PUT', `/api/tasks/${HW}`, { resetDue: true });
  assert.equal(task(back.data, HW).due, before.due);
  assert.equal(task(back.data, HW).dueEdited, false);
});

test('a new date in Moodle replaces the person\'s', async () => {
  const mine = inDays(6);
  await call('PUT', `/api/tasks/${LAB}`, { due: mine });
  const fromLecturer = inDays(10);
  await getStore().forUser(moodleUid(TAU_BASE, 7)).update((s) => { s.moodle.tasks.find((t) => t.id === LAB).due = fromLecturer; }); // as a sync would
  const t = task((await call('GET', '/api/state')).data, LAB);
  assert.equal(t.due, fromLecturer);
  assert.equal(t.dueEdited, false);
});

test('bad dates and unknown items are refused; other fields still work', async () => {
  for (const due of ['soon', null, -5, 9e15]) assert.equal((await call('PUT', `/api/tasks/${HW}`, { due })).status, 400, String(due));
  assert.equal((await call('PUT', '/api/tasks/assign-999', { due: inDays(3) })).status, 404);
  const r = await call('PUT', `/api/tasks/${HW}`, { estimateMin: 300 });
  assert.equal(task(r.data, HW).estimateMin, 300);
  assert.equal(task(r.data, HW).dueEdited, false);
});

test('a custom task\'s date is still its own', async () => {
  const made = await call('POST', '/api/tasks', { title: 'סיכום', due: inDays(4) });
  const id = made.data.tasks.find((t) => t.title === 'סיכום').id;
  const r = await call('PUT', `/api/tasks/${id}`, { due: inDays(8) });
  assert.equal(task(r.data, id).due, inDays(8));
  assert.equal((await call('PUT', `/api/tasks/${id}`, { due: 'x' })).status, 400);
});
