# Variation build instructions (Phase 6), shared by A, B, C

You build ONE design variation of the Moodle Organizer redesign ("מעגל"). Three agents build A, B and C in parallel; **stay inside your own folder.**
Project root: `~/claude-projects/moodle-organizer` (all paths below are relative to it).

## Read first
1. `docs/design/brief.md`: client's words, feeling words, decisions. **They outrank your taste.**
2. `docs/design/research/inspiration.md`: references, TAU brand extraction, Hebrew type, EE motifs, motion inventory, RTL findings (time ranges flip under bidi!)
3. `docs/design/compliance.md`: what to respect (no Moodle/TAU logos, WCAG 2.2 AA in both themes)
4. `docs/design/architecture.md`: screens, navigation, section order, **Hebrew copy: use it**
5. `docs/design/directions/<x>.md`: **YOUR direction. Follow it exactly**: type, palette tokens, layout, motion plan, signature moment.
6. `~/.claude/skills/building-client-websites/references/motion-and-3d.md` (motion rules) and `.../references/anti-generic.md` (avoid the tells)
7. How the app works today: `docs/ui.md`, `public/index.html`, `public/style.css`, `public/app.js` (vanilla JS, no build; views are functions returning HTML strings; events via `data-action` / `data-change` / `data-input`). The API and data shape come from `lib/app.js` → `publicState()`. **Do not change the API.**

## Setup
```bash
cd ~/claude-projects/moodle-organizer
mkdir -p variants/<x> && cp -cR public variants/<x>/public && cp -cR variants/_seed-data variants/<x>/data
PUBLIC_DIR=variants/<x>/public DATA_DIR=variants/<x>/data PORT=<port> node server.js   # run in background
```
Ports: A = 4101, B = 4102, C = 4103. The data is a seeded **Hebrew demo semester** (4 EE courses, 6 weekly classes, a midterm, homework).
Work only in `variants/<x>/`. **Never edit** `lib/`, `server.js`, `api/`, `test/`, root `public/`, other variants, or `variants/_seed-data`.
You may change YOUR data copy through the API (e.g. add a timetable class that covers the current time so the "now" state is visible in screenshots;
current time is probably evening in Asia/Jerusalem). Mutating requests need header `x-mo: 1`.

## Scope
Full fidelity for: **the app shell** (header, navigation: right-side rail on desktop, bottom tab bar on phone, news bell with unread badge, settings, **theme toggle**),
**היום (Today)** and **מערכת שעות (Timetable)**, in Hebrew, RTL (`<html lang="he" dir="rtl">`).
Other screens (homework, exams, materials, news, settings) must still open and work in RTL without breaking; restyle them lightly with your tokens and translate their titles,
but full redesign of them happens after the pick. Also restyle the modal used to add/edit a class.

Requirements:
- Copy from `architecture.md` (gender-neutral, no slash forms). Dates/times via `Intl` `he-IL`, Sunday-first week, 24h, `tabular-nums`.
- **Every time range** wrapped so it reads LTR (`<bdi dir="ltr">10:00–11:50</bdi>` or equivalent).
- Class blocks/rows show **time, lecturer and location** (original request).
- **Theme toggle**: לפי המכשיר → בהיר → כהה, stored in `localStorage['mo-theme']`, applied by an inline `<head>` script before first paint (no flash);
  tokens defined for light and dark per your direction; `@media (prefers-color-scheme: dark)` drives "system".
- CSS logical properties; mirrored layout looks intentional; week grid has Sunday at the right.
- Phone (390px): no horizontal page scroll; 44px tap targets; bottom tab bar with safe-area padding. Desktop (1440px): uses the width well.
- Your **complete motion plan** with reduced-motion fallbacks; transform/opacity/stroke only.
- Fonts: Google Fonts `<link>` with `display=swap`, ≤ 2 families (the final build will self-host).
- Accessibility: visible focus, labels, course colour never the only signal, contrast AA in **both** themes.
- No invented facts beyond the demo data; no emoji as icons (simple inline SVG line icons are fine).

## Verify before reporting
Tool (already installed): `node /private/tmp/claude-501/-Users-itai-claude-projects/7ea88bad-7288-40d2-bbb1-7fc65f220a51/scratchpad/tools/shoot.mjs <url> <out.png> [width] [height] [light|dark] [reducedMotion 0|1] [fullPage 0|1]`
and `... shoot.mjs --axe <url>` (prints violations + console errors). It uses headless Chrome with Asia/Jerusalem time zone; "system" theme follows the light/dark argument.
For multi-step captures (e.g. frames of your signature moment, or clicking the theme toggle) write your own small puppeteer-core script in
`/private/tmp/claude-501/-Users-itai-claude-projects/7ea88bad-7288-40d2-bbb1-7fc65f220a51/scratchpad/variant-<x>/` (import `puppeteer-core` via an absolute path to `.../scratchpad/tools/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js` or copy the shoot.mjs pattern there and run it with `NODE_PATH`), never inside the project.

Save to `variants/<x>/preview/`:
- `today-1440-light.png`, `today-1440-dark.png`, `today-390-light.png`, `today-390-dark.png`
- `timetable-1440-light.png`, `timetable-1440-dark.png`, `timetable-390-light.png`
- `today-390-reduced.png` (reduced motion), and 3–5 frames of the **signature moment** in action (`signature-1.png` …)
Checks: console clean; `scrollWidth` == viewport at 390; **axe: 0 serious/critical violations** on Today and Timetable in both themes (report counts).
Look at your own screenshots, fix what looks broken, cramped or generic, and re-shoot. When done, **stop your server**.

## Report (under 300 words)
Run command + port; what's built; the signature moment and how it works; preview file paths; axe results (light/dark × Today/Timetable); known gaps; anything cut from the motion plan and why.
