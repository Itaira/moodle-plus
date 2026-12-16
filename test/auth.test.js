import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.SESSION_SECRET = 'test-secret';
delete process.env.VERCEL;
const { sessionCookie, currentUser, clearCookie, sessionSecretReady } = await import('../lib/auth.js');

const reqOf = (setCookie) => ({ headers: { cookie: setCookie.split(';')[0] } });
const mac = (uid, exp) => crypto.createHmac('sha256', 'test-secret').update(`${uid}|${exp}`).digest('base64url');

test('cookie round-trips the uid', () => {
  const c = sessionCookie('abc123', false);
  assert.match(c, /HttpOnly; SameSite=Lax; Max-Age=5184000$/);
  assert.equal(currentUser(reqOf(c)), 'abc123');
  assert.match(sessionCookie('abc123', true), /; Secure$/);
});

test('tampered mac, wrong uid, expired and missing cookies yield null', () => {
  const raw = sessionCookie('abc123', false).split(';')[0];
  const flipped = raw.slice(0, -1) + (raw.endsWith('A') ? 'B' : 'A');
  assert.equal(currentUser({ headers: { cookie: flipped } }), null);
  assert.equal(currentUser({ headers: { cookie: raw.replace('=abc123.', '=other.') } }), null);
  const past = Math.floor(Date.now() / 1000) - 10;
  assert.equal(currentUser({ headers: { cookie: `mo_session=abc123.${past}.${mac('abc123', past)}` } }), null);
  assert.equal(currentUser({ headers: {} }), null);
});

test('clearCookie expires the cookie', () => {
  assert.match(clearCookie(true), /Max-Age=0; Secure$/);
});

test('hosted without SESSION_SECRET: not ready, no sessions', () => {
  const saved = process.env.SESSION_SECRET;
  const good = sessionCookie('abc123', false);
  process.env.VERCEL = '1';
  delete process.env.SESSION_SECRET;
  try {
    assert.equal(sessionSecretReady(), false);
    assert.throws(() => sessionCookie('abc123', false));
    assert.equal(currentUser(reqOf(good)), null);
  } finally {
    process.env.SESSION_SECRET = saved;
    delete process.env.VERCEL;
  }
  assert.equal(sessionSecretReady(), true);
});
