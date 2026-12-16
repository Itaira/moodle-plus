// The routes behind the משרות screen (lib/app.js "jobs", docs/jobs.md): the list everyone sees, one job with its
// description, a scan on request, and the daily cron. Sources and the network are replaced by stubs.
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
process.env.SESSION_SECRET = 'jobs-test-secret';
process.env.CRON_SECRET = 'cron-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-jobs-api-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { sessionCookie } = await import('../lib/auth.js');
const { handleApi, getStore, _setJobsDeps } = await import('../lib/app.js');
const { tryLock, unlock, loadSnapshot, saveScan } = await import('../lib/jobs/storage.js');

const A = moodleUid(TAU_BASE, 7); // the owner
const B = moodleUid(TAU_BASE, 8); // a friend
process.env.OWNER_MOODLE_UID = A;
const cookieOf = (uid) => sessionCookie(uid, false).split(';')[0];
const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

let app;
let base;
async function call(method, p, body, uid, headers = {}) {
  const res = await realFetch(`${base}${p}`, { method, headers: { 'x-mo': '1', ...(body ? { 'content-type': 'application/json' } : {}), ...(uid ? { cookie: cookieOf(uid) } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
}

// One stub employer with two jobs: the first comes with its text, the second needs a request of its own.
let listed;
let detailCalls;
const SOURCES = [{ id: 'acme', kind: 'stub', company: 'Acme', site: 'https://acme.example/careers' }];
const READERS = { stub: {
  list: async () => listed,
  detail: async (source, job) => { detailCalls.push(job.ref); return { description: `Board bring-up for ${job.ref}` }; },
} };
const job = (key, over = {}) => ({ key, title: `RF Engineer ${key}`, location: 'Haifa, Israel', url: `https://acme.example/jobs/${key}`, posted: null, description: `Design antennas ${key}.`, level: null, ...over });
const clearJobs = async () => { const s = getStore().shared('jobs'); for (const f of ['snapshot', 'desc', 'lock']) await s.delFile(f); };

before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  for (const t of [DEMO_TOKEN, DEMO_TOKEN_2]) assert.equal((await call('POST', '/api/signin', { token: t })).status, 200);
});
after(() => { globalThis.fetch = realFetch; app.close(); });
beforeEach(async () => {
  listed = [job('1'), job('2', { description: null, ref: 'ref-2' })];
  detailCalls = [];
  _setJobsDeps({ sources: SOURCES, readers: READERS, fetch: null, budgetMs: 0 }); // budget 0: no descriptions are fetched during a scan
  await clearJobs();
});

test('the job routes need a session', async () => {
  for (const [m, p] of [['GET', '/api/jobs'], ['GET', '/api/jobs/abc'], ['POST', '/api/jobs/scan']]) assert.equal((await call(m, p)).status, 401, `${m} ${p}`);
});

test('before any scan the list is empty and says it is stale', async () => {
  const { status, data } = await call('GET', '/api/jobs', null, B);
  assert.equal(status, 200);
  assert.deepEqual({ jobs: data.jobs, scannedAt: data.scannedAt, stale: data.stale, scanning: data.scanning, canForce: data.canForce }, { jobs: [], scannedAt: null, stale: true, scanning: false, canForce: false });
  assert.deepEqual(data.fields[0], ['chips', 'שבבים']);
  assert.ok(data.levels.length && data.areas.length);
});

test('a scan fills the list; the list carries no descriptions and no reader internals', async () => {
  const scan = await call('POST', '/api/jobs/scan', {}, A);
  assert.equal(scan.status, 200);
  const { data } = await call('GET', '/api/jobs', null, B);
  assert.deepEqual(data.jobs.map((j) => j.title), ['RF Engineer 1', 'RF Engineer 2']);
  assert.deepEqual(scan.data.jobs, data.jobs);
  for (const j of data.jobs) { assert.equal('description' in j, false); assert.equal('ref' in j, false); }
  assert.equal(data.jobs[0].snippet, 'Design antennas 1.');
  assert.equal(data.stale, false);
  assert.equal(typeof data.scannedAt, 'number');
  assert.deepEqual(data.companies, { Acme: { logo: null, site: 'https://acme.example/careers' } });
  assert.deepEqual(data.sources, [{ id: 'acme', company: 'Acme', ok: true, everOk: true, generated: false, count: 2, error: null }]);
  assert.equal((await call('GET', '/api/jobs', null, A)).data.canForce, true);
});

test('one job: its description, fetched once when the scan had not brought it', async () => {
  await call('POST', '/api/jobs/scan', {}, A);
  const { data } = await call('GET', '/api/jobs', null, B);
  const [one, two] = data.jobs;
  const a = await call('GET', `/api/jobs/${one.id}`, null, B);
  assert.equal(a.status, 200);
  assert.equal(a.data.description, 'Design antennas 1.');
  assert.equal(a.data.job.title, 'RF Engineer 1');
  assert.deepEqual(detailCalls, []);
  const b = await call('GET', `/api/jobs/${two.id}`, null, B);
  assert.equal(b.data.description, 'Board bring-up for ref-2');
  assert.equal(b.data.job.hasDesc, true);
  const again = await call('GET', `/api/jobs/${two.id}`, null, A);
  assert.equal(again.data.description, 'Board bring-up for ref-2');
  assert.deepEqual(detailCalls, ['ref-2']);
});

test('one job: an unknown id is 404, and a description that cannot be fetched is null, not an error', async () => {
  await call('POST', '/api/jobs/scan', {}, A);
  assert.equal((await call('GET', '/api/jobs/0000000000000000', null, B)).status, 404);
  assert.equal((await call('GET', '/api/jobs/..%2Fx', null, B)).status, 404);
  _setJobsDeps({ sources: SOURCES, readers: { stub: { list: READERS.stub.list, detail: async () => { throw new Error('HTTP 500'); } } }, fetch: null, budgetMs: 0 });
  const two = (await call('GET', '/api/jobs', null, B)).data.jobs[1];
  const r = await call('GET', `/api/jobs/${two.id}`, null, B);
  assert.equal(r.status, 200);
  assert.equal(r.data.description, null);
});

test('a friend cannot scan again right after a scan, the owner can', async () => {
  assert.equal((await call('POST', '/api/jobs/scan', {}, B)).status, 200); // nothing yet: anyone may start the first one
  const soon = await call('POST', '/api/jobs/scan', {}, B);
  assert.equal(soon.status, 429);
  assert.equal(soon.data.code, 'toosoon');
  assert.equal((await call('POST', '/api/jobs/scan', {}, A)).status, 200);
});

test('a friend can scan once the list is older than six hours', async () => {
  await call('POST', '/api/jobs/scan', {}, A);
  const root = getStore();
  const snap = await loadSnapshot(root);
  await saveScan(root, { snapshot: { ...snap, scannedAt: Date.now() - 7 * 3600000 }, desc: {} });
  assert.equal((await call('POST', '/api/jobs/scan', {}, B)).status, 200);
});

test('while a scan holds the lock a second one is refused and nothing is written', async () => {
  await call('POST', '/api/jobs/scan', {}, A);
  const before = (await call('GET', '/api/jobs', null, A)).data.scannedAt;
  assert.equal(await tryLock(getStore(), Date.now()), true);
  listed = [job('9')];
  const busy = await call('POST', '/api/jobs/scan', {}, A);
  assert.equal(busy.status, 409);
  assert.equal(busy.data.code, 'busy');
  const now = (await call('GET', '/api/jobs', null, A)).data;
  assert.equal(now.scannedAt, before);
  assert.equal(now.scanning, true);
  assert.deepEqual((await call('GET', '/api/cron/jobs', null, null, { authorization: 'Bearer cron-test-secret' })).data, { ok: false, busy: true });
  await unlock(getStore());
});

test('the lock is released after a scan, also when the scan throws', async () => {
  _setJobsDeps({ sources: SOURCES, readers: READERS, fetch: null, budgetMs: 0, runScan: async () => { throw new Error('boom'); } });
  assert.equal((await call('POST', '/api/jobs/scan', {}, A)).status, 500);
  _setJobsDeps({ sources: SOURCES, readers: READERS, fetch: null, budgetMs: 0 });
  assert.equal((await call('POST', '/api/jobs/scan', {}, A)).status, 200);
});

test('a scan that cannot read what is stored fails and writes nothing', async () => {
  await call('POST', '/api/jobs/scan', {}, A);
  const scope = getStore().shared('jobs');
  const real = scope.getFile;
  scope.getFile = async (name) => { if (name === 'snapshot' || name === 'desc') throw new Error('db down'); return real.call(scope, name); };
  try { assert.equal((await call('POST', '/api/jobs/scan', {}, A)).status, 500); } finally { scope.getFile = real; }
  assert.equal((await call('GET', '/api/jobs', null, A)).data.jobs.length, 2);
  assert.equal((await call('POST', '/api/jobs/scan', {}, A)).status, 200); // and the lock was released
});

// The daily scan is a Vercel Schedule, not a Cron Job: a schedule keeps a history of its runs that can be read later
// (`vercel schedules executions list jobs-daily`), a cron job on the Hobby plan leaves a log line for one hour.
test('the deployed app triggers the scan once a day, from one place only', () => {
  const cfg = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const daily = Object.values(cfg.schedules || {}).filter((s) => s.path === '/api/cron/jobs');
  assert.equal(daily.length, 1, 'one schedule calls the scan');
  assert.match(daily[0].schedule, /^\d+ \d+ \* \* \*$/, 'once a day');
  assert.equal(daily[0].requestMethod, 'GET', 'the route answers GET');
  assert.equal((cfg.crons || []).filter((c) => c.path === '/api/cron/jobs').length, 0, 'not also a cron job: that would scan twice a day');
});

test('the daily cron needs its secret, then scans', async () => {
  assert.equal((await call('GET', '/api/cron/jobs')).status, 401);
  assert.equal((await call('GET', '/api/cron/jobs', null, null, { authorization: 'Bearer wrong' })).status, 401);
  const lines = [];
  const realLog = console.log;
  console.log = (...a) => lines.push(a.join(' '));
  let r;
  try { r = await call('GET', '/api/cron/jobs', null, null, { authorization: 'Bearer cron-test-secret' }); } finally { console.log = realLog; }
  const { seconds, ...rest } = r.data;
  assert.deepEqual(rest, { ok: true, jobs: 2, sourcesOk: 1, sourcesFailed: 0 });
  assert.ok(Number.isInteger(seconds) && seconds >= 0);
  // The run leaves its result in the function log: the hosted request log shows only "200".
  assert.deepEqual(lines.filter((l) => l.startsWith('[cron/jobs] ')), [`[cron/jobs] ${JSON.stringify(r.data)}`]);
  assert.equal((await call('GET', '/api/jobs', null, B)).data.jobs.length, 2);
});
