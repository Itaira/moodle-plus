# Owner-only themes, round 3: research (2026-12-05)

The owner asked for three new themes "as redesigns (mobile + Mac)" that take heavy inspiration from four sites, keep every
feature working, may add animation or reorganise layout, and are **only for the owner for now**. Method: claude-in-chrome
on each live site (screenshots at three scroll depths, computed fonts, and a check for GSAP / ScrollTrigger / Lenis /
Three.js / canvas / video). The Awwwards pages were not opened: the live sites showed what they credit.

Earlier owner decisions that bind this round ([themes history](../app-polish.md)): the animated particle theme
"סגול נע" and the art-card theme "Wrapped" were removed after the owner saw them on the phone (2026-12-04), and the dark
ornate theme דמדומים before them (2026-12-02). Rule since then: **show a still of one screen at phone size before
building a theme whole.**

### APIVAI — https://apivai.com/
- Feeling: technical, plain, trustworthy.
- Type: Space Mono for every heading and button (bold, wide), IBM Plex Sans for body. Big type, short lines.
- Colour: warm paper `#F7F3EA`, near-black ink, one blue `#2563EB` for buttons; headline words in a blue→teal→violet gradient.
- Layout: centred column, cream cards (`#FFFDF6`) with a thin warm-olive border and 12px radius, a faint square grid on the page.
- Pieces: mono step numbers in small tinted squares ("01 02 03"), a "BEST VALUE" stamp tab on the chosen card, check-mark chips.
- Motion: level 1. No libraries; nothing moves.
- Steal: the mono voice for numbers and labels, paper + grid, the numbered tokens. Avoid: emoji icons, the centred hero with two buttons.

### Serif Health — https://www.serifhealth.com/ (Awwwards)
- Feeling: precise, data-dense, calm confidence.
- Type: Sora (geometric) for display at 48px regular weight, Inter for UI, a monospace for data.
- Colour: white and pale sky `#E8F1FD` panels, deep navy `#0B1533` blocks, a blue→violet band at the very top.
- Layout: sharp corners everywhere (0 radius); panels that step: a block's corner is cut and a second block sits offset
  behind it ("Book a Demo" has a navy notch behind it). Tabs as a ruled list (Rates / Networks / Markets).
- Signature: the hero's **field of short horizontal dashes** (three canvases) in blue and violet, thinning toward the edges,
  that drift sideways: data as texture.
- Motion: level 2–3. Canvas dash fields, charts that grow, no scroll library.
- Steal: dashes as the texture of "data", the stepped notch, the navy-on-sky contrast. Avoid: logo strips, stock charts.

### Attio Offsite — https://offsite.attio.com/ (Awwwards)
- Feeling: editorial, sunny, crafted.
- Type: Tiempos (serif) at ~120px for "Attio [tile] Offsite", Inter small for body. Meta words in parentheses: "(Lisboa)", "(2026)".
- Colour: white, black ink, Lisbon azulejo cobalt `#3A63D6` + pale blue `#A8C3F3` on white tile, grey grout.
- Layout: a compact black bar as the whole navigation (logo + ☰). Huge words with a tile square between them. Film photos
  full width.
- Signature: the page opens **filled with hand-painted tiles** that shrink into one square between the two words (27
  canvases draw the tiles). Lenis smooth scroll.
- Motion: level 3. Intro zoom-out, photos that grow on scroll, Lenis.
- Steal: one tile square as the hero's picture, giant serif against tiny parenthetical meta, the black bar.
  Avoid: photography (the app has none to show).

### Traced — https://traced.life/ (Awwwards)
- Feeling: calm, warm, cinematic, "time leaves traces".
- Type: "Serrif" light serif for display (two lines, ~44px), Saans for UI, Saans Semi Mono in CAPS for labels.
- Colour: sunset amber, rust and slate, all seen through a **heavy blur** with film grain; white glass on top.
- Layout: frosted-glass pill nav at the top, a floating glass product card bottom-right, labels in outlined mono pills
  ("NICKEL CONTAMINANTS", "WHY TRACED?").
- Signature: a **horizontal timeline track** across the hero (white dashes of different lengths) with a pill on it, and long
  text that brightens line by line as it scrolls into place (a vertical bar marks the reading line).
- Motion: level 3. Four background videos, blur, line-by-line reading highlight; no GSAP/Lenis detected.
- Steal: the timeline track (a study day *is* a timeline), the outlined label pill, glass over a blurred warm field.
  Avoid: the heavy grain (the owner rejected "grainy and smudgy" in Wrapped).

## Synthesis
1. **Conventions** across the four: one strong display face against a quiet UI face; very few colours; a single
   recurring motif (dashes, tiles, a track) used everywhere instead of many decorations.
2. **Clichés to avoid here**: violet→pink glow blobs and glassmorphism for its own sake, emoji icons, centred
   hero + two buttons, uniform rounded-2xl cards (today's app already leans this way; each theme breaks it).
3. **Opportunity**: Moodle+ is about time (classes, deadlines, rooms). Two of the motifs are *about* time and data
   (Traced's track, Serif's dashes), so they can carry real information instead of decorating.
4. **Motion inventory** (ranked for this app):
   1. Traced: timeline track with a "now" pill → the Today card shows the day as a track.
   2. Serif Health: drifting dash field → a quiet canvas behind the top of Today.
   3. Attio: tiles that settle into one square → the hero card's tile picture assembles once on open.
   4. Traced: line-by-line brightening → long texts (news, announcements) on reading.
   5. APIVAI: none (static): numbers do the work.
5. **Three directions** (the briefs are [a](a.md), [b](b.md), [c](c.md)):
   - **A · נתונים** (APIVAI + Serif Health): paper, grid, mono numbers, sharp stepped blocks, the dash field.
   - **B · אריחים** (Attio Offsite): white editorial, a huge Hebrew serif, cobalt tiles as the one picture, the black bar.
   - **C · עקבות** (Traced): warm blurred field, glass, light serif, outlined labels, the day as a track.

## Build (2026-12-05)
The owner saw the Today stills and chose **A נתונים** and **C עקבות** ("build a and c"), with changes recorded in
[a.md](a.md) and [c.md](c.md); B was removed. After seeing both live, the owner removed C and opened A to everyone for
one week, until 12.12 ([a.md](a.md), last section). What follows describes the build of both; C's code is gone.

- **Where:** `public/themes.css` (all the look, scoped by `html[data-palette]`), `public/themes.js` (A's web font
  IBM Plex while A is on, A's dash field, C's day track), `PALETTES` in `public/app.js` (entries `data`, `trace` with the
  owner-only flag, so only `S.isOwner` sees them), `PALETTE_SCHEME` (A always light, C always dark), and the first-paint
  check in `index.html`. Nobody else's app changes.
- **Square corners in A** come from `scripts/square-corners.mjs`, which lists every rounded rule in `style.css` /
  `mac.css` (skipping circles, switches, avatars, dots) and writes one generated block into `themes.css`. Run it again
  after adding rounded components.
- **Checked** with headless Chrome (Playwright from another project, scratchpad scripts): all 16 screens in both themes
  at 402×874 and 1440×900; a task sheet, Settings → מראה and the chat list; and the owner's own path (the demo account
  as owner): pick the theme in Settings, reload, the theme stays; switching back to סגול removes the font, dashes and
  track. Not yet seen on a real iPhone or in the Mac app.
