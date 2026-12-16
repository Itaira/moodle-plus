# Direction C: "לוחות" (Tiles), cards & big numbers, expand-to-detail

Full research sketch: [research §D Direction 3](../research/inspiration.md). Shared rules: [architecture](../architecture.md).

**Style name:** Tiles: one number per part of student life
**Target feeling:** confident · glanceable · smooth
**Why:** Apple's Health, Fitness and Weather (and bit, an Israeli app) make complex data uncrowded by giving each area **one card,
one big number** (research refs 3, 9). "Slick and smooth" peaks in the App Store's card-expands-to-screen transition, which View
Transitions can now do in Safari (research §B).
**Layout (Today):** large title "סיכום" → a hero card (giant thin countdown to the next class + course + room) → exactly one 2-up row
(next exam in N days · due this week N) → a full-width news card with a one-line preview. Timetable: capsule segmented control א׳–ו׳ →
stacked full-width class cards (big rounded start time, course, "room · type"); current card has a thin progress bar along its bottom
(fills right→left); tap → card expands into a full-screen detail (lecturer, location, that course's materials, next homework).
**Motion level:** 2, iOS-native · **Techniques:** View Transitions shared elements (card ↔ detail), `linear()` springs, digit roll, staggered first-load fade-up.

**Motion plan**
1. Card press `scale(.97)` + release `--ease-snappy`.
2. **Signature:** card → full-screen detail via View Transitions (card background, numeral, label each `view-transition-name`d), `--ease-smooth`;
   close/back reverses it into its slot.
3. Hero numeral digits roll each minute.
4. 2-up tiles fade up 8px, 40ms stagger, first load only.
5. Exam countdown never animates (it's days).

**Reduced motion:** expand becomes a cross-fade; no digit roll; no stagger; press = colour change only.
**Concept line:** *"Glance at the numbers; tap the one you care about and it becomes its own screen."*

**Levers**
- Motion: confident shared-element moves (450–550ms smooth springs), quick presses.
- Density: one idea per card; one 2-up row per screen max; everything else full width.
- Shape: large continuous-corner cards (radius ~26), no borders, soft depth only in light mode.
- Colour: neutral system greys + **4 category tints** (iOS 26 system colours) used only on the category label and its numeral:
  classes blue #1E6EF4 / #0091FF · homework orange #C55300 / #FF9230 · exams pink #E7124D / #FF375F · news indigo #6155F5 / #6D7CFF. Never card fills.
- Type: system-ui Hebrew + **`ui-rounded` (SF Pro Rounded) for all numerals**: hero 72/200 (thin, Weather), tiles 34/600 (Fitness).
- Rhythm: varied card heights (hero, 2-up, wide), so no uniform grid.
- Imagery: none; small category glyphs (self-drawn).
- Voice: number first, then the words ("25 דק׳ · מבוא למערכות").

**Palette:** bg #F2F2F7 / #000000 · cards #FFFFFF / #1C1C1E · text #000 / #FFF · secondary #6C6C70 / #98989F · category tints above.
**Signature moment:** the hero card becomes the class (shared-element expand, and back).
**Borrowed from research:** Health Summary (one metric per card, coloured label + chevron), Fitness (rounded coloured numerals), Weather (thin hero numeral), bit (one giant number), App Store Today (card → screen).
**Deliberately avoiding:** a uniform 2×2 dashboard grid, gradient skies, neon on black, more than one hero numeral per screen, decorative charts, glass cards.
