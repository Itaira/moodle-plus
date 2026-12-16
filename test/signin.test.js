// Sign in with a Moodle launch token: validation, the owner gate, the session gate, demo session.
// Seam: MoodleClient defaults to global fetch, so we route requests for TAU Moodle to the in-process
// fake Moodle (lib/fakeMoodle.js) and let everything else (our own test server) through.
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
process.env.SESSION_SECRET = 'signin-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-signin-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { handleApi, getStore } = await import('../lib/app.js');

const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

const FAKE_UID = moodleUid(TAU_BASE, 7); // the fake Moodle's site_info userid
const mine = () => getStore().forUser(FAKE_UID).load(); // the signed-in person's own data
let app;
let base;
before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => { globalThis.fetch = realFetch; app.close(); });

async function call(method, p, body, cookie) {
  const res = await realFetch(`${base}${p}`, {
    method,
    headers: { 'x-mo': '1', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, setCookie: res.headers.get('set-cookie'), data: await res.json().catch(() => null) };
}
const signin = (token) => call('POST', '/api/signin', { token });

test('owner signs in: profile, session cookie, connection seeded, ownerUid hinted when unpinned', async () => {
  delete process.env.OWNER_MOODLE_UID;
  const first = await signin(DEMO_TOKEN);
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.ownerUid, FAKE_UID, 'unpinned: tells the owner which uid to pin');
  assert.match(first.setCookie, /^mo_session=/);
  assert.equal(first.data.user.settings.intro, 'pending', 'a first sign-in gets the welcome and tour (docs/intro.md)');
  await getStore().forUser(FAKE_UID).update((s) => { s.user.settings.intro = 'done'; });

  process.env.OWNER_MOODLE_UID = FAKE_UID;
  const r = await signin(DEMO_TOKEN);
  assert.equal(r.status, 200);
  assert.equal(r.data.profile.name, 'נועם ישראלי');
  assert.equal(r.data.user.settings.intro, 'done', 'signing in again does not bring it back');
  assert.equal(r.data.profile.uid, FAKE_UID);
  assert.equal(r.data.ownerUid, undefined);
  assert.match(r.setCookie, /^mo_session=[^;]+; Path=\/; HttpOnly/);
  assert.equal((await mine()).connection.baseUrl, TAU_BASE);
  assert.equal((await getStore().load()).connection, null, 'the old single-user state is not written');
});

test('garbage token: badtoken, no cookie', async () => {
  const r = await signin('hello');
  assert.equal(r.status, 400);
  assert.equal(r.data.code, 'badtoken');
  assert.equal(r.setCookie, null);
});

test('revoked token: tokeninvalid, no session, store untouched', async () => {
  const before = JSON.stringify(await mine());
  const r = await signin('b'.repeat(32));
  assert.equal(r.status, 400);
  assert.equal(r.data.code, 'tokeninvalid');
  assert.equal(r.setCookie, null);
  assert.equal(JSON.stringify(await mine()), before);
});

test('someone else signs in: their own account, and the owner\'s data is untouched', async () => {
  process.env.OWNER_MOODLE_UID = FAKE_UID;
  const before = JSON.stringify(await mine());
  const r = await signin(DEMO_TOKEN_2);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.profile.uid, moodleUid(TAU_BASE, 8));
  assert.notEqual(r.data.profile.uid, FAKE_UID);
  assert.match(r.setCookie, /^mo_session=/);
  assert.equal(JSON.stringify(await mine()), before);
});

test('protected routes need the session cookie', async () => {
  process.env.OWNER_MOODLE_UID = FAKE_UID;
  const unauth = await call('GET', '/api/state');
  assert.equal(unauth.status, 401);
  assert.equal(unauth.data.code, 'auth');
  const ok = await signin(DEMO_TOKEN);
  assert.equal((await call('GET', '/api/state', null, ok.setCookie.split(';')[0])).status, 200);
});

test('demo connect issues a session for the demo user', async () => {
  const r = await call('POST', '/api/connect', { demo: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match(r.setCookie, /^mo_session=/);
  assert.equal((await call('GET', '/api/state', null, r.setCookie.split(';')[0])).status, 200);
});

test('hosted without SESSION_SECRET: noconfig, no cookie', async () => {
  const saved = process.env.SESSION_SECRET;
  process.env.VERCEL = '1';
  delete process.env.SESSION_SECRET;
  try {
    const r = await signin(DEMO_TOKEN);
    assert.equal(r.status, 500);
    assert.equal(r.data.code, 'noconfig');
    assert.equal(r.setCookie, null);
  } finally {
    process.env.SESSION_SECRET = saved;
    delete process.env.VERCEL;
  }
});

test('/api/connect: non-demo is refused (use /api/signin) and the store is untouched', async () => {
  const before = JSON.stringify(await mine());
  for (const body of [{ baseUrl: 'https://evil.example', token: 'c'.repeat(32) }, { baseUrl: TAU_BASE, username: 'u', password: 'p' }, { demo: false, token: DEMO_TOKEN }]) {
    const r = await call('POST', '/api/connect', body);
    assert.equal(r.status, 403);
    assert.equal(r.data.code, 'usesignin');
    assert.equal(r.setCookie, null);
  }
  assert.equal(JSON.stringify(await mine()), before);
});

test('/api/connect: demo is refused on a hosted deployment, allowed otherwise', async () => {
  process.env.VERCEL = '1';
  try {
    const before = JSON.stringify(await mine());
    const r = await call('POST', '/api/connect', { demo: true });
    assert.equal(r.status, 403);
    assert.equal(r.data.code, 'nodemo');
    assert.equal(r.setCookie, null);
    assert.equal(JSON.stringify(await mine()), before);
  } finally { delete process.env.VERCEL; }
  const ok = await call('POST', '/api/connect', { demo: true });
  assert.equal(ok.status, 200);
  assert.match(ok.setCookie, /^mo_session=/);
});

test('sign-in needs the x-mo header, so another site cannot sign a browser into its own account', async () => {
  const res = await realFetch(`${base}/api/signin`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ token: DEMO_TOKEN }) });
  assert.equal(res.status, 403);
  assert.equal(res.headers.get('set-cookie'), null);
});
