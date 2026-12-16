# Saved schedules + schedule builder (added 2026-11-10)

Back to [main](main.md) · related: [timetable](timetable.md), [UI](ui.md).

## What it does
* **מערכת שעות** has a bar under the title: a dropdown of saved schedules (the active one is marked "· פעילה"),
  **עריכה** (open the viewed schedule in the builder) and **בנה מערכת חדשה** (name it, starts blank, opens the builder).
  On the phone the last two are round icon buttons (pencil, +) so all three fit one row; on Mac they keep their labels.
* Picking a schedule that is **not** active shows a preview (phone: the weekly grid + class list; Mac: the same board as usual)
  with a banner and **החלה** (Apply, with a confirm) and **מחיקה**. Nothing changes in the rest of the app until Apply.
* **Apply** makes that schedule drive the whole app (today, week, planner busy time, sheets). The previous one is kept as is.
* The existing timetable became **"Main"** automatically. New schedules default to "Schedule N"; any name (≤ 40 chars, unique).

## The builder (`#/builder`, `viewBuilder()` in `public/app.js`)
A replica of the TAUy builder (`~/claude-projects/tauy/app/app/schedule.tsx`) in this app's design:
search (300 ms debounce) → course suggestions (name, code, semesters, "במערכת" if already added) → pick a course →
one card per **קבוצה** (group number, semester label "סמ׳ א׳ 26", lecturer, הוסף/הסר pill, each lesson with a type chip
שיעור/תרגיל/מעבדה, day + time, building + room) → **שבועי**: TAUy's grid (08–21, 54 px/hour, Sunday at the right, course colour
as a soft fill + leading rule; tap a block → confirm → remove). Week tools: **ייצוא ליומן** (.ics, weekly events from the coming
Sunday or the semester start, 14 weeks, Asia/Jerusalem) and **ניקוי**. Phone: חיפוש | שבועי tabs (as TAUy); Mac: side by side.
Every change saves immediately (optimistic, writes queued in order). Editing the query goes back to the suggestions.

Additions over TAUy: an overlap label on a group that clashes with a class already in the schedule (same semester only);
the room keeps its building; overlapping blocks sit side by side (`layoutDay` lanes) instead of on top of each other;
catalogue courses you're enrolled in on Moodle are linked to that Moodle course (by code, else exact name), so they get its
colour and show up with its materials/tasks; other courses get a colour from the course palette and keep it (`entry.color`).
Not ported: TAUy's local `.docx` import.

## Data
* `user.schedules = [{ id, name, entries, created }]`, `user.activeSchedule = id`.
  **The active schedule's classes live in `user.timetable`** (its record has `entries: null`), so every existing reader and the
  per-class `/api/timetable` CRUD keep working unchanged. Apply swaps lists. `ensureSchedules()` (lib/app.js) migrates old state.
* Builder entries are normal timetable entries plus `catalogId, courseCode, group, semester, sectionType, color`.
  `cleanEntry()` whitelists fields and validates day/time; ≤ 20 schedules, ≤ 200 classes each.
* `publicState().schedules` = `[{ id, name, active, entries }]` (entries resolved for the active one).

## API
| | |
|---|---|
| `POST /api/schedules {name, entries?}` | create (blank by default) → state + `createdId` |
| `PUT /api/schedules/:id {name?, entries?}` | rename / replace classes (active → writes `user.timetable`) |
| `DELETE /api/schedules/:id` | delete (400 for the active one) |
| `POST /api/schedules/:id/apply` | make it active |
| `GET /api/catalog?q=` | distinct matching courses (name, code digits, lecturer; ≤ 12) |
| `GET /api/catalog?code=0512-2832` | every lesson of one course, current + next semester |

## Catalogue (`lib/catalog.js`)
Port of TAUy's `supabase/functions/tau-courses-search`: public Arazim JSON (`arazim-project.com/data/info.json`,
`courses-<sem>.json`; tau-plan.com keeps its own copy in Supabase, not this feed), current semester + the next, ~10k lesson rows, cached in memory 6 h per
function instance (cold load ~2–5 s, then instant). TAU only. If Arazim is down the builder says "שגיאת חיבור".

Tests: `test/schedules.test.js` (catalogue transform/search, create, edit draft, apply/swap back, delete rules).

### Which semester (fixed 2026-12-09)
Arazim names a semester by the year the academic year **ends**: `2027a` = fall 2026 (exams Feb 2027), `2027b` = spring 2027.
Its `info.json` `currentSemester` goes stale (in Dec 2026 it still said `2026a`, last year's timetable), so the builder showed
last year's groups and hours. `semesterFor(date)` (Aug–Feb → fall `<year it ends>a`, Mar–Jul → spring `b`) now decides;
Arazim's value wins only when later. `pickSemesters()` loads that one + the next; if it isn't published yet, the latest
published one. Labels follow Arazim (`2027a` → "סמ׳ א׳ 27"). Classes added before the fix keep last year's hours (their
`semester` is `2026a`/`2026b`): remove and re-add them. Test: `test/schedules.test.js` ("picks this semester by date").
