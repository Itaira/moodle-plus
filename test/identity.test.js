import { test } from 'node:test'; import assert from 'node:assert/strict';
import { moodleUid, TAU_BASE } from '../lib/identity.js';
test('same site + user id is stable and 16 hex chars', () => {
  const a = moodleUid(TAU_BASE, 7), b = moodleUid(TAU_BASE, '7');
  assert.equal(a, b); assert.match(a, /^[0-9a-f]{16}$/);
});
test('trailing slash and host case do not change the id', () => {
  assert.equal(moodleUid('https://Moodle.TAU.ac.il/', 7), moodleUid(TAU_BASE, 7));
});
test('different users differ', () => {
  assert.notEqual(moodleUid(TAU_BASE, 7), moodleUid(TAU_BASE, 8));
});
