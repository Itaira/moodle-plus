// Shared summaries per course (lib/sums.js, docs/summaries.md): only people in the course see them; files arrive in pieces.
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
process.env.SESSION_SECRET = 'sums-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-sums-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { sessionCookie } = await import('../lib/auth.js');
const { handleApi, getStore, _setSumsBudget } = await import('../lib/app.js');
const { sniffSummary, PART, cleanTitle } = await import('../lib/sums.js');
const A = moodleUid(TAU_BASE, 7); // the owner
const B = moodleUid(TAU_BASE, 8); // a friend
process.env.OWNER_MOODLE_UID = A;
const cookieOf = (uid) => sessionCookie(uid, false).split(';')[0];
const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

let app;
let base;
async function call(method, p, body, uid, raw = false) {
  const res = await realFetch(`${base}${p}`, {
    method,
    headers: { 'x-mo': '1', ...(body && !raw ? { 'content-type': 'application/json' } : {}), ...(uid ? { cookie: cookieOf(uid) } : {}) },
    body: body ? (raw ? body : JSON.stringify(body)) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
/** The browser's way: start, then the pieces in order. */
async function share(uid, cid, buf, name = 'סיכום.pdf', title = '') {
  const start = await call('POST', `/api/courses/${cid}/sums`, { name, title, size: buf.length }, uid);
  if (start.status !== 200) return start;
  let last;
  for (let i = 0; i < start.data.parts; i++) {
    last = await call('PUT', `/api/courses/${cid}/sums/${start.data.id}/${i}`, buf.subarray(i * start.data.part, (i + 1) * start.data.part), uid, true);
    if (last.status !== 200) return last;
  }
  return last;
}
const PDF = (n) => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(n - 9, 0x41)]);

before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  for (const t of [DEMO_TOKEN, DEMO_TOKEN_2]) assert.equal((await call('POST', '/api/signin', { token: t })).status, 200);
});
after(() => { globalThis.fetch = realFetch; app.close(); });

test('sniffSummary: PDFs, pictures and Office files by their bytes; never HTML or SVG', () => {
  assert.equal(sniffSummary(PDF(20)).kind, 'pdf');
  assert.equal(sniffSummary(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2])).kind, 'image');
  assert.equal(sniffSummary(Buffer.from('PK\x03\x04rest', 'latin1'), 'a.docx').ext, 'docx');
  assert.equal(sniffSummary(Buffer.from('PK\x03\x04rest', 'latin1'), 'a.zip'), null);
  for (const bad of ['<!doctype html><script>1</script>', '<svg xmlns="http://www.w3.org/2000/svg"/>', 'plain']) assert.equal(sniffSummary(Buffer.from(bad), 'x.pdf'), null);
  assert.equal(cleanTitle('', 'הרצאה 3 - סיכום.pdf'), 'הרצאה 3 - סיכום');
});

test('a summary in several pieces: everyone in the course sees it and gets the same bytes back', async () => {
  const st = (await call('GET', '/api/state', null, A)).data;
  const cid = st.courses[0].id;
  assert.ok((await call('GET', '/api/state', null, B)).data.courses.some((c) => c.id === cid), 'both are in the course');
  const buf = PDF(PART * 2 + 1234);
  const r = await share(A, cid, buf, 'סיכום הרצאות.pdf', '  סיכום   כל ההרצאות ');
  assert.equal(r.status, 200);
  assert.equal(r.data.done, true);
  assert.equal(r.data.sum.title, 'סיכום כל ההרצאות');
  const list = (await call('GET', `/api/courses/${cid}/sums`, null, B)).data;
  assert.equal(list.sums.length, 1);
  assert.equal(list.sums[0].by, 'נועם ישראלי');
  assert.equal(list.sums[0].mine, false);
  assert.equal(list.sums[0].canDelete, false);
  assert.equal(list.used, buf.length);
  const got = await realFetch(`${base}/api/courses/${cid}/sums/${r.data.sum.id}`, { headers: { cookie: cookieOf(B) } });
  assert.equal(got.status, 200);
  assert.equal(got.headers.get('content-type'), 'application/pdf');
  assert.match(got.headers.get('content-security-policy'), /sandbox/);
  assert.ok(Buffer.from(await got.arrayBuffer()).equals(buf));
  // Not your own: only its sharer or the owner may delete it.
  assert.equal((await call('DELETE', `/api/courses/${cid}/sums/${r.data.sum.id}`, null, B)).status, 403);
  assert.equal((await call('DELETE', `/api/courses/${cid}/sums/${r.data.sum.id}`, null, A)).status, 200);
  assert.equal((await call('GET', `/api/courses/${cid}/sums`, null, B)).data.sums.length, 0);
});

test('only for your own courses; a bad file, a wrong piece and a full space are refused', async () => {
  const cid = (await call('GET', '/api/state', null, A)).data.courses[0].id;
  assert.equal((await call('GET', '/api/courses/999999/sums', null, A)).status, 404);
  assert.equal((await call('POST', '/api/courses/999999/sums', { name: 'a.pdf', size: 100 }, A)).status, 404);
  assert.equal((await call('GET', `/api/courses/${cid}/sums`)).status, 401);
  // HTML dressed as a PDF: refused at the first piece, and nothing is left behind.
  const html = Buffer.from('<!doctype html><script>alert(1)</script>');
  assert.equal((await share(A, cid, html, 'evil.pdf')).status, 415);
  assert.equal((await call('GET', `/api/courses/${cid}/sums`, null, A)).data.used, 0);
  // Someone else cannot add pieces to your upload, and pieces must come in order.
  const start = await call('POST', `/api/courses/${cid}/sums`, { name: 'a.pdf', size: PART + 10 }, A);
  assert.equal((await call('PUT', `/api/courses/${cid}/sums/${start.data.id}/0`, PDF(PART), B, true)).status, 404);
  assert.equal((await call('PUT', `/api/courses/${cid}/sums/${start.data.id}/1`, PDF(10), A, true)).status, 409);
  assert.equal((await call('PUT', `/api/courses/${cid}/sums/${start.data.id}/0`, PDF(PART - 1), A, true)).status, 400, 'a short piece');
  // Too big, and no room left.
  assert.equal((await call('POST', `/api/courses/${cid}/sums`, { name: 'big.pdf', size: 30_000_000 }, A)).status, 413);
  _setSumsBudget(1000);
  assert.equal((await call('POST', `/api/courses/${cid}/sums`, { name: 'a.pdf', size: 2000 }, A)).status, 507);
  _setSumsBudget(null);
  // An upload left half way for over an hour is removed when the list is next read.
  const box = getStore().shared('sums');
  const left = await call('POST', `/api/courses/${cid}/sums`, { name: 'b.pdf', size: 50 }, A);
  await box.logAdd(left.data.id, { ...(await box.logGet(left.data.id)), at: Date.now() - 2 * 3600_000 });
  await call('GET', `/api/courses/${cid}/sums`, null, A);
  assert.equal(await box.logGet(left.data.id), null);
});
