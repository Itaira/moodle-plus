# A schedule kept on a Claude page (`lib/artifact-schedule.js`)

Back to [main](main.md) · [timetable](timetable.md).

**Who:** Friend A only (uid `<uid>`), set up 2026-12-03 at the owner's request. Nobody else has it, and
there is no screen to turn it on: it is a field written by hand into one person's state.

## What it is

Friend A made a weekly schedule with Claude (https://claude.ai/artifact/<artifact-id>, "מערכת סמסטר א׳"). His Claude
changes it as his university mails change things. The page holds three JavaScript literals: `COURSES` (key → name),
`SESSIONS` (day 0-6, start, end, room, staff, kind, optional `group`, `dates`) and `LAB_PLAN` (`[date, experiment, room]`,
the physics lab every other Thursday).

## How it syncs

* `s.scheduleSource = { url, frameUrl, hash, title, count, checkedAt, changedAt, error }` (top level of the person's state).
  `frameUrl` is the page's public address
  (`https://aac805be-b38c-456f-98a5-1814cebd6d65.frame.claudeusercontent.com/_f/current/`, which redirects to the live
  version). The claude.ai link itself needs a browser, so the frame address is what is fetched.
* `syncNow()` (each sync: the button, opening the app, the cron every `autoSyncHours`) calls `syncScheduleSource(store)`
  after Gmail, only when `scheduleSource` is set. It never throws; a failure goes to `scheduleSource.error` and the timetable
  stays as it was.
* **Nothing of the page runs here.** `readLiteral()` reads object/array/string/number literals only; anything that is code
  (a call, an arrow, a variable) is skipped as `CODE`. The search starts at `<body`, so Claude's frame runtime in `<head>`
  is never read. The lab's `dates` is code on the page (`Object.fromEntries(LAB_PLAN.map(…))`), so it is rebuilt from
  `LAB_PLAN`.
* Each session becomes a timetable entry `art-<session id>` with `fromArtifact: true`: title = course name (office hours:
  `שעת קבלה · <course>`, type `other`), `location` = room, `lecturer` = staff, `courseId` = the Moodle course whose full
  name contains the course name.
* **When it rewrites:** only when the imported entries' hash changes. Then every `fromArtifact` entry is replaced, and the
  person's own classes stay. A hand edit of an imported class stays until the page itself changes.
* **Dated classes** (new in `expandEntries`, for everyone's timetable): `dates: { 'YYYY-MM-DD': { note, location } }` means
  the class meets only on those days, in that day's room, titled `<title> · <note>` (the experiment). `cleanEntry` keeps
  `dates` and `fromArtifact` when a schedule is saved from the app.

## One-off changes from his mails (`lib/classchanges.js`, 2026-12-03)

The page keeps its mail changes (cancelled, moved, extra session, notice) in its own Claude database, which only Friend A's
Claude account can read. So the page **sends** them: whenever its list changes it calls the Moodle+ connector tool
`sync_class_changes` with its **whole** list, and Moodle+ replaces `user.classChanges` with it (so a change he deletes on
the page goes here too). Friend A has to make his connector link (Settings → חיבור ל־Claude), add it in Claude under the name
"Moodle+", and ask his Claude to add the call to the page (the message is in the session notes of 2026-12-03 and below).

* **The change:** `{ id, classId, type: cancel|move|extra|info, date, newDate?, newStart?, newEnd?, newRoom?, title?, note?,
  source?, mailUrl?, low? }`. `classId` may be the page's session id (`cx-tut`); `findEntry` resolves it to `art-cx-tut`.
  `cleanChanges` keeps only these fields, Gmail links only, at most 300, and skips (and reports) a change whose class does
  not meet on that date (for a dated class: not one of its dates), bad dates/times, unknown types and duplicates.
* **On screen** (`applyClassChanges`, inside `classOccurrences`, so the app, the planner and the connector all see it):
  a cancelled class stays, faded and struck through, titled `בוטל · …`, and is free time (planner, free windows, the tap
  panel) and never the "now / next" card; a class moved to another day stays as `הועבר ליום … · …` (also cancelled) and
  appears on its new day as `הוזז מיום … · …`; a new time or room changes that one occurrence (`שעה חדשה` / `חדר חדש`); an
  extra session is added with its label (`תגבור`); a notice adds a line to the class's sheet. Moved and extra blocks get a
  dashed edge (`.cx-off`, `.cx-chg` in style.css). The sheet shows the note, the mail's subject and a link to the mail.
* **Connector:** `sync_class_changes` (the only tool that writes, and only this list), `list_class_changes`; `get_timetable`
  now gives each weekly class its `id`, and every class item its `classId`, `cancelled`, `change`, `changeNote`, `notices`.
* Works for anyone with a timetable (the tool is on every connector), but only Friend A's page sends anything.

### What Friend A sends his Claude

Steps: Moodle+ → Settings → חיבור ל־Claude → make and copy the link; claude.ai → Settings → Connectors → Add custom
connector, name **Moodle+**, paste the link; then, in the chat where the page was made, ask Claude to add the call
(`mcp.callTool("Moodle+", "sync_class_changes", { changes })` from the `onSnapshot` handler, whole list, nulls dropped,
only when it changed, never blocking the page) and to keep the session ids unchanged.

## Status (2026-12-03)

* Loaded into his production state 2026-12-03 ~13:00: 13 classes, all matched to his Moodle courses, lab on its 7 dates.
* Same day: the one-off changes (above) built. Friend A has no connector link yet (checked 2026-12-03).
* All of it is on `feat/progress-learn-redesign`, not committed; **deployed by the owner 2026-12-03 ~13:13** (361 tests).
  Not yet seen working on Vercel: the first page fetch from there (it was tested from this computer only). Check
  `scheduleSource.checkedAt` / `error` after Friend A's next sync.
* Tests: `test/artifact-schedule.test.js`, `test/classchanges.test.js`, the connector case in `test/mcp.test.js`.
