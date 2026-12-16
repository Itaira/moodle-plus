# Round-2 variation build instructions (shared by A, B, C)

You build ONE design variation of the מעגל app redesign (round 2). Three agents build A, B, C in parallel; **stay inside your own folder.**
Project root: `~/claude-projects/moodle-organizer` (paths below relative to it).

## SAFETY (non-negotiable)
* **Never** source, read into the environment, or use `.env.local` or any `DATABASE_URL` / `POSTGRES_URL` / `KV_*` value. The real
  student account lives there; a previous test run wiped it. Always start your server with those variables stripped (command below).
* Work only on the seeded demo data copy in your own folder. Don't call the production site's API.

## Read first
1. `docs/design/round2/brief.md`: client's words (they outrank your taste) and decisions
2. `docs/design/round2/research/inspiration.md`: references, **§A iOS 26 anatomy (metrics)**, **§B Safari motion techniques + spring curves**, §C Hebrew type, §D directions
3. `docs/design/round2/architecture.md`: navigation + **anti-crowding rules** + content priority per screen (obey them)
4. `docs/design/round2/compliance.md`
5. `docs/design/round2/directions/<x>.md`: **YOUR direction. Follow it exactly.**
6. `~/.claude/skills/building-client-websites/references/motion-and-3d.md` and `.../anti-generic.md`
7. Copy (Hebrew): round 1's `docs/design/architecture.md` copy tables.
8. Current app: `public/index.html`, `public/app.js` (views return HTML strings; delegated `data-action` / `data-change` / `data-input`), `public/style.css`, `public/viewer.js` (in-app file viewer: keep it working), and `docs/ui.md`. API/data: `lib/app.js` → `publicState()`. **Do not change the API or anything outside your folder.**

## Setup
```bash
cd ~/claude-projects/moodle-organizer
mkdir -p variants/r2-<x> && cp -cR public variants/r2-<x>/public && cp -cR variants/_seed-data variants/r2-<x>/data
env -u DATABASE_URL -u POSTGRES_URL -u KV_REST_API_URL -u KV_REST_API_TOKEN \
  PUBLIC_DIR=variants/r2-<x>/public DATA_DIR=variants/r2-<x>/data PORT=<port> node server.js   # run in background
```
Ports: A = 4131, B = 4132, C = 4133. Open at `http://127.0.0.1:<port>` (not `localhost`: other local projects share ports on IPv6).
You may change YOUR data copy via the local API (header `x-mo: 1` for mutations) to show states (e.g. a class happening now).

## Scope (mobile first: iPhone 393×852)
Full fidelity: **the shell** (top bar with large title collapse; news bell + settings + theme as glass circles; the **liquid-glass floating
tab pill**, which you restyle within the "liquid glass" idea but keep translucent, floating and draggable, reusing `placeNavIndicator` / `navDrag` logic),
**היום**, **מערכת שעות**, and **the detail sheet** (class detail with lecturer + location; also used for a deadline). Other screens must still open and work, restyled
with your tokens (not a full redesign). Rebuild the visuals from scratch: **remove** the round-1 visual language (TAU palette, ●●● dots, rings
as decoration, resistor dots, Miriam Libre/Frank Ruhl/IBM Plex, the classic/modern `data-style` system). Keep: theme toggle (system/light/dark,
inline head script, `mo-theme`), zoom-disabled viewport, PWA meta, all behaviours of app.js (login, sync, auto-sync on open, time zone, notes, uploads, viewer…).
* Type: system-ui Hebrew per research §C (no bundled Hebrew webfont needed); your direction's numeral face (`ui-monospace` / `ui-rounded` / tabular system).
* Motion: your direction's plan using research §B techniques (`linear()` springs from §B, View Transitions where named, scroll-driven with fallback). Reduced-motion fallbacks required.
* Hebrew copy, gender-neutral, no slash forms; time ranges LTR via `<bdi dir="ltr">`.
* Desktop (1440) must not break; keep it simple (centered mobile-like column or a modest 2-column layout).
* No invented data; no emoji as icons; self-drawn SVG icons (no SF Symbols files).

## Verify before reporting
Tools: `node /private/tmp/claude-501/-Users-itai-claude-projects/7ea88bad-7288-40d2-bbb1-7fc65f220a51/scratchpad/tools/shoot.mjs <url> <out.png> [w] [h] [light|dark] [reduced 0|1] [fullPage 0|1]` and `... shoot.mjs --axe <url>`.
Write any extra puppeteer scripts in `/private/tmp/claude-501/-Users-itai-claude-projects/7ea88bad-7288-40d2-bbb1-7fc65f220a51/scratchpad/r2-<x>/` (import puppeteer-core by absolute path:
`/private/tmp/claude-501/-Users-itai-claude-projects/7ea88bad-7288-40d2-bbb1-7fc65f220a51/scratchpad/tools/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js`), never inside the project.
Save to `variants/r2-<x>/preview/`: `today-393-light.png`, `today-393-dark.png`, `timetable-393-light.png`, `timetable-393-dark.png`, `sheet-393-light.png` (class detail sheet open),
`today-1440-light.png`, `today-393-reduced.png`, and **4–6 frames of the signature moment** (`signature-1.png`…) plus 3 frames of the large-title collapse or your main scroll motion.
Checks: console clean; `scrollWidth` == 393; axe: **only** `meta-viewport` allowed (client-requested), zero other violations on Today, Timetable and the open sheet in both themes; tab bar drag still switches tabs.
Look at your own screenshots with fresh eyes against the brief ("too crowded"? "AI-generic"? "Apple-like?"), fix, re-shoot. **Stop your server when done.**

## Report (under 300 words)
Run command; what's built; signature moment and how it's done; preview paths; axe results; known gaps; anything cut and why.
