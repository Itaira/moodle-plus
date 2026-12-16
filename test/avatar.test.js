// Cartoon avatars (lib/avatar.js): one face per id, always the same, and a plain drawing (no scripts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avatarSvg } from '../lib/avatar.js';

test('the same id always draws the same face, different ids different faces', () => {
  const a = avatarSvg('a2f875df0a0fa9bf');
  assert.equal(avatarSvg('a2f875df0a0fa9bf'), a);
  const faces = new Set(['7c1e0b9d22aa4f01', '19ab33cd0e7f5a66', 'f00dbabe12345678', '5e6f7a8b9c0d1e2f', '0badc0de11223344'].map(avatarSvg));
  assert.equal(faces.size, 5);
  assert.match(a, /^<svg[\s\S]*<\/svg>$/);
  assert.doesNotMatch(a, /<script|on\w+=|javascript:/i);
});
