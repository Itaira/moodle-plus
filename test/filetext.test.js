// Reading course files for the Claude connector (lib/filetext.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { unzip, fileKind, fileText } from '../lib/filetext.js';
import { zipBlob } from '../public/zip.js';

const enc = new TextEncoder();
const zipOf = async (files) => Buffer.from(await zipBlob(files.map(([name, text]) => ({ name, data: enc.encode(text) }))).arrayBuffer());

/** A zip with deflated entries, as Office writes them. */
function deflatedZip(files) {
  const locals = [];
  const central = [];
  let off = 0;
  for (const [name, text] of files) {
    const raw = Buffer.from(text);
    const data = zlib.deflateRawSync(raw);
    const n = Buffer.from(name);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24);
    c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    locals.push(h, n, data);
    central.push(c, n);
    off += h.length + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, e]);
}

test('fileKind', () => {
  assert.equal(fileKind('הרצאה 1.pdf'), 'pdf');
  assert.equal(fileKind('x', 'application/pdf'), 'pdf');
  assert.equal(fileKind('a.PPTX'), 'pptx');
  assert.equal(fileKind('a.png'), 'image');
  assert.equal(fileKind('a.py'), 'text');
  assert.equal(fileKind('a.zip'), 'other');
});

test('unzip reads stored and deflated entries', async () => {
  assert.equal(unzip(await zipOf([['a.txt', 'stored']])).get('a.txt').toString(), 'stored');
  const z = unzip(deflatedZip([['x/a.xml', 'deflated '.repeat(50)], ['b', 'two']]));
  assert.equal(z.get('x/a.xml').toString(), 'deflated '.repeat(50));
  assert.equal(z.get('b').toString(), 'two');
  assert.equal(unzip(Buffer.from('not a zip')).size, 0);
});

test('docx: paragraphs in order, entities decoded', async () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t>שאלה 1</w:t></w:r><w:r><w:t xml:space="preserve">: חשבו &amp; הוכיחו</w:t></w:r></w:p><w:p><w:r><w:t>שאלה 2</w:t></w:r></w:p></w:body></w:document>';
  assert.equal(await fileText(deflatedZip([['word/document.xml', xml]]), 'ex.docx'), 'שאלה 1: חשבו & הוכיחו\nשאלה 2');
});

test('pptx: slides in number order (10 after 2)', async () => {
  const slide = (t) => `<p:sld><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:sld>`;
  const buf = deflatedZip([['ppt/slides/slide10.xml', slide('ten')], ['ppt/slides/slide2.xml', slide('two')], ['ppt/slides/slide1.xml', slide('one')]]);
  assert.equal(await fileText(buf, 'l.pptx'), '--- Slide 1 ---\none\n\n--- Slide 2 ---\ntwo\n\n--- Slide 3 ---\nten');
});

test('xlsx: shared strings and numbers', async () => {
  const buf = deflatedZip([
    ['xl/sharedStrings.xml', '<sst><si><t>שם</t></si><si><t>ציון</t></si></sst>'],
    ['xl/worksheets/sheet1.xml', '<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>דנה</t></is></c><c r="B2"><v>95</v></c></row></sheetData>'],
  ]);
  assert.equal(await fileText(buf, 'g.xlsx'), '--- Sheet 1 ---\nשם\tציון\nדנה\t95');
});

test('text as is; unreadable files give null', async () => {
  assert.equal(await fileText(Buffer.from('hello'), 'a.txt'), 'hello');
  assert.equal(await fileText(Buffer.from('PK junk'), 'a.docx'), null);
  assert.equal(await fileText(Buffer.from('x'), 'a.zip'), null);
  assert.equal(await fileText(Buffer.from('%PDF-1.4 broken'), 'a.pdf'), null);
});

test('pdf: text by page, through unpdf', async () => {
  const fs = await import('node:fs');
  const t = await fileText(fs.readFileSync(new URL('./fixtures/text-hebrew.pdf', import.meta.url)), 'q.pdf', 'application/pdf');
  assert.match(t, /^--- Page 1 ---\n/);
  assert.match(t, /Question 2: prove that x > 0/);
  assert.match(t, /האינטגרל/);
});
