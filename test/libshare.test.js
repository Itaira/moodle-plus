// Sharing library bookings with friends (docs/library-share.md): who sees what, one-time vs. permanent, ending a share.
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
process.env.SESSION_SECRET = 'share-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-share-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { sessionCookie } = await import('../lib/auth.js');
const { shareItems, overlaps } = await import('../lib/libshare.js');
const { localDate } = await import('../lib/library.js');
const { handleApi, getStore, _resetShares, _resetConvos, _resetZoom } = await import('../lib/app.js');

const A = moodleUid(TAU_BASE, 7); // "נועם ישראלי", who shares
const B = moodleUid(TAU_BASE, 8); // "מאיה כהן", the friend
const C = moodleUid(TAU_BASE, 9); // someone else in the app
const cookieOf = (uid) => sessionCookie(uid, false).split(';')[0];
const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

let app;
let base;
async function call(method, p, body, uid) {
  const res = await realFetch(`${base}${p}`, {
    method,
    headers: { 'x-mo': '1', ...(body ? { 'content-type': 'application/json' } : {}), ...(uid ? { cookie: cookieOf(uid) } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const state = async (uid) => (await call('GET', '/api/state', null, uid)).data;
const day = (n) => localDate(Date.now() + n * 86400_000);
const D1 = day(2);
const D2 = day(4);
const bookingsOf = () => [
  { id: 'b1', ruleId: null, date: D1, start: '18:00', end: '21:00', rooms: [28, 29], status: 'booked', roomId: 29, ref: 'REF-SECRET', bookedEnd: '21:00', blocked: false },
  { id: 'b2', ruleId: 'r1', date: D2, start: '10:00', end: '12:00', rooms: [125, 126, 127, 128], status: 'waiting' },
  { id: 'b3', ruleId: null, date: day(-3), start: '10:00', end: '12:00', rooms: [28], status: 'booked', roomId: 28, ref: 'OLD' },
  { id: 'b4', ruleId: null, date: day(5), start: '10:00', end: '12:00', rooms: [28], status: 'failed' },
];
const setBookings = (uid, bookings) => getStore().forUser(uid).update((s) => { s.user.library = { rules: [{ id: 'r1', day: 3, start: '10:00', end: '12:00', rooms: [125], active: true }], bookings, news: [] }; });

before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  for (const t of [DEMO_TOKEN, DEMO_TOKEN_2]) assert.equal((await call('POST', '/api/signin', { token: t })).status, 200);
  await getStore().putUser(C, { name: 'גיל לוי' });
});
after(() => { globalThis.fetch = realFetch; app.close(); });
beforeEach(async () => {
  _resetShares();
  _resetConvos();
  for (const box of ['libshares', 'libreqs', 'convos']) for (const e of await getStore().shared(box).logList()) await getStore().shared(box).logDel(e.id);
  await setBookings(A, bookingsOf());
  await setBookings(B, []);
});

test('shareItems: only what is coming and live; a friend sees day, hours and room, never the reference', () => {
  const items = shareItems({ bookings: bookingsOf() });
  assert.deepEqual(items, [
    { date: D1, start: '18:00', end: '21:00', room: 29, want: [] },
    { date: D2, start: '10:00', end: '12:00', room: null, want: [125, 126, 127] },
  ]);
  assert.ok(!JSON.stringify(items).includes('REF'), 'the library reference never leaves');
  const blocked = shareItems({ bookings: [{ date: D1, start: '18:00', end: '21:00', status: 'booked', roomId: 29, ref: 'x', bookedEnd: '19:00', blocked: true }] });
  assert.equal(blocked[0].end, '19:00', 'a booking that could not be extended shows where it really ends');
  assert.ok(overlaps({ date: D1, start: '18:00', end: '21:00' }, { date: D1, start: '20:00', end: '21:00' }));
  assert.ok(!overlaps({ date: D1, start: '18:00', end: '20:00' }, { date: D1, start: '20:00', end: '21:00' }), 'back to back is not a clash');
});

const chatOf = async (uid) => {
  const convos = (await call('GET', '/api/convos', null, uid)).data.convos;
  return convos.length ? (await call('GET', `/api/convos/${convos[0].id}/chat`, null, uid)).data.messages : [];
};

test('one request; nothing is shared until the friend approves; then both see each other', async () => {
  await setBookings(B, [{ id: 'c1', date: D1, start: '19:00', end: '21:00', rooms: [28], status: 'waiting' }]);
  const r = await call('POST', '/api/library/requests', { to: B }, A);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.libShares.asked.map((x) => [x.to, x.toName]), [[B, 'מאיה כהן']]);
  assert.equal(r.data.libShares.friends.length, 0, 'nothing shared yet');
  const sb = await state(B);
  assert.deepEqual(sb.libShares.asks.map((x) => [x.from, x.fromName]), [[A, 'נועם ישראלי']]);
  assert.equal(sb.libShares.friends.length, 0, 'B sees nothing of A before saying yes');
  assert.equal((await state(C)).libShares.asks.length, 0);
  // The request is a card in their chat, from A, with the request's id.
  const msgs = await chatOf(B);
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].uid, A);
  assert.deepEqual(msgs[0].card, { type: 'libshare', req: sb.libShares.asks[0].id });
  // Only B can approve.
  assert.equal((await call('POST', `/api/library/requests/${sb.libShares.asks[0].id}/approve`, null, A)).status, 404);
  assert.equal((await call('POST', `/api/library/requests/${sb.libShares.asks[0].id}/approve`, null, C)).status, 404);
  const yes = await call('POST', `/api/library/requests/${sb.libShares.asks[0].id}/approve`, null, B);
  assert.equal(yes.status, 200);
  assert.deepEqual(yes.data.libShares.friends.map((f) => [f.uid, f.name, f.items.length]), [[A, 'נועם ישראלי', 2]]);
  assert.equal(yes.data.libShares.asks.length, 0);
  const sa = await state(A);
  assert.deepEqual(sa.libShares.friends.map((f) => [f.uid, f.name, f.items.length, f.askedByMe]), [[B, 'מאיה כהן', 1, true]]);
  assert.equal(sa.libShares.asked.length, 0);
  assert.equal((await state(C)).libShares.friends.length, 0, 'someone else sees nothing');
  const after = await chatOf(A);
  assert.equal(after.length, 2);
  assert.equal(after.at(-1).uid, B);
  assert.match(after.at(-1).text, /אישרתי/);
  assert.equal((await call('POST', '/api/library/requests', { to: A }, B)).data.code, 'already');
  // Live: a new booking of A's shows up for B.
  await setBookings(A, [...bookingsOf(), { id: 'b5', date: day(6), start: '12:00', end: '13:00', rooms: [23], status: 'waiting' }]);
  _resetShares();
  assert.equal((await state(B)).libShares.friends[0].items.length, 3);
});

test('asking someone who already asked you shares at once', async () => {
  await call('POST', '/api/library/requests', { to: A }, B);
  const r = await call('POST', '/api/library/requests', { to: B }, A);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.libShares.friends.map((f) => f.uid), [B]);
  assert.equal((await state(B)).libShares.asked.length, 0);
});

test('either of the two stops it, for both; nobody else can', async () => {
  const id = (await call('POST', '/api/library/requests', { to: B }, A)).data.libShares.asked[0].id;
  await call('POST', `/api/library/requests/${id}/approve`, null, B);
  const pair = (await state(A)).libShares.friends[0].id;
  assert.equal((await call('DELETE', `/api/library/shares/${pair}`, null, C)).status, 404);
  const gone = await call('DELETE', `/api/library/shares/${pair}`, null, B);
  assert.equal(gone.status, 200);
  assert.equal(gone.data.libShares.friends.length, 0);
  _resetShares();
  assert.equal((await state(A)).libShares.friends.length, 0);
});

test('a request can be withdrawn or turned down; asking again at once is refused', async () => {
  const id = (await call('POST', '/api/library/requests', { to: A }, B)).data.libShares.asked[0].id;
  assert.equal((await call('POST', '/api/library/requests', { to: A }, B)).data.code, 'asked', 'no spamming a friend');
  assert.equal((await call('DELETE', `/api/library/requests/${id}`, null, C)).status, 404);
  const no = await call('DELETE', `/api/library/requests/${id}`, null, A);
  assert.equal(no.status, 200);
  assert.equal(no.data.libShares.asks.length, 0);
  assert.equal((await state(B)).libShares.asked.length, 0);
  assert.equal((await call('POST', `/api/library/requests/${id}/approve`, null, A)).status, 404, 'a request that is gone cannot be approved');
});

test('what is refused: yourself, someone not in the app, signed out', async () => {
  assert.equal((await call('POST', '/api/library/requests', { to: A }, A)).data.code, 'badto');
  assert.equal((await call('POST', '/api/library/requests', { to: moodleUid(TAU_BASE, 99) }, A)).data.code, 'badto');
  assert.equal((await call('POST', '/api/library/requests', { to: B })).status, 401);
});

test('a one-way share from the first version becomes a request from the one who shared', async () => {
  await getStore().shared('libshares').logAdd('00000000000000001', { id: '00000000000000001', from: A, fromName: 'נועם ישראלי', to: B, toName: 'מאיה כהן', mode: 'always', at: Date.now() });
  _resetShares();
  const sb = await state(B);
  assert.equal(sb.libShares.friends.length, 0, 'not shared both ways without B');
  assert.deepEqual(sb.libShares.asks.map((x) => x.from), [A]);
  assert.equal((await getStore().shared('libshares').logList()).length, 0);
});

// Zoom links added to a course, shared with everyone who has it (docs/zoom.md); here because this file runs a server with
// people. A and B are both in the demo courses; C has no Moodle data.
test('a Zoom link added to a course: everyone in the course sees it; only the one who added it can change it', async () => {
  _resetZoom();
  for (const e of await getStore().shared('zoomlinks').logList()) await getStore().shared('zoomlinks').logDel(e.id);
  const cid = (await state(A)).courses[0].id;
  assert.ok((await state(B)).courses.some((c) => c.id === cid), 'B has the course too');
  assert.equal((await call('POST', `/api/courses/${cid}/zoom`, { url: 'https://example.com/j/1', role: 'lecture' }, A)).data.code, 'badurl');
  assert.equal((await call('POST', '/api/courses/999999/zoom', { url: 'https://tau-ac-il.zoom.us/j/81234567890', role: 'lecture' }, A)).status, 404, 'not a course of yours');
  const add = await call('POST', `/api/courses/${cid}/zoom`, { url: 'https://tau-ac-il.zoom.us/j/81234567890?pwd=x', role: 'tutorial', who: '  דנה   שפירא ' }, A);
  assert.equal(add.status, 200);
  const z = add.data.zoomShared[cid][0];
  assert.deepEqual([z.role, z.who, z.by, z.mine, z.canEdit], ['tutorial', 'דנה שפירא', 'נועם ישראלי', true, true]);
  const seen = (await state(B)).zoomShared[cid];
  assert.deepEqual(seen.map((x) => [x.url, x.by, x.mine, x.canEdit]), [['https://tau-ac-il.zoom.us/j/81234567890?pwd=x', 'נועם ישראלי', false, false]], 'B sees it, as added by A');
  assert.deepEqual((await state(C)).zoomShared, {}, 'someone without the course sees none');
  assert.equal((await call('PUT', `/api/courses/${cid}/zoom/${z.id}`, { url: z.url, role: 'office' }, B)).status, 403);
  assert.equal((await call('DELETE', `/api/courses/${cid}/zoom/${z.id}`, null, B)).status, 403);
  const ch = await call('PUT', `/api/courses/${cid}/zoom/${z.id}`, { url: z.url, role: 'office', who: '' }, A);
  assert.deepEqual([ch.data.zoomShared[cid][0].role, ch.data.zoomShared[cid][0].who], ['office', null]);
  assert.deepEqual((await call('DELETE', `/api/courses/${cid}/zoom/${z.id}`, null, A)).data.zoomShared[cid], undefined);
});

test('pasting a whole list of Zoom links into a course: all shared with labels; again: none twice, and refreshed', async () => {
  _resetZoom();
  for (const e of await getStore().shared('zoomlinks').logList()) await getStore().shared('zoomlinks').logDel(e.id);
  const cid = (await state(A)).courses[1].id;
  const text = (await import('node:fs')).readFileSync(new URL('./fixtures/zoom-paste-complex.txt', import.meta.url), 'utf8');
  const r = await call('POST', `/api/courses/${cid}/zoom`, { text, role: 'auto' }, A);
  assert.equal(r.status, 200);
  assert.equal(r.data.zoomAdded, 12);
  const saved = r.data.zoomShared[cid];
  assert.ok(saved.every((z) => z.url.startsWith('https://zoom.us/j/')), 'expiring Moodle-Zoom links are kept as the meeting\'s own link');
  assert.equal(saved.find((z) => z.url.endsWith('90000942561')).label, 'פונקציות מרוכבות - תרגולים של מייק');
  assert.equal((await state(B)).zoomShared[cid].length, 12, 'the whole class has them');
  const again = await call('POST', `/api/courses/${cid}/zoom`, { text: text.replace('תרגולים של מייק', 'הרצאות של מייק'), role: 'auto' }, B);
  assert.deepEqual([again.data.zoomAdded, again.data.zoomUpdated], [0, 12], 'pasted again (by anyone): nothing twice, and what it says is refreshed');
  assert.equal(again.data.zoomShared[cid].find((z) => z.url.endsWith('90000942561')).role, 'lecture');
  assert.equal((await call('POST', `/api/courses/${cid}/zoom`, { text: 'אין כאן קישור' }, A)).data.code, 'nolinks');
  const one = await call('POST', `/api/courses/${cid}/zoom`, { text: 'https://tau-ac-il.zoom.us/j/11122233344', role: 'office', who: 'גיל' }, A);
  const z = one.data.zoomShared[cid].find((x) => x.url.endsWith('11122233344'));
  assert.deepEqual([z.role, z.who], ['office', 'גיל'], 'one link: the form\'s choice counts');
});

test('links built into the app (lib/zoom-seed.js) reach everyone with the course, by its name; nobody else', async () => {
  _resetZoom();
  for (const e of await getStore().shared('zoomlinks').logList()) await getStore().shared('zoomlinks').logDel(e.id);
  const sa = await state(A);
  const complex = sa.courses.find((c) => /מרוכבות/.test(c.fullname));
  const other = sa.courses.find((c) => /מעגלים/.test(c.fullname));
  const z = sa.zoomShared[complex.id];
  assert.equal(z.length, 12);
  assert.ok(z.every((x) => x.seed && !x.canEdit && x.url.startsWith('https://zoom.us/j/') && !x.url.includes('token')));
  assert.deepEqual(z.filter((x) => x.role === 'lecture').map((x) => x.who).sort(), ['עוז', 'דני', 'בוריס'].sort());
  assert.equal(sa.zoomShared[other.id], undefined, 'a course with none built in has none');
  assert.equal((await state(B)).zoomShared[complex.id].length, 12, 'the whole class has them');
  assert.deepEqual((await state(C)).zoomShared, {}, 'not without the course');
  // Someone adds one of the same meetings: one row, theirs.
  const r = await call('POST', `/api/courses/${complex.id}/zoom`, { text: 'הרצאות - דני: https://zoom.us/j/90000418916' }, A);
  const rows = r.data.zoomShared[complex.id].filter((x) => x.url.endsWith('90000418916'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].mine, true);
});
