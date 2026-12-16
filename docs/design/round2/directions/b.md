# Direction B: "ציר" (Axis), the live day, now-first

Full research sketch: [research §D Direction 2](../research/inspiration.md). Shared rules: [architecture](../architecture.md).

**Style name:** Axis: the day as a living line
**Target feeling:** live · focused · smooth
**Why:** "smooth" and "slick" are felt most in a screen that is *alive*; Structured and Flighty (Apple Design Award) show a day/trip as one
glanceable line where colour means status (research refs 6, 7, 5). It answers "what now?" before anything else, and has the least chrome.
**Layout (Today):** compact top bar (no large title) → day ticker (א׳–ו׳ with load dots) → "board" now card (big mono countdown + course +
one line) → a vertical **spine timeline**: capsule height ∝ duration, past dimmed, current capsule filling, gaps shown as dashed spine.
Timetable: the same spine per day, horizontal scroll-snap pager between days, ticker synced; pull the ticker down for a 6-column week overview.
**Motion level:** 2, iOS-native · **Techniques:** `linear()` springs, scroll-snap pager, View Transitions (capsule → sheet header morph), minute-tick updates.

**Motion plan**
1. Current capsule fill updates each minute (`scaleY(var(--p))` on a fill layer, 600ms `--ease-smooth`); the now-line glides.
2. Class end: capsule settles (desaturates), next one lifts (scale 1.02→1, `--ease-snappy`).
3. Countdown digits roll on change.
4. Day pager: scroll-snap with native momentum; ticker indicator follows.
5. Tap capsule → View Transition: time + title morph into the sheet header; sheet shows lecturer + location + actions.
6. **Signature:** in a gap, the dashed spine reads "45 דק׳ פנויות · <next homework>?" with ＋. Tapping it opens the suggested
   homework in a sheet ("לעבוד על זה עכשיו": starts the session; when done, "עשיתי" logs the minutes via the existing API) with a
   bouncy capsule drop-in. **Uses only existing data/API** (planner sessions + `PUT /api/tasks/:id {doneMin}`), no new server features.

**Reduced motion:** fills and now-line jump per minute; no lift/settle; pager without momentum easing; sheets cross-fade.
**Concept line:** *"Your day is a line; you can always see where you are on it, and the colour tells you if you're fine."*

**Levers**
- Motion: continuous but slow (minute ticks), springs on interaction.
- Density: low; one line per capsule (title), detail in sheets; no cards.
- Shape: capsules (fully rounded), a 3pt spine, hairline now-line.
- Colour: neutral + **status colours carry meaning**: live mint #007A69 text / #00C8B3 fill / dark #2EE6C8; late coral #D7263D / dark #FF6B6B; course colour only as a 16% icon tint.
- Type: system-ui Hebrew + **`ui-monospace` (SF Mono) for times and the countdown** (departure-board voice). Countdown 44/300 mono; gutter times 13/500 mono.
- Rhythm: time-proportional vertical rhythm (the clock is the grid).
- Imagery: none.
- Voice: status-first ("עכשיו", "בעוד 25 דק׳", "45 דק׳ פנויות").

**Palette:** bg #FFFFFF / #0B0B0C · surface #F5F5F7 / #161618 · spine #E5E5EA / #2C2C2E · text #111113 / #F5F5F7 · secondary #6C6C70 / #98989F · mint/coral as above.
**Signature moment:** the gap offer: free time becomes a one-tap homework session.
**Borrowed from research:** Structured (spine, duration capsules, gap offers), Flighty (status colour in the time, board now-row), Fantastical (ticker), Weather (now first).
**Deliberately avoiding:** grouped cards, a large title on Today, multicolour capsules, badges (status lives in the time's colour), glass on the timeline.
