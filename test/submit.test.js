// Handing in homework from the app (routes in lib/app.js, docs/submit.md), against the fake Moodle.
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
process.env.SESSION_SECRET = 'submit-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-submit-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { sessionCookie } = await import('../lib/auth.js');
const { submitRules } = await import('../lib/moodle.js');
const { handleApi } = await import('../lib/app.js');

const A = moodleUid(TAU_BASE, 7);
const B = moodleUid(TAU_BASE, 8);
const cookieOf = (uid) => sessionCookie(uid, false).split(';')[0];
const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

let app; let base;
async function call(method, p, body, uid = A) {
  const res = await realFetch(`${base}${p}`, { method, headers: { 'x-mo': '1', cookie: cookieOf(uid), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
}
async function put(aid, name, bytes, item = 0, uid = A) {
  const res = await realFetch(`${base}/api/assign/${aid}/files?name=${encodeURIComponent(name)}${item ? `&item=${item}` : ''}`, { method: 'POST', headers: { 'x-mo': '1', cookie: cookieOf(uid), 'content-type': 'application/pdf' }, body: bytes });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const PDF = (s) => Buffer.from(`%PDF-1.4 ${s}`);
before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  for (const t of [DEMO_TOKEN, DEMO_TOKEN_2]) assert.equal((await call('POST', '/api/signin', { token: t }, null)).status, 200);
});
after(() => app.close());

test('submitRules reads files, types, text, drafts and the statement', () => {
  const r = submitRules({ submissiondrafts: 1, requiresubmissionstatement: 0, configs: [
    { plugin: 'file', subtype: 'assignsubmission', name: 'enabled', value: '1' }, { plugin: 'file', subtype: 'assignsubmission', name: 'maxfilesubmissions', value: '3' },
    { plugin: 'file', subtype: 'assignsubmission', name: 'filetypeslist', value: '.pdf,.docx' }, { plugin: 'comments', subtype: 'assignsubmission', name: 'enabled', value: '1' }] });
  assert.deepEqual([r.file, r.maxFiles, r.types, r.text, r.drafts, r.statement], [true, 3, '.pdf,.docx', false, true, false]);
});

test('the homework sheet itself: its attached file on the task and on its row in the materials, opened through /api/file', async () => {
  const st = (await call('GET', '/api/state')).data;
  const t = st.tasks.find((x) => x.id === 'assign-1');
  assert.deepEqual(t.files.map((f) => f.filename), ['תרגיל בית 3.txt']);
  assert.match(t.files[0].fileurl, /mod_assign\/introattachment/);
  const contents = st.moodle.contents || (await call('GET', '/api/contents')).data.contents;
  const mod = Object.values(contents).flat().flatMap((s) => s.modules).find((m) => m.modname === 'assign' && m.id === t.cmid);
  assert.deepEqual(mod.files, t.files, 'the materials row opens the same file, not Moodle');
  assert.deepEqual(st.tasks.find((x) => x.id === 'assign-6').files, [], 'no attachment: nothing to open');
  const res = await realFetch(`${base}/api/file?url=${encodeURIComponent(t.files[0].fileurl)}&name=x.txt`, { headers: { 'x-mo': '1', cookie: cookieOf(A) } });
  assert.equal(res.status, 200);
});

test('one PDF, handed in: upload, save, and the task shows as submitted', async () => {
  const st = await call('GET', '/api/assign/1');
  assert.equal(st.status, 200);
  assert.equal(st.data.submission.status, 'new');
  assert.equal(st.data.rules.types, '.pdf');
  assert.equal((await put(1, 'virus.exe', PDF('x'))).status, 400, 'only the types the assignment takes');
  const up = await put(1, 'פתרון שלי.pdf', PDF('mine'));
  assert.equal(up.status, 200, JSON.stringify(up.data));
  const done = await call('POST', '/api/assign/1/save', { itemid: up.data.itemid });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.equal(done.data.submission.status, 'submitted');
  assert.deepEqual(done.data.submission.files.map((f) => f.filename), ['פתרון שלי.pdf']);
  assert.equal(done.data.state.tasks.find((t) => t.id === 'assign-1').submitted, true);
  assert.equal(done.data.state.tasks.find((t) => t.id === 'assign-1').done, true);
});

test('a draft is handed in only with "final", and only with the statement accepted', async () => {
  const up = await put(3, 'hw4.pdf', PDF('draft'));
  const d = await call('POST', '/api/assign/3/save', { itemid: up.data.itemid });
  assert.equal(d.data.submission.status, 'draft');
  assert.equal((await call('POST', '/api/assign/3/save', { final: true })).status, 400, 'statement not accepted');
  const f = await call('POST', '/api/assign/3/save', { final: true, accept: true });
  assert.equal(f.status, 200, JSON.stringify(f.data));
  assert.equal(f.data.submission.status, 'submitted');
  assert.deepEqual(f.data.submission.files.map((x) => x.filename), ['hw4.pdf'], 'saving without new files kept the draft\'s file');
});

test('a second file joins the one already handed in when it is kept; text goes along; Moodle\'s refusal is shown', async () => {
  const one = await put(2, 'a.pdf', PDF('a'));
  await call('POST', '/api/assign/2/save', { itemid: one.data.itemid, text: 'שאלה 1 <b>בכתב</b>' });
  const two = await put(2, 'b.pdf', PDF('b'));
  const r = await call('POST', '/api/assign/2/save', { itemid: two.data.itemid, keep: ['a.pdf'] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data.submission.files.map((f) => f.filename).sort(), ['a.pdf', 'b.pdf']);
  assert.equal(r.data.submission.text, 'שאלה 1 <b>בכתב</b>', 'sent escaped, shown as typed');
  const three = await put(2, 'c.pdf', PDF('c'));
  const over = await call('POST', '/api/assign/2/save', { itemid: three.data.itemid, keep: ['a.pdf', 'b.pdf'] });
  assert.equal(over.status, 422);
  assert.match(over.data.error, /up to 2 files/);
});

test('only one\'s own assignments, by number', async () => {
  assert.equal((await call('GET', '/api/assign/999')).status, 404);
  assert.equal((await call('GET', '/api/assign/..%2F1')).status, 404);
  assert.equal((await call('GET', '/api/assign/1', null, B)).data.submission.status, 'new', 'B\'s own submission, not A\'s');
});
