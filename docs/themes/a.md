# Theme A · נתונים ("data", palette key `data`)

- **Style name:** paper terminal. **Target feeling:** precise, awake, honest.
- **Why:** owner, 2026-12-05: "heavy inspirations and design elements/features" from apivai.com and serifhealth.com, "be
  experimental and creative and professional". Both sites treat numbers as the design; Moodle+ is mostly numbers (times,
  days left, counts).
- **Hero (Today card):** paper card with sharp corners and a navy step cut into its top corner; the time in a large mono
  face filled with a blue→teal→violet gradient; the label as a small mono line. Behind the deck, a field of drifting dashes.
- **Motion level 2.** Libraries: none (one small canvas). Plan:
  1. Dash field behind the top of Today: ~120 short dashes in blue/teal/violet drifting right-to-left at different speeds,
     thinner and fainter toward the edges (Serif Health). 30fps cap, paused when the tab is hidden.
  2. Cards: on press, the offset step under the card slides 2px (Serif's notched button).
  3. Numbers: the existing digit roll stays; it now rolls in the mono face.
- **Reduced motion:** the dash field is drawn once and stays still; no press offset.
- **Concept line:** "A lab notebook printed on warm paper: every number in mono, every block cut square."
- **Levers:** motion: few, quick (180ms) · density: a little tighter · shape: 3px radius, stepped corners · colour: paper +
  navy + one gradient for big numbers only · type: IBM Plex Sans Hebrew 400/600 + IBM Plex Mono 500/600 for numbers, times and
  labels · rhythm: a 24px grid on the page · imagery: none, dashes only · voice: unchanged.
- **Palette:** page `#F5F1E8` · card `#FFFDF7` · hairline `#DED6C3` · ink `#14171F` (16.9:1 on card) · ink-2 `#5B5A52`
  (6.6:1) · navy `#0B1B3F` · blue `#2152E8` (5.4:1 on card) · teal `#0F9A97` · violet `#6A3FD6` (5.9:1).
- **Signature moment:** the drifting dash field behind a paper deck.
- **Borrowed:** APIVAI paper, grid, mono numbers and numbered tokens; Serif Health's dashes, stepped notch and navy.
- **Avoiding:** emoji icons, glow blobs, rounded-2xl everywhere (this theme is square), gradient text anywhere but the big numbers.
- **Mac:** the sidebar becomes a ruled list (Serif's tabs): no pill, a 2px navy bar on the active row, mono shortcut keys.

## Owner's changes after the stills (2026-12-05)
"make the cards outline a little thinner and make the background cleaner": the offset step behind the cards went from
5px to 3px (keys and bars 2–3px, the Mac hero 4px); the page grid was removed; the dash field is 40% fainter and stays in
the top band only.

## For everyone, for one week (2026-12-05)
Owner: "remove the עקבות theme and keep the נתונים. put it to everyone but it would be a limited time theme and mark it
as one. it will be removed in 1 week." The PALETTES entry has no owner flag and an end date `2026-12-12`: Settings → מראה
shows it with the tag "לזמן מוגבל · עד 12.12" (`paletteTag`, `.pal-tag`), and after that day ends in Israel
(22:00 UTC) it leaves the list; anyone who still has it is back on סגול (`applyPalette`), and index.html stops applying
it before the first paint. Checked with the clock moved to 13 December. **After 12.12, delete the code:** the `data` entry
in PALETTES and PALETTE_SCHEME, the check in index.html, public/themes.css, public/themes.js (and their lines in index.html
and sw.js) and scripts/square-corners.mjs. Note: while the theme is on, the device loads IBM Plex from Google Fonts.

- 2026-12-05 (owner: "make the navbar on the new theme without any outline, remove the black outline under"): the tab bar has no
  edge line and no navy step; a soft shadow keeps it off the paper.

## Removed (2026-12-10)
Owner: "remove the time limited themes", two days before the planned end. Deleted: the `data` row in PALETTES and its
PALETTE_SCHEME entry (now empty), the check and the fixed light mode in index.html, part A of public/themes.css (the
rest of that file now holds the glass themes), public/themes.js (its script tag and its line in sw.js), and
scripts/square-corners.mjs. The מה חדש item "עיצוב חדש" that pointed to it is gone too. Whoever had it is back on סגול. Deployed by the owner 2026-12-10 (live files verified).
