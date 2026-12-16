# Welcome and tour (first sign-in, Mac layout)

Back to [main](main.md) · related: [UI](ui.md), [what's new](whats-new.md), [personal welcome](welcome.md), [glass themes](themes/glass.md).

Owner, 2026-12-13: "a small popup on the first signin: a welcome message and letting you choose a theme 'make it yours',
with a small button to show you around and a small button to skip it… the show me around button would be a short guide
on the app's features with a guiding shadow on each feature. show the option to skip at any phase… only on the mac version."

## What people see
* **The welcome card**, centred over a blurred page:
  * The hero is a satin card in the current theme: the logo, "היי <first name> 👋", "ברוכים הבאים ל־Moodle+", one line.
  * **שיהיה שלך:** ten round swatches, five colours over their glass twins. The chosen theme's name shows by the heading.
    A swatch applies at once and is saved (`settings.palette`).
  * A segmented control: לפי המכשיר / בהיר / כהה (saved on the device, like Settings → מראה).
  * Two small buttons: **דילוג** and **סיור קצר באפליקציה**.
* **The tour**, twelve steps, one per sidebar row: היום, שבוע, מערכת שעות, שיעורי בית, מבחנים, קורסים, הודעות, צ׳אט,
  חדרי לימוד (the library booking bot), קריירה, התקדמות, הגדרות. The owner added the last three middle ones the same day. They sit in the
  sidebar's folding bottom section: the tour opens it for them (steps marked `fold: true`) and folds it back at the end
  if it was folded.
  * Everything is dimmed except the row, which gets a glowing ring. The ring glides from row to row.
  * Behind the dim, the page changes to that row's page.
  * The tip beside the row shows: "N מתוך 12", **דילוג על הסיור** (every step), the row's name, one line about it, progress
    dots, **הקודם** / **הבא** (**סיום** on the last step).
  * At the end, the person goes back to where the tour started, with a toast: "זהו, אפשר להתחיל ✓".
  * Keys: Esc skips (on the card too), ← next, → back (right to left). Focus stays inside.
* **Settings → סיור באפליקציה** (Mac layout only, under מה חדש) shows the card again, for anyone.

## When
* `POST /api/signin` sets `user.settings.intro = 'pending'` for someone with no registry entry (a first sign-in). Nobody
  who signed in before this change has it.
* On opening the app on the Mac layout (`isMac()`: the Mac app, or a browser window ≥ 900×520), `intro()` shows the card
  if the flag is `'pending'`. It then sets the flag to `'done'` at once (PUT /api/settings) and marks מה חדש seen, since
  everything is new to them. It runs before the personal welcome and מה חדש, never with another sheet open, and never on
  the demo.
* Someone whose first sign-in is on the phone sees nothing there. The card waits for their first opening on the Mac
  layout.

## Wording fix (2026-12-13)
The owner: adding study time by clicking a free hour is on שבוע, not מערכת שעות. That line moved to the שבוע step. The
מערכת שעות step now describes the timetable's own features: build a new schedule, keep several, choose the active one
([schedule-builder.md](schedule-builder.md)).

## Code
* `public/app.js`, block "Welcome and tour": `INTRO_STEPS` (the steps: sidebar `data-nav` + one line; the title is the
  sidebar row's own label), `intro()`, `introOpen()`, `introDo()`, `tourStep()`, `introPlace()` (position on resize).
  The overlay is its own element on `<body>`, outside `render()`.
* `public/style.css`, the end: `.intro*`, `.tour*`. The dim is the hole's huge box-shadow. Animations are off with
  reduced motion.
* `lib/app.js`, `/api/signin`: the `'pending'` flag. Test: `test/signin.test.js` (first sign-in pending, a later one not).

## Also in this round
In the glass themes, the main button of a sheet, a pop-up and the welcome (`.btn.primary`) uses the cards' own
purple-to-blue glass (`--gl-card`), not the deep solid colour. The owner asked this about the homework's הגשה
(`public/themes.css`).

## Checked (2026-12-13, Chrome, Mac layout 1512×744, demo account, from Settings → סיור באפליקציה)
* The card in dark purple, then glass light: swatches and mode apply live.
* All twelve steps: the page follows and the tip stays readable on glass. The bottom section opens for חדרי לימוד / קריירה / התקדמות and folds back.
* Esc closes and goes back.
* 396 tests pass.

Deployed by the owner 2026-12-13 (live code verified). Not seen yet: a real first sign-in on production.
