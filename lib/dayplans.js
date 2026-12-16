// The person's own day items (user.dayPlans) as dated occurrences (owner, 2026-12-02). A one-off item is itself; a weekly
// one (`weekly: true`) repeats every 7 days from its first occurrence (its own `start` / `end`) at the same Israel
// wall-clock time, also across DST changes, minus the weeks in `skip`; `doneOn` marks single weeks done. docs/timetable.md.
import { wall, zoned, addDaysStr } from './library.js';

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86400_000;

/** Occurrences of `plans` that overlap [from, to): { ...plan, start, end, occ: 'YYYY-MM-DD' | null, done }. */
export function expandPlans(plans = [], from, to) {
  const out = [];
  for (const p of plans) {
    if (!p.weekly) {
      if (p.end > from && p.start < to) out.push({ ...p, occ: null, done: !!p.done });
      continue;
    }
    const a = wall(p.start);
    const b = wall(p.end);
    const spanDays = Math.round((Date.parse(`${b.date}T00:00:00Z`) - Date.parse(`${a.date}T00:00:00Z`)) / DAY);
    const skip = new Set(p.skip || []);
    const doneOn = new Set(p.doneOn || []);
    // first week that can overlap `from`
    let date = a.date;
    if (from - DAY * 8 > p.start) date = addDaysStr(a.date, Math.floor((from - p.start) / (7 * DAY) - 1) * 7);
    for (let n = 0; n < 1000; n++, date = addDaysStr(date, 7)) {
      const start = zoned(date, a.hour) + a.minute * 60000;
      if (start >= to) break;
      const end = zoned(addDaysStr(date, spanDays), b.hour) + b.minute * 60000;
      if (end <= from || skip.has(date)) continue;
      out.push({ ...p, start, end, occ: date, done: doneOn.has(date) });
    }
  }
  return out.sort((x, y) => x.start - y.start);
}
