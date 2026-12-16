// The group chat everyone shares (lib/chat.js, routes in lib/app.js, docs/social.md).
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
process.env.SESSION_SECRET = 'chat-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-chat-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { sessionCookie } = await import('../lib/auth.js');
const { sniffMedia, newId, MEDIA_MAX, roomOverflow, quoteOf, mediaMeta } = await import('../lib/chat.js');
const { handleApi, getStore, _resetChat } = await import('../lib/app.js');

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
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('jpeg-body')]);
const GIF = Buffer.from('GIF89a-gif-body');
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBPVP8 ')]);
const M4A = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypM4A '), Buffer.from('audio-body-0123456789')]);
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from('webm-body')]);

before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  for (const t of [DEMO_TOKEN, DEMO_TOKEN_2]) assert.equal((await call('POST', '/api/signin', { token: t })).status, 200);
});
after(() => { globalThis.fetch = realFetch; app.close(); });
beforeEach(() => _resetChat());

test('recognising media by its first bytes, never by what the sender says it is', () => {
  assert.deepEqual(sniffMedia(PNG), { kind: 'image', type: 'image/png' });
  assert.deepEqual(sniffMedia(JPG), { kind: 'image', type: 'image/jpeg' });
  assert.deepEqual(sniffMedia(WEBP), { kind: 'image', type: 'image/webp' });
  assert.deepEqual(sniffMedia(GIF), { kind: 'gif', type: 'image/gif' });
  assert.deepEqual(sniffMedia(M4A), { kind: 'audio', type: 'audio/mp4' });
  assert.deepEqual(sniffMedia(WEBM), { kind: 'audio', type: 'audio/webm' });
  assert.deepEqual(sniffMedia(Buffer.from('OggS-rest')), { kind: 'audio', type: 'audio/ogg' });
  for (const bad of ['<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>', '<!doctype html><script>1</script>', '%PDF-1.7', '', 'plain text']) {
    assert.equal(sniffMedia(Buffer.from(bad)), null, bad.slice(0, 12));
  }
  // The same container holds iPhone photos and videos: those are not recordings.
  for (const brand of ['heic', 'mif1', 'avif', 'qt  ']) assert.equal(sniffMedia(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from(`ftyp${brand}`), Buffer.alloc(8)])), null, brand);
});

test('message ids sort by time', () => {
  const a = newId(1_000_000);
  const b = newId(1_000_001);
  const c = newId(1_800_000_000_000);
  assert.match(a, /^[0-9a-z]{17}$/);
  assert.ok(a < b && b < c);
});

test('the chat needs a session', async () => {
  assert.equal((await call('GET', '/api/chat')).status, 401);
  assert.equal((await call('POST', '/api/chat', { text: 'hi' })).status, 401);
  assert.equal((await realFetch(`${base}/api/chat/media/abcdefgh`)).status, 401);
});

test('everyone is in the same room, and a message carries the sender\'s Moodle name', async () => {
  const m = await say(A, '  שלום לכולם  ', { name: 'מישהו אחר', uid: B, at: 5 });
  assert.equal(m.text, 'שלום לכולם');
  assert.equal(m.uid, A, 'who sent it is the session, not what the request claims');
  assert.equal(m.name, 'נועם ישראלי');
  assert.ok(Math.abs(m.at - Date.now()) < 5000);
  const seenByB = await room(B);
  assert.equal(seenByB.me, B);
  assert.equal(seenByB.canModerate, false);
  assert.deepEqual(seenByB.messages.at(-1), m);
  assert.equal((await room(A)).canModerate, true, 'the owner can remove any message');
  const r = await say(B, 'היי!');
  assert.equal(r.name, 'מאיה כהן');
  assert.deepEqual((await room(A)).messages.slice(-2).map((x) => x.text), ['שלום לכולם', 'היי!']);
});

test('empty and oversized text is refused', async () => {
  for (const text of ['', '   \n ', undefined, 'x'.repeat(2001)]) {
    const r = await call('POST', '/api/chat', { text }, A);
    assert.equal(r.status, 400, String(text).slice(0, 10));
    assert.equal(r.data.code, 'badtext');
  }
  assert.equal((await call('POST', '/api/chat', { text: 'x'.repeat(2000) }, A)).status, 200);
});

test('a reply carries a short quote of what it answers', async () => {
  const first = await say(A, `שאלה ארוכה ${'מאוד '.repeat(60)}`);
  const reply = await say(B, 'תשובה', { replyTo: first.id });
  assert.equal(reply.replyTo.id, first.id);
  assert.equal(reply.replyTo.name, 'נועם ישראלי');
  assert.ok(reply.replyTo.text.length <= 141 && first.text.startsWith(reply.replyTo.text.replace(/…$/, '')));
  assert.equal((await say(B, 'לשום דבר', { replyTo: 'nosuchmessage0000' })).replyTo, null, 'an unknown message is simply not quoted');
  assert.equal((await say(B, 'מוזר', { replyTo: { $ne: 1 } })).replyTo, null);
});

test('reading: the newest 50, older ones on request, and only what is new since a point', async () => {
  const ids = [];
  for (let i = 0; i < 55; i++) { _resetChat(); ids.push((await say(A, `m${i}`)).id); }
  const page = await room(B);
  assert.equal(page.messages.length, 50);
  assert.equal(page.messages.at(-1).id, ids.at(-1));
  assert.equal(page.more, true);
  assert.equal(page.cursor, ids.at(-1));
  const older = await room(B, `?before=${page.messages[0].id}`);
  assert.deepEqual(older.messages.slice(-5).map((m) => m.text), ['m0', 'm1', 'm2', 'm3', 'm4']);
  const since = await room(B, `?after=${ids.at(-3)}`);
  assert.deepEqual(since.messages.map((m) => m.text), ['m53', 'm54']);
  assert.deepEqual((await room(B, `?after=${ids.at(-1)}`)).messages, []);
  assert.equal((await room(B, `?after=${ids.at(-1)}`)).cursor, ids.at(-1), 'nothing new: the point stays where it was');
  assert.equal((await call('GET', '/api/chat?after=../../x', null, B)).status, 400);
});

test('a photo is stored and served to signed-in people only, with a safe type', async () => {
  const r = await upload(A, PNG, '?w=640&h=480', 'text/html', 'תראו');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const m = r.data.message;
  assert.equal(m.text, 'תראו');
  assert.equal(m.media.kind, 'image');
  assert.equal(m.media.type, 'image/png', 'the type comes from the bytes, not from the request');
  assert.deepEqual([m.media.w, m.media.h], [640, 480]);
  assert.match(m.media.url, /^\/api\/chat\/media\/[0-9a-z]{17}$/);
  const got = await realFetch(`${base}${m.media.url}`, { headers: { cookie: cookieOf(B) } });
  assert.equal(got.status, 200);
  assert.equal(got.headers.get('content-type'), 'image/png');
  assert.equal(got.headers.get('x-content-type-options'), 'nosniff');
  assert.match(got.headers.get('content-security-policy'), /sandbox/);
  assert.match(got.headers.get('cache-control'), /private/);
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), PNG);
  assert.equal((await realFetch(`${base}${m.media.url}`)).status, 401);
  assert.equal((await realFetch(`${base}/api/chat/media/00000000000000000`, { headers: { cookie: cookieOf(B) } })).status, 404);
  assert.equal((await realFetch(`${base}/api/chat/media/..%2Fx`, { headers: { cookie: cookieOf(B) } })).status, 404);
});

test('a GIF stays a GIF, and a photo can come without words', async () => {
  const m = (await upload(B, GIF)).data.message;
  assert.equal(m.media.kind, 'gif');
  assert.equal(m.media.type, 'image/gif');
  assert.equal(m.text, '');
});

test('anything that is not a picture or a recording is refused', async () => {
  for (const bad of ['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>', '<!doctype html><script>alert(1)</script>', 'MZ-binary', '']) {
    const r = await upload(A, Buffer.from(bad), '', 'image/png');
    assert.equal(r.status, 400, bad.slice(0, 10));
    assert.equal(r.data.code, 'badmedia');
  }
});

test('a recording keeps its length, and can be fetched in parts (phones ask for ranges)', async () => {
  const m = (await upload(A, M4A, '?dur=7.4')).data.message;
  assert.equal(m.media.kind, 'audio');
  assert.equal(m.media.type, 'audio/mp4');
  assert.equal(m.media.dur, 7.4);
  assert.equal((await upload(A, M4A, '?dur=99999')).data.message.media.dur, 600, 'a length that makes no sense is capped');
  const part = await realFetch(`${base}${m.media.url}`, { headers: { cookie: cookieOf(B), range: 'bytes=0-3' } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), `bytes 0-3/${M4A.length}`);
  assert.equal(part.headers.get('accept-ranges'), 'bytes');
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), M4A.subarray(0, 4));
  const tail = await realFetch(`${base}${m.media.url}`, { headers: { cookie: cookieOf(B), range: 'bytes=10-' } });
  assert.equal(tail.status, 206);
  assert.deepEqual(Buffer.from(await tail.arrayBuffer()), M4A.subarray(10));
  const beyond = await realFetch(`${base}${m.media.url}`, { headers: { cookie: cookieOf(B), range: 'bytes=99999-' } });
  assert.equal(beyond.status, 416);
});

test('a file that is too big is refused', async () => {
  const big = Buffer.concat([JPG, Buffer.alloc(MEDIA_MAX)]);
  const r = await upload(A, big);
  assert.equal(r.status, 413, 'a real answer, not a dropped connection');
  assert.equal((await upload(A, PNG, '', 'image/png', 'x'.repeat(501))).data.code, 'badtext', 'a caption is short');
});

test('deleting: your own yes, someone else\'s no, the owner any; and everyone else finds out', async () => {
  const mine = await say(B, 'אמחק את זה');
  const pic = (await upload(B, PNG)).data.message;
  const owners = await say(A, 'של הבעלים');
  const mark = (await room(A)).cursor;
  assert.equal((await call('DELETE', `/api/chat/${owners.id}`, null, B)).status, 403);
  assert.equal((await call('DELETE', `/api/chat/${mine.id}`, null, B)).status, 200);
  assert.equal((await call('DELETE', `/api/chat/${pic.id}`, null, A)).status, 200, 'the owner removes someone else\'s');
  assert.equal((await call('DELETE', `/api/chat/${mine.id}`, null, B)).status, 404);
  const now = await room(A);
  assert.ok(!now.messages.some((m) => m.id === mine.id || m.id === pic.id));
  assert.ok(now.messages.some((m) => m.id === owners.id));
  assert.equal((await realFetch(`${base}${pic.media.url}`, { headers: { cookie: cookieOf(A) } })).status, 404, 'the picture is gone too');
  const since = await room(B, `?after=${mark}`);
  assert.deepEqual(since.deleted.sort(), [mine.id, pic.id].sort(), 'a screen that is already open is told what to remove');
  assert.deepEqual(since.messages, []);
  assert.ok(since.cursor > mark);
  assert.deepEqual((await room(B)).deleted, [], 'a fresh load has nothing to remove');
});

test('only the newest messages are kept; older ones go, with their media', async () => {
  const { _setChatKeep } = await import('../lib/app.js');
  _setChatKeep(3);
  try {
    const pic = (await upload(A, PNG)).data.message;
    for (let i = 0; i < 4; i++) { _resetChat(); await say(A, `k${i}`); }
    const all = (await room(A)).messages;
    assert.deepEqual(all.map((m) => m.text), ['k1', 'k2', 'k3']);
    assert.equal((await realFetch(`${base}${pic.media.url}`, { headers: { cookie: cookieOf(A) } })).status, 404);
  } finally { _setChatKeep(null); }
});

test('too many messages in a minute are slowed down', async () => {
  let last;
  for (let i = 0; i < 31; i++) last = await call('POST', '/api/chat', { text: `r${i}` }, B);
  assert.equal(last.status, 429);
  assert.equal(last.data.code, 'slow');
  assert.equal((await call('POST', '/api/chat', { text: 'A is not affected' }, A)).status, 200);
});

test('the app state carries the newest message id, for the unread dot', async () => {
  const m = await say(A, 'חדש');
  const st = (await call('GET', '/api/state', null, B)).data;
  assert.equal(st.social.last, m.id);
});

test('a member\'s Moodle photo is served to other members; an unknown id is a 404 and leaves nothing behind', async () => {
  assert.equal((await realFetch(`${base}/api/chat/photo/${A}`, { headers: { cookie: cookieOf(B) } })).status, 404, 'no own picture: initials');
  await getStore().forUser(A).update((s) => { s.moodle.user.picture = `${TAU_BASE}/pluginfile.php/55/user/icon/boost/f1?rev=3`; });
  const outer = globalThis.fetch;
  globalThis.fetch = (url, opts) => (String(url).includes('/user/icon/') ? Promise.resolve(new Response(Buffer.from('PNGDATA'), { headers: { 'content-type': 'image/png' } })) : outer(url, opts));
  try {
    const img = await realFetch(`${base}/api/chat/photo/${A}`, { headers: { cookie: cookieOf(B) } });
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
    assert.equal(await img.text(), 'PNGDATA');
    assert.equal((await realFetch(`${base}/api/chat/photo/${A}`)).status, 401);
    const ghost = 'f'.repeat(16);
    assert.equal((await realFetch(`${base}/api/chat/photo/${ghost}`, { headers: { cookie: cookieOf(B) } })).status, 404);
    assert.equal(fs.existsSync(path.join(process.env.DATA_DIR, 'users', ghost)), false);
    assert.equal((await realFetch(`${base}/api/chat/photo/..%2Fx`, { headers: { cookie: cookieOf(B) } })).status, 404);
  } finally { globalThis.fetch = outer; }
});

// ---- after the review ----
test('keeping the room small: by count, by total media size, and notes only for an hour', () => {
  const now = 10_000_000;
  const msg = (i, size = 0) => ({ id: `m${i}`, uid: 'u', at: now, text: 't', media: size ? { fid: `f${i}`, size } : null });
  const note = (i, age) => ({ id: `n${i}`, t: 'del', target: 'x', at: now - age });
  const ids = (xs) => xs.map((x) => x.id);
  assert.deepEqual(ids(roomOverflow([msg(1), msg(2), msg(3)], { keep: 3, now })), ['m1'], 'room is made for the message about to be added');
  assert.deepEqual(ids(roomOverflow([note(1, 10), note(2, 20), note(3, 30), msg(1), msg(2)], { keep: 3, now })), [], 'notes do not count as messages');
  assert.deepEqual(ids(roomOverflow([note(1, 3_700_000), note(2, 1000), msg(1)], { keep: 9, now })), ['n1'], 'a note is dropped after an hour');
  assert.deepEqual(ids(roomOverflow([msg(1, 40), msg(2), msg(3, 40), msg(4, 40)], { keep: 9, budget: 100, incoming: 30, now })), ['m1', 'm3'], 'the oldest media goes first; text stays');
  assert.deepEqual(ids(roomOverflow([msg(1, 40), msg(2, 40)], { keep: 9, budget: 100, incoming: 0, now })), []);
});

test('small rules: quotes never cut an emoji, and missing sizes stay unknown', () => {
  const q = quoteOf({ id: 'i', name: 'n', text: `${'א'.repeat(139)}😀😀`, media: null });
  assert.equal(q.text, `${'א'.repeat(139)}😀…`);
  assert.deepEqual(mediaMeta(new URLSearchParams('')), { w: null, h: null, dur: null });
  assert.deepEqual(mediaMeta(new URLSearchParams('w=10&h=20&dur=3.26')), { w: 10, h: 20, dur: 3.3 });
});

test('deleting many messages never empties the room or hides older ones', async () => {
  const keepers = [];
  for (let i = 0; i < 3; i++) { _resetChat(); keepers.push(await say(A, `stays ${i}`)); }
  for (let i = 0; i < 210; i++) { _resetChat(); const m = await say(B, `spam ${i}`); await call('DELETE', `/api/chat/${m.id}`, null, A); }
  const page = await room(A);
  assert.ok(page.messages.length >= 3, 'a screen opened now still shows messages');
  for (const k of keepers) assert.ok(page.messages.some((m) => m.id === k.id));
  assert.ok(!page.messages.some((m) => m.text.startsWith('spam')));
});

test('a deleted message is also gone from the quotes of its replies', async () => {
  const secret = await say(B, 'משהו שלא הייתי צריך לכתוב');
  const reply = await say(A, 'מה?', { replyTo: secret.id });
  assert.equal(reply.replyTo.text, 'משהו שלא הייתי צריך לכתוב');
  await call('DELETE', `/api/chat/${secret.id}`, null, B);
  const now = (await room(A)).messages.find((m) => m.id === reply.id);
  assert.deepEqual(now.replyTo, { id: secret.id, name: '', text: '', kind: null, gone: true });
  assert.ok(!JSON.stringify((await room(A)).messages).includes('לא הייתי צריך'));
});

test('someone who may not post right now does not get to store a file either', async () => {
  for (let i = 0; i < 30; i++) await say(B, `fill ${i}`);
  const filesDir = path.join(process.env.DATA_DIR, 'shared', 'chat', 'uploads');
  const before = fs.readdirSync(filesDir).length;
  const r = await upload(B, PNG);
  assert.equal(r.status, 429);
  assert.equal(fs.readdirSync(filesDir).length, before);
});

test('a person with no Moodle data yet can read but not post', async () => {
  const nobody = 'dddddddddddddddd';
  assert.equal((await call('GET', '/api/chat', null, nobody)).status, 200);
  const r = await call('POST', '/api/chat', { text: 'hi' }, nobody);
  assert.equal(r.status, 403);
  assert.equal(r.data.code, 'noname');
  assert.equal((await upload(nobody, PNG)).status, 403);
});

test('odd request bodies are refused politely', async () => {
  const res = await realFetch(`${base}/api/chat`, { method: 'POST', headers: { 'x-mo': '1', cookie: cookieOf(A), 'content-type': 'application/json' }, body: 'null' });
  assert.equal(res.status, 400);
});

test('the total size of pictures and recordings is capped: the oldest make room', async () => {
  const { _setChatBudget } = await import('../lib/app.js');
  _setChatBudget(PNG.length * 2 + 5);
  try {
    const one = (await upload(A, PNG)).data.message;
    const two = (await upload(A, PNG)).data.message;
    const three = (await upload(A, PNG)).data.message;
    const left = (await room(A)).messages.map((m) => m.id);
    assert.ok(!left.includes(one.id) && left.includes(two.id) && left.includes(three.id));
    assert.equal((await realFetch(`${base}${one.media.url}`, { headers: { cookie: cookieOf(A) } })).status, 404);
  } finally { _setChatBudget(null); }
});

test('photos are served only for people who have written in the chat', async () => {
  await getStore().putUser('cccccccccccccccc', { name: 'מישהו שקט' }); // uses the app, never wrote here
  const quiet = await realFetch(`${base}/api/chat/photo/cccccccccccccccc`, { headers: { cookie: cookieOf(B) } });
  const ghost = await realFetch(`${base}/api/chat/photo/eeeeeeeeeeeeeeee`, { headers: { cookie: cookieOf(B) } });
  assert.equal(quiet.status, 404);
  assert.equal(ghost.status, 404);
  assert.equal(quiet.headers.get('cache-control'), ghost.headers.get('cache-control'), 'the answer does not tell a quiet member from a stranger');
});

test('own avatar: an uploaded photo replaces the cartoon for everyone, by its bytes only, and can be taken back', async () => {
  const up = (uid, bytes) => realFetch(`${base}/api/me/avatar`, { method: 'POST', headers: { 'x-mo': '1', cookie: cookieOf(uid), 'content-type': 'application/octet-stream' }, body: bytes })
    .then(async (r) => ({ status: r.status, data: await r.json().catch(() => null) }));
  const get = (uid) => realFetch(`${base}/api/avatar/${A}?v=x`, { headers: uid ? { cookie: cookieOf(uid) } : {} });

  assert.match((await get(B)).headers.get('content-type'), /svg/, 'the cartoon until a photo is uploaded');
  assert.equal((await up(A, Buffer.from('<svg onload=alert(1)>'))).status, 400, 'not a picture');
  assert.equal((await up(A, GIF)).status, 400, 'a GIF is not an avatar');
  const r = await up(A, JPG);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const v = r.data.user.avatarV;
  assert.match(v, /^[0-9a-f]{10}$/);

  const got = await get(B); // another person sees it (next to A's messages)
  assert.equal(got.headers.get('content-type'), 'image/jpeg');
  assert.equal(got.headers.get('x-content-type-options'), 'nosniff');
  assert.match(got.headers.get('content-security-policy'), /sandbox/);
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), JPG);
  assert.equal((await get(null)).status, 401, 'signed-in people only');
  assert.equal((await room(B)).avatars[A], v, 'the chat tells others which version to ask for');

  const back = await call('DELETE', '/api/me/avatar', null, A);
  assert.equal(back.data.user.avatarV, null);
  assert.match((await get(B)).headers.get('content-type'), /svg/);
  assert.equal((await room(B)).avatars[A], undefined);
});
