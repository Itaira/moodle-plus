# Review log (Phase 8)

Back to [brief](brief.md). Tools: `scratchpad/tools/sweep.mjs` (all screens × light/dark × 390/320/1440: axe-core
WCAG 2.2 AA, console, horizontal overflow, screenshots), `flows.mjs` / `flows2.mjs` (puppeteer end-to-end flows),
Lighthouse 12, reduced-motion probe, fresh-eyes subagent (screenshots + direction brief only).

## Round 1 (2026-11-04, after promoting variation A to `public/`)

| Check | Result |
|---|---|
| axe, 7 screens × light/dark × 390/1440 | **0 violations** |
| Console errors | none |
| Horizontal scroll at 390 and 320 | none (Materials course chips scroll inside their own row, by design) |
| Flows | theme cycle + persist ✓ · add class via modal ✓ · end<start rejected ✓ · Escape closes modal ✓ · check task ✓ · done task leaves list ✓ · "עשיתי" logs progress ✓ · custom task ✓ · notes autosave survives reload ✓ · materials search ✓ · news marks read ✓ · week navigation ✓ · skip link first + visible focus ✓ · sign-in (form → wrong-password error → success) ✓ |
| Lighthouse mobile | Perf 91 · A11y 100 · Best practices 100 · SEO 54 (intentional: `noindex`; private app) · LCP 3.3s on local uncompressed server · CLS 0 |
| Lighthouse desktop | Perf 100 · A11y 100 · BP 100 · LCP 0.6s · CLS 0.001 |
| Reduced motion | 0 animating elements with `prefers-reduced-motion: reduce` (1 without: the exam ring draw-in) |

Fixed in round 1: brand link `aria-label` didn't match visible text (label-content-name-mismatch); meta description added;
`robots` noindex + `robots.txt`; `.woff2` served as `font/woff2`; PNG icons regenerated from the ring mark.

**Real data check** (TAU account, read-only local render): long Hebrew course names and 13 classes render fine.
Found a sync bug: TAU's timeline events duplicate assignments with non-matching instance ids → deduped by
course-module URL (`lib/moodle.js`, test added). 46 of the 50 timeline to-dos come from the humanities elective's
forum activities; that course can be hidden in Settings → קורסים (left to the user).

### Fresh-eyes review: findings and decisions
| Finding | Decision |
|---|---|
| Ring is a grey donut when nothing is on (weak signature) | Fix: always-live ring (countdown to next class / tonight's deadline / free day) |
| Homework list ~6,500px on phone | Fix: today + tomorrow in full, later days collapsed to one summary row |
| Bidi flips inside Moodle text ("16:00–15:00", "KB 127"); decimal hours | Fix: `ltrRuns()` helper + duration formatter ("3 ש׳ 20 דק׳") |
| Same card everywhere; KPI strip; ●●● overused | Fix: drop KPI strip (one next-exam line), ●●● once per screen, flat ruled Settings |
| EE flavour too faint; decorative arcs read as blobs | Fix: resistor-band course markers + Settings legend; remove corner arcs |
| Study sessions all identical | Fix: number them ("מפגש 3 מתוך 14"). **Not** adding topics: no data, won't invent |
| Inconsistent toggles; programmer-ish Settings copy; News not in rail; 320px squeeze | Fix |

## Round 2 (after fresh-eyes fixes), fresh seed data

| Check | Result |
|---|---|
| axe, 7 screens × light/dark × 390/1440 (+ 320 overflow) | **0 violations**, 40/40 rows clean, console clean, no overflow at 320 |
| Flows (`flows2.mjs`, authoritative) | check task ✓ · done leaves list ✓ · "עשיתי" 0→50 min ✓ · fresh-load skip link + visible focus ✓ |
| Flows (`flows.mjs`) | 12/15; the 3 misses are the known timing artefacts covered by `flows2.mjs` |
| Time-range audit | every range goes through `tr()` / `trMs()` (`bdi.tr`: LTR, isolate, nowrap); Moodle text through `ltrRuns()` |
| Unit tests | 29/29 (incl. new timeline-dedupe test) |
| **Production** Lighthouse mobile (sign-in page, brotli) | Perf 98 · A11y 100 · BP 96 (the expected 401 from `/api/state` before sign-in is logged) · LCP 1.8s · CLS 0 |

Fresh-eyes fixes shipped: always-live ring (class / gap countdown / due tonight / tomorrow / free day), collapsed later days
in שיעורי בית, `ltrRuns()` + duration words, KPI strip removed, ●●● once per screen, flat Settings, numbered study
sessions, faded past items, resistor-band course markers + legend, corner arcs removed, one switch component,
plain-Hebrew Settings copy + friendly time-zone name, הודעות in the desktop rail, 320px fixes.

## Known gaps / not tested
* Not tested on a physical iPhone/Android (headless Chrome emulation only); home-screen install not exercised.
* The import-classes modal was only checked empty (demo + TAU data have no recurring Moodle classes).
* Native date inputs show the browser's `dd/mm/yyyy` placeholder.
* Real-data duplicates disappear on the next sync after this deploy.

## Round 3 (user's mobile requests, 2026-11-04)
Zoom disabled (accepted trade-off: axe `meta-viewport` now flags every screen, no other violations), date font → IBM Plex Sans
Hebrew 600, floating liquid-glass tab pill with sliding indicator, course name clamped inside the ring (2 lines).
Sweep: no violations besides `meta-viewport`; flows2 4/4; unit tests 29/29; deployed.

Round 3b: resistor-glyph course markers replaced by plain coloured dots (user request); Settings colour-code note removed.

## 2026-11-04: exams added + planner fix
10 exams (מועד א׳ 12h prep, מועד ב׳ 0h) written to the real account from the student's exam table. Found and fixed a planner
bug (far-off exam prep pulled into the current month) with 2 new tests. One unidentified intermittent test failure occurred
once during this change; 20 consecutive reruns of the full suite all passed (31/31). If it recurs, capture the failing name.
