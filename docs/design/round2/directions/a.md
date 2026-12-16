# Direction A: "סדר" (Order), native grouped lists

Full research sketch: [research §D Direction 1](../research/inspiration.md). Shared rules: [architecture](../architecture.md).

**Style name:** Order: a built-in Apple app that ships with Hebrew
**Target feeling:** calm · native · effortless
**Why:** the client wants "modern, slick, smooth resembling apple - clean and smooth" and found round 1 "to crowded". Reminders,
Settings and Calendar are the most familiar, least crowded iOS surfaces (research refs 2, 4, 10); the gap is that **no Hebrew student
tool feels native** (research §Gap). Quality comes from metrics and restraint, not decoration.
**Layout (Today):** large title "היום" + date → one grouped "עכשיו" cell → "בהמשך היום" grouped list → "להגשה" (≤3 + "הכול (n)").
Timetable: Calendar-style week strip + the day's classes as one grouped list; tap → medium-detent sheet (lecturer, location, edit).
**Motion level:** 2, iOS-native · **Techniques:** `linear()` springs, `<dialog>` sheets, scroll-driven large-title collapse (IntersectionObserver fallback), grid-rows row collapse, View Transitions for tab switches (optional, subtle cross-fade).

**Motion plan**
1. Sheet: slides up with `--ease-sheet`; the page behind scales to .96 and dims (iOS card-sheet), drag-down to dismiss.
2. Large title collapses into the compact bar title on scroll (scroll-driven animation; IO fallback).
3. **Signature:** check circle fills with a bouncy pop (`--ease-bouncy`), row lingers 600ms, then folds (grid-rows 1fr→0fr, `--ease-smooth`) and the "להגשה" count rolls down.
4. Swipe a deadline row trailing→leading to reveal "סיום" (scroll-snap swipe action).
5. Tab pill lens glides with `--ease-pill`.

**Reduced motion:** sheet and collapse become instant cross-fades; rows remove without folding; counts change without rolling.
**Concept line:** *"If Apple shipped a student planner in Hebrew, it would look exactly like this, and you'd never notice the design."*

**Levers**
- Motion: soft springs 350–500ms; nothing loops.
- Density: lowest; grouped cells 44–60pt, generous section gaps; ≤2 lines per row.
- Shape: grouped inset sections (radius 26, continuous-corner approximation), circles for checks, no cards inside cards.
- Colour: system greys + **one tint, "pencil" orange** (#C2410C text on white, #FF8F4A dark); course colour only as 8pt dots.
- Type: system-ui only (SF Hebrew): Large Title 34/700, Headline 17/600, Body 17, Subhead 15, Footnote 13; tabular times.
- Rhythm: strict, predictable; iOS spacing (16pt insets, 35pt section headers).
- Imagery: none; self-drawn line icons (SF-like weight, not SF Symbols files).
- Voice: short, relative first ("נשארו 25 דק׳"), exact time secondary.

**Palette:** page #F2F2F7 / #000000 · cell #FFFFFF / #1C1C1E · text #000 / #FFF · secondary #6C6C70 / #98989F ·
separator rgba(60,60,67,.29) / rgba(84,84,88,.6) · tint fill #F26B1D, text #C2410C (5.18:1) / dark #FF8F4A (7.52:1).
**Signature moment:** "Done" flows like Reminders: fill, pop, linger, fold, count rolls.
**Borrowed from research:** Reminders (sections, sheet X/✓), Settings (grouped inset), Calendar (week strip), Linear (relative + absolute), Things (events above tasks).
**Deliberately avoiding:** cards, fills, big numbers, any decoration; more than one tint; glass anywhere but bars and top circles.
