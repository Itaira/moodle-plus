# Round-4 variation build instructions (shared by A, B, C): the Mac layout

You build ONE design variation of the **Mac (≥900px) layout** of the מעגל app. Three agents build A, B, C in parallel; **stay inside
your own folder.** Project root: `~/claude-projects/moodle-organizer` (paths below relative to it).

## SAFETY (non-negotiable)
* **Never** source, read into the environment, or use `.env.local` or any `DATABASE_URL` / `POSTGRES_URL` / `KV_*` / `UPSTASH_*`
  value. The real student account lives there; a previous test run wiped it. Always start your server with those variables
  stripped (command below). Work only on the seeded demo copy in your folder. Don't call the production site. Don't deploy.

## Read first
1. `docs/design/round4/brief.md`: the client's verbatim words + decisions (they outrank your taste)
2. `docs/design/round4/architecture.md`: **the isolation rule (§0)**, shell, content priority per screen, panels, **Week tab spec (§4)**, copy
3. `docs/design/round4/research.md`: buildable specs (sidebar, week grid, dense panels, inspector, motion, shortcuts) + the 3 directions
4. `docs/design/round4/directions/<x>.md`: **YOUR direction. Follow it exactly.**
5. `docs/ui.md` + `docs/design/round3/research.md` (current Wallet tokens; keep the gradient identity)
6. `~/.claude/skills/building-client-websites/references/motion-and-3d.md` and `.../anti-generic.md`
7. Code: `public/index.html`, `public/app.js` (views return HTML strings; delegated `data-action` / `data-change` / `data-input`;
   `VIEWS`/`TITLES` at ~line 1836; helpers `weekStartOf`, `addDays`, `dayItems`, `layoutDay`, sheet functions ~line 850),
   `public/style.css`, `public/viewer.js`. API/data: `lib/app.js` → `publicState()`. **Do not change the API or anything outside your folder.**

## Setup
```bash
cd ~/claude-projects/moodle-organizer
mkdir -p variants/r4-<x> && cp -cR public variants/r4-<x>/public && cp -cR variants/_seed-data variants/r4-<x>/data
env -u DATABASE_URL -u POSTGRES_URL -u KV_REST_API_URL -u KV_REST_API_TOKEN -u UPSTASH_REDIS_REST_URL -u UPSTASH_REDIS_REST_TOKEN -u APP_PASSWORD \
  PUBLIC_DIR=variants/r4-<x>/public DATA_DIR=variants/r4-<x>/data PORT=<port> node server.js   # run in background
```
Ports: A = 4141, B = 4142, C = 4143. Open at `http://127.0.0.1:<port>` (not `localhost`).

## Scope
* **Full fidelity at 1280×800 and 1440×900** (also check 900×700 and 1100×750): the **shell** (sidebar with nav, shortcut hints,
  news count, next-exam/next-class mini card, sync status, theme, settings; toolbar row), **היום**, the new **שבוע** tab (§4,
  complete: all item types, filters, summary strip, now-line, hover, click → inspector, ‹ היום › navigation, horizon note, empty
  state), and the **inspector** (class detail + a study session with "עשיתי"). Other screens (מערכת שעות, שיעורי בית, מבחנים,
  חומרי לימוד, הודעות, הגדרות) must work and follow architecture §2 with your tokens; at least the pane layout, not pixel-polished.
* **The phone must not change** (architecture §0). All Mac CSS inside `@media (min-width: 900px)`; new markup hidden below 900px;
  JS branches via `matchMedia('(min-width: 900px)')`. The Week tab route exists but is not reachable from the phone nav.
* Mac wrapper: the real app runs in a WKWebView with a transparent title bar and injects `html:root{--safe-t:28px}`. In your
  headless screenshots inject the same style (`page.addStyleTag` or `evaluateOnNewDocument`) so the top inset matches; keep the
  traffic-light corner (top-left ~80×28px) clear.
* Hebrew copy per architecture §5, gender-neutral, no slash forms; time ranges in `<bdi dir="ltr">`; `tabular-nums`.
  Light + dark + system theme. Keyboard shortcuts per architecture §1. Reduced-motion fallbacks. No emoji icons; self-drawn SVG.
* No invented data: every number in the summary strip and panels comes from the demo state.

## Verify before reporting
Tools (scratchpad = `/private/tmp/claude-501/-Users-itai-claude-projects/7ea88bad-7288-40d2-bbb1-7fc65f220a51/scratchpad`):
* `node <scratchpad>/tools/shoot.mjs <url> <out.png> [w] [h] [light|dark] [reduced 0|1] [fullPage 0|1]` and `... shoot.mjs --axe <url>`
  (it does not inject the 28px inset; use your own script for the final Mac shots).
* **Phone parity (must pass):** `cd <scratchpad>/tools && node phone-parity.mjs compare http://127.0.0.1:<port> ~/claude-projects/moodle-organizer/variants/r4-baseline/phone <scratchpad>/r4-<x>/parity`
  → must print `PARITY: OK` (it freezes the clock and the API state, 20 phone shots vs the shipped design).
* Extra puppeteer scripts go in `<scratchpad>/r4-<x>/` (import puppeteer-core by absolute path:
  `<scratchpad>/tools/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js`), never inside the project.
Save to `variants/r4-<x>/preview/`: `today-1280-light.png`, `today-1280-dark.png`, `week-1280-light.png`, `week-1280-dark.png`,
`week-1440-light.png`, `inspector-1280-light.png` (a class or session open in the inspector), `timetable-1280-light.png`,
`materials-1280-light.png`, `today-900-light.png`, `week-1280-reduced.png`, and 3–5 frames of your **signature moment** (`signature-1.png`…).
Checks: console clean; no horizontal overflow at 900/1280/1440; axe: **only** `meta-viewport` allowed (client-requested), zero other
violations on Today and Week in both themes and with the inspector open; ⌘1–⌘6 switch tabs; Esc closes the inspector; parity OK.
Look at your screenshots with fresh eyes against the brief ("feels the same, gradient, modern, smart, **not mobile**"? crowded?
AI-generic?), fix, re-shoot. **Stop your server when done.**

## Report (under 300 words)
Run command; what's built; signature moment and how it's done; preview paths; axe + parity results; known gaps; anything cut and why.
