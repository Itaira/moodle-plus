# Timetable (`lib/timetable.js`)

Back to [main](main.md).

* **Several schedules** can be saved; `user.timetable` always holds the **active** one. See [schedule-builder.md](schedule-builder.md).
* **Weekly entries** (`user.timetable`): `{ courseId, title, type, day 0-6, start, end, location, lecturer }` (builder entries add `catalogId, courseCode, group, semester, color`; `color` is used when there is no Moodle course).
  `expandEntries()` turns them into dated occurrences, limited to `settings.semester` start/end if set.
* **Moodle class events**: calendar events with a duration and no activity module.
  `classEventsFromCalendar()` shows them in the week grid (dotted border) unless a timetable
  entry already covers the same course + start time.
* **Import**: `detectRecurring()` groups Moodle class events by course + name + weekday + time.
  Groups seen at least twice become suggestions ("Found N recurring classes"). Lecturer is
  pre-filled from the course contacts; type is guessed from the name (tutorial/תרגול, lab/מעבדה).
* Many universities don't publish the timetable in Moodle; then the user adds classes by hand.
  The lecturer field autocompletes from Moodle course contacts.
* Classes are "busy" time for the planner, so study sessions never overlap them.
* **Dated classes:** an entry with `dates: { 'YYYY-MM-DD': { note, location } }` meets only on those days (a lab every other
  week), in that day's room, titled `<title> · <note>`. First used by Friend A's schedule page ([artifact-schedule.md](artifact-schedule.md)).
* **One-off changes** (`user.classChanges`, `lib/classchanges.js`): a class cancelled, moved, given an extra session or a
  notice on one date, applied in `classOccurrences`. Written only by the connector's `sync_class_changes` (Friend A's page).
  Details in [artifact-schedule.md](artifact-schedule.md).

* TAU (the first real site) publishes **no** class times in the Moodle calendar, so the timetable
  is entered by hand. On 2026-11-04 it was filled in from the student's timetable screenshot (13 weekly
  classes, `fromScreenshot: true`). Group numbers are kept in the title, e.g. `אנליזה הרמונית (01)`.

## Own sessions: length, every week, the Mac week (2026-12-02)

With the planner paused by default ([planner.md](planner.md)), people place their own study sessions.

* **The free-time panel** (`slotSheet`, phone and Mac) has length buttons `30′ 45′ 1:00 1:30 2:00 עד HH:MM` (only what
  fits the free time; "עד" = until it ends; default = the session length setting, capped) and a **כל שבוע** switch. The
  dashed rectangle and the title's hours follow the choice (`slotLenChanged`). State: `ttSlotNow = { start, end, len, weekly }`.
  The default is the button nearest the session length setting (50 → 45′), so one is always chosen.
* **Mac שבוע:** the "פנוי" windows are buttons (`wkSlot`): a click opens the panel at the half hour clicked (Enter: the
  window's start), with a dashed "+ כאן" (`.wk-ghost`) on the day card. Hovering shows the dashed box a click would place,
  with its hours (`.wk-hover`, `wkHover`; same math as the click, `wkSlotAt`), instead of lighting up the whole window
  (owner 2026-12-02). **Past days too** (owner 2026-12-02: "so if I want a recurring session I won't have to go to next
  week"): free time behind now is drawn fainter (`.wf.past`, grey stripes) and opens the same panel; `freeSlotAt` no
  longer moves a tap up to now, so the phone's tap works on past hours too. The week's "פנויות עוד" still counts only
  the time ahead. Free windows are ≥ 30 min, inside the
  study hours when the planner is on, else inside `dayStartHour`–`dayEndHour`; classes count as busy even when filtered out,
  and exams for their whole length (`examBusy`, 180 min by default; also in `freeSlotAt`).
* **Counts** (week KPI and curve, day headers, the homework summary, per-course hours on מבחנים) use `studyIn()`: the
  planner's sessions plus own sessions placed for a homework or an exam. While paused, the exam card says "אפשר להוסיף
  מפגשי הכנה בלחיצה על זמן פנוי". Editing a weekly item and deleting asks which weeks too (`askWeeks`).
* **Library rooms are where you study, not busy time** (owner, 2026-12-02: "let me still be able to put study sessions
  even when I have rooms booked there"). Free windows and `freeSlotAt` ignore library blocks (`x.lib`), so free time
  runs through a booked room, and the room's card has **מפגש לימוד בחדר** (`libStudy`, deployed 2026-12-02 ~18:46): the panel for what is still free
  in the room's hours (`openSlot`, shared with the Mac click). A session placed there sits beside the room block. The
  automatic planner (when on) still keeps off room time, as before ([library.md](library.md)).
* **Owned sessions:** a pick stores `refId` + `kind` (`'task' | 'exam'`) on the own item. Its sheet ("מפגש לימוד שלי")
  shows the homework or exam, and once started **עשיתי · לרשום N** logs the minutes there (`didSession`) and marks it done.
* **Weekly items** (`weekly: true` on a `user.dayPlans` item, also from the "+" form's switch): its own `start` / `end` are
  the first occurrence; it repeats every 7 days at the same Israel wall-clock time (DST-safe), no end date. `skip`
  (dates) removes single weeks, `doneOn` (dates) marks single weeks done. `PUT /api/dayPlans/:id { skip }` /
  `{ occ, done }`. Delete asks **רק השבוע** / **כל השבועות**; edit changes the whole series. Expanded by
  `expandPlans()` (`lib/dayplans.js`; planner busy time and the connector's timetable) and `planOccurrences()` in
  `public/app.js`. Tests: `test/dayplans.test.js`.

## Tap a free time (2026-12-01)

* The owner's request: add a task to the timetable by tapping a free slot. On a day page of מערכת, a tap on an empty
  part of the hour grid opens **זמן פנוי**: the open homework (by due date) and the exams of the next 60 days. A pick
  becomes an own item (`user.dayPlans`, the same as the "+" on היום) from the tapped half hour, as long as the free span
  allows, at most the session length (`settings.sessionMin`, 50 min by default). **משהו אחר…** opens the usual "הוספה
  ללו״ז" form with that time filled in. A tap inside a class or study block opens that block as before.
* The free span (`freeSlotAt`) starts at the half hour tapped (after a block it lands in, never in the past) and ends at
  the next item on that day. Done own items do not count as busy. A day without classes now shows its grid too (study
  hours from Settings), so it can be tapped. Phone layout only; the Mac week board is unchanged.
* **Where it goes (2026-12-01 evening):** while the sheet is open, a dashed rectangle ("+ כאן", the hours) sits on the
  grid exactly where the item will be (`slotGhost`); once the sheet is up the page scrolls so it is in the middle of the
  space left above the sheet (`slotReveal`). It goes when the sheet closes.
* **The sheet** is compact (a smaller header, no note, the X closes it), lists **every** open task (also those without a
  due date) and the coming exams in a box that scrolls on its own, with a search over task and course names. The fix
  under it was general: `.sh-body` had no `min-height: 0`, so a tall sheet was cut off instead of scrolling.
