# Planner / study-plan engine (`lib/planner.js`)

Back to [main](main.md). Pure functions, no I/O; tested in `test/planner.test.js`.

## Paused unless the person turns it on (2026-12-02)

The owner: "I don't want an automated planner, put it on pause unless someone chooses to use it", "let me plan my
sessions manually". `settings.autoPlan` (default `false`, so off for everyone, friends who used it included) gates
`computePlan` in `lib/app.js`: off, it returns `{ sessions: [], status: {}, warnings: [], from: now, to: null, paused: true }`,
so no automatic study shows anywhere (היום, שבוע, מערכת, the warnings banner) and the Claude connector's `get_study_plan`
answers `{ paused: true, note }`. The switch "תכנון לימוד אוטומטי" is in הגדרות → תכנון לימוד; the planner's own rows
(study hours, session length, breaks, caps, buffer, exam spread, default estimates) show only while it is on. People
place their own sessions instead: [timetable.md](timetable.md) "Tap a free time". Tests: `test/hosted.test.js`
"the planner is paused…"; tests that need sessions turn it on first. Spec and plan: `docs/superpowers/`.

## Inputs

* **tasks**: Moodle deadlines + custom to-dos, merged with user overrides
  (`estimateMin`, `doneMin`, `done`, `hidden`, and an own `due`: see "Own due dates" below).
* **exams**: `{ date, prepHours, doneMin }`, added by the user (or accepted from Moodle
  calendar suggestions: one-off events whose name matches exam/midterm/final/מבחן/בחינה).
* **busy**: class occurrences (timetable + Moodle class events), exam slots, and the user's own day items (`user.dayPlans`, the "+" on today's schedule).
* **settings**: availability per weekday, `sessionMin`, `breakMin`, `maxDailyMin`,
  `maxTaskSessionsPerDay`, `bufferHours`, `examSpreadDays`, `weeklyReviewMin`,
  `defaultEstimateMin` per kind, `horizonDays`.

## Own tasks without a due date (2026-12-01)

An own task may have `due: null` ("בלי מועד הגשה" in the form). Like a Moodle item without a date it is never planned;
it waits in the lists and, when pinned, in עדיפות on היום ([priority.md](priority.md)).

## Own due dates (2026-11-25)

Any Moodle item's due date can be set or moved by hand: homework sheet → **קביעת מועד** (no date, e.g. TAU's lab reports)
or **שינוי מועד**. Moodle's date stays the default.

* Stored as `user.taskOverrides[id] = { due, dueBase }`; `dueBase` is Moodle's date when the person saved (null: none).
  `PUT /api/tasks/:id { due }` sets it (a time in ms, 2000–2100, else 400; an unknown item is 404);
  `{ resetDue: true }` drops it ("חזרה למועד מ־Moodle" in the dialog).
* `mergedTasks` (`dueOf` in `lib/app.js`) uses the own date **only while Moodle still says `dueBase`**. When the lecturer
  sets or moves the date in Moodle, Moodle's new date wins again (the stale override is ignored, not deleted).
* Each task carries `moodleDue` and `dueEdited`; the sheet shows "קבעת בעצמך · ב־Moodle: …". The planner, Today, the week
  view and the Claude connector all read the merged date, so a lab report with a date gets study sessions like any other.
* Custom to-dos keep their own `due` (edited in their own form, validated the same way).
* Tests: `test/due.test.js`.

## Algorithm

1. **Slots**: for each day up to the horizon, the availability window minus busy blocks,
   cut into `sessionMin` chunks separated by `breakMin`.
2. **Units**: remaining work ÷ session length (rounded up with ~25% slack, so 60 min with
   50-minute sessions is one session, not two).
   * homework: release = max(now, available-from), soft deadline = due − buffer, hard = due
   * exam prep: releases **staggered** evenly from `examSpreadDays` before the exam to the
     evening before (spaced repetition rather than cramming)
   * weekly review (optional): one batch per course per week
3. **Earliest-deadline-first**: walk slots chronologically; each slot gets the released unit
   with the earliest soft deadline (ties: homework > quizzes > exam prep > review), subject to
   the daily cap and the per-task-per-day cap.
4. **Second pass**: exam units left unplaced by the stagger (e.g. the days before the exam are
   days off) may use any remaining earlier slot **inside the exam's prep window** (never before
   `examSpreadDays` before the exam).
   Prep units whose staggered release falls beyond the planning horizon are not created yet; they appear
   automatically as the window comes into range (the exam card says "ההכנה תתוכנן החל מ־…"). Fixed on
   2026-11-04: previously far-off exams (January, horizon 28 days) had all their prep pulled into November.
   An exam with `prepHours: 0` (e.g. a backup מועד ב׳) only shows its date/countdown.
5. **Status** per task/exam: `on-track`, `tight` (some sessions after the soft deadline), or
   `at-risk` (doesn't fit before the hard deadline → warning shown in the UI).

The plan is recomputed on every state request, so logging progress ("✓ Did it", hours done),
changing estimates or availability re-plans instantly. The plan starts from "now"; past
sessions are not kept.
