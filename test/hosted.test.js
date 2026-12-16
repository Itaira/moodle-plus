// The hosted (Vercel) configuration: session-cookie auth, Upstash Redis storage, time zones.
// Runs the real API handler against a mock Upstash REST server, with the process in UTC
// like a Vercel function.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.TZ = 'UTC';
// Never let a real database URL from the shell turn this into a test against production data.
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
process.env.SESSION_SECRET = 'hosted-test-secret';

// --- mock Upstash REST API ---
const kv = new Map();
let redisCalls = 0;
const redis = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    redisCalls++;
    if (req.headers.authorization !== 'Bearer test-token') { res.writeHead(401); return res.end('{"error":"unauthorized"}'); }
    const [cmd, key, val, opt] = JSON.parse(body);
    let result = null;
    if (cmd === 'GET') result = kv.get(key) ?? null;
    if (cmd === 'EXISTS') result = kv.has(key) ? 1 : 0;
    if (cmd === 'SET') { if (opt === 'NX' && kv.has(key)) result = null; else { kv.set(key, val); result = 'OK'; } }
    if (cmd === 'DEL') result = kv.delete(key) ? 1 : 0;
    if (cmd === 'HSET') { const h = kv.get(key) || new Map(); h.set(val, opt); kv.set(key, h); result = 1; }
    if (cmd === 'HGET') result = kv.get(key)?.get(val) ?? null;
    if (cmd === 'HGETALL') result = [...(kv.get(key) || new Map())].flat();
    if (cmd === 'HDEL') result = kv.get(key)?.delete(val) ? 1 : 0;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ result }));
  });
});

let app;
let base;
let cookie = '';
async function call(method, path, body, { auth = true, headers = {} } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'x-mo': '1', ...(body ? { 'content-type': 'application/json' } : {}), ...(auth && cookie ? { cookie } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, headers: res.headers, data: await res.json().catch(() => null) };
}

before(async () => {
  await new Promise((r) => redis.listen(0, '127.0.0.1', r));
  process.env.KV_REST_API_URL = `http://127.0.0.1:${redis.address().port}`;
  process.env.KV_REST_API_TOKEN = 'test-token';
  const { handleApi } = await import('../lib/app.js');
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => { app.close(); redis.close(); });

test('API is locked until you have a session (demo connect issues one)', async () => {
  assert.equal((await call('GET', '/api/state', null, { auth: false })).status, 401);
  assert.equal((await call('POST', '/api/connect', { token: 'a'.repeat(32) }, { auth: false })).status, 403, 'real connect is closed; use /api/signin');
  const ok = await call('POST', '/api/connect', { demo: true }, { auth: false });
  assert.equal(ok.status, 200);
  cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.match(ok.headers.get('set-cookie'), /HttpOnly/);
  assert.equal((await call('GET', '/api/state')).status, 200);
});

test('forged or expired session cookies are rejected', async () => {
  const [name, value] = cookie.split('=');
  const [uid, exp, mac] = value.split('.');
  const bad = (v) => call('GET', '/api/state', null, { auth: false, headers: { cookie: `${name}=${v}` } });
  assert.equal((await bad(`${uid}.${Number(exp) + 999}.${mac}`)).status, 401);
  assert.equal((await bad(`${uid}.1.${mac}`)).status, 401);
  assert.equal((await bad(`someoneelse.${exp}.${mac}`)).status, 401);
});

test('mutations still need the x-mo header (CSRF guard)', async () => {
  const res = await fetch(`${base}/api/sync`, { method: 'POST', headers: { cookie } });
  assert.equal(res.status, 403);
});

test('state is stored compressed in Redis and survives across requests', async () => {
  const r = await call('POST', '/api/connect', { demo: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.courses.length, 4);
  assert.ok(kv.get('mo:user:demo:state').length > 100, 'each person has their own key');
  assert.ok(!kv.get('mo:user:demo:state').includes('courses'), 'should be gzipped');
  assert.equal(kv.has('mo:state'), false, 'the old single-user key is never written');
  const again = await call('GET', '/api/state');
  assert.equal(again.data.tasks.length, r.data.tasks.length);
  assert.equal(again.data.hosted.cloud, true);
});

test('Vercel-style rewritten paths (__p) are routed', async () => {
  const r = await call('GET', `/api/index?__p=${encodeURIComponent('/api/state')}`);
  assert.equal(r.status, 200);
  assert.ok(r.data.plan);
});

test('uploads round-trip through Redis and respect the size limit', async () => {
  const up = await fetch(`${base}/api/uploads/101`, { method: 'POST', headers: { cookie, 'x-mo': '1', 'x-filename': encodeURIComponent('summary.txt'), 'content-type': 'text/plain' }, body: 'my summary' });
  const st = await up.json();
  const f = st.user.uploads['101'][0];
  const get = await fetch(`${base}/api/uploads/101/${f.id}`, { headers: { cookie } });
  assert.equal(await get.text(), 'my summary');
  assert.ok(kv.has(`mo:user:demo:file:${f.id}`) && !kv.has(`mo:file:${f.id}`), 'files live under the person\'s own key');
  const big = await fetch(`${base}/api/uploads/101`, { method: 'POST', headers: { cookie, 'x-mo': '1', 'x-filename': 'big.bin' }, body: Buffer.alloc(4 * 1024 * 1024 + 10) }).catch(() => ({ status: 413 }));
  assert.equal(big.status, 413);
});

test('plans use the student’s time zone, not the server’s UTC', async () => {
  // Availability 09:00–21:00 Sunday–Thursday by default; in Jerusalem that's 06:00/07:00 UTC.
  const r = await call('PUT', '/api/settings', { autoPlan: true, timeZone: 'Asia/Jerusalem', availability: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, { start: '09:00', end: '21:00' }])) });
  const hour = (ms) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hourCycle: 'h23' }).format(ms));
  assert.ok(r.data.plan.sessions.length > 0);
  for (const s of r.data.plan.sessions) {
    assert.ok(hour(s.start) >= 9 && hour(s.end - 1) < 21, `session at ${new Date(s.start).toISOString()} is outside 09–21 Jerusalem time`);
  }
  await call('PUT', '/api/settings', { autoPlan: false });
});

test('cron endpoint needs the CRON_SECRET', async () => {
  process.env.CRON_SECRET = 'cron-secret';
  assert.equal((await call('GET', '/api/cron/sync', null, { auth: false })).status, 401);
  const ok = await call('GET', '/api/cron/sync', null, { auth: false, headers: { authorization: 'Bearer cron-secret' } });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.data, { ok: true, synced: 0, failed: 0, skipped: 0 }); // the demo is not in the users index
});

test('the planner is paused until the person turns it on', async () => {
  const st = (await call('GET', '/api/state')).data;
  assert.equal(st.user.settings.autoPlan, false);
  assert.equal(st.plan.paused, true);
  assert.equal(st.plan.sessions.length, 0);
  assert.equal(Object.keys(st.plan.status).length, 0);
  const on = (await call('PUT', '/api/settings', { autoPlan: true })).data;
  assert.ok(!on.plan.paused);
  assert.ok(on.plan.sessions.length > 0, 'turned on: sessions are planned');
  const off = (await call('PUT', '/api/settings', { autoPlan: false })).data;
  assert.equal(off.plan.sessions.length, 0);
});

test('your own day plans are saved, editable, and the study plan works around them', async () => {
  await call('PUT', '/api/settings', { autoPlan: true });
  const st = (await call('GET', '/api/state')).data;
  const first = st.plan.sessions.find((s) => s.start > Date.now());
  assert.ok(first, 'needs a planned session to block');
  const block = { title: 'חדר כושר', start: first.start - 30 * 60000, end: first.end + 30 * 60000, courseId: null };
  const r = await call('POST', '/api/dayPlans', block);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const mine = r.data.user.dayPlans.find((p) => p.title === 'חדר כושר');
  assert.ok(mine && mine.id);
  for (const s of r.data.plan.sessions) assert.ok(s.end <= block.start || s.start >= block.end, 'study planned over my own block');
  const done = await call('PUT', `/api/dayPlans/${mine.id}`, { done: true });
  assert.equal(done.data.user.dayPlans.find((p) => p.id === mine.id).done, true);
  const bad = await call('POST', '/api/dayPlans', { title: 'x', start: 10, end: 5 });
  assert.equal(bad.status, 400);
  const del = await call('DELETE', `/api/dayPlans/${mine.id}`);
  assert.equal(del.data.user.dayPlans.length, 0);
});

test('Redis: per-user scopes, write-once state and the users index', async () => {
  const { RedisStore, emptyState } = await import('../lib/store.js');
  const root = new RedisStore(process.env.KV_REST_API_URL, 'test-token', 'rt');
  const a = root.forUser('aaaa');
  assert.equal(await a.exists(), false);
  const s1 = emptyState(); s1.user.notes.k = 'first';
  const s2 = emptyState(); s2.user.notes.k = 'second';
  assert.equal(await a.saveIfAbsent(s1), true);
  assert.equal(await a.saveIfAbsent(s2), false);
  assert.equal(await a.exists(), true);
  assert.equal((await a.load()).user.notes.k, 'first');
  assert.equal((await root.forUser('bbbb').load()).user.notes.k, undefined);
  assert.ok(kv.has('rt:user:aaaa:state') && !kv.has('rt:state'));
  await a.putFile('f1', Buffer.from('x'));
  assert.equal(await root.forUser('bbbb').getFile('f1'), null);
  assert.equal((await a.getFile('f1')).toString(), 'x');
  await root.putUser('aaaa', { name: 'א' });
  await root.putUser('bbbb', { name: 'ב' });
  await root.putUser('aaaa', { hasLibrary: true });
  const all = (await root.users()).sort((x, y) => x.uid.localeCompare(y.uid));
  assert.deepEqual(all.map((u) => [u.uid, u.name, !!u.hasLibrary]), [['aaaa', 'א', true], ['bbbb', 'ב', false]]);
  assert.equal(typeof all[0].createdAt, 'number');
});

test('Redis: a shared scope keeps a log and its own files', async () => {
  const { RedisStore } = await import('../lib/store.js');
  const room = new RedisStore(process.env.KV_REST_API_URL, 'test-token', 'rl').shared('chat');
  for (const id of ['a1', 'a2', 'a3', 'a4']) await room.logAdd(id, { id });
  assert.deepEqual((await room.logList({ limit: 2 })).map((m) => m.id), ['a3', 'a4']);
  assert.deepEqual((await room.logList({ after: 'a2' })).map((m) => m.id), ['a3', 'a4']);
  assert.deepEqual((await room.logList({ before: 'a3' })).map((m) => m.id), ['a1', 'a2']);
  await room.logDel('a1');
  assert.equal(await room.logGet('a1'), null);
  assert.deepEqual(await room.logGet('a2'), { id: 'a2' });
  await room.putFile('f1', Buffer.from('x'));
  assert.ok(kv.has('rl:shared:chat:file:f1'));
});
