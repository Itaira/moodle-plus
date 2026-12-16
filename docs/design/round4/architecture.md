# Round 4 architecture: the Mac layout (shared by all three variations)

Back to [brief](brief.md) · research: [research.md](research.md) · directions: [a](directions/a.md) · [b](directions/b.md) · [c](directions/c.md).

## 0. The isolation rule (non-negotiable)
- Every Mac rule lives inside `@media (min-width: 900px)` (CSS). JS branches use `const isMac = matchMedia('(min-width: 900px)')`,
  and re-render on its `change` event.
- **The phone must not change:** at 320, 393 and 430 px, before and after screenshots of Today, Timetable, Homework, Exams,
  Materials, News, Settings and the open sheet must be **pixel-identical** (light + dark). New markup the phone doesn't use is
  `hidden` / `display:none` below 900px and has no layout effect.
- Same API, same data, same `app.js` behaviours (login, sync, auto-sync on open, notes, uploads, viewer, theme toggle, time zone).
  Views still return HTML strings; delegated `data-action` / `data-change` / `data-input`.
- The Mac wrapper sets `--safe-t: 28px` (transparent title bar, traffic lights at the top-left). In RTL the sidebar sits on the
  **right**, so it never collides with the traffic lights. The content toolbar row must keep its top-left ~80×28px clear.

## 1. Shell (≥ 900px)
```
┌──────────────────────────────────────────────┬───────────────┐
│ ●●●   toolbar: title · date · actions        │  ◉ מעגל       │
├──────────────────────────────────────────────┤  ───────────  │
│                                              │  היום    ⌘1   │
│   content panes (per screen, §3)             │  שבוע    ⌘2   │
│                                              │  מערכת   ⌘3   │
│                                     ┌────────┤  שיעורי בית ⌘4│
│                                     │inspect-│  מבחנים  ⌘5   │
│                                     │or (opt)│  חומרים  ⌘6   │
│                                     │        │  ───────────  │
│                                     │        │  הודעות  (7)  │
│                                     │        │  ───────────  │
│                                     │        │ [next exam]   │
│                                     │        │ sync · theme ⚙│
└─────────────────────────────────────┴────────┴───────────────┘
```
- **Sidebar** (right): brand, primary nav with shortcut hints, הודעות with unread count, then a footer with a mini "next" card
  (next exam or next class), sync status ("סונכרן לפני 4 דק׳ · סנכרון עכשיו"), theme toggle, settings (⌘,).
  900–1100px: the sidebar may narrow (icons + short labels) per direction.
- The phone's **topbar glass circles** (settings, news bell, theme) and the **bottom tab pill** are hidden on Mac. Their functions
  live in the sidebar.
- **Toolbar row** at the top of the content: the screen title (large on the phone, compact on Mac: 22–28px), a context line
  (date / week range), and the screen's primary actions (+ משימה, + מבחן, week ‹ היום ›). Draggable title-bar area: keep it plain
  (no interactive element in the top 28px except the toolbar's own buttons).
- **Detail = inspector**, not a bottom sheet. On Mac the existing sheet (class, session, task, exam, news) opens as a panel on the
  inline-end side of the content (left in RTL), 360–400px, content pushed or overlaid per direction. Esc closes it. Forms
  (add task/exam/class) open as a **centered panel** (max 520px), not sliding from the bottom. Reuse the existing sheet/modal
  content functions; only the container changes.
- **Viewer** (files): keeps its own full-window overlay; on Mac, make it a large centered window-like panel with the toolbar
  (close / download / share).
- **Keyboard:** ⌘1–⌘6 tabs, ⌘7 news, ⌘, settings, Esc closes the inspector/panel. Week: ← / → previous/next week (RTL-aware:
  ← = next), T = this week. Show shortcuts in sidebar rows (subtle) and in `title` tooltips. Visible focus rings on controls
  (but not on `#app`).
- **Pointer:** hover states on every row/card/block (≤150ms), `cursor: pointer` on clickable panels, tooltips via `title`.

## 2. Content priority per screen (Mac)
| Screen | Panes at 1280×800 (content area ~1000px) | Must show without scrolling |
|---|---|---|
| **היום** (Today) | Hero "next" satin card + today's timeline (main) · side column: due this week, next exam countdown, latest news | Next class/session, today's agenda, what's due soonest |
| **שבוע** (Week, new) | Week toolbar + summary strip + 7-day grid (§4) | The whole current week 08:00–22:00 at least down to ~18:00 |
| **מערכת שעות** | The recurring semester timetable as a 6-day grid (Sun–Fri), add/edit classes, legend of courses, suggestions from Moodle | All fixed classes |
| **שיעורי בית** | List grouped by due (left/main) + inspector for the selected task (estimate, done, sessions) | Open tasks with due + status |
| **מבחנים** | Exams as dense rows/panels (countdown, date/time/place, prep progress) + the study plan per exam | All exams + next prep session |
| **חומרי לימוד** | Course list (narrow column) · files of the selected course · notes; viewer opens in the overlay | Course list + files |
| **הודעות** | Mail-like: list (narrow) + reading pane | Latest messages + selected one |
| **הגדרות** | Centered column (max ~720px) of grouped panels | n/a |

Week vs Timetable: **שבוע** is *this actual week, everything* (classes + planned study + deadlines + exams). **מערכת שעות** is the
*recurring template* of classes (what you edit). On the phone nothing changes: no Week tab, the timetable stays as is.

## 3. Panels (the "card theme" change)
- Desktop panels are **denser**: padding 14–18px, radius 12–16px (not the phone's 24–28px), hairline borders / Linear-style
  gradient edges, rows 36–44px high, type 13–15px for body, numbers tabular.
- **Gradients stay** (same palette family as the phone, light + dark): the satin gradient is for the hero/"now" card and
  highlights (exam countdown, the active week day); ordinary panels are calm surfaces on the page gradient.
- One idea per panel; no stacked full-width phone tiles; no thumb-sized buttons (controls 28–32px high).

## 4. The Week tab (שבוע) spec
**Toolbar:** "שבוע" + range ("1–7 בנובמבר") · buttons ‹ היום › (RTL arrows) · filter toggles: שיעורים · למידה · הגשות · מבחנים
(remembered in `ui`).
**Summary strip** (Flighty-style, one line of compact stats): "שיעורים 14 ש׳ · למידה מתוכננת 9 ש׳ · 4 הגשות · מבחן בעוד 16 ימים".
Values computed from the data below; never invented.
**Grid:** 7 columns (`settings.weekStart`, default Sunday, so **Sunday is the right-most column** in RTL), header = day name +
date, today highlighted (gradient accent). Rows: an **all-day / deadlines row** on top (due flags + exams), then hours
`settings.dayStartHour`–`settings.dayEndHour` (defaults 8–21; may extend to fit items). Now-line on today.
**Blocks:**
| Item | Source | Look (per direction, but distinguishable without colour) |
|---|---|---|
| Class | timetable expanded for the week (same helper Today uses) | Course colour tint, solid; title, room, type |
| Study session (homework) | `S.plan.sessions` kind `task` | Outlined / softer tint + small "למידה" glyph; title of the task |
| Exam prep / review | `S.plan.sessions` kind `exam` / `review` | Same as study with exam/review glyph |
| Exam | `S.user.exams` (date) | Marker in the all-day row + a block at its time if it has one; the strongest accent |
| Due date | `S.tasks` open, `due` in the week | Flag in the all-day row (and a tick at the due time) |
| Free time | availability (settings) minus busy | Subtle (e.g. faint hatch or nothing); optional "free 2:30 ש׳" label in big gaps |
Overlaps: use the existing `layoutDay()` lane logic. Hover: tooltip/popover with time range (`<bdi dir="ltr">`). Click: the same
inspector content Today uses (class detail, session with "עשיתי", task, exam).
**Beyond the plan horizon** (`S.plan.to`): show classes/deadlines/exams, and a quiet note "התכנית מחושבת עד {date}".
**Empty:** "אין שום דבר מתוכנן לשבוע הזה."
Reuse: `weekStartOf`, `addDays`, `dayItems`, `layoutDay`, the class expansion used by Today/Timetable, `S.plan.status`.
Read the code to find the right helpers; don't duplicate logic.

## 5. Copy (Hebrew, gender-neutral, no slash forms)
Sidebar: היום · שבוע · מערכת שעות · שיעורי בית · מבחנים · חומרי לימוד · הודעות · הגדרות.
Sync: "סונכרן לפני {n} דק׳" · "סנכרון עכשיו" · "מסנכרנים…". Week: see §4. Time ranges LTR in `<bdi dir="ltr">`.

## 6. Out of scope
API/server changes, new data, the phone design, the Mac wrapper (`mac/`) except if a direction needs a different `--safe-t`.
