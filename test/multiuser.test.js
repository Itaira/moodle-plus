// Two people on one server: each request works on the signed-in person's own data (docs/multi-user.md).
// Same seam as signin.test.js: requests for TAU Moodle go to the in-process fake Moodle, which knows two students.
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
process.env.SESSION_SECRET = 'multiuser-test-secret';
process.env.CRON_SECRET = 'cron-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-multi-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { sessionCookie } = await import('../lib/auth.js');
const { handleApi, getStore, syncNow, syncDueUsers } = await import('../lib/app.js');

const A = moodleUid(TAU_BASE, 7); // the owner
const B = moodleUid(TAU_BASE, 8); // a friend
process.env.OWNER_MOODLE_UID = A;

const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

let app;
let base;
before(async () => {
  // The single-user data from before per-user storage: it must end up with the owner and nobody else.
  await getStore().update((s) => { s.user.notes[900] = 'from the single-user days'; });
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => { globalThis.fetch = realFetch; app.close(); });

async function call(method, p, body, cookie, headers = {}) {
  const res = await realFetch(`${base}${p}`, {
    method,
    headers: { 'x-mo': '1', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, setCookie: res.headers.get('set-cookie'), data: await res.json().catch(() => null) };
}
const cookieOf = (uid) => sessionCookie(uid, false).split(';')[0];
const signin = async (token) => { const r = await call('POST', '/api/signin', { token }); return { ...r, cookie: r.setCookie?.split(';')[0] }; };

test('the owner\'s cookie alone brings the single-user data; a friend\'s brings none', async () => {
  const mine = await call('GET', '/api/state', null, cookieOf(A)); // no sign-in: the cookie from before the upgrade
  assert.equal(mine.status, 200);
  assert.equal(mine.data.user.notes[900], 'from the single-user days');
  const theirs = await call('GET', '/api/state', null, cookieOf(B));
  assert.equal(theirs.status, 200);
  assert.equal(theirs.data.user.notes[900], undefined);
  assert.equal(theirs.data.connection, null);
});

test('two people sign in and get separate data', async () => {
  const a = await signin(DEMO_TOKEN);
  const b = await signin(DEMO_TOKEN_2);
  assert.equal(a.status, 200, JSON.stringify(a.data));
  assert.equal(b.status, 200, JSON.stringify(b.data));
  assert.equal(a.data.profile.uid, A);
  assert.equal(b.data.profile.uid, B);
  assert.equal(a.data.profile.name, 'נועם ישראלי');
  assert.equal(b.data.profile.name, 'מאיה כהן');
  assert.equal(a.data.user.notes[900], 'from the single-user days', 'signing in keeps the owner\'s data');
  assert.equal(b.data.ownerUid, undefined);

  assert.equal((await call('PUT', '/api/notes/1', { text: 'mine' }, a.cookie)).status, 200);
  assert.equal((await call('GET', '/api/state', null, b.cookie)).data.user.notes[1], undefined);
  assert.equal((await call('GET', '/api/state', null, a.cookie)).data.user.notes[1], 'mine');
  await call('PUT', '/api/settings', { horizonDays: 9 }, b.cookie);
  assert.notEqual((await call('GET', '/api/state', null, a.cookie)).data.user.settings.horizonDays, 9);

  const idx = (await getStore().users()).map((u) => u.uid).sort();
  assert.deepEqual(idx, [A, B].sort());
  assert.equal((await getStore().users()).find((u) => u.uid === B).name, 'מאיה כהן');
  assert.equal((await getStore().load()).connection, null, 'nothing is written to the old single-user state');
});

test('uploads are private', async () => {
  const up = await realFetch(`${base}/api/uploads/1`, { method: 'POST', headers: { cookie: cookieOf(A), 'x-mo': '1', 'x-filename': 'a.txt', 'content-type': 'text/plain' }, body: 'A only' });
  const fid = (await up.json()).user.uploads[1][0].id;
  assert.equal(await (await realFetch(`${base}/api/uploads/1/${fid}`, { headers: { cookie: cookieOf(A) } })).text(), 'A only');
  assert.equal((await realFetch(`${base}/api/uploads/1/${fid}`, { headers: { cookie: cookieOf(B) } })).status, 404);
  assert.equal((await call('DELETE', `/api/uploads/1/${fid}`, null, cookieOf(B))).status, 200, 'deleting what is not yours is a no-op');
  assert.equal(await (await realFetch(`${base}/api/uploads/1/${fid}`, { headers: { cookie: cookieOf(A) } })).text(), 'A only');
});

test('my Moodle photo is served through the app, and only to me', async () => {
  const none = await call('GET', '/api/state', null, cookieOf(A));
  assert.equal(none.data.profile.photoUrl, null, 'no own picture: the app shows initials');
  assert.equal((await call('GET', '/api/me/photo', null, cookieOf(A))).status, 404);

  const pic = `${TAU_BASE}/pluginfile.php/55/user/icon/boost/f1?rev=3`;
  await getStore().forUser(A).update((s) => { s.moodle.user.picture = pic; });
  const seen = [];
  const outer = globalThis.fetch;
  globalThis.fetch = (url, opts) => {
    if (!String(url).includes('/user/icon/')) return outer(url, opts);
    seen.push(String(url));
    return Promise.resolve(new Response(Buffer.from('PNGDATA'), { headers: { 'content-type': String(url).includes('rev=3') ? 'image/png' : 'text/html' } }));
  };
  try {
    const st = await call('GET', '/api/state', null, cookieOf(A));
    assert.match(st.data.profile.photoUrl, /^\/api\/me\/photo\?v=[0-9a-f]{8}$/);
    assert.ok(!JSON.stringify(st.data.profile).includes('pluginfile'), 'the Moodle address stays on the server');
    const img = await realFetch(`${base}${st.data.profile.photoUrl}`, { headers: { cookie: cookieOf(A) } });
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
    assert.equal(await img.text(), 'PNGDATA');
    assert.match(seen[0], /\/webservice\/pluginfile\.php\/55\/user\/icon\/boost\/f1\?rev=3&token=d{32}$/, 'asked with the app token, in the form that accepts it');
    assert.equal((await realFetch(`${base}/api/me/photo`, { headers: { cookie: cookieOf(B) } })).status, 404, 'B has no picture and never gets A\'s');
    assert.equal((await realFetch(`${base}/api/me/photo`)).status, 401);
    // Not a picture (a login page, an error): nothing is passed on.
    await getStore().forUser(A).update((s) => { s.moodle.user.picture = `${TAU_BASE}/pluginfile.php/55/user/icon/boost/f1?rev=4`; });
    const refused = await realFetch(`${base}/api/me/photo`, { headers: { cookie: cookieOf(A) } });
    assert.equal(refused.status, 404);
    assert.match(refused.headers.get('cache-control'), /max-age=\d+/, 'a refusal is remembered for a while, not asked again on every screen');
    // Moodle's default picture or a foreign address: initials instead.
    for (const other of [`${TAU_BASE}/theme/image.php/boost/core/1/u/f1`, 'https://evil.example/pluginfile.php/1/user/icon/f1', 'not a url']) {
      await getStore().forUser(A).update((s) => { s.moodle.user.picture = other; });
      assert.equal((await call('GET', '/api/state', null, cookieOf(A))).data.profile.photoUrl, null, other);
    }
  } finally { globalThis.fetch = outer; }
});

test('a uid that is not a plain id is refused', async () => {
  for (const uid of ['../x', 'A B', 'x'.repeat(40)]) assert.equal((await call('GET', '/api/state', null, cookieOf(uid))).status, 401, uid);
});

test('syncs do not share a lock', async () => {
  const [a, b] = await Promise.all([syncNow(A, getStore().forUser(A)), syncNow(B, getStore().forUser(B))]);
  assert.equal(a.moodle.user.id, 7);
  assert.equal(b.moodle.user.id, 8);
  const again = syncNow(A, getStore().forUser(A));
  assert.equal(syncNow(A, getStore().forUser(A)), again, 'a second call for the same person joins the running sync');
  await again;
});

test('the daily sync visits every due user and skips the rest', async () => {
  await getStore().forUser(A).update((s) => { s.moodle.syncedAt = Date.now() - 48 * 3600_000; });
  await getStore().forUser(B).update((s) => { s.moodle.syncedAt = Date.now() - 48 * 3600_000; s.user.settings.autoSyncHours = 0; });
  assert.deepEqual(await syncDueUsers(), { synced: [A], failed: [], skipped: 1 });
  assert.ok(Date.now() - (await getStore().forUser(A).load()).moodle.syncedAt < 60_000);
  assert.deepEqual(await syncDueUsers(), { synced: [], failed: [], skipped: 2 }, 'fresh data is not synced again');

  assert.equal((await call('GET', '/api/cron/sync')).status, 401);
  const cron = await call('GET', '/api/cron/sync', null, null, { authorization: 'Bearer cron-secret' });
  assert.equal(cron.status, 200);
  assert.deepEqual(cron.data, { ok: true, synced: 0, failed: 0, skipped: 2 });
});

test('disconnect only disconnects me', async () => {
  assert.equal((await call('POST', '/api/disconnect', null, cookieOf(A))).data.connection, null);
  assert.equal((await call('GET', '/api/state', null, cookieOf(B))).data.connection.baseUrl, TAU_BASE);
});

test('demo is not a user and has its own data', async () => {
  const r = await call('POST', '/api/connect', { demo: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const cookie = r.setCookie.split(';')[0];
  assert.match(cookie, /^mo_session=demo\./);
  assert.equal(r.data.connection.demo, true);
  assert.equal(r.data.user.notes[900], undefined);
  assert.ok(!(await getStore().users()).some((u) => u.uid === 'demo'));
  assert.equal((await call('GET', '/api/state', null, cookieOf(B))).data.connection.demo, false);
});
