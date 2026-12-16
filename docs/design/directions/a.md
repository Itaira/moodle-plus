# Direction A: "טבעות" (Rings)

**Style name:** Rings: TAU-graphic calm
**Target feeling:** calm · clear · familiar
**Why:** the client asked for *"comfortable"*, *"understandable"*, *"friendly"* and *"a little bit of … TAU designs"*. TAU's own graphic
language (circles, ring segments, dot matrices, ●●●; research §TAU-C) is unused by any student tool (research §Gap), and a ring is
also a gauge (EE). Tiimo and Notion Calendar show that a "now" ring or line is what users scan first (research motion inventory #4–5).
**Layout:** Today opens with a big **now card** (ring segment + course/room/lecturer); timeline below (phone) or beside (desktop).
**Motion level:** 2 · **Libraries:** none (CSS + a few lines of JS; SVG `stroke-dasharray` for rings).

**Motion plan**
1. Ring draw-in on open: arc animates from 0 to current progress, 500ms `cubic-bezier(.2,.7,.2,1)`; then updates once a minute with no continuous animation (Tiimo/TAU ring).
2. Expand in place: tapping a class/task row grows it into a detail card (grid-rows 0fr→1fr, 240ms) (Things).
3. Loading state: the ●●● triplet fades in sequence (cyan → ink → grey, 3 × 160ms, loops only while loading) (TAU ●●●).
4. Check ring fill: a task's resistor-coloured ring fills, then a check stroke draws (180ms) (Todoist).
5. Theme switch: colours cross-fade 200ms (`transition: background-color, color`), no layout motion.

**Reduced-motion fallback:** ring drawn at final value instantly; rows open instantly; loading shows static ●●● + "טוען…"; check appears instantly.
**Concept line:** *"Your day as TAU's circles: one ring tells you where you are, everything else waits quietly below."*

**Levers**
- Motion: slow-calm, 200–500ms, ease-out; nothing loops except the loading dots.
- Density: airy; one primary card per screen region; 16/24/32px rhythm.
- Shape: circles and full-round ends (rings, round check rings, pill-free; cards radius 14px), echoing TAU arcs.
- Colour: TAU black ink + white/TAU grey, cyan only as the "live" accent (rings, now line, active nav).
- Type: Miriam Libre for UI (familiar Israeli-document heritage, friendly geometry); Frank Ruhl Libre 500 for the date headline (TAU uses a serif, Aleo, for headlines).
- Rhythm: symmetric, predictable; sections introduced with ●●● (max 3 per screen).
- Imagery: none; one large quarter-arc cut-out graphic in the empty corner of the timetable grid (TAU banner motif).
- Voice: warm, short Hebrew ("ערב טוב, נועם", "הבא בתור: בעוד 25 דק׳").

**Type pairing:** Miriam Libre 400/600/700 + Frank Ruhl Libre 500 (Google Fonts). `font-variant-numeric: tabular-nums` on all times.

**Palette (tokens)**
| Token | Light | Dark |
|---|---|---|
| `--bg` | `#FFFFFF` | `#081D27` (TAU black) |
| `--surface` | `#F3F4F5` | `#0F2733` |
| `--panel` | `#E1E2E3` (TAU grey) | `#163542` |
| `--ink` | `#081D27` (≈17:1) | `#E1E2E3` (≈13:1) |
| `--ink-2` | `#4A5A63` (≈7:1) | `#A9B7BE` (≈7.5:1) |
| `--accent-fill` (rings, large shapes only) | `#00C0F3` (2.1:1, non-text) | `#00C0F3` (8:1) |
| `--accent-text` | `#007594` (5.3:1) | `#00C0F3` (8:1) |
| `--line` | `#D9DCDE` | `#23404D` |
Course colours: resistor code (research EE motif 2, light/dark pairs), shown as a start-edge band + check ring, never as fills; course name text stays `--ink`.

**Signature moment:** **the TAU ring clock.** The current class or session is a cyan ring segment filling across its duration, with "נשארו 40 דק׳" inside. Where am I in the day? One glance.
**Borrowed from research:** TAU guide (rings, ●●●, palette), Tiimo (now ring, day parts), Things (summary on top), Notion Calendar (now line, faded past).
**Deliberately avoiding:** navy + gold university cliché; TAU logo; pastel rainbow blocks; emoji icons; badges; uppercase eyebrows (Hebrew has none); glow.
