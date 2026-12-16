# Round 5: whole-app redesign, research and directions (2026-12-16)

Back to [main](../../main.md) · earlier rounds: [round 3 research](../round3/research.md) (Revolut, Structured, Linear, Flighty),
[round 4 research](../round4/research.md) (Apple HIG, Calendar, Fantastical, Things, Linear, Craft, Raycast, Flighty, Copilot Money).
**Status (2026-12-16, end):** the owner declined all of it except the Mac floating sidebar, now an opt-in setting ([ui.md](../../ui.md), "Floating sidebar, optional").

## The request (owner's words, 2026-12-16)
> revamp and redesign the dashboard itself, research best most winning awards dashboard designs that fit my app, then go over
> it and reimagine the design and frontend, come up with a finalized design angle before upgrading it. make sure to avoid ai
> slop, ai usual templates and low quality renders. i want a modern, smooth and comfortable dashboard frontend and ux ui.
> think like a professional designer and also as a user and check yourself.

Follow-up: "i mean the entire app, keep the menu on the left with the tabs so users that are used to it will use it the same
but other than that you can design and upgrade anything else. come up with several options and ideas. (dont implement yet)".
Read as: the Mac sidebar (drawn on the right, Hebrew RTL) and the phone tab bar keep their tabs and order; everything else is open.

## Award research (new this round)
| Source | What won | Principle for Moodle+ |
|---|---|---|
| App Store Awards 2025: **Tiimo**, iPhone App of the Year (also ADA 2024 Inclusivity) | visual daily planner | the day as a calm colour timeline; two zoom levels (morning / day / evening ↔ hourly); built to lower stress, not to show everything |
| Apple Design Awards 2026, Visuals and Graphics: **Tide Guide** | full-screen animated charts, palette follows the sky through the day | one readable chart as the hero; colour that follows the time of day; dense data a beginner can read |
| App Store Awards 2025: **Essayist**, Mac App of the Year | academic writing app for students | quiet, distraction-free surfaces for student work |
| ADA 2026 Interaction: **Moonlitt** | moon-phase tracker | one physical gesture / object carries the data |
| Dashboard galleries (Muzli "50 best dashboards 2026", DesignRush) | SaaS/fintech dashboards | mostly what to avoid: KPI-card rows, donuts, glow gradients, sidebar + 4 stat cards + chart template |

Sources: apple.com/newsroom (2026 ADA winners; 2025 App Store Awards), developer.apple.com/news (Tide Guide), App Store pages for
Tiimo and Essayist, techradar, macrumors, muz.li, designrush.

## Audit of the current app (demo data, 2026-12-15 screenshots in `media/landing-stills/`)
Good, keep: the departure-board deadline list (days left as the big number), the Today timeline with the free-slot offer
("58 free minutes → homework 3?"), one blue-purple colour world, the Career/Materials list pattern.
Problems, as a user and as a designer:
1. **Hierarchy follows the layout, not the moment.** At 20:01 the biggest card says "no more classes, tomorrow 10:00"; the
   three deadlines in 2–5 days sit in a smaller panel.
2. **Heavy purple slabs everywhere** (Today hero, every exam card, course banners with a circuit pattern): all at the same
   weight, so nothing stands out; two exams = two huge purple blocks.
3. **Empty states take whole panels** ("next exam: none yet", "no prep sessions", a week chart at 0 hours).
4. **Navigation sprawl:** the same screen is reached from the tab bar, 7+ circles (some behind a fold), the top pill and
   Settings; the Mac sidebar has 11 rows plus a folded group.
5. **Cryptic numbers:** "0/3 ש׳", "0 דק׳ עד שבת" (also overlapping the line), "הכנה 0 מתוך 10 שעות".
6. **Too many card kinds:** white panels, purple slabs, patterned banners, grey pill buttons, a lavender wash on every header.

## Directions offered (2026-12-16)
A **גאות (Tide)**: Tide Guide + Tiimo. B **שולחן שקט (Quiet desk)**: Things / Linear / Essayist. C **ציר אחד (One spine)**:
Tiimo / Structured, the whole app as one timeline. Details in the chat summary; waiting for the owner's pick, then stills.

## Stills (2026-12-16)
`media/round5-stills/stills.html` (`?d=a|b|c&dev=mac|phone`), rendered by `render.mjs` to `out/`, side by side in
`compare.html`. Today only, light, demo data (Tue 20:01), sidebar and tab bar unchanged. Self-review fixes on the way: the
Mac sidebar is on the right (RTL grid); A's smooth "tide" curve invented values between days, so it became honest day
columns (real class hours per course colour, past days faded, deadlines as markers, the free 58 minutes as a dashed block);
B was half empty, so it got exams and news like the real Today; C's times were clipped on the phone.
Waiting for the owner's pick (or a mix), then the written design for every screen.

## Owner's verdict and the new direction (2026-12-16)
Owner: "dont like any of it. keep the same layout of the app and just upgrade the design to floating pill nav menu with
liquid glass background blurred flat no pop theme design. rethink the entire app this way… show me before implementing".
A, B and C are dropped. The new direction, **flat liquid glass**, is a style layer over the unchanged layout, built on the
סגול זכוכית theme ([glass.md](../../themes/glass.md)):
1. Three layers only: wallpaper (two broad soft colour fields, fixed, blurred) · glass (every surface: white 50%, blur 30
   + saturate, a 1px hairline and a light top edge inside) · ink. No drop shadows, gradients inside surfaces, bevels or glow.
2. Colour as a tint, never a slab: Today's deck, the stats and the planner card become lavender-tinted glass with deep
   indigo ink (were purple-to-blue blocks with white text). Solid accent only on small things (selected tab lozenge, primary
   button, now marker, badges).
3. Floating chrome: phone top pill + tab pill in the same clear glass, the selected tab a tinted lozenge (was a white
   bubble on a purple bar); Mac sidebar becomes a floating glass pane inset 10px from the window, radius 22, same rows.
4. Radii 22 / 14 / 999; Mac toolbar buttons become glass capsules.
5. Dark: graphite glass (white 6%) on a deep indigo night.
Prototype: `media/round5-stills/r5-glass.css`, injected into the real app (local demo, :4191) by `capture.mjs`;
before/after of 6 phone + 5 Mac screens + Today dark in `glass-compare.html`. Not yet shown in a still: motion.

## Outcome (2026-12-16)
Owner: "no dont like it, i like only the floating pull nav menu on mac, add it and add an option to switch back and forth
between the versions, default would be the current one". Built: Settings → מראה → תפריט צף (Mac only, per device, off by
default); details in [ui.md](../../ui.md). The glass layer, A/B/C and the phone changes are not used. Checked locally
(`media/round5-stills/check-sbfloat*.mjs`): off = unchanged, on = floating, light/dark, purple and glass themes, rail width,
no switch on the phone, no console errors; 424 tests pass.
