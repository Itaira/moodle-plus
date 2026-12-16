// Feedback to the person who runs the app (routes in lib/app.js, docs/feedback.md).
import test, { before, after, beforeEach } from 'node:test';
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
process.env.SESSION_SECRET = 'feedback-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-feedback-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { sessionCookie } = await import('../lib/auth.js');
const { handleApi, getStore, _resetFeedback } = await import('../lib/app.js');

const OWNER = moodleUid(TAU_BASE, 7);  // "נועם ישראלי"
const FRIEND = moodleUid(TAU_BASE, 8); // "מאיה כהן"
process.env.OWNER_MOODLE_UID = OWNER;
const cookieOf = (uid) => sessionCookie(uid, false).split(';')[0];

const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

let app;
let base;
async function call(method, p, body, uid, headers = { 'x-mo': '1' }) {
  const res = await realFetch(`${base}${p}`, {
    method,
    headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}), ...(uid ? { cookie: cookieOf(uid) } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const box = () => getStore().shared('feedback');

before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  for (const t of [DEMO_TOKEN, DEMO_TOKEN_2]) assert.equal((await call('POST', '/api/signin', { token: t })).status, 200);
});
after(async () => {
  globalThis.fetch = realFetch;
  await new Promise((r) => app.close(r));
  fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
});
beforeEach(async () => {
  _resetFeedback();
  for (const e of await box().logList()) await box().logDel(e.id);
});

test('a friend sends feedback; it reaches the owner with the friend\'s Moodle name', async () => {
  const sent = await call('POST', '/api/feedback', { text: '  כדאי להוסיף מצב כהה ללוח המבחנים  ', name: 'מישהו אחר', uid: OWNER }, FRIEND);
  assert.equal(sent.status, 200);
  assert.deepEqual(sent.data, { ok: true });
  const got = await call('GET', '/api/feedback', null, OWNER);
  assert.equal(got.status, 200);
  assert.equal(got.data.items.length, 1);
  const [f] = got.data.items;
  assert.equal(f.text, 'כדאי להוסיף מצב כהה ללוח המבחנים');
  assert.equal(f.name, 'מאיה כהן', 'the name comes from the session, not from the request');
  assert.ok(Math.abs(f.at - Date.now()) < 5000);
  assert.deepEqual(Object.keys(f).sort(), ['at', 'id', 'name', 'text'], 'no user id leaves the server');
});

test('only the owner can read or remove feedback', async () => {
  await call('POST', '/api/feedback', { text: 'רעיון' }, FRIEND);
  const peek = await call('GET', '/api/feedback', null, FRIEND);
  assert.equal(peek.status, 403);
  assert.equal(peek.data.code, 'notowner');
  assert.ok(!JSON.stringify(peek.data).includes('רעיון'));
  assert.equal((await call('GET', '/api/feedback')).status, 401, 'signed out');
  assert.equal((await call('POST', '/api/feedback', { text: 'x' })).status, 401, 'signed out');
  const { id } = (await call('GET', '/api/feedback', null, OWNER)).data.items[0];
  assert.equal((await call('DELETE', `/api/feedback/${id}`, null, FRIEND)).status, 403);
  assert.equal((await call('GET', '/api/feedback', null, OWNER)).data.items.length, 1);
  assert.equal((await call('DELETE', `/api/feedback/${id}`, null, OWNER)).status, 200);
  assert.equal((await call('GET', '/api/feedback', null, OWNER)).data.items.length, 0);
  assert.equal((await call('DELETE', `/api/feedback/${id}`, null, OWNER)).status, 404);
  assert.equal((await call('DELETE', '/api/feedback/..%2F..%2Fx', null, OWNER)).status, 404);
});

test('with no owner set on the server, nobody can read feedback', async () => {
  delete process.env.OWNER_MOODLE_UID;
  try {
    assert.equal((await call('POST', '/api/feedback', { text: 'נשמר בכל זאת' }, FRIEND)).status, 200);
    assert.equal((await call('GET', '/api/feedback', null, OWNER)).status, 403);
    assert.equal((await call('GET', '/api/state', null, OWNER)).data.isOwner, false);
  } finally { process.env.OWNER_MOODLE_UID = OWNER; }
  assert.equal((await call('GET', '/api/feedback', null, OWNER)).data.items.length, 1);
});

test('the state says who the owner is, and never carries the feedback itself', async () => {
  await call('POST', '/api/feedback', { text: 'סוד קטן לבעלים' }, FRIEND);
  const mine = (await call('GET', '/api/state', null, OWNER)).data;
  const theirs = (await call('GET', '/api/state', null, FRIEND)).data;
  assert.equal(mine.isOwner, true);
  assert.equal(theirs.isOwner, false);
  assert.ok(!JSON.stringify(theirs).includes('סוד קטן'));
});

test('empty, too long or wrongly sent feedback is refused; newest comes first', async () => {
  assert.equal((await call('POST', '/api/feedback', { text: '   ' }, FRIEND)).status, 400);
  assert.equal((await call('POST', '/api/feedback', {}, FRIEND)).status, 400);
  assert.equal((await call('POST', '/api/feedback', { text: 5 }, FRIEND)).status, 400);
  assert.equal((await call('POST', '/api/feedback', { text: 'ש'.repeat(2001) }, FRIEND)).status, 400);
  assert.equal((await call('POST', '/api/feedback', { text: 'בלי הכותרת' }, FRIEND, {})).status, 403, 'another site cannot post in someone\'s name');
  assert.equal((await call('GET', '/api/feedback', null, OWNER)).data.items.length, 0);
  _resetFeedback();
  await call('POST', '/api/feedback', { text: 'ראשון' }, FRIEND);
  await new Promise((r) => setTimeout(r, 3));
  await call('POST', '/api/feedback', { text: 'שני' }, OWNER);
  assert.deepEqual((await call('GET', '/api/feedback', null, OWNER)).data.items.map((f) => f.text), ['שני', 'ראשון']);
});

test('a brake on one person: five in ten minutes', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/feedback', { text: `משוב ${i}` }, FRIEND)).status, 200);
  const sixth = await call('POST', '/api/feedback', { text: 'עוד אחד' }, FRIEND);
  assert.equal(sixth.status, 429);
  assert.equal(sixth.data.code, 'slow');
  assert.equal((await call('POST', '/api/feedback', { text: 'מהבעלים' }, OWNER)).status, 200, 'someone else is not held back');
  assert.equal((await call('GET', '/api/feedback', null, OWNER)).data.items.length, 6);
});
