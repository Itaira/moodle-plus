# Architecture & content: round 2 (shared by all three variations)

Back to [brief](brief.md). Screens, data and Hebrew copy are unchanged from round 1
([../architecture.md](../architecture.md), which has the full copy tables); this file adds the **mobile-first rules** that answer "too crowded".

## Navigation (all variations)
* **Liquid-glass floating tab pill** (kept from the current app): 5 tabs היום · מערכת · שיעורי בית · מבחנים · חומרים, draggable
  sliding indicator, see-through glass. Each direction may restyle it within the "liquid glass" idea, but must keep: floating,
  translucent, draggable indicator, labels under icons, safe-area aware, 44pt targets.
* Top: **large title** per screen (iOS style) that collapses into a compact bar on scroll. News (bell with badge), theme and
  settings live in the top bar's trailing side (left in RTL) or inside the large-title area.

## The anti-crowding rules (apply on every screen)
1. **One primary line + at most one secondary line per row.** Anything else moves to the detail sheet.
2. **Progressive disclosure:** tapping a class, task, exam or news item opens a **sheet** (slides up, drag-to-dismiss) with full
   details: time, **lecturer, location** (required by the original brief), course, actions.
3. **Lists show a few, then "הכול":** Today shows at most 3 due items and 2 news items.
4. **Labels only for exceptions:** no "בזמן" (on track) badges; show "צפוף" / "צריך עוד זמן" / "עבר המועד" only.
5. **Numbers as words where shorter:** "בעוד 25 דק׳", "מחר 08:00", durations "3 ש׳ 20 דק׳".
6. **No decorative chrome:** no section-marker dots, no borders where spacing or grouping already separates.

## Content priority per screen (what must be visible without scrolling on an iPhone 15, 393×852)
| Screen | Above the fold | On tap / below |
|---|---|---|
| היום | greeting + date (large title), **now/next** (course, time, place), next 1–2 items of the day | full day timeline, due soon (≤3), news (≤2) |
| מערכת שעות | day selector (Sun–Fri), that day's classes as rows (time · course · type) | sheet: lecturer, location, edit; week overview (any form) |
| שיעורי בית | "today's plan" sessions with a done action, nearest deadlines | later days collapsed, full deadline list, add task |
| מבחנים | next exam countdown, list of exams (date · time) | sheet: prep progress, sessions, edit |
| חומרי לימוד | course switcher, search, file list | in-app file viewer (keep `viewer.js`: close / download / share) |
| הודעות | unread first, one-line preview | full message in sheet |
| הגדרות | grouped inset list (iOS Settings style) | sub-pages or sheets for connection, study hours, preferences |

## Copy
Use round 1's copy tables. Additions: sheet titles = the item's name; sheet close "סגירה"; "הכול" for "see all"; empty states
stay short and friendly (e.g. "אין עוד שיעורים היום").

## Data / API
Unchanged (`publicState()`); variations change only `public/` presentation. Demo data: the Hebrew seed semester.
