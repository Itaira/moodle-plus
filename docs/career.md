# קריירה: EE roles and what they pay (added 2026-11-12)

Back to [main](main.md). Code: `public/app.js` (the block "קריירה"), data `public/careers.json`, importer
`scripts/import-careers.py`.

**Status:** merged to `main` and deployed to production on 2026-11-12; the hosted app serves `careers.json` (71 roles).

**2026-11-15:** the screen now has two tabs. **משרות** (open jobs, the default, [jobs.md](jobs.md)) and **שכר**, which is
everything described below. The tab is remembered on the device (`ui.careerTab`).
The same day the screen was redesigned: the two tabs moved beside the title, and on this tab the search and the sort now
share one row. Nothing else here changed.

## What the owner asked for

"Add another circle in the circles on Today called Career / קריירה. It will show the same data I collected on the Career
page in my other project TAUy. It will be on the left side."

## Where the data comes from

The owner's other project, **TAUy** (`~/claude-projects/tauy`, an Expo + Supabase app). Its Career page is documented in
TAUy's own `docs/careers.md`; the data lives there as SQL seed files (`supabase/migrations/*careers*.sql`): 71 researched
roles in eight families and the 71 TAU EE courses they point at.

`python3 scripts/import-careers.py ../tauy` reads those `insert … values` statements (in file order; a later file replaces a
role with the same slug) and writes `public/careers.json` with the Hebrew texts:
`roles: [{ slug, title, titleEn, family, summary, day, entry/mid/senior: [min, max], basis, note, employers, courses: [codes],
source: { name, url, year }, order }]` and `courses: { code: name }`. **Run it again whenever the TAUy data changes**, then
commit the JSON. Imported 2026-11-12: 71 roles (44 marked as estimates), 71 courses, about 92 KB.

The file is a plain public file (in TAUy the same tables are readable without signing in). It sits directly in `public/`,
not in a `data/` folder: `.gitignore` and `.vercelignore` skip every folder with that name, so a first version at
`public/data/` was neither committed nor deployed (caught right after the merge, before the deploy). It is fetched once, the first
time the screen is opened.

## The rules the data follows (TAUy's, kept here)

* **Ranges, never single figures:** monthly gross NIS per experience band (0–2, 2–5, 6+ years).
* **The headline number is the 2–5 year band;** the salary sorts use its middle, so the order matches what the row shows.
* **`basis: "derived"` is said out loud:** when no Israeli table publishes that exact title, the range is the nearest
  published role's, marked "הערכה לפי תפקיד קרוב" with the note that names it.
* Every role shows its **source and year** as a link.

## The screen (`#/career`)

* **Reached from** the **קריירה circle on Today**, the fifth circle, at the left end of the row. The row now shows five
  circles at once (was four): משימה · מבחנים · מערכת · הזמנת חדר · קריירה; סנכרון is reached by swiping. On the Mac (no
  circles) it is a row in the sidebar's lower group, next to חדרי לימוד. It is not a tab.
* **List:** search (title in Hebrew or English, summary, employer; typing repaints only the list so the field keeps the
  keyboard), sort (לפי תחום = TAUy's own order, שכר גבוה, שכר נמוך, א–ת), and family pills (הכול + the eight families). Each
  row: family icon in the family's hue, title, two-line summary, the 2–5 year range, family chip, estimate chip.
* **Detail** (the normal dialog, wide): summary, English title, the three bands (2–5 outlined), the estimate note, "מה העבודה
  באמת", "מי מגייס לזה", "קורסים באוניברסיטה להתמקד בהם" (course names from the catalogue), and the source line.
* Wording is TAUy's Hebrew (`app/src/theme/strings/he.ts`).

## Not brought over

TAUy's interactive **career map** (roles and courses as a graph, about 830 lines of React Native SVG and gestures). The data
for it is in the JSON (each role's course codes), so it can be built here later.

## A change that touches every dialog

Long dialogs showed text under the buttons (the box's bottom padding sat below the sticky button bar). The padding now
belongs to the bar: `.modal .box:has(> .actions)`.
