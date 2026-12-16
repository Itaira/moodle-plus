# Direction B: "שרטוט" (Schematic)

**Style name:** Schematic: understandable planning on graph paper
**Target feeling:** smart · understandable · precise
**Why:** the client asked for *"smart, organized, understandable"* and *"a little bit of electric engineering"*. Research found "understandable
planning is unclaimed": Motion is a black box, and Amie's wire hints at it (research §Gap, motion inventory #2–3). An engineer reads schematics
fluently, so the plan becomes a diagram that explains itself. TAU's dot matrix doubles as engineering grid paper.
**Layout:** Today is one vertical **trace timeline** (junction dots = classes, open vias = planned sessions, nodes = deadlines), with a sticky
"clock + next" header; desktop adds a **deadlines rail** on the end (left) side.
**Motion level:** 2 · **Libraries:** none (CSS, SVG `stroke-dashoffset`, small FLIP helper).

**Motion plan**
1. Trace draw-in when the plan renders: the timeline's hairline draws top→bottom (400ms, `cubic-bezier(.3,.6,.2,1)`) (Amie wire).
2. **Why-wire** (signature): tapping a planned session draws a cyan trace from it to the deadline node it serves (400ms), with a one-line reason.
3. FLIP re-plan: after "סיימתי" or changing an estimate, session blocks glide to their new places (transform only, 300ms) (Motion).
4. Now junction: the current item's dot glows softly (opacity 0.6↔1, 2.4s), the only looping motion.
5. Done: a dashed session outline becomes solid, then fades to "done" ink (200ms).

**Reduced-motion fallback:** traces appear fully drawn; the why-wire appears instantly; no FLIP (instant re-layout); the now dot is static full-opacity.
**Concept line:** *"Your week as a clean schematic: fixed classes are components, homework is wired to its deadline, and you can always see why."*

**Levers**
- Motion: precise, 300–400ms, ease-out, line-drawing motion (stroke), never bouncy.
- Density: medium-dense (an engineer's sheet), but every row has one job: time · title · place.
- Shape: square-ish (radius 6px), hairlines, 45° trace bends, small round vias.
- Colour: cool paper + ink, cyan only for "live/selected" traces; resistor colours as 3px bands and junction fills.
- Type: IBM Plex Sans Hebrew (engineered, tabular digits by default) for everything; **Handjet** (LED-segment look) only for the now clock and countdowns (2–4 places).
- Rhythm: strict 8px grid aligned to the dot grid; sections separated by trace dividers ending in a via.
- Imagery: none; a single low sine line as the empty state ("קו ישר: אין משימות היום").
- Voice: clear, explanatory ("למה כאן? כי ההגשה ביום ה׳ ויש לך 3 שעות פנויות ביום ג׳").

**Type pairing:** IBM Plex Sans Hebrew 400/500/600 + Handjet 400 (ELSH≈2) (Google Fonts).

**Palette (tokens)**
| Token | Light (paper) | Dark (blueprint) |
|---|---|---|
| `--bg` | `#F7F9FA` + cyan dot grid at 5% | `#0B1A22` + cyan grid at 7% |
| `--surface` | `#FFFFFF` | `#11242E` |
| `--ink` | `#081D27` (≈16:1) | `#DDE6EA` (≈13:1) |
| `--ink-2` | `#4A5A63` (≈6.8:1) | `#9FB3BD` (≈7:1) |
| `--trace` (lines) | `#9FB3BD` | `#3E5866` |
| `--active` (selected trace, links) | `#007594` (5.3:1) | `#00C0F3` (≈8:1) |
| `--live` (now junction fill) | `#00C0F3` | `#00C0F3` |
Course colours: resistor code (research EE motif 2), as start-edge bands and junction-dot fills. Planned sessions = **dashed outline** blocks; classes = solid tinted blocks (fixed vs flexible).

**Signature moment:** **"למה כאן?" (why-wire).** Tap any planned study session → a circuit trace draws to the deadline node it serves, with the reason in one line. The planner stops being a black box.
**Borrowed from research:** Amie (wire), Motion (fixed vs planned, reflow), TAU dot matrix, Teenage Engineering (line pictograms), Todoist (colour on the control).
**Deliberately avoiding:** green-on-black PCB/neon clichés; Matrix code; monospace Hebrew; dense masonry; glow beyond the single now dot.
