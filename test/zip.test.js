import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crc32, zipName, zipBlob } from '../public/zip.js';

test('crc32 matches the known value', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('zipName: unsafe characters go, duplicates get a number, folders stay', () => {
  const taken = new Set();
  assert.equal(zipName('הרצאה 1.pdf', taken), 'הרצאה 1.pdf');
  assert.equal(zipName('הרצאה 1.pdf', taken), 'הרצאה 1 (2).pdf');
  assert.equal(zipName('a/b:c.pdf', taken), 'a b c.pdf');
  assert.equal(zipName('x.pdf', taken, 'תיקייה/1'), 'תיקייה 1/x.pdf');
  assert.equal(zipName('', taken), 'file');
});

test('a zip that unzip reads back, with Hebrew names', async (t) => {
  try { execFileSync('unzip', ['-v'], { stdio: 'ignore' }); } catch { t.skip('no unzip here'); return; }
  const enc = new TextEncoder();
  const blob = zipBlob([
    { name: 'הרצאה 1.pdf', data: enc.encode('%PDF one'), time: Date.UTC(2026, 10, 1) },
    { name: 'תרגול/דף 2.txt', data: enc.encode('second file, a bit longer') },
  ]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-'));
  const file = path.join(dir, 'a.zip');
  fs.writeFileSync(file, Buffer.from(await blob.arrayBuffer()));
  execFileSync('unzip', ['-tq', file]); // throws on a bad crc or layout
  // Apple's unzip ignores the UTF-8 flag, so the names are read back with Python's zipfile, which honours it.
  let py;
  try { py = execFileSync('python3', ['-I', '-c', 'import sys,zipfile,json;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps({n:z.read(n).decode() for n in z.namelist()}))', file], { encoding: 'utf8' }); } catch { t.skip('no python3 here'); return; }
  assert.deepEqual(JSON.parse(py), { 'הרצאה 1.pdf': '%PDF one', 'תרגול/דף 2.txt': 'second file, a bit longer' });
  fs.rmSync(dir, { recursive: true, force: true });
});
