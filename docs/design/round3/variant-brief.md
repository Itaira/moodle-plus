# Round-3 variation build instructions (shared by A, B, C)

You build ONE design variation of the מעגל app redesign (round 3). The client rejected round 2 as "to simple" and then named exactly what they want; follow that. Three agents build A, B, C in parallel; **stay inside your own folder.**
Project root: `~/claude-projects/moodle-organizer` (paths below relative to it).

## SAFETY (non-negotiable)
* **Never** source, read into the environment, or use `.env.local` or any `DATABASE_URL` / `POSTGRES_URL` / `KV_*` value. The real
  student account lives there; a previous test run wiped it. Always start your server with those variables stripped (command below).
* Work only on the seeded demo data copy in your own folder. Don't call the production site's API.

## Read first
1. `docs/design/round3/brief.md`: **client's exact words** (Revolut glossy gradient cards dark AND light + smooth animations; Structured timeline with Linear subtle gradients, light glows, precise type; Flighty compact smart data). They outrank your taste.
2. `docs/design/round3/research.md`: **CSS-ready specs** (§1 Revolut, §2 Structured, §3 Linear, §4 Flighty, §5 glossy light mode, §6 iOS Safari performance, §7 Hebrew numerals) and §8 directions.
3. `docs/design/round3/directions/<x>.md`: **YOUR direction. Follow it exactly** (it adds scope beyond §8).
4. Still valid: `docs/design/round2/research/inspiration.md` §A (iOS anatomy) and §B (spring `linear()` curves, View Transitions, scroll-driven animations in Safari); `docs/design/round2/architecture.md` (navigation, anti-crowding rules: ≤2 lines per row, details in sheets); `docs/design/round2/compliance.md`.
5. Look at the round-2 variants' code if useful (`variants/r2-a|b|c/public`): sheets, large-title collapse, drag tab pill, View Transitions are already solved there. Reuse freely, restyle completely.
6. `~/.claude/skills/building-client-websites/references/motion-and-3d.md` and `.../anti-generic.md`
7. Copy (Hebrew): round 1's `docs/design/architecture.md` copy tables.
8. Current app: `public/index.html`, `public/app.js` (views return HTML strings; delegated `data-action` / `data-change` / `data-input`), `public/style.css`, `public/viewer.js` (in-app file viewer: keep it working), and `docs/ui.md`. API/data: `lib/app.js` → `publicState()`. **Do not change the API or anything outside your folder.**

## Setup
```bash
cd ~/claude-projects/moodle-organizer
mkdir -p variants/r3-<x> && cp -cR public variants/r3-<x>/public && cp -cR variants/_seed-data variants/r3-<x>/data
env -u DATABASE_URL -u POSTGRES_URL -u KV_REST_API_URL -u KV_REST_API_TOKEN -u UPSTASH_REDIS_REST_URL -u UPSTASH_REDIS_REST_TOKEN \
  PUBLIC_DIR=variants/r3-<x>/public DATA_DIR=variants/r3-<x>/data PORT=<port> node server.js   # run in background
```
Ports: A = 4141, B = 4142, C = 4143. Open at `http://127.0.0.1:<port>` (not `localhost`: other local projects share ports on IPv6).
You may change YOUR data copy via the local API (header `x-mo: 1` for mutations) to show states (e.g. a class happening now).

## Scope (mobile first: iPhone 393×852)
Full fidelity: **the shell** (top bar; news bell + settings + theme; the **liquid-glass floating tab pill**, translucent, floating and draggable, reusing `placeNavIndicator` / `navDrag`),
**היום**, **מערכת שעות**, **שיעורי בית**, and **the detail sheets** (class: lecturer + location; deadline; exam). **Both themes must look glossy and rich**
(the client explicitly wants glossy gradient cards in light mode too). **Not simple:** every screen has at least one glossy gradient card and visible
Linear-style light (hairline gradients / edge glow), while keeping rows calm (≤2 lines). Other screens (exams, materials, news, settings) must open and work,
restyled with your tokens. Rebuild the visuals from scratch: **remove** the round-1 visual language (TAU palette, ●●● dots, rings
as decoration, resistor dots, Miriam Libre/Frank Ruhl/IBM Plex, the classic/modern `data-style` system). Keep: theme toggle (system/light/dark,
inline head script, `mo-theme`), zoom-disabled viewport, PWA meta, all behaviours of app.js (login, sync, auto-sync on open, time zone, notes, uploads, viewer…).
* Type: system-ui Hebrew with **`font-variant-numeric: tabular-nums` on every number** (research round3 §7: SF Hebrew has no digits); Linear-like tracking per §3.3/§7.
* Motion: your direction's plan (springs from round-2 §B, View Transitions where named, scroll-driven with fallback). Reduced-motion fallbacks required. Respect §6 performance rules (≤2 `backdrop-filter` surfaces per screen, glows as radial gradients, animate only transform/opacity, never fade a backdrop-filter element's opacity).
* Hebrew copy, gender-neutral, no slash forms; time ranges LTR via `<bdi dir="ltr">`.
* Desktop (1440) must not break; keep it simple (centered mobile-like column or a modest 2-column layout).
* No invented data; no emoji as icons; self-drawn SVG icons (no SF Symbols files).

## Verify before reporting
Tools: `node /private/tmp/claude-501/-Users-itai-claude-projects/7ea88bad-7288-40d2-bbb1-7fc65f220a51/scratchpad/tools/shoot.mjs <url> <out.png> [w] [h] [light|dark] [reduced 0|1] [fullPage 0|1]` and `... shoot.mjs --axe <url>`.
Write any extra puppeteer scripts in `/private/tmp/claude-501/-Users-itai-claude-projects/7ea88bad-7288-40d2-bbb1-7fc65f220a51/scratchpad/r3-<x>/` (import puppeteer-core by absolute path:
`/private/tmp/claude-501/-Users-itai-claude-projects/7ea88bad-7288-40d2-bbb1-7fc65f220a51/scratchpad/tools/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js`), never inside the project.
Save to `variants/r3-<x>/preview/`: `today-393-light.png`, `today-393-dark.png`, `timetable-393-light.png`, `timetable-393-dark.png`, `planner-393-light.png`, `planner-393-dark.png`, `sheet-393-light.png`, `sheet-393-dark.png` (class detail sheet open),
`today-1440-light.png`, `today-393-reduced.png`, and **4–6 frames of the signature moment** (`signature-1.png`…) plus 3 frames of the large-title collapse or your main scroll motion.
Checks: console clean; `scrollWidth` == 393; axe: **only** `meta-viewport` allowed (client-requested), zero other violations on Today, Timetable, Homework plan and the open sheet in both themes (text on gradients ≥4.5:1, per research §5 contrast notes); tab bar drag still switches tabs.
Look at your own screenshots with fresh eyes against the brief ("too simple"? "too crowded"? glossy in BOTH themes? does it clearly read as Revolut gloss + Structured×Linear timeline + Flighty data? AI-generic?), fix, re-shoot. **Stop your server when done.**

## Report (under 300 words)
Run command; what's built; signature moment and how it's done; preview paths; axe results; known gaps; anything cut and why.
