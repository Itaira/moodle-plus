# Design and architecture options (not planned)

Listed 2026-12-06 at the owner's request; the owner said to keep them as options only. Nothing here is scheduled: pick one only when the owner asks.

Measured then: `public/app.js` 8,493 lines; `lib/app.js` 2,244; style.css + mac.css hold ~20 font sizes, ~15 radii, spacing on most values 1–22 px, 271 raw hex colours, unnamed z-index 0–100; ~740 HTML template strings in app.js.

## Design system
1. Type scale: 6–7 sizes as `--fs-*` (e.g. 11/13/15/17/20/24/34).
2. Spacing scale on a 4-px grid as `--sp-*`.
3. Radii: 8 / 14 / 20 / 999, nested corners concentric.
4. Semantic colour tokens (`--surface-1..3`, `--text-1..3`, `--line`, `--accent`, `--danger`) so a theme sets ~15 vars, not selector overrides.
5. Named z-index layers (`--z-nav`, `--z-sheet`, `--z-modal`, `--z-toast`).
6. Hidden style-guide route showing every component in every theme.

## Layout and UX
7. One screen anatomy everywhere (title, hero, grouped lists, actions), as in the approved Career/Materials pattern.
8. Designed loading skeletons, empty states with one action, error + retry.
9. One motion language (2–3 easings/durations as tokens), `prefers-reduced-motion`.
10. Mac as its own layout: list on one side, details on the other; keyboard focus states.
11. Accessibility pass: contrast per theme (glass themes most), 44-px targets, labels on icon buttons, visible focus.

## Architecture
12. Split `public/app.js` into native ES modules (`core/`, `ui/`, `screens/`), no build step.
13. Shared component helpers (`row()`, `card()`, `chip()`, `sheet()`).
14. Split `lib/app.js` by area (auth, sync, social, admin).
15. One small store owning client state instead of globals and ~100 listeners.
16. Expiring-feature helper so limited-time themes flag themselves for deletion in tests.
17. Playwright screenshot tests per screen × theme × phone/Mac width.
18. Pin `engines.node` to 24 or 26.

Suggested order if ever started: 1–4 as one token pass (no visible change), then 6, then 12–13.
