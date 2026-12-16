# עדיפות: the priority list on היום, and tasks without a due date

Built 2026-12-01 from Friend B's feedback (משוב): "add a task without a due date, prioritise tasks not only by date, a
Priority column above today's schedule that I can pin tasks to (with or without a date), and let me drag it above or
below the schedule".

## What the person sees

* **היום (phone):** a tile **עדיפות** above **הלו״ז של היום** by default. It lists the pinned tasks that are not done,
  in the person's own order: a check ring (done), the title, course · due (or "בלי מועד", "עבר המועד" in red when late),
  and a grip. "+" opens a new task with "נעיצה בעדיפות" on.
* **Only when something is pinned** (owner, 2026-12-01, after the first deploy): with no open pinned task there is no
  tile, and the day schedule has no grip. A task gets there with the "נעיצה בעדיפות" switch in הוספת משימה (the "משימה"
  quick action) or the button in any task's sheet; the tile goes away again once its last task is done or unpinned.
* **Reordering:** each row has a grip (two lines). Dragging it moves the row; the others make room; the order is saved.
  The two tiles (עדיפות and הלו״ז של היום) each have a grip in their header and swap the same way. A module moves once
  the finger is past the neighbour's middle or 56px into it, so a list can go below a day schedule taller than the screen.
  Arrow up/down on a focused grip does the same, one step at a time.
* **Pinning any task:** the task sheet has "נעיצה בעדיפות" / "הוצאה מהעדיפות" (Moodle tasks and own ones alike).
* **No due date:** the task form (הוספת משימה, עריכה) has a "בלי מועד הגשה" switch that turns the date field off. Such a
  task is not planned (the planner needs a date), shows "בלי מועד" in lists and sheets, and can get a date later via
  עריכה. Moodle items without a date (lab reports) already worked this way; see [planner.md](planner.md).
* **Mac (wide window):** a panel **עדיפות** on top of the right-hand column (above מבחן הבא), also only when something
  is pinned, the same rows; rows reorder
  by drag. The phone's above/below choice does not apply to the Mac's bento.

## Data and API (`lib/app.js`)

* `user.priority`: ordered task ids (Moodle `assign-…` or own `custom-…`). `mergedTasks` adds `pinned: true|false`.
* `PUT /api/tasks/:tid { pinned }` pins (appended at the end) or unpins; a pin alone creates no task override. 404 for an
  unknown task.
* `PUT /api/priority { ids }` reorders. It never pins anything new; ids it leaves out keep their place after the given
  ones; ids of tasks that no longer exist are dropped.
* `POST /api/tasks`: `due` is optional (`null`/missing = none; a bad value is a 400); `pin: true` pins the new task.
  `PUT /api/tasks/:tid { due: null }` clears an own task's date (a Moodle task's date is cleared with `resetDue`).
* `DELETE /api/tasks/:tid` also unpins.
* The module order is `user.settings.todayOrder` (`['prio','day']` by default; unknown names ignored, missing ones
  appended), saved through `PUT /api/settings`.
* The Claude connector marks pinned tasks `pinnedToPriority: true` ([claude-connector.md](claude-connector.md)).

## Not done (yet)

* Pinning does not change the planner's order: study sessions are still placed by due date. The list is the person's
  own order of what matters.
* Done pinned tasks stay pinned but are hidden from the tile; marking them not done brings them back.

Tests: `test/priority.test.js`.
