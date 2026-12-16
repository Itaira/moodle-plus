// The Mac app download (owner 2026-12-02: "a download link in settings … make sure it updates as I update the app").
// public/download/mac.json is what every installed copy reads to update itself, so it must describe exactly the zip next
// to it and the version in mac/Info.plist. `mac/build.sh --release` writes both; this catches a stale or hand-edited one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('..', import.meta.url).pathname;
const plistValue = (xml, key) => new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(xml)?.[1];

test('the published Mac app matches its manifest and mac/Info.plist', () => {
  const m = JSON.parse(fs.readFileSync(`${ROOT}public/download/mac.json`, 'utf8'));
  assert.equal(m.url, '/download/Moodle-plus-mac.zip');
  assert.ok(Number.isInteger(m.build) && m.build >= 2, 'build 2 is the first that updates itself');
  const zip = fs.readFileSync(`${ROOT}public${m.url}`);
  assert.equal(m.size, zip.length);
  assert.equal(m.sha256, crypto.createHash('sha256').update(zip).digest('hex'));
  const src = fs.readFileSync(`${ROOT}mac/Info.plist`, 'utf8');
  assert.equal(String(m.build), plistValue(src, 'CFBundleVersion'), 'build.sh --release after bumping Info.plist');
  assert.equal(m.version, plistValue(src, 'CFBundleShortVersionString'));
  assert.equal(m.minOS, plistValue(src, 'LSMinimumSystemVersion'));
  // the app inside the zip is that same build, at the top level, named Moodle+.app
  const inner = execFileSync('unzip', ['-p', `${ROOT}public${m.url}`, 'Moodle+.app/Contents/Info.plist'], { encoding: 'utf8' });
  assert.equal(plistValue(inner, 'CFBundleVersion'), String(m.build));
  assert.equal(plistValue(inner, 'CFBundleIdentifier'), 'app.vercel.moodle-organizer.mac');
});
