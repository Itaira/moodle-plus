// The priority list on היום and tasks without a due date (lib/app.js setPinned, /api/priority; Friend B 2026-12-01).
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
process.env.SESSION_SECRET = 'prio-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-prio-'));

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

test('a task can be added without a due date, pinned, and it is not planned', async () => {
  const r = await call('POST', '/api/tasks', { title: 'לקרוא את הפרק', courseId: null, estimateMin: 60, pin: true });
  assert.equal(r.status, 200);
  const t = r.data.tasks.find((x) => x.title === 'לקרוא את הפרק');
  assert.equal(t.due, null);
  assert.equal(t.pinned, true);
  assert.deepEqual(r.data.user.priority, [t.id]);
  assert.equal(r.data.plan.status[t.id], undefined, 'no date: not planned');
});

test('a title is still required, a due date is not', async () => {
  assert.equal((await call('POST', '/api/tasks', { title: '  ' })).status, 400);
  assert.equal((await call('POST', '/api/tasks', { title: 'x', due: 'nope' })).status, 400);
});

test('a dated task can lose its date and get one back', async () => {
  const r = await call('POST', '/api/tasks', { title: 'תרגיל 3', due: inDays(4) });
  const t = r.data.tasks.find((x) => x.title === 'תרגיל 3');
  assert.equal(t.pinned, false);
  const r2 = await call('PUT', `/api/tasks/${t.id}`, { due: null });
  assert.equal(task(r2.data, t.id).due, null);
  const r3 = await call('PUT', `/api/tasks/${t.id}`, { due: inDays(5) });
  assert.equal(task(r3.data, t.id).due, inDays(5));
});

test('Moodle tasks pin and unpin without touching their overrides, and the list reorders', async () => {
  const before = (await call('GET', '/api/state')).data;
  const mine = before.user.priority[0];
  let r = await call('PUT', `/api/tasks/${HW}`, { pinned: true });
  assert.deepEqual(r.data.user.priority, [mine, HW]);
  assert.equal(task(r.data, HW).pinned, true);
  assert.equal(r.data.user.taskOverrides[HW], undefined, 'a pin is not an override');
  r = await call('PUT', '/api/priority', { ids: [HW, mine] });
  assert.deepEqual(r.data.user.priority, [HW, mine]);
  // A reorder never pins anything new and keeps what it left out.
  r = await call('PUT', '/api/priority', { ids: [LAB, mine] });
  assert.deepEqual(r.data.user.priority, [mine, HW]);
  assert.equal((await call('PUT', '/api/priority', { ids: 'x' })).status, 400);
  r = await call('PUT', `/api/tasks/${HW}`, { pinned: false });
  assert.deepEqual(r.data.user.priority, [mine]);
  assert.equal((await call('PUT', '/api/tasks/nope', { pinned: true })).status, 404);
});

test('deleting a pinned task takes it off the list', async () => {
  const mine = (await call('GET', '/api/state')).data.user.priority[0];
  const r = await call('DELETE', `/api/tasks/${mine}`);
  assert.deepEqual(r.data.user.priority, []);
});
