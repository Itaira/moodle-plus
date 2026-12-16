// Homework not handed in, found in the course materials (lib/practice.js, docs/practice.md). The fixtures are the
// shapes real TAU courses used on 2026-12-04.
import test from 'node:test';
import assert from 'node:assert/strict';
import { practiceInCourse, practiceItems } from '../lib/practice.js';

const f = (filename, t = 1_000) => ({ filename, fileurl: `https://moodle.tau.ac.il/webservice/pluginfile.php/1/${encodeURIComponent(filename)}`, mimetype: 'application/pdf', timemodified: t });
let mid = 0;
const mod = (modname, name, files = [], extra = {}) => ({ id: ++mid, modname, name, url: `https://moodle.tau.ac.il/mod/${modname}/view.php?id=${mid}`, files, ...extra });
const sec = (name, modules) => ({ id: ++mid, name, modules });
const titles = (xs) => xs.map((x) => x.title);

test('a "לא להגשה" section: each sheet, paired with its solution', () => {
  const out = practiceInCourse(1, [sec('תרגילי בית עם פתרונות - לא להגשה', [
    mod('resource', 'מטלה 1', [f('מערכות לוגיות - תרגיל בית 1.pdf', 5)]), mod('resource', 'פתרון 1', [f('תרגיל בית 1 - פתרון.pdf')]),
    mod('resource', 'מטלה 2', [f('תרגיל בית 2.pdf', 9)]), mod('resource', 'פתרון 2', [f('תרגיל בית 2 - פתרון.pdf')]),
  ])]);
  assert.deepEqual(titles(out), ['מטלה 1', 'מטלה 2']);
  assert.equal(out[0].solution.title, 'פתרון 1');
  assert.equal(out[1].publishedAt, 9);
  assert.match(out[0].id, /^prac-\d+$/);
  assert.equal(out[0].file.filename, 'מערכות לוגיות - תרגיל בית 1.pdf');
});

test('problem sets next to tutorials; the tutorial and the solution are not homework', () => {
  const out = practiceInCourse(2, [1, 2].map((n) => sec(`תרגול ${n}`, [
    mod('resource', `Tutorial${n}`, [f(`Tutorial${n}.pdf`)]), mod('resource', `Problem Set 0${n}`, [f(`Problem Set 0${n}.pdf`)]),
    mod('resource', `Problem Set Solution 0${n}`, [f(`Problem Set Solution 0${n}.pdf`)]),
  ])));
  assert.deepEqual(titles(out), ['Problem Set 01', 'Problem Set 02']);
  assert.equal(out[1].solution.title, 'Problem Set Solution 02');
});

test('a week\'s folder: the sheet without solutions is homework, the one with them is its solution; one sheet put up twice is one', () => {
  const out = practiceInCourse(3, [
    sec('תרגולים של דוד', [mod('folder', 'שבוע 4 - מ"מ בדיד', [f('קובץ תרגילים 4 - ללא פתרונות.pdf'), f('קובץ תרגילים 4 - כולל פתרונות.pdf')])]),
    sec('תרגילים שבועיים', [mod('resource', 'קובץ תרגילים 4 - מ"מ בדיד (ללא פתרונות)', [f('a.pdf')]), mod('resource', 'קובץ תרגילים 4 - מ"מ בדיד (כולל פתרונות)', [f('b.pdf')]),
      mod('resource', 'תרגיל בית 1 - יחסים ופעולות', [f('hw1.pdf')]), mod('resource', 'תרגיל בית 1 - פתרון', [f('hw1s.pdf')])]),
  ]);
  assert.deepEqual(titles(out).sort(), ['קובץ תרגילים 4 - מ"מ בדיד (ללא פתרונות)', 'תרגיל בית 1 - יחסים ופעולות'].sort(), 'the weekly section\'s copy is kept');
  assert.equal(out.find((x) => x.title.startsWith('קובץ')).solution.title, 'קובץ תרגילים 4 - מ"מ בדיד (כולל פתרונות)');
});

test('what is handed in, and what is not homework, is left out', () => {
  const out = practiceInCourse(4, [
    sec('תרגיל בית 1', [mod('forum', 'פורום שאלות תרגיל בית 1'), mod('assign', 'הגשת תרגיל בית 1'), mod('resource', 'גליון 1 להגשה 26-27א', [f('g1.pdf')])]),
    sec('תרגילי בית', [mod('assign', 'תרגיל בית 02'), mod('resource', 'המחשה אינטראקטיבית לתרגיל בית 02', [f('x.html')]), mod('resource', 'חוברת תרגילים ופתרונות - לא להגשה', [f('b.pdf')])]),
    sec('מבוא', [mod('resource', 'הנחיות להכנת מטלת הקורס', [f('m.docx')]), mod('resource', 'נהלי הגשת תרגילי בית', [f('n.pdf')]), mod('resource', 'תרגול 3 - הסתברות מותנה', [f('t.pdf')])]),
    sec('נושא 3', [mod('resource', 'נושא 3: שיטות ישירות לפתרון מעגלים', [f('l.pdf')])]),
    sec('תרגילים ודוגמאות נוספות', [mod('resource', 'תרגילים נוספים 2', [f('e2.pdf')]), mod('resource', 'תרגילים נוספים 2 - פתרון', [f('e2s.pdf')])]),
  ]);
  assert.deepEqual(titles(out), ['תרגילים נוספים 2']);
  assert.equal(out[0].solution.title, 'תרגילים נוספים 2 - פתרון', 'not the lecture that mentions פתרון');
});

test('practiceItems: every course, newest first, hidden courses left out', () => {
  const contents = {
    10: [sec('תרגילי בית - לא להגשה', [mod('resource', 'מטלה 1', [f('a.pdf', 100)])])],
    11: [sec('תרגול 1', [mod('resource', 'Problem Set 01', [f('p.pdf', 200)])])],
  };
  assert.deepEqual(practiceItems(contents).map((x) => x.courseId), [11, 10]);
  assert.deepEqual(practiceItems(contents, new Set([11])).map((x) => x.courseId), [10]);
});
