# Manual study sessions, planner paused: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The automatic planner is off unless a person turns it on; people place their own study sessions (with a
length, optionally weekly) by clicking a free window on the Mac שבוע, or by tapping one in מערכת on the phone.

**Architecture:** One per-person setting gates `computePlan`. Own items (`user.dayPlans`) gain `weekly`, `skip`,
`doneOn`, `refId`, `kind`; one expansion helper per side turns them into dated occurrences (server: Israel wall-clock via
`lib/library.js` time helpers; client: local time). The existing free-time panel (`slotSheet`) gains length and weekly
controls and is opened from the Mac week too.

**Tech Stack:** Node ≥ 20 ESM, `node:test`, vanilla JS front end (`public/app.js`, `public/style.css`, `public/mac.css`).

**Spec:** `docs/superpowers/specs/2026-12-02-manual-sessions-design.md`

## Global Constraints

- `settings.autoPlan` default `false`; off for everyone, existing users included (store defaults merge over saved state).
- Length buttons: `30′ 45′ 1:00 1:30 2:00` plus `עד HH:MM` (= the window's end); only lengths ≤ the window are shown.
  Default = `min(settings.sessionMin, window)`.
- Weekly items repeat at the same **Israel wall-clock** weekday and time, no end date; correct across DST changes.
- Delete of a weekly item asks **רק השבוע** / **כל השבועות**; edit changes every week; "סיימתי" marks one week.
- Phone layout changes only inside the free-time panel. No drag. No commits unless the owner asks (CLAUDE.md).
- Data-shape refinement of the spec (invisible to the user): a weekly item keeps `start` / `end` (epoch ms of its FIRST
  occurrence) plus `weekly: true`; the weekday and wall-clock times are derived from them. Same meaning as the spec's
  `weekly: { day, start, end, from }`, and the existing edit form and checks keep working.

## Review Focus

1. A weekly 18:00 item stays at 18:00 Israel time across the March and October DST changes → test in Task 2.
2. Own items saved before this change (no `weekly`) behave exactly as before → test in Task 2.
3. With the planner turned on, study is never planned over any weekly occurrence → test in Task 2.
4. "רק השבוע" on today's occurrence skips today's Israel date, not the UTC date (late evening) → test in Task 2.
5. Clicking a free window that is partly in the past starts the session no earlier than now (rounded up to 15 min) →
   `freeSlotAt` already does this; Task 4 must reuse it, and the browser check in Task 4 covers it.

---

### Task 1: Planner switch (off by default)

**Files:**
- Modify: `lib/store.js:41-49` (default settings), `lib/app.js:112-128` (`computePlan`), `lib/mcp.js:~170-185` (study-plan tool)
- Modify: `public/app.js` settings (`viewSettings` ~3132 and `viewSettingsV2` ~3125; the planner rows near 3091 / 3195)
- Test: `test/hosted.test.js`; adjust `test/due.test.js`, `test/library.test.js:~358`, `test/hosted.test.js:134`, `test/mcp.test.js:~122`

**Interfaces:**
- Produces: `settings.autoPlan: boolean`; when false `computePlan(s, now)` returns
  `{ sessions: [], status: {}, warnings: [], from: now, to: null, paused: true }`.

- [ ] **Step 1: Write the failing test** in `test/hosted.test.js`:
  `test('the planner is paused until the person turns it on', …)`: demo state → `st.user.settings.autoPlan === false`,
  `st.plan.paused === true`, `st.plan.sessions.length === 0`, `Object.keys(st.plan.status).length === 0`;
  `PUT /api/settings { autoPlan: true }` → `plan.paused` falsy and `plan.sessions.length > 0`;
  `PUT { autoPlan: false }` → sessions empty again.
- [ ] **Step 2: Run** `node --test test/hosted.test.js` → the new test FAILS (`autoPlan` undefined).
- [ ] **Step 3: Implement.** Add `autoPlan: false` to the default settings; early return in `computePlan` as above.
  In `lib/mcp.js`, the study-plan tool returns `{ paused: true, note: 'The automatic planner is off for this person; their own sessions are in the schedule tool.' , sessions: [], items: [], warnings: [] }` when `plan.paused`.
  Tests that need planned sessions (`due.test.js` "now it is planned", `library.test.js` blocks test, `hosted.test.js`
  day-plans test, `mcp.test.js` plan test) first `PUT /api/settings { autoPlan: true }` (or write it into their fixture state).
- [ ] **Step 4: Settings UI.** A switch row "תכנון לימוד אוטומטי" (`data-change="setting" data-key="autoPlan"`, boolean)
  at the top of the planner group in both settings views, with the note "כבוי: לא נקבעים מפגשי לימוד לבד. מוסיפים
  מפגשים בלחיצה על זמן פנוי." The planner's own rows (availability, session length, breaks, caps, buffer, spread, review)
  render only when `S.user.settings.autoPlan`. Check the existing `setting` change handler stores a boolean for this key.
- [ ] **Step 5: Run** `npm test` → all pass.

### Task 2: Weekly own items, server side

**Files:**
- Create: `lib/dayplans.js`
- Modify: `lib/library.js` (export `wall`), `lib/app.js:615-643` (fields + routes), `lib/app.js:112-128` (busy), `lib/mcp.js:~124` (schedule items)
- Test: create `test/dayplans.test.js`

**Interfaces:**
- Consumes: `zoned(date, hour)`, `localDate(ms)`, `addDaysStr(date, n)`, `dowOf(date)` and newly exported `wall(ms) → { date, hour, minute }` from `lib/library.js`.
- Produces: `expandPlans(plans: DayPlan[], from: number, to: number) → Occurrence[]`, where
  `Occurrence = { ...plan, start, end, occ: 'YYYY-MM-DD' | null, done: boolean }`; one-offs pass through with `occ: null`
  when they overlap `[from, to)`; weekly ones yield one per week from the first occurrence on, minus `skip`, `done =
  doneOn.includes(occ)`.
- Produces (API): `dayPlanFields` also accepts `weekly` (bool), `refId` (string | null), `kind` (`'task' | 'exam' | null`;
  anything else → 400). `PUT /api/dayPlans/:xid` also accepts `{ occ: 'YYYY-MM-DD', done: bool }` (toggles that date in
  `doneOn`, weekly only) and `{ skip: 'YYYY-MM-DD' }` (adds to `skip`). Date strings must match `^\d{4}-\d{2}-\d{2}$`, else 400.

- [ ] **Step 1: Write failing tests** in `test/dayplans.test.js` (set `process.env.TZ = 'UTC'` like `library.test.js`):
  - `'a weekly item keeps its Israel time across both DST changes'`: weekly item first on Tue 2026-10-20 18:00–19:00
    Israel (`zoned('2026-10-20', 18)`); `expandPlans` over [`zoned('2026-10-19', 0)`, `zoned('2026-11-11', 0)`) gives occ
    `['2026-10-20', '2026-10-27', '2026-11-03', '2026-11-10']` (Israel DST ends 2026-10-25), each `wall(start)` hour 18,
    minute 0, `wall(end)` hour 19; the same for a first date 2027-03-23 over [2027-03-22, 2027-04-07) → occ
    `['2027-03-23', '2027-03-30', '2027-04-06']` (DST starts 2027-03-26).
  - `'skip and doneOn are per week'`: `skip: ['2026-10-27']` removes that week; `doneOn: ['2026-11-03']` makes only that one `done`.
  - `'one-off items pass through unchanged'`: an item without `weekly` → one occurrence, `occ: null`, `done` = its own `done`.
  - `'nothing before the first occurrence'`: `from` a month earlier → first occurrence is the item's own `start`.
  - API (reuse the hosted test harness pattern from `test/hosted.test.js`, or `createApp` with a memory store):
    POST with `weekly: true, refId: 'x', kind: 'task'` saved; `kind: 'bogus'` → 400; `PUT { skip: '2026-10-27' }`
    stored; `PUT { occ: '2026-11-03', done: true }` → `doneOn` contains it, `done: false` removes it; `{ skip: '27.10' }` → 400.
  - `'skipping today late in the evening uses the Israel date'`: an occurrence on 2026-11-03 at 23:30 Israel
    (21:30 UTC) is identified by `occ === '2026-11-03'`.
  - `'the planner, when on, keeps study off every weekly occurrence'`: `autoPlan: true`, a weekly item covering
    09:00–21:00 every weekday of the horizon → `plan.sessions` empty or all on days it does not cover.
- [ ] **Step 2: Run** `node --test test/dayplans.test.js` → FAIL (module missing).
- [ ] **Step 3: Implement** `lib/dayplans.js` (`expandPlans`; weekly occurrences built as
  `zoned(date, hour) + minute * 60000` for start and end from `wall(plan.start)` / `wall(plan.end)`, stepping
  `addDaysStr(date, 7)`); the field/route changes; `computePlan` busy uses
  `expandPlans(dayPlans, now, now + (horizonDays + 1) * DAY)`; the MCP schedule tool lists `expandPlans(dayPlans, a, b)`
  with `weekly: !!p.weekly`.
- [ ] **Step 4: Run** `npm test` → all pass.

### Task 3: Weekly items and owned sessions in the app

**Files:**
- Modify: `public/app.js`: `dayItems` (~519), `itemKey` (~533), `itemSheet` own-item branch (~1337), `mineForm` /
  `minePayload` (~1966-1986), actions `mineDone`, `delMine`, `editMine`, `didSession` (~3764-3795)

**Interfaces:**
- Consumes: the API from Task 2.
- Produces: `planOccurrences(d0: number, d1: number) → Occurrence[]` (client twin of `expandPlans`, local time,
  same fields); own-item keys become `mine-<start>-<id>@<occ|''>`.

- [ ] **Step 1: Implement `planOccurrences`** (step weekly items by calendar day with `setDate(+7)` keeping
  `getHours/getMinutes` of the first start) and use it in `dayItems` instead of the raw `dayPlans` filter; also wherever
  `freeSlotAt` / the Mac free-window computation see own items (they read `dayItems`, check).
- [ ] **Step 2: Own-item sheet.** For an occurrence with `refId`: a row with the homework (title, due via `rel`) or the
  exam; primary button **עשיתי · לרשום N** (only once started) = `didSession` with `data-ref`, `data-kind`, `data-min`
  = the occurrence length, then marks the occurrence done (`PUT { occ, done: true }` for weekly, `{ done: true }` otherwise).
  Sub-line "כל שבוע · יום ג׳" for weekly ones. "סיימתי" on a weekly occurrence → `PUT { occ, done }`.
- [ ] **Step 3: Delete.** Weekly → a modal "למחוק?" with **רק השבוע** (`PUT { skip: occ }`) and **כל השבועות**
  (`DELETE`); one-off → as today.
- [ ] **Step 4: Form.** `mineForm` gains a "כל שבוע" checkbox (`name="weekly"`, checked from `p.weekly`); `minePayload`
  returns `weekly: !!d.weekly`. Editing a weekly item edits the series: the form shows and saves the FIRST occurrence's
  date (so the series keeps its start), with the note "השינוי חל על כל השבועות".
- [ ] **Step 5: Check in the browser** (`npm start`, demo): add a weekly item from "+" on היום; it shows on the next
  4 weeks in שבוע (Mac width) and on מערכת (phone width); "רק השבוע" hides one week only; "סיימתי" marks one week only.

### Task 4: The free-time panel: length, weekly, and the Mac week

**Files:**
- Modify: `public/app.js`: `slotSheet` (~1607), `slotGhost` (~1629), actions `ttSlot`, `slotPick`, `slotOther`
  (~3735-3760), `viewWeek` (~7131, the `free` computation and `freeHtml`)
- Modify: `public/style.css` (length buttons, weekly switch in the panel), `public/mac.css:449-452` (`.wf` clickable, ghost)

**Interfaces:**
- Consumes: `freeSlotAt(d, ms)` (unchanged), `planOccurrences` (Task 3), the API from Task 2.
- Produces: panel state `ttSlotNow = { start, end, len, weekly }`; action `slotLen` (`data-min`) and `slotWeekly`.

- [ ] **Step 1: Panel controls.** Under the title: a button row of `[30, 45, 60, 90, 120].filter(x => x <= window)` plus
  `עד HH:MM` (= window), `aria-pressed` on the chosen one; a switch "כל שבוע". Choosing a length updates
  `ttSlotNow.len`, the title's time range and the ghost (phone: `slotGhost`; Mac: the week ghost) in place, without
  rebuilding the list or losing the search text.
- [ ] **Step 2: Picks.** `slotPick` posts `{ title, courseId, start, end: start + len, refId, kind, weekly }`
  (`kind` `'task'` / `'exam'`); `slotOther` opens `mineForm` with the chosen length and `weekly` pre-set.
- [ ] **Step 3: Mac week.** Free windows: within availability when `autoPlan` is on, else within
  `dayStartHour`–`dayEndHour`; minimum window 30 min (was 45). `.wf` becomes clickable (`data-action="wkSlot"`, not
  `aria-hidden`: a button labelled "זמן פנוי, HH:MM–HH:MM, לחיצה להוספה"; `cursor: pointer`). `wkSlot` computes the
  clicked minute from the pointer's offset in the day track (`--hr` px per hour, `data-h0` on `.wk-board`), stores that
  day's items in `ttDayItems`, calls `freeSlotAt`, draws a dashed "+ כאן" ghost in `.wd-tr` (`--s`/`--e` like `.wb`),
  and opens `slotSheet` (the Mac inspector). Keyboard: Enter on a focused `.wf` uses the window's start. The ghost goes when the panel closes.
- [ ] **Step 4: Check in the browser** at Mac width (1280×800) and phone width (390×844), light and dark: click a
  window → panel with lengths; 1:30 moves the ghost; a homework pick lands as a block of that length in that day card;
  "כל שבוע" puts it on the following weeks; a window partly in the past starts at the next quarter hour; the phone's
  מערכת tap shows the same controls; console clean.
- [ ] **Step 5: Run** `npm test` → all pass.

### Task 5: Docs and memory

**Files:**
- Modify: `docs/planner.md` (paused by default, `autoPlan`), `docs/timetable.md` ("Tap a free time": length, weekly, Mac),
  `docs/ui.md` (Mac שבוע: click a free window), `docs/main.md` (a dated "State on 2026-12-02" section), the memory index.

- [ ] **Step 1:** Write the sections; include that friends' automatic sessions are gone until they turn the switch on.
- [ ] **Step 2:** `npm test` once more → all pass; report the count.
