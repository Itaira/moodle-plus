// Private chats (docs/social.md "Private chats"): only members see a conversation, its messages and its files.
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
process.env.SESSION_SECRET = 'conv-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-conv-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { sessionCookie } = await import('../lib/auth.js');
const { sniffMedia, newId, MEDIA_MAX, roomOverflow, quoteOf, mediaMeta } = await import('../lib/chat.js');
const { handleApi, getStore, _resetChat, _resetConvos } = await import('../lib/app.js');

const A = moodleUid(TAU_BASE, 7); // the owner, "נועם ישראלי"
const B = moodleUid(TAU_BASE, 8); // a friend, "מאיה כהן"
process.env.OWNER_MOODLE_UID = A;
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
const upload = async (uid, bytes, query = '', type = 'application/octet-stream', caption = '') => {
  const res = await realFetch(`${base}/api/chat/media${query}`, { method: 'POST', headers: { 'x-mo': '1', cookie: cookieOf(uid), 'content-type': type, ...(caption ? { 'x-caption': encodeURIComponent(caption) } : {}) }, body: bytes });
  return { status: res.status, data: await res.json().catch(() => null) };
};
const say = async (uid, text, extra = {}) => (await call('POST', '/api/chat', { text, ...extra }, uid)).data.message;
const room = async (uid, q = '') => (await call('GET', `/api/chat${q}`, null, uid)).data;

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png-body')]);
const C = moodleUid(TAU_BASE, 9); // someone else in the app, not in the conversation
const up = async (uid, p, bytes) => {
  const res = await realFetch(`${base}${p}`, { method: 'POST', headers: { 'x-mo': '1', cookie: cookieOf(uid), 'content-type': 'application/octet-stream' }, body: bytes });
  return { status: res.status, data: await res.json().catch(() => null) };
};

before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  for (const t of [DEMO_TOKEN, DEMO_TOKEN_2]) assert.equal((await call('POST', '/api/signin', { token: t })).status, 200);
  await getStore().putUser(C, { name: 'גיל לוי' });
});
after(() => { globalThis.fetch = realFetch; app.close(); });
beforeEach(() => { _resetChat(); _resetConvos(); });

test('people: everyone with a name but yourself; signed out gets nothing', async () => {
  const r = await call('GET', '/api/people', null, A);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.people.map((x) => x.uid).sort(), [B, C].sort());
  assert.equal((await call('GET', '/api/people')).status, 401);
});

test('a chat of two: only its members read, write, or know it exists', async () => {
  const made = await call('POST', '/api/convos', { members: [B] }, A);
  assert.equal(made.status, 200);
  const cid = made.data.convo.id;
  assert.deepEqual(made.data.convo.members.map((m) => m.uid), [A, B]);
  // The same two people get the same chat back, whoever starts it.
  assert.equal((await call('POST', '/api/convos', { members: [A] }, B)).data.convo.id, cid);
  const sent = await call('POST', `/api/convos/${cid}/chat`, { text: 'היי מאיה' }, A);
  assert.equal(sent.status, 200);
  assert.equal(sent.data.message.name, 'נועם ישראלי');
  const read = await call('GET', `/api/convos/${cid}/chat`, null, B);
  assert.deepEqual(read.data.messages.map((m) => m.text), ['היי מאיה']);
  // B's list shows it with the last message; C's list does not, and every route answers C with the same 404.
  const listB = (await call('GET', '/api/convos', null, B)).data.convos;
  assert.equal(listB[0].id, cid);
  assert.equal(listB[0].last.text, 'היי מאיה');
  assert.deepEqual((await call('GET', '/api/convos', null, C)).data.convos, []);
  for (const [m, p, body] of [['GET', `/api/convos/${cid}/chat`], ['POST', `/api/convos/${cid}/chat`, { text: 'x' }], ['PUT', `/api/convos/${cid}`, { title: 'x' }], ['DELETE', `/api/convos/${cid}`], ['DELETE', `/api/convos/${cid}/chat/${sent.data.message.id}`]]) {
    assert.equal((await call(m, p, body, C)).status, 404, `${m} ${p}`);
  }
  // Not in the group room either.
  assert.equal((await call('GET', '/api/chat', null, A)).data.messages.some((m) => m.text === 'היי מאיה'), false);
  // The app state tells B there is something new in that chat.
  const st = (await call('GET', '/api/state', null, B)).data;
  assert.equal(st.social.rooms[cid], sent.data.message.id);
  assert.equal(((await call('GET', '/api/state', null, C)).data.social.rooms || {})[cid], undefined);
});

test('media in a private chat is served only to its members', async () => {
  const cid = (await call('POST', '/api/convos', { members: [B] }, A)).data.convo.id;
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png-body')]);
  const r = await up(A, `/api/convos/${cid}/chat/media`, PNG);
  assert.equal(r.status, 200);
  assert.equal(r.data.message.media.url.startsWith(`/api/convos/${cid}/chat/media/`), true);
  const get = (uid) => realFetch(`${base}${r.data.message.media.url}`, { headers: { cookie: cookieOf(uid) } });
  assert.equal((await get(B)).status, 200);
  assert.equal((await get(C)).status, 404);
  assert.equal((await up(A, `/api/convos/${cid}/chat/media`, Buffer.from('<svg/>'))).status, 400);
});

test('a group chat: a name, adding people, deleting only your own, and the last one out removes it', async () => {
  assert.equal((await call('POST', '/api/convos', { members: ['nosuchuser'] }, A)).status, 400);
  assert.equal((await call('POST', '/api/convos', { members: [] }, A)).status, 400);
  const g = (await call('POST', '/api/convos', { members: [B], title: '  לימוד   למבחן ' }, A)).data.convo;
  assert.equal(g.title, 'לימוד למבחן');
  assert.notEqual(g.id, (await call('POST', '/api/convos', { members: [B] }, A)).data.convo.id, 'a named chat is not the one-to-one chat');
  const added = await call('PUT', `/api/convos/${g.id}`, { add: [C] }, B);
  assert.deepEqual(added.data.convo.members.map((m) => m.uid), [A, B, C]);
  const m = (await call('POST', `/api/convos/${g.id}/chat`, { text: 'שלום לכולם' }, A)).data.message;
  assert.equal((await call('DELETE', `/api/convos/${g.id}/chat/${m.id}`, null, B)).status, 403);
  assert.equal((await call('DELETE', `/api/convos/${g.id}/chat/${m.id}`, null, A)).status, 200);
  assert.deepEqual((await call('GET', `/api/convos/${g.id}/chat`, null, C)).data.messages, []);
  for (const u of [A, B]) assert.equal((await call('DELETE', `/api/convos/${g.id}`, null, u)).status, 200);
  assert.equal((await call('GET', `/api/convos/${g.id}/chat`, null, A)).status, 404, 'A left');
  assert.equal((await call('GET', `/api/convos/${g.id}/chat`, null, C)).status, 200, 'C is still in it');
  assert.equal((await call('DELETE', `/api/convos/${g.id}`, null, C)).status, 200);
  assert.equal((await getStore().shared('convos').logGet(g.id)), null, 'gone from the registry');
});

test('the list of chats: unread counts after what this device has shown, and the group room\'s last message', async () => {
  const cid = (await call('POST', '/api/convos', { members: [B], title: 'ספירה' }, A)).data.convo.id; // a new chat of its own
  const ids = [];
  for (const t of ['אחת', 'שתיים', 'שלוש']) ids.push((await call('POST', `/api/convos/${cid}/chat`, { text: t }, A)).data.message.id);
  const g1 = (await call('POST', '/api/chat', { text: 'לכולם 1' }, A)).data.message.id;
  await call('POST', '/api/chat', { text: 'לכולם 2' }, A);
  const list = async (uid, seen) => (await call('GET', `/api/convos?seen=${encodeURIComponent(JSON.stringify(seen))}`, null, uid)).data;
  let d = await list(B, {});
  assert.equal(d.convos.find((c) => c.id === cid).unread, 3, 'no mark: all of them');
  assert.equal(d.general.last.text, 'לכולם 2');
  assert.equal(d.general.last.name, 'נועם ישראלי');
  assert.equal(d.general.unread, 0, 'no mark for the group room: no count');
  d = await list(B, { [cid]: ids[0], general: g1 });
  assert.equal(d.convos.find((c) => c.id === cid).unread, 2);
  assert.equal(d.general.unread, 1);
  // Your own messages never count, and once you write last there is nothing unread.
  await call('POST', `/api/convos/${cid}/chat`, { text: 'קיבלתי' }, B);
  assert.equal((await list(B, { [cid]: ids[0] })).convos.find((c) => c.id === cid).unread, 0);
  assert.equal((await list(A, { [cid]: ids[2] })).convos.find((c) => c.id === cid).unread, 1);
  assert.equal((await call('GET', '/api/convos?seen=not-json', null, A)).status, 200, 'a bad mark is ignored');
});
