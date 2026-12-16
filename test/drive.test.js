// הדרייב המלא (lib/drive.js): reading Google's folder view, and only ever inside the degree's Drive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFolder, driveFolder, fileKind, DRIVE_ROOT } from '../lib/drive.js';

const entry = (id, title, folder, modified = 'May 15') => `<div class="flip-entry" id="entry-${id}" tabindex="0" role="link"><div class="flip-entry-info"><a href="https://drive.google.com/${folder ? `drive/folders/${id}` : `file/d/${id}/view?usp=drive_web`}" target="_blank"><div class="flip-entry-visual"><div class="flip-entry-icon"><div aria-label="${folder ? 'Folder' : ''}"></div></div></div><div class="flip-entry-title">${title}</div></a></div><div class="flip-entry-last-modified"><div>${modified}</div></div></div>`;
const page = (...e) => `<html><body><div class="flip-entries">${e.join('')}</div></body></html>`;

test('a folder view: folders first, names in order (numbers too), file kinds from the name', () => {
  const out = parseFolder(page(entry('f2aaaaaaaaaa', 'שנה ב', true), entry('p1aaaaaaaaaa', 'Lecture 10.pdf', false, '11/7/21'), entry('f1aaaaaaaaaa', 'שנה א', true), entry('p2aaaaaaaaaa', 'Lecture 2.pdf', false), entry('x1aaaaaaaaaa', 'חדו&quot;א 1', true)));
  assert.deepEqual(out.map((e) => e.name), ['חדו"א 1', 'שנה א', 'שנה ב', 'Lecture 2.pdf', 'Lecture 10.pdf']);
  assert.equal(out[3].type, 'pdf');
  assert.equal(out[4].modified, '11/7/21');
  assert.equal(out[0].url, 'https://drive.google.com/drive/folders/x1aaaaaaaaaa');
  assert.equal(out[3].url, 'https://drive.google.com/file/d/p2aaaaaaaaaa/view');
  assert.equal(fileKind('notes.ipynb'), 'code');
  assert.equal(fileKind('README'), 'file');
});

test('only inside the Drive: every step must be a folder listed by the one before', async () => {
  const pages = { [DRIVE_ROOT]: page(entry('must00000000', 'חובה', true), entry('file00000000', 'ReadMe.pdf', false)), must00000000: page(entry('year10000000', 'שנה א', true)), year10000000: page() };
  const fetchImpl = async (url) => ({ ok: true, status: 200, text: async () => pages[new URL(url).searchParams.get('id')] ?? page() });
  const r = await driveFolder([DRIVE_ROOT, 'must00000000', 'year10000000'], { fetchImpl, now: 1 });
  assert.deepEqual(r.path.map((p) => p.name), ['הדרייב המלא', 'חובה', 'שנה א']);
  await assert.rejects(driveFolder([DRIVE_ROOT, 'year10000000'], { fetchImpl, now: 1 }), /לא נמצאה/, 'a folder not listed where it is claimed to be');
  await assert.rejects(driveFolder([DRIVE_ROOT, 'file00000000'], { fetchImpl, now: 1 }), /לא נמצאה/, 'a file is not a folder');
  await assert.rejects(driveFolder(['someoneelse1'], { fetchImpl, now: 1 }), /לא מוכרת/, 'another Drive');
});
