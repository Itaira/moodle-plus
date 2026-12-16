// One-off class changes (lib/classchanges.js): checked on the way in, applied to the week's occurrences.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanChanges, applyClassChanges, findEntry } from '../lib/classchanges.js';
import { expandEntries } from '../lib/timetable.js';

// Wednesday 2026-12-02 is day 3; Thursday 2026-12-03 is day 4.
const ENTRIES = [
  { id: 'art-circ-tut', day: 3, start: '12:00', end: '14:00', title: 'מעגלים', type: 'tutorial', location: 'הנדסה 102', courseId: 5 },
  { id: 'art-lab', day: 4, start: '08:00', end: '12:00', title: 'מעבדה', type: 'lab', location: 'שנקר', dates: { '2026-12-03': { note: 'מעגלים חשמליים', location: 'שנקר 201' } } },
];
const from = new Date(2026, 10, 29).getTime(); // Sunday 29.11
const to = from + 7 * 86400_000;
const week = (changes) => applyClassChanges(expandEntries(ENTRIES, from, to), ENTRIES, changes, from, to);
const hm = (ms) => new Date(ms).toTimeString().slice(0, 5);

test('findEntry: the entry id or the schedule page\'s session id', () => {
  assert.equal(findEntry(ENTRIES, 'circ-tut').id, 'art-circ-tut');
  assert.equal(findEntry(ENTRIES, 'art-lab').id, 'art-lab');
  assert.equal(findEntry(ENTRIES, 'x'), null);
});

test('cleanChanges: keeps known fields, skips what does not fit', () => {
  const { changes, skipped } = cleanChanges([
    { sessionId: 'circ-tut', type: 'cancel', date: '2026-12-02', note: 'מילואים', mailUrl: 'https://mail.google.com/x', confidence: 'low', junk: 1 },
    { classId: 'circ-tut', type: 'cancel', date: '2026-12-03' },             // not a Wednesday
    { classId: 'lab', type: 'cancel', date: '2026-12-10' },                  // not one of the lab's dates
    { classId: 'circ-tut', type: 'move', date: '2026-12-02', newStart: '25:00' },
    { classId: 'circ-tut', type: 'shout', date: '2026-12-02' },
    { classId: 'circ-tut', type: 'cancel', date: '2026-12-02' },             // duplicate
    { classId: 'circ-tut', type: 'info', date: '2026-12-02', mailUrl: 'javascript:alert(1)' },
  ], ENTRIES);
  assert.deepEqual(changes[0], { classId: 'art-circ-tut', type: 'cancel', date: '2026-12-02', note: 'מילואים', mailUrl: 'https://mail.google.com/x', low: true, id: 'chg-1' });
  assert.equal(changes.length, 2);
  assert.equal(changes[1].mailUrl, undefined, 'only Gmail links');
  assert.deepEqual(skipped.map((x) => x.index), [1, 2, 3, 4, 5]);
});

test('applyClassChanges: cancel stays, faded; moved to another day; new time or room; extra; notice', () => {
  const { changes } = cleanChanges([
    { classId: 'lab', type: 'cancel', date: '2026-12-03', note: 'בוטל' },
    { classId: 'circ-tut', type: 'move', date: '2026-12-02', newDate: '2026-12-03', newStart: '18:00', newEnd: '20:00', newRoom: 'הנדסה 010' },
    { classId: 'circ-tut', type: 'extra', date: '2026-12-04', newStart: '10:00', newEnd: '11:00', title: 'תגבור' },
  ], ENTRIES);
  const w = week(changes);
  const lab = w.find((o) => o.entryId === 'art-lab');
  assert.equal(lab.cancelled, true);
  assert.equal(lab.change.label, 'בוטל');
  const [ghost, moved, extra] = w.filter((o) => o.entryId === 'art-circ-tut');
  assert.equal(ghost.cancelled, true);
  assert.equal(ghost.change.label, 'הועבר ליום חמישי 3.12 18:00');
  assert.equal(new Date(moved.start).getDate(), 3);
  assert.equal(hm(moved.start), '18:00');
  assert.equal(moved.location, 'הנדסה 010');
  assert.equal(moved.change.label, 'הוזז מיום רביעי 2.12');
  assert.equal(extra.extra, true);
  assert.equal(extra.change.label, 'תגבור');
  assert.equal(new Date(extra.start).getDate(), 4);

  const same = week(cleanChanges([
    { classId: 'circ-tut', type: 'move', date: '2026-12-02', newRoom: 'וולפסון 010' },
    { classId: 'circ-tut', type: 'info', date: '2026-12-02', note: 'בזום' },
  ], ENTRIES).changes).find((o) => o.entryId === 'art-circ-tut');
  assert.equal(same.location, 'וולפסון 010');
  assert.equal(same.change.label, 'חדר חדש');
  assert.equal(same.cancelled, undefined);
  assert.deepEqual(same.notices.map((n) => n.note), ['בזום']);

  assert.equal(week([]).length, 2, 'no changes: as before');
});
