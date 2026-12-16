import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, buildSlots, subtractIntervals, parseHHMM, startOfDay } from '../lib/planner.js';

const H = 3600_000;
const D = 24 * H;
// A fixed Sunday 08:00 local time.
const base = (() => { const d = new Date(2026, 10, 1, 8, 0, 0, 0); return d.getTime(); })();
const everyDay = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, { start: '09:00', end: '13:00' }]));
const settings = { availability: everyDay, sessionMin: 60, breakMin: 0, maxDailyMin: 240, maxTaskSessionsPerDay: 4, bufferHours: 0 };

test('parseHHMM', () => {
  assert.equal(parseHHMM('09:30'), 570);
  assert.equal(parseHHMM('bad'), null);
});

test('subtractIntervals carves busy blocks out', () => {
  assert.deepEqual(subtractIntervals(0, 10, [{ start: 2, end: 4 }, { start: 8, end: 12 }]), [[0, 2], [4, 8]]);
});

test('slots skip classes and respect availability', () => {
  const day = startOfDay(base);
  const busy = [{ start: day + 10 * H, end: day + 11 * H }];
  const slots = buildSlots({ from: base, to: day + D, busy, settings });
  assert.deepEqual(slots.map((s) => new Date(s.start).getHours()), [9, 11, 12]);
});

test('earliest deadline is scheduled first', () => {
  const tasks = [
    { id: 'late', title: 'Late', kind: 'assign', due: base + 5 * D, estimateMin: 120 },
    { id: 'soon', title: 'Soon', kind: 'assign', due: base + 1 * D, estimateMin: 120 },
  ];
  const plan = buildPlan({ now: base, tasks, settings });
  assert.equal(plan.sessions[0].refId, 'soon');
  assert.equal(plan.sessions[1].refId, 'soon');
  assert.equal(plan.status.soon.state, 'on-track');
  assert.equal(plan.status.late.planned, 2);
});

test('work that cannot fit is flagged at-risk', () => {
  const tasks = [{ id: 'big', title: 'Huge project', kind: 'assign', due: base + 1 * D, estimateMin: 600 }];
  const plan = buildPlan({ now: base, tasks, settings });
  assert.equal(plan.status.big.state, 'at-risk');
  assert.equal(plan.status.big.planned, 4); // only 4h available before due
  assert.equal(plan.warnings.length, 1);
});

test('daily cap and per-task cap are respected', () => {
  const tasks = [{ id: 't', title: 'T', kind: 'assign', due: base + 10 * D, estimateMin: 600 }];
  const plan = buildPlan({ now: base, tasks, settings: { ...settings, maxTaskSessionsPerDay: 2 } });
  const perDay = {};
  for (const s of plan.sessions) perDay[new Date(s.start).toDateString()] = (perDay[new Date(s.start).toDateString()] || 0) + 1;
  assert.ok(Object.values(perDay).every((n) => n <= 2));
  assert.equal(plan.status.t.state, 'on-track');
});

test('done and hidden tasks are ignored; doneMin reduces work', () => {
  const tasks = [
    { id: 'a', title: 'A', kind: 'assign', due: base + 3 * D, estimateMin: 120, done: true },
    { id: 'b', title: 'B', kind: 'assign', due: base + 3 * D, estimateMin: 120, hidden: true },
    { id: 'c', title: 'C', kind: 'assign', due: base + 3 * D, estimateMin: 180, doneMin: 120 },
  ];
  const plan = buildPlan({ now: base, tasks, settings });
  assert.deepEqual([...new Set(plan.sessions.map((s) => s.refId))], ['c']);
  assert.equal(plan.sessions.length, 1);
});

test('exam prep is spread over several days, before the exam day', () => {
  const exam = { id: 'ex', title: 'Calculus exam', courseId: 1, date: startOfDay(base + 10 * D) + 9 * H, prepHours: 6 };
  const plan = buildPlan({ now: base, exams: [exam], settings: { ...settings, examSpreadDays: 10 } });
  const days = new Set(plan.sessions.map((s) => new Date(s.start).toDateString()));
  assert.equal(plan.sessions.length, 6);
  assert.ok(days.size >= 4, `expected spread, got ${days.size} days`);
  assert.ok(plan.sessions.every((s) => s.end <= startOfDay(exam.date)));
});

test('homework buffer makes work finish before the due day', () => {
  const tasks = [{ id: 'h', title: 'H', kind: 'assign', due: startOfDay(base + 3 * D) + 23 * H, estimateMin: 120 }];
  const plan = buildPlan({ now: base, tasks, settings: { ...settings, bufferHours: 24 } });
  assert.ok(plan.sessions.every((s) => !s.late));
});

test('exam prep still fits when the days right before the exam are days off', () => {
  // base is a Sunday; exam the following Sunday 09:00; Friday short, Saturday off.
  const avail = { ...everyDay, 5: { start: '10:00', end: '11:00' }, 6: null };
  const exam = { id: 'ex', title: 'Exam', date: startOfDay(base + 7 * D) + 9 * H, prepHours: 8 };
  const plan = buildPlan({ now: base, exams: [exam], settings: { ...settings, availability: avail, examSpreadDays: 7 } });
  assert.equal(plan.status.ex.state, 'on-track');
  assert.equal(plan.sessions.length, 8);
  assert.ok(plan.sessions.every((s, i, a) => i === 0 || a[i - 1].start <= s.start), 'sessions sorted');
});

test('a 60 minute task with 50 minute sessions is one session, not two', () => {
  const tasks = [{ id: 'q', title: 'Q', kind: 'quiz', due: base + 3 * D, estimateMin: 60 }];
  const plan = buildPlan({ now: base, tasks, settings: { ...settings, sessionMin: 50 } });
  assert.equal(plan.sessions.length, 1);
});

test('exams whose prep window starts beyond the planning horizon are not pulled forward', () => {
  const far = { id: 'far', title: 'Far exam', date: startOfDay(base + 70 * D) + 9 * H, prepHours: 12 };
  const plan = buildPlan({ now: base, exams: [far], settings: { ...settings, examSpreadDays: 14, horizonDays: 28 } });
  assert.equal(plan.sessions.length, 0);
  assert.equal(plan.warnings.length, 0);
});

test('exam prep stays inside its spread window when the exam is beyond the horizon edge', () => {
  const exam = { id: 'ex', title: 'Exam', date: startOfDay(base + 34 * D) + 9 * H, prepHours: 8 };
  const plan = buildPlan({ now: base, exams: [exam], settings: { ...settings, examSpreadDays: 14, horizonDays: 28 } });
  const windowStart = exam.date - 14 * D;
  assert.ok(plan.sessions.length > 0, 'some prep is planned');
  assert.ok(plan.sessions.every((s) => s.start >= windowStart - D), 'no prep before the spread window');
  assert.equal(plan.warnings.length, 0);
});
