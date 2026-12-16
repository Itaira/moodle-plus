# Direction A: "ארנק" (Wallet), Revolut-led

**Full spec:** [research §8 Direction A](../research.md) (sketch, palette, type, motion), with recipes in §1 (Revolut gloss), §3 (Linear light), §5 (glossy light mode), §6 (iOS performance) and §7 (Hebrew numerals).
**Client words served:** "dark glossy gradients cards (but also add light mode with glossy gradient cards) and smooth animations" leads the composition; the Structured×Linear timeline and Flighty compact rows sit below it.
**Target feeling:** premium · glossy · effortless.
**Today:** swipeable carousel of glossy cards (now/next class · homework due · next exam), with peek, dots and the wallpaper fading into the page → round quick actions (only real actions: add task, open timetable, add exam, sync) → a compact timeline tile → 2 stat tiles.
**Timetable:** a gradient wallpaper header with the week strip → day pager of Linear-style blocks → tap → card-skinned glossy sheet (View Transition).
**Homework plan:** glossy summary card (hours planned this week, next deadline countdown) → compact Flighty-style deadline rows (big leading countdown, one meta line, status colour only when tight or late) → day plan as a small timeline.
**Signature moment:** swiping the cards relights the page: the wallpaper cross-fades to the active card's hue and the sheen slides across the card.
**Motion:** carousel scale/opacity by scroll position (scroll-driven, IO fallback), digit roll, sheen tied to scroll, card → sheet View Transition, press .94, `linear()` springs from round-2 research §B.
**Avoid:** fake bank-like features (no balances, no fake actions); more than 2 `backdrop-filter` surfaces per screen; animating blur.
