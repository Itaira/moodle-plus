// The owner's admin panel and analytics (lib/analytics.js, routes in lib/app.js, docs/admin.md).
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
process.env.SESSION_SECRET = 'admin-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-admin-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { sessionCookie } = await import('../lib/auth.js');
const { deviceOf, buildStats, track, prune, dayKey } = await import('../lib/analytics.js');
const { FileStore } = await import('../lib/store.js');
const { handleApi } = await import('../lib/app.js');

const A = moodleUid(TAU_BASE, 7); // the owner
const B = moodleUid(TAU_BASE, 8);
process.env.OWNER_MOODLE_UID = A;
const cookieOf = (uid) => sessionCookie(uid, false).split(';')[0];
const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MACAPP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15 MaagalMac/1.1 MaagalBuild/3';
let app; let base;
async function call(method, p, body, uid, headers = {}) {
  const res = await realFetch(`${base}${p}`, { method, headers: { 'x-mo': '1', ...(body ? { 'content-type': 'application/json' } : {}), ...(uid ? { cookie: cookieOf(uid) } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
}
before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  assert.equal((await call('POST', '/api/signin', { token: DEMO_TOKEN }, null, { 'user-agent': MACAPP })).status, 200);
  assert.equal((await call('POST', '/api/signin', { token: DEMO_TOKEN_2 }, null, { 'user-agent': IPHONE, 'x-mo-d': 'pwa' })).status, 200);
  assert.equal((await call('POST', '/api/signin', { token: 'not a token' })).status, 400);
});
after(() => app.close());

test('deviceOf: the Mac app, an iPhone home-screen app, a browser', () => {
  assert.deepEqual(deviceOf(MACAPP), { dev: 'אפליקציית Mac', browser: '', app: 'mac' });
  assert.deepEqual(deviceOf(IPHONE, 'pwa'), { dev: 'iPhone', browser: 'Safari', app: 'pwa' });
  assert.equal(deviceOf('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36').browser, 'Chrome');
});

test('only the owner opens the panel; it lists people, sign-ins and syncs, and nothing secret', async () => {
  assert.equal((await call('GET', '/api/admin', null, B)).status, 403);
  assert.equal((await call('GET', '/api/admin')).status, 401);
  const r = await call('GET', '/api/admin', null, A);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const { users, stats, health, log } = r.data;
  assert.deepEqual(users.map((u) => u.uid).sort(), [A, B].sort());
  const b = users.find((u) => u.uid === B);
  assert.equal(b.dev, 'iPhone');
  assert.equal(b.app, 'pwa');
  assert.equal(b.signIns, 1);
  assert.equal(b.moodle.connected, true);
  assert.equal(users.find((u) => u.uid === A).owner, true);
  assert.ok(log.some((e) => e.t === 'signin' && e.uid === A && e.dev === 'אפליקציית Mac'));
  assert.ok(log.some((e) => e.t === 'signin_fail' && e.why === 'badtoken'));
  assert.ok(log.some((e) => e.t === 'sync' && e.uid === B && e.why === 'signin' && e.ok));
  assert.equal(stats.kpi.users, 2);
  assert.equal(stats.kpi.signins7, 2);
  assert.equal(stats.kpi.signinFails7, 1);
  assert.equal(stats.series.signins.at(-1), 2, 'today');
  assert.ok(health.env.some((x) => x.key === 'SESSION_SECRET' && x.ok));
  const json = JSON.stringify(r.data);
  for (const secret of [DEMO_TOKEN, DEMO_TOKEN_2, 'refreshToken', 'admin-test-secret']) assert.ok(!json.includes(secret), `no ${secret}`);
});

test('a visit is noted once per half hour; an admin sync of someone is logged as such', async () => {
  await call('GET', '/api/state', null, B, { 'user-agent': IPHONE });
  await call('GET', '/api/state', null, B, { 'user-agent': IPHONE });
  const s = await call('POST', `/api/admin/users/${B}/sync`, null, A);
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal((await call('POST', `/api/admin/users/${B}/sync`, null, B)).status, 403);
  assert.equal((await call('POST', '/api/admin/users/nobody123/sync', null, A)).status, 404);
  const { log } = (await call('GET', '/api/admin', null, A)).data;
  // B signed in a moment ago (seenAt), so the first state call within the half hour is not a new visit.
  assert.equal(log.filter((e) => e.t === 'visit' && e.uid === B).length, 0);
  assert.ok(log.some((e) => e.t === 'sync' && e.uid === B && e.why === 'admin'));
  assert.ok(log.some((e) => e.t === 'admin' && e.why === 'sync-user' && e.ok));
  const older = await call('GET', `/api/admin/log?before=${log.at(-1).id}`, null, A);
  assert.equal(older.status, 200);
  assert.equal((await call('GET', '/api/admin/log?before=../x', null, A)).status, 400);
});

test('buildStats: days, active people, sync failures and errors', () => {
  const now = Date.UTC(2026, 11, 3, 12);
  const H = 3600_000;
  const events = [
    { at: now - H, t: 'visit', uid: 'a' }, { at: now - 2 * H, t: 'visit', uid: 'b' }, { at: now - 3 * H, t: 'visit', uid: 'a' },
    { at: now - 26 * H, t: 'signin', uid: 'c' },
    { at: now - H, t: 'sync', uid: 'a', ok: true, ms: 4000 }, { at: now - H, t: 'sync', uid: 'b', ok: false },
    { at: now - H, t: 'error', path: 'GET /api/x' }, { at: now - H, t: 'cron', job: 'news', ok: false },
  ];
  const users = [{ uid: 'a', seenAt: now - H, createdAt: now - 40 * 24 * H }, { uid: 'b', seenAt: now - 2 * H, createdAt: now - H }, { uid: 'c', lastSignInAt: now - 26 * H }];
  const st = buildStats({ events, users, chatTimes: [now - H, now - 2 * H], now });
  assert.equal(st.days.at(-1), dayKey(now));
  assert.equal(st.series.visits.at(-1), 3);
  assert.equal(st.series.active.at(-1), 2);
  assert.equal(st.series.active.at(-2), 1);
  assert.equal(st.series.errors.at(-1), 2, 'a server error and a failed job');
  assert.equal(st.series.signups.at(-1), 1);
  assert.equal(st.series.chat.at(-1), 2);
  assert.deepEqual([st.kpi.active1, st.kpi.active7, st.kpi.new7, st.kpi.syncs7, st.kpi.syncFails7, st.kpi.syncMs], [2, 3, 1, 2, 1, 4000]);
  assert.deepEqual(st.errorPaths, [['GET /api/x', 1]]);
});

test('track keeps events small and prune drops the ones older than 30 days', async () => {
  const box = new FileStore(fs.mkdtempSync(path.join(os.tmpdir(), 'mo-an-'))).sharedScoped('analytics');
  const now = Date.now();
  await track(box, { t: 'cron', job: 'library', out: { ok: true, attempts: [1, 2, 3], errors: { login: 2 }, note: 'x'.repeat(500) } }, now - 31 * 86400_000, { pruneNow: false });
  const e = await track(box, { t: 'cron', job: 'library', ok: true, out: { attempts: [1, 2] } }, now, { pruneNow: false });
  assert.deepEqual(e.out, { attempts: 2 });
  const [old] = await box.logList();
  assert.deepEqual(old.out.errors, { login: 2 });
  assert.equal(old.out.note.length, 160);
  assert.equal(await prune(box, now), 1);
  assert.equal((await box.logList()).length, 1);
});
