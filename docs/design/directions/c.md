# Direction C: "לוח בקרה" (Soft panel)

**Style name:** Soft panel: a friendly instrument
**Target feeling:** friendly · tactile · reassuring
**Why:** the client asked for *"friendly and easy to use"* and *"comfortable"*, with *"a little bit of electric engineering"*. Teenage Engineering
shows technical objects can feel friendly (research site #10); Pepper shows big Hebrew numerals with quiet secondary text read instantly
(site #6). A planner's core worry, *"will it fit?"*, is a level meter (research gap + motion inventory #7).
**Layout:** Today is a set of rounded **modules** like instrument keys: a wide "now" module, a tall "due" module, small square exam-countdown modules
and the weekly load meter. Phone stacks them; desktop arranges an asymmetric key grid.
**Motion level:** 2 · **Libraries:** none (CSS).

**Motion plan**
1. Module press: 0.98 scale + shadow drop on press (100ms), release spring-free ease-out (160ms) (TE keys).
2. LEDs fade on as data loads (200ms, 40ms stagger) (TE screens).
3. **Load meter steps up** (signature): segments light one by one (40ms each) on screen open (OP-1 meter, Pepper budget bar).
4. Theme toggle is a small physical-looking slide switch (thumb slides 180ms).
5. Due row done: the status LED turns green, row dims (200ms).

**Reduced-motion fallback:** no press scaling (colour change only); LEDs and meter appear lit instantly; switch jumps.
**Concept line:** *"A friendly little device for your semester: press a key, read the screen, the lights tell you if you're OK."*

**Levers**
- Motion: tactile and quick (100–200ms), ease-out; nothing loops.
- Density: chunked into modules; each module answers one question.
- Shape: soft rounded modules (radius 18px), 1px soft borders, subtle inner shadow; round knob-dots for course colour.
- Colour: neutral greys, one cyan LED accent (TAU), status LEDs green/amber/red; **dark mode is the hero** (device screen).
- Type: Noto Sans Hebrew variable: 400/600 for UI, **width 75 (condensed) for the week grid**, and **big thin (200) numerals** for times and countdowns (OP-1 readout).
- Rhythm: asymmetric key grid on desktop (modules of 1×1, 2×1, 1×2); consistent 12px gaps.
- Imagery: small line pictograms (pen, flask for lab, book) in 1.5px stroke, not emoji.
- Voice: plain-spoken and kind ("השבוע זה מסתדר. נשארו 6 שעות פנויות.").

**Type pairing:** Noto Sans Hebrew (wght 200–700, wdth 75–100) alone, a single variable family with real contrast via weight/width/size (≥3× size jumps for numerals).

**Palette (tokens)**
| Token | Light | Dark (hero) |
|---|---|---|
| `--bg` | `#EEF0F1` | `#0E1418` |
| `--module` | `#FFFFFF` | `#172027` |
| `--ink` | `#111619` (≈17:1) | `#EEF2F4` (≈15:1) |
| `--ink-2` | `#55606A` (≈6:1) | `#A3AFB8` (≈8:1) |
| `--led` (TAU cyan) | `#00C0F3` fill / `#007594` text | `#00C0F3` |
| `--ok` | `#2F8A4C` | `#6FD08F` |
| `--tight` | `#C45F00` | `#F5A35C` |
| `--late` | `#C8423B` | `#F08A80` |
| `--edge` | `#DADFE2` | `#26323B` |
Course colours: resistor code as round "knob" dots (≥3:1), never fills. Status LEDs always paired with a word.

**Signature moment:** **the week load meter.** A 12-segment LED bar: planned homework hours vs free hours this week, green → amber when tight, with "פנוי: 6 ש׳" in big thin numerals. Will it fit? Answered before you read anything.
**Borrowed from research:** Teenage Engineering (OP-1 screen, keys, meters, pictograms), Pepper (big Hebrew numerals, budget bar), Todoist (check rings), Tiimo (gentle tone).
**Deliberately avoiding:** skeuomorphic chrome/realistic knobs; neon; uniform card grid (modules vary in size on purpose); purple/lavender + grain; emoji icons.
