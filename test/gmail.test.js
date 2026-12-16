// University Gmail → הודעות. A fake Google (token + Gmail endpoints) stands in for the real one.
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
process.env.SESSION_SECRET = 'test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-gmail-'));

const { parseFrom, toItem, fetchInbox, authUrl, exchangeCode } = await import('../lib/gmail.js');
const { sessionCookie } = await import('../lib/auth.js');
const SESSION = sessionCookie('testuser', false).split(';')[0];
process.env.OWNER_MOODLE_UID = 'testuser'; // Gmail is the owner's only (dormant for everyone else)
const FRIEND = sessionCookie('friend1', false).split(';')[0];

const MSGS = {
  a1: { id: 'a1', threadId: 't1', internalDate: '1794000000000', labelIds: ['INBOX', 'UNREAD'], snippet: 'שלום, התרגול מחר בוטל &amp; יוחזר', payload: { headers: [{ name: 'From', value: '"ד״ר כהן" <cohen@tauex.tau.ac.il>' }, { name: 'Subject', value: 'ביטול תרגול' }] } },
  a2: { id: 'a2', threadId: 't2', internalDate: '1794100000000', labelIds: ['INBOX'], snippet: 'קבלה', payload: { headers: [{ name: 'From', value: 'noreply@tau.ac.il' }, { name: 'Subject', value: '' }] } },
};
const calls = [];
function fakeGoogle({ scope = 'https://www.googleapis.com/auth/gmail.readonly email', refreshOk = true } = {}) {
  return async (url, opts = {}) => {
    const u = new URL(url);
    calls.push(u.pathname);
    const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
    if (u.pathname === '/token') {
      const b = new URLSearchParams(opts.body.toString());
      if (b.get('grant_type') === 'authorization_code') return b.get('code') === 'good' ? json(200, { access_token: 'AT', refresh_token: 'RT', scope }) : json(400, { error: 'invalid_grant' });
      return refreshOk ? json(200, { access_token: 'AT2' }) : json(400, { error: 'invalid_grant' });
    }
    if (opts.headers?.authorization?.startsWith('Bearer') !== true) return json(401, {});
    if (u.pathname.endsWith('/profile')) return json(200, { emailAddress: 'student@mail.tau.ac.il' });
    if (u.pathname.endsWith('/messages')) return json(200, { messages: [{ id: 'a1' }, { id: 'a2' }] });
    const id = u.pathname.split('/').pop();
    return MSGS[id] ? json(200, MSGS[id]) : json(404, {});
  };
}

test('From headers are split into name and address', () => {
  assert.deepEqual(parseFrom('"ד״ר כהן" <cohen@tauex.tau.ac.il>'), { name: 'ד״ר כהן', email: 'cohen@tauex.tau.ac.il' });
  assert.deepEqual(parseFrom('noreply@tau.ac.il'), { name: 'noreply@tau.ac.il', email: 'noreply@tau.ac.il' });
});

test('a Gmail message becomes an alert item marked as gmail, unread from the UNREAD label', () => {
  const it = toItem(MSGS.a1, 'student@mail.tau.ac.il');
  assert.equal(it.id, 'gmail-a1');
  assert.equal(it.source, 'gmail');
  assert.equal(it.subject, 'ביטול תרגול');
  assert.equal(it.author, 'ד״ר כהן');
  assert.equal(it.message, 'שלום, התרגול מחר בוטל & יוחזר');
  assert.equal(it.sourceRead, false);
  assert.match(it.url, /mail\.google\.com.*#inbox\/t1$/);
  assert.equal(toItem(MSGS.a2).subject, '(ללא נושא)');
  assert.equal(toItem(MSGS.a2).sourceRead, true);
});

test('the consent URL asks for read-only mail, offline access, and carries the state', () => {
  process.env.GOOGLE_CLIENT_ID = 'cid';
  const u = new URL(authUrl({ redirectUri: 'https://x.test/api/gmail/callback', state: 'abc' }));
  assert.equal(u.searchParams.get('access_type'), 'offline');
  assert.match(u.searchParams.get('scope'), /gmail\.readonly/);
  assert.doesNotMatch(u.searchParams.get('scope'), /gmail\.modify|mail\.google\.com\/?$/);
  assert.equal(u.searchParams.get('state'), 'abc');
});

test('code exchange and inbox fetch', async () => {
  process.env.GOOGLE_CLIENT_ID = 'cid'; process.env.GOOGLE_CLIENT_SECRET = 'sec';
  const r = await exchangeCode('good', 'https://x.test/cb', fakeGoogle());
  assert.deepEqual([r.refreshToken, r.email], ['RT', 'student@mail.tau.ac.il']);
  await assert.rejects(exchangeCode('good', 'https://x.test/cb', fakeGoogle({ scope: 'email' })), /לא אישרת/);
  const items = await fetchInbox('RT', { email: r.email, fetchImpl: fakeGoogle() });
  assert.deepEqual(items.map((i) => i.id), ['gmail-a2', 'gmail-a1']); // newest first
  await assert.rejects(fetchInbox('RT', { fetchImpl: fakeGoogle({ refreshOk: false }) }), (e) => e.code === 'reconnect');
});

// --- API flow (connect → Google → callback) with the fake Google as global fetch ---
let app;
let base;
const realFetch = globalThis.fetch;
before(async () => {
  const { handleApi } = await import('../lib/app.js');
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => { app.close(); globalThis.fetch = realFetch; });
const get = (p) => realFetch(`${base}${p}`, { redirect: 'manual', headers: { 'x-mo': '1', cookie: SESSION } });

test('connect → callback stores the account, syncs mail, and rejects a forged state', async () => {
  process.env.GOOGLE_CLIENT_ID = 'cid'; process.env.GOOGLE_CLIENT_SECRET = 'sec';
  const start = await get('/api/gmail/connect');
  assert.equal(start.status, 302);
  const google = new URL(start.headers.get('location'));
  assert.equal(google.host, 'accounts.google.com');
  const state = google.searchParams.get('state');
  assert.equal(google.searchParams.get('redirect_uri'), `${base}/api/gmail/callback`);

  const forged = await get('/api/gmail/callback?code=good&state=nope');
  assert.match(forged.headers.get('location'), /gmail=state/);

  const fake = fakeGoogle();
  globalThis.fetch = (url, opts) => (String(url).startsWith(base) ? realFetch(url, opts) : fake(url, opts));
  const done = await get(`/api/gmail/callback?code=good&state=${state}`);
  globalThis.fetch = realFetch;
  assert.match(done.headers.get('location'), /gmail=ok/);

  const st = await (await get('/api/state')).json();
  assert.deepEqual([st.gmail.connected, st.gmail.email], [true, 'student@mail.tau.ac.il']);
  assert.equal(st.mail.length, 2);
  assert.ok(!JSON.stringify(st).includes('"RT"'), 'the refresh token never reaches the browser');

  const replay = await get(`/api/gmail/callback?code=good&state=${state}`);
  assert.match(replay.headers.get('location'), /gmail=state/, 'a state works once');

  globalThis.fetch = (url, opts) => (String(url).startsWith(base) ? realFetch(url, opts) : fake(url, opts)); // revoke goes to the fake
  const off = await (await realFetch(`${base}/api/gmail/disconnect`, { method: 'POST', headers: { 'x-mo': '1', cookie: SESSION } })).json();
  globalThis.fetch = realFetch;
  assert.ok(calls.includes('/revoke'), 'the token is revoked at Google');
  assert.equal(off.gmail.connected, false);
  assert.equal(off.mail.length, 0);
});

test('without Google credentials, connect sends you back to settings with a hint', async () => {
  delete process.env.GOOGLE_CLIENT_ID;
  const r = await get('/api/gmail/connect');
  assert.match(r.headers.get('location'), /gmail=notconfigured/);
});

test('Gmail is the owner\'s only: nobody else is offered it, can start it, or can be the target of a callback', async () => {
  process.env.GOOGLE_CLIENT_ID = 'cid'; process.env.GOOGLE_CLIENT_SECRET = 'sec';
  const { getStore } = await import('../lib/app.js');
  const asFriend = (p) => realFetch(`${base}${p}`, { headers: { cookie: FRIEND }, redirect: 'manual' });
  assert.equal((await (await get('/api/state')).json()).gmail.configured, true);
  assert.equal((await (await asFriend('/api/state')).json()).gmail.configured, false);
  assert.match((await asFriend('/api/gmail/connect')).headers.get('location'), /gmail=notconfigured/);
  // Even a pending state planted in a friend's data cannot be completed through the public callback.
  const state = `friend1.${'a'.repeat(48)}`;
  await getStore().forUser('friend1').update((s) => { s.gmailPending = { state, exp: Date.now() + 60_000 }; });
  const fake = fakeGoogle();
  globalThis.fetch = (url, opts) => (String(url).startsWith(base) ? realFetch(url, opts) : fake(url, opts));
  const done = await get(`/api/gmail/callback?code=good&state=${state}`);
  globalThis.fetch = realFetch;
  assert.match(done.headers.get('location'), /gmail=state/);
  assert.equal((await getStore().forUser('friend1').load()).gmail, null);
  delete process.env.GOOGLE_CLIENT_ID; delete process.env.GOOGLE_CLIENT_SECRET;
});
