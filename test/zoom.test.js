// Zoom links of a course (lib/zoom.js, docs/zoom.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { isZoomUrl, meetingId, formatId, zoomRole, zoomWho, zoomInHtml, courseZoom } from '../lib/zoom.js';

test('which addresses are Zoom, and their meeting number', () => {
  assert.ok(isZoomUrl('https://tau-ac-il.zoom.us/j/81234567890?pwd=abc'));
  assert.ok(isZoomUrl('https://zoom.us/my/noa.levi'));
  assert.ok(!isZoomUrl('https://zoom.us.evil.example/j/1'));
  assert.ok(!isZoomUrl('https://moodle.tau.ac.il/mod/url/view.php?id=4'));
  assert.equal(meetingId('https://tau-ac-il.zoom.us/j/81234567890?pwd=abc'), '81234567890');
  assert.equal(meetingId('https://zoom.us/wc/join/1234567890'), '1234567890');
  assert.equal(meetingId('https://zoom.us/my/noa.levi'), null);
  assert.equal(formatId('81234567890'), '812 3456 7890');
});

test('what a link is for, and whose it is', () => {
  assert.equal(zoomRole('קישור לזום של ההרצאה'), 'lecture');
  assert.equal(zoomRole('זום תרגול – דנה'), 'tutorial');
  assert.equal(zoomRole('שעות קבלה של המרצה'), 'office', 'office hours win over the word מרצה');
  assert.equal(zoomRole('Zoom'), '');
  const contacts = ['ד״ר נועה לוי', 'פרופ׳ עמיר כהן'];
  assert.equal(zoomWho('זום – ד"ר לוי', contacts), 'ד״ר נועה לוי', 'the family name alone, whatever the title is written as');
  assert.equal(zoomWho('הרצאה של עמיר כהן', contacts), 'פרופ׳ עמיר כהן');
  assert.equal(zoomWho('לוינסון', contacts), null, 'part of another word is not a match');
});

test('links in HTML: anchors and bare addresses, with the text of their line', () => {
  const html = '<p>הרצאה – ד״ר נועה לוי: <a href="https://tau-ac-il.zoom.us/j/81234567890?pwd=x&amp;y=1">כניסה</a></p><p>תרגול: https://tau-ac-il.zoom.us/j/99887766554.</p><p><a href="https://example.com">לא זום</a></p>';
  const got = zoomInHtml(html);
  assert.equal(got.length, 2);
  assert.equal(got[0].url, 'https://tau-ac-il.zoom.us/j/81234567890?pwd=x&y=1', 'entities decoded');
  assert.match(got[0].near, /הרצאה – ד״ר נועה לוי/);
  assert.equal(got[1].url, 'https://tau-ac-il.zoom.us/j/99887766554', 'the full stop after it is not part of it');
});

test('a course: every place, one entry per meeting, lecture first', () => {
  const contacts = ['ד״ר נועה לוי', 'דנה שפירא'];
  const z = courseZoom({
    contacts,
    summary: '<p>שעות קבלה: <a href="https://zoom.us/my/noa.levi">החדר של נועה</a></p>',
    sections: [
      { name: 'כללי', summary: '<p>תרגול עם דנה שפירא: <a href="https://tau-ac-il.zoom.us/j/99887766554">זום התרגול</a></p>', modules: [
        { name: 'זום ההרצאות', modname: 'url', contents: [{ type: 'url', fileurl: 'https://tau-ac-il.zoom.us/j/81234567890?pwd=a' }] },
        { name: 'פגישת זום', modname: 'zoom', url: 'https://moodle.tau.ac.il/mod/zoom/view.php?id=5' },
        { name: 'מוסתר', modname: 'url', uservisible: false, contents: [{ type: 'url', fileurl: 'https://tau-ac-il.zoom.us/j/11111111111' }] },
      ] },
      { name: 'שבוע 2', summary: '<p>כרגיל: https://tau-ac-il.zoom.us/j/81234567890?pwd=b</p>', modules: [] },
    ],
  });
  assert.deepEqual(z.map((x) => [x.role, x.label, x.who, x.id, x.where, x.activity]), [
    ['lecture', 'זום ההרצאות', null, '81234567890', 'כללי', false],
    ['tutorial', 'זום התרגול', 'דנה שפירא', '99887766554', 'כללי', false],
    ['office', 'החדר של נועה', 'ד״ר נועה לוי', null, null, false], // "של נועה": a first name only one lecturer has
    ['', 'פגישת זום', null, null, 'כללי', true],
  ], 'the lecture link found twice is one entry; a hidden activity is left out');
});

test('a course with one lecturer: a lecture link that names nobody is theirs', () => {
  const z = courseZoom({ contacts: ['ד״ר נועה לוי'], sections: [{ name: 'כללי', summary: '<p><a href="https://tau-ac-il.zoom.us/j/81234567890">זום ההרצאה</a></p>' }] });
  assert.equal(z[0].who, 'ד״ר נועה לוי');
  const two = courseZoom({ contacts: ['ד״ר נועה לוי', 'דנה שפירא'], sections: [{ name: 'כללי', summary: '<p><a href="https://tau-ac-il.zoom.us/j/81234567890">זום ההרצאה</a></p>' }] });
  assert.equal(two[0].who, null, 'with two, no guessing');
});

test('a full sync collects each course\'s Zoom links (demo Moodle)', async () => {
  const { MoodleClient, syncAll } = await import('../lib/moodle.js');
  const { fakeFetch, DEMO_TOKEN } = await import('../lib/fakeMoodle.js');
  const base = 'https://moodle.example.ac.il';
  const d = await syncAll(new MoodleClient(base, DEMO_TOKEN, fakeFetch(base)));
  assert.deepEqual(d.zoom[101].map((z) => z.role), ['lecture', 'tutorial', 'office']);
  assert.equal(d.zoom[101][0].who, 'ד״ר נועה לוי');
  assert.equal(d.zoom[101][2].where, null, 'office hours came from the course page itself');
  assert.deepEqual(d.zoom[102].map((z) => [z.role, z.who]), [['lecture', 'פרופ׳ עמיר כהן'], ['tutorial', 'דנה שפירא']]);
  assert.equal(d.zoom[104], undefined, 'a course with no Zoom links has none');
});

test('Zoom added as an external tool (LTI) or as a link through Moodle counts, by its name', () => {
  const z = courseZoom({ sections: [{ name: 'כללי', modules: [
    { name: 'Zoom meetings', modname: 'lti', url: 'https://moodle.tau.ac.il/mod/lti/view.php?id=7' },
    { name: 'סקר אמצע', modname: 'lti', url: 'https://moodle.tau.ac.il/mod/lti/view.php?id=8' },
    { name: 'קישור לזום ההרצאה', modname: 'url', url: 'https://moodle.tau.ac.il/mod/url/view.php?id=9', contents: [{ type: 'url', fileurl: 'https://go.tau.ac.il/abc' }] },
  ] }] });
  assert.deepEqual(z.map((x) => [x.label, x.role, x.activity, x.url]), [
    ['קישור לזום ההרצאה', 'lecture', true, 'https://moodle.tau.ac.il/mod/url/view.php?id=9'],
    ['Zoom meetings', '', true, 'https://moodle.tau.ac.il/mod/lti/view.php?id=7'],
  ], 'an external tool that is not Zoom is left out');
});

// ---- files (owner: "usually the zoom links are in files in the מבוא section") ----
import zlib from 'node:zlib';
const { zoomInFile, zoomFileCandidates } = await import('../lib/zoom.js');

/** A small PDF: one line of text, and a clickable link over it (pdf.js reads both). */
function pdfWithLink(text, url) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> /Annots [6 0 R] >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Type /Annot /Subtype /Link /Rect [40 90 300 115] /Border [0 0 0] /A << /S /URI /URI (${url}) >> >>`,
  ];
  const stream = `BT /F1 14 Tf 40 100 Td (${text}) Tj ET`;
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let out = '%PDF-1.4\n';
  const at = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
/** A small zip (stored), enough for a .docx. */
function zip(files) {
  const parts = []; const central = []; let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text, 'utf8'); const n = Buffer.from(name, 'utf8'); const crc = zlib.crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
    parts.push(h, n, data); central.push(c, n); off += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(central.length / 2, 8); e.writeUInt16LE(central.length / 2, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, e]);
}

test('a PDF: the clickable link, with the words on its line', async () => {
  const got = await zoomInFile(pdfWithLink('Lecture zoom - click here', 'https://tau-ac-il.zoom.us/j/81234567890'), 'syllabus.pdf');
  assert.equal(got.length, 1);
  assert.equal(got[0].url, 'https://tau-ac-il.zoom.us/j/81234567890');
  assert.match(got[0].near, /Lecture zoom/);
});

test('a Word file: the hyperlink and its paragraph; plain text: the line', async () => {
  const docx = zip({
    'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>שעות קבלה: </w:t></w:r><w:hyperlink r:id="rId7"><w:r><w:t>לחצו כאן</w:t></w:r></w:hyperlink></w:p><w:p><w:r><w:t>אחר</w:t></w:r></w:p></w:body></w:document>',
    'word/_rels/document.xml.rels': '<Relationships><Relationship Id="rId7" Type="hyperlink" Target="https://tau-ac-il.zoom.us/my/someone" TargetMode="External"/></Relationships>',
  });
  const d = await zoomInFile(docx, 'links.docx');
  assert.deepEqual(d.map((x) => [x.url, x.near]), [['https://tau-ac-il.zoom.us/my/someone', 'שעות קבלה: לחצו כאן']]);
  const t = await zoomInFile(Buffer.from('תרגול: https://tau-ac-il.zoom.us/j/99887766554\nסתם שורה'), 'info.txt');
  assert.deepEqual(t.map((x) => [x.url, x.near]), [['https://tau-ac-il.zoom.us/j/99887766554', 'תרגול: https://tau-ac-il.zoom.us/j/99887766554']]);
  assert.deepEqual(await zoomInFile(Buffer.from('not a pdf'), 'broken.pdf'), [], 'a broken file has none, and does not throw');
});

test('which files are opened: the opening section, and files named for Zoom anywhere; not huge or unreadable ones', () => {
  const f = (name, size = 1000) => ({ type: 'file', filename: name, fileurl: `https://m/${name}`, filesize: size, timemodified: 5 });
  const got = zoomFileCandidates([
    { section: 0, name: 'מבוא', modules: [{ name: 'סילבוס', contents: [f('syllabus.pdf'), f('big.pdf', 20 * 1048576), f('photo.jpg')] }] },
    { section: 3, name: 'שבוע 3', modules: [{ name: 'הרצאה 3', contents: [f('lecture3.pdf')] }, { name: 'קישורי זום', contents: [f('zoom.docx')] }] },
  ]);
  assert.deepEqual(got.map((x) => [x.filename, x.where]), [['syllabus.pdf', 'מבוא'], ['zoom.docx', 'שבוע 3']]);
});

test('a full sync reads the opening files, once (demo course 103: links only in its syllabus)', async () => {
  const { MoodleClient, syncAll } = await import('../lib/moodle.js');
  const { fakeFetch, DEMO_TOKEN } = await import('../lib/fakeMoodle.js');
  const base = 'https://moodle.example.ac.il';
  let fetched = 0;
  const f = fakeFetch(base);
  const counting = (url, o) => { if (String(url).includes('/pluginfile.php/')) fetched++; return f(url, o); };
  const d = await syncAll(new MoodleClient(base, DEMO_TOKEN, counting));
  assert.deepEqual(d.zoom[103].map((z) => [z.role, z.who, z.file]), [['lecture', 'ד״ר יעל בן־דוד', 'סילבוס.txt'], ['tutorial', null, 'סילבוס.txt']]);
  assert.ok(fetched > 0);
  const first = fetched;
  const again = await syncAll(new MoodleClient(base, DEMO_TOKEN, counting), { zoomFiles: d.zoomFiles });
  assert.equal(fetched, first, 'files already read are not downloaded again');
  assert.deepEqual(again.zoom[103], d.zoom[103]);
});

// ---- the owner's real examples (2026-12-14), names and tokens replaced ----
const { zoomFromPaste, stableZoom, whoInLabel } = await import('../lib/zoom.js');
const fx = (n) => fs.readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8');
import fs from 'node:fs';

test('a staff table: each link takes its role from its row, or "office hours" from its column, and the row\'s name', () => {
  const contacts = ['נועה לוי', 'עמיר כהן', 'דנה שפירא', 'גיל רוזן'];
  const z = courseZoom({ contacts, sections: [{ name: 'מבוא', summary: fx('zoom-staff-table.html') }] });
  assert.deepEqual(z.map((x) => [x.role, x.who, x.id]), [
    ['lecture', 'נועה לוי', '90000523645'],
    ['lecture', 'עמיר כהן', '90000209458'],
    ['tutorial', 'גיל רוזן', '90000628374'],
    ['office', 'עמיר כהן', '90002513496'],
  ], 'a Panopto link and an e-mail are not Zoom; "אין שידור זום" has no link');
  const unknown = courseZoom({ contacts: [], sections: [{ name: 'מבוא', summary: fx('zoom-staff-table.html') }] });
  assert.equal(unknown[0].who, 'ד"ר נועה לוי', 'not in the contacts: the row\'s name cell');
});

test('Zoom inside Moodle (LTI) links become the meeting\'s own link, which does not expire', () => {
  assert.equal(stableZoom('https://applications.zoom.us/lti/rich/j/90000418916?oauth_consumer_key=X&x_zm_session_id_token=T'), 'https://zoom.us/j/90000418916');
  assert.equal(stableZoom('https://tau-ac-il.zoom.us/j/1234567890?pwd=x'), 'https://tau-ac-il.zoom.us/j/1234567890?pwd=x', 'an ordinary link stays');
});

test('pasted list "label: link" (פונקציות מרוכבות): roles and people from each label', () => {
  const z = zoomFromPaste(fx('zoom-paste-complex.txt'), ['דני כהן לוי', 'עוז ברק']);
  assert.equal(z.length, 12);
  assert.ok(z.every((x) => x.url.startsWith('https://zoom.us/j/')));
  const by = (id) => z.find((x) => x.id === id);
  assert.deepEqual([by('90000418916').role, by('90000418916').who], ['lecture', 'דני כהן לוי'], 'a first name that only one lecturer has');
  assert.deepEqual([by('90000942561').role, by('90000942561').who], ['tutorial', 'מייק']);
  assert.deepEqual([by('90001361477').role, by('90001361477').who], ['office', 'מייק']);
  assert.deepEqual([by('90001675664').role, by('90001675664').who], ['office', 'רונית']);
  assert.deepEqual([by('90000314187').role, by('90000314187').who, by('90000314187').label], ['tutorial', 'יואב', 'תרגולים של יואב - יום חמישי'], 'the label on the line above');
  assert.equal(by('90002094580').who, 'אבי');
  assert.equal(by('90001570935').who, 'בוריס');
});

test('pasted calendar list (פיזיקה קוונטית): labels from the line above; dates and times skipped; the course\'s number means its lecture', () => {
  const z = zoomFromPaste(fx('zoom-paste-quantum.txt'), []);
  assert.deepEqual(z.map((x) => [x.id, x.role, x.who, x.label]).sort(), [
    ['90000733103', 'tutorial', 'נגה', 'תרגולי יום רביעי- נגה'],
    ['90001152019', 'tutorial', 'אלעד', 'תרגול קבוצה 06 - אלעד'],
    ['90001780393', 'tutorial', 'נגה', 'תרגולי יום שני- נגה'],
    ['90001989851', 'tutorial', 'אלעד', 'תרגול קבוצה 03 (אלעד)'],
    ['90002304038', 'lecture', null, 'Quantum and Solid State Physics'],
    ['90002618225', 'lecture', 'Ofer Kfir', 'QM&SSP - Ofer Kfir'],
  ].sort());
  assert.equal(whoInLabel('05122830 - Quantum and Solid State Physics'), null);
});
