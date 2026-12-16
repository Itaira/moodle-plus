# Design brief: round 4, the Mac app (2026-11-06)

Back to [main](../../main.md) · previous: [round 3 brief](../round3/brief.md) (shipped "ארנק" / Wallet on the phone) · Mac wrapper: [mac-app.md](../../mac-app.md).

## The client in their own words (verbatim)
> "theres a wierd purple line around - also I want to resesign the ux ui for a mac application (keep phone the same), change the
> floating pill navbar and the card theme and add a weekly plan tab as well. use the skill client frontend design for the rework
> redesign. make sure that the design feels the same with gradient modern and smart design just not with a mobile feel."

Discovery answers (2026-11-06):
| Question | Answer |
|---|---|
| Replace the floating pill with | **Sidebar** (translucent, on the right in RTL, tabs + upcoming exam + sync status; Mail / Things / Linear) |
| Weekly plan tab shows | **Everything in one week**: 7-day grid with classes, planned homework/study sessions, due dates, exams, free time visible |
| Cards on Mac | **Denser desktop panels**: keep the gradients, compact panels sized for a big screen instead of big phone tiles |
| Motion | **macOS-native & refined**: smooth springs, hover states, subtle tab transitions |

## What that means
- **Same product, desktop grammar.** The Wallet tokens stay: muted oklab-blended gradients, satin (not metal) hero card,
  light + dark, Hebrew RTL, tabular numerals. What changes is the *grammar*: sidebar instead of the bottom pill, multi-column
  panes instead of a single scrolling column, hover/pointer states, keyboard shortcuts, denser rows.
- **Not mobile:** no bottom tab bar, no full-width stacked phone tiles, no sheets sliding from the bottom on Mac (use a side
  inspector or centered panel), no thumb-sized spacing, no "pull" gestures.
- **Phone stays exactly the same.** Every Mac rule lives behind a desktop media query; screenshots at 393px must be pixel-identical
  before and after.
- **New: שבוע (Week) tab**, Mac-only. Built from existing data (timetable, planner sessions, tasks, exams, availability); no API change.
- **Fixed now:** the purple line was the `:focus-visible` ring on `<main id="app">`, which gets focus on every route change.
  `#app:focus{outline:none}` added to `public/style.css` (needs a deploy to reach the Mac app).

**Feeling words:** same gradient · modern · smart · desktop-native · calm-dense.

## Unchanged decisions
Hebrew RTL, light + dark (+ system), vanilla JS PWA, same API/data, zoom disabled on phone, all features keep working
(login, sync, viewer, uploads, notes, settings). The Mac wrapper (`mac/`) injects `--safe-t: 28px` for the title bar.
Compliance: no new obligations (personal tool, no new data collected); WCAG 2.2 AA as before.

## Breakpoint (decision)
Mac layout at **≥ 900px** window width (CSS `@media (min-width: 900px)`). Below that, the window shows the phone design (a narrow
Mac window works exactly like the phone).

## Decision (2026-11-06)
Client tried the three variations (A זכוכית, B דיוק, C תצפית; all passed phone parity) and picked **C "תצפית" (Overview)**:
dashboard of compact panels, one satin hero, Flighty departure-board deadlines, Week = KPI strip + 7 day cards, the planned-vs-done
week curve as signature. A and B stay in `variants/r4-a`, `variants/r4-b` for reference.

## Built (2026-11-06)
Promoted `variants/r4-c/public` → `public/` (previous UI backed up in the session scratchpad). Change on promotion: the Mac breakpoint
became `(min-width: 900px) and (min-height: 520px)` so a large iPhone in landscape (932×430) keeps the phone design. Mac wrapper got an
"עבור אל" menu (⌘1–⌘7, ⌥⌘R) and הגדרות… ⌘,. Checks: see [ui.md](../../ui.md#mac-layout-תצפית-overview-round-4-2026-11-06).
**Deployed 2026-11-06** (client ran `vercel deploy --prod`); live files verified identical to the tested build.
