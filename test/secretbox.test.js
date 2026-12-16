// Sealing of stored secrets (lib/secretbox.js): AES-256-GCM with a key from LIBRARY_ENC_KEY.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { seal, open, sealReady } from '../lib/secretbox.js';

const KEY = 'k'.repeat(40);
beforeEach(() => { process.env.LIBRARY_ENC_KEY = KEY; });
const unsealable = (fn) => assert.throws(fn, (e) => e.code === 'unsealable');

test('round trip', () => {
  for (const plain of ['pw', 'סיסמה עם רווחים!', 'x'.repeat(200), '']) assert.equal(open(seal(plain)), plain);
  assert.match(seal('pw'), /^v1\.[\w-]+\.[\w-]+\.[\w-]*$/);
});

test('two seals of one value differ, and neither shows the value', () => {
  const a = seal('my-library-password');
  const b = seal('my-library-password');
  assert.notEqual(a, b);
  assert.ok(!a.includes('my-library-password') && !Buffer.from(a.split('.')[3], 'base64url').toString().includes('my-library-password'));
});

test('tampering is detected', () => {
  const s = seal('pw-123456');
  const parts = s.split('.');
  for (const i of [1, 2, 3]) {
    const p = [...parts];
    p[i] = (p[i][0] === 'A' ? 'B' : 'A') + p[i].slice(1);
    unsealable(() => open(p.join('.')));
  }
  unsealable(() => open([parts[0], parts[1], Buffer.from(parts[2], 'base64url').subarray(0, 4).toString('base64url'), parts[3]].join('.'))); // a shortened tag
  for (const bad of ['', 'v1.a.b', 'v2.a.b.c', null, undefined, 42, 'not sealed at all']) unsealable(() => open(bad));
});

test('a different key cannot open it', () => {
  const s = seal('pw');
  process.env.LIBRARY_ENC_KEY = 'z'.repeat(40);
  unsealable(() => open(s));
});

test('no key, or a short one: not ready', () => {
  const s = seal('pw');
  for (const k of [undefined, '', 'short']) {
    if (k === undefined) delete process.env.LIBRARY_ENC_KEY; else process.env.LIBRARY_ENC_KEY = k;
    assert.equal(sealReady(), false);
    assert.throws(() => seal('pw'), (e) => e.code === 'nokey');
    unsealable(() => open(s));
  }
  process.env.LIBRARY_ENC_KEY = KEY;
  assert.equal(sealReady(), true);
});
