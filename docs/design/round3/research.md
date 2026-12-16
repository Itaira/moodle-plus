# Visual research, round 3: Revolut × Structured × Linear × Flighty → buildable specs

Back to [round-3 brief](brief.md) · [main](../../main.md) · round 2 research (Structured/Flighty/Linear basics, §B Safari motion, §C Hebrew type): [../round2/research/inspiration.md](../round2/research/inspiration.md)

Date: 2026-11-05. This round focuses only on the four apps the client chose. Round 2 already covered layout, navigation, and the basics of Structured, Flighty and Linear, so that isn't repeated here. This round is about **what makes each app look the way it does**, written as CSS you can copy. Round 2 §B still applies unchanged: the `linear()` spring tokens `--ease-smooth/snappy/bouncy/sheet/pill`, View Transitions, scroll-driven animations, and "transform + opacity only". This document uses those tokens by name.

Screenshots are not saved anywhere in the project (copyright). They are only described here. Colours marked **(sampled)** were read pixel by pixel from the official App Store screenshots, drawn into a canvas in the browser. Colours marked **(CSS)** were read from the live stylesheets.

## How each app was studied

| App | Method | What it yielded |
|---|---|---|
| **Linear** | Chrome: linear.app home, with the computed style of the h1 and body read from the DOM. Its 47 production CSS files were fetched with `curl` (read-only) and grepped. linear.app/now design posts were read with WebFetch | Full token set for dark and light, type scale with tracking, the exact **gradient-border, edge-highlight, edge-glow, shine and timeline-block** CSS, easing tokens and keyframes |
| **Revolut** | Chrome: revolut.com loaded fine (no bot wall), and its pill and panel styles plus the h1/p fonts were read. The UK App Store screenshots were viewed at 1000×2164 and **pixel-sampled with a canvas** (mzstatic sends CORS headers). Press coverage of Revolut 10 came from WebSearch | Dark-mode surfaces, the hero wallpaper fade, card-art gradient stops, specular stops on the metal card, the balance numeral treatment and the pill glass recipe. **Light mode and motion are not shown in any official screenshot**, so the notes on them below are marked *(not verified this session)* |
| **Structured** | Chrome: App Store screenshots viewed and sampled (mean of each colour cluster), and the structured.app scroll demo zoomed. Help centre via WebSearch | Exact task palette, capsule, connector, now-fill, the free-time gap and an all-day row. The marketing site's iPad UI is a video/image, so there was no CSS to read |
| **Flighty** | Chrome: App Store screenshots viewed and sampled, and computed type and colours read on flighty.com (Framer; the cookie banner was not interacted with) | Live Activity "boarding row" anatomy, list-row anatomy, status colours (light and dark), type sizes |

---

## 1. Revolut: the glossy-card language

**What makes it look that way:** the colour does not sit *inside* a card on a page. **The page is the wallpaper.** The top ~45% of Home is a full-bleed account wallpaper (a gradient or photo) that fades into the page colour, and the balance floats on it in white. Everything below sits on **flat, slightly lifted graphite tiles**. The gloss lives in two places: (a) the wallpaper and (b) the physical **card art**, which has a sharp specular band next to a dark edge.

### 1.1 Dark-mode surfaces (sampled from the App Store set)
| Token | Hex | Where |
|---|---|---|
| page | `#191D20` | below the hero |
| tile / grouped card | `#2F3336` | transactions, ISA list, stat tiles |
| round action button | ≈ `#48494D` (≈ `rgba(255,255,255,.16)` over the wallpaper) | Add money / Move / Info / More |
| accent avatar | `#5E5BE6` | "%" interest avatar |
| up-arrow gain | green, small: "▲ 2.52%" | secondary line |

**Hero wallpaper fade (sampled, investments account, top → down):**
`#2EA8BE 0% → #1A7F96 8% → #0F5D74 16% → #094355 24% → #0E313E 32% → #132026 42% → #151D20 50% → #191D20 58%`.
It is an *eased* fade, dropping quickly through the saturated range and then crawling into the page colour. This is why it reads as "lit from above" rather than as a banner.

```css
.wallpaper { background:
  linear-gradient(180deg in oklab, #2EA8BE 0%, #0F5D74 16%, #0E313E 32%, #151D20 50%, var(--page) 58%); }
```
**Contrast note:** white on the brightest wallpaper stop `#2EA8BE` is only **2.81:1**. Revolut puts the balance at about 40% height, where the colour is already ≈`#094355` (10.8:1). Copy the placement, not only the colours.

### 1.2 Card art (sampled)
*Customise-card art (flat render):* the bright end is at the **bottom-left** and the dark end at the **top-right**:
`#D21C6A (8%,59%) → #B42B73 → #7C347A (centre) → #473F89 → #28428D (top-right, flat for the last ~35%)`.
*Photographed metal card (the "gloss" reference), sampled across the diagonal:*
`#55002A` (dark crimson edge) → **`#F789EA` (specular highlight, pink-white)** → `#CA88EB` → `#877BE6` → `#4869DD` → `#213DB2` → `#011459` → `#000737`.
The gloss recipe is **a hard bright band placed right next to the darkest edge, then a long cool falloff**. The highlight is about 5–8% of the card's width and is *not* centred.

### 1.3 Type & numerals
* The marketing and display face is **Aeonik Pro** (CSS on revolut.com: h1 136px/500/−2.72px, i.e. −0.02em; body 24px/400). In the app, balances use a bold grotesk at about 48pt.
* **Balance = whole part large + decimals small, baseline-aligned:** "£2,840" at about 48pt bold with ".05" at about 40% of that size, the same weight and colour, and an ⓘ glyph after it. The label above ("Capital at risk") is about 15pt regular white, and the "Accounts" pill sits below.
* Row: a 40pt circular avatar, title about 16/500 white, subtitle about 14/400 grey, and the amount trailing at 16/500 ("+£0.56"). Stat tiles come in pairs ("Saved this month / £59.52") with the label at 14 grey and the value at 22–24 bold.

### 1.4 Glass pill (CSS from revolut.com)
`background: rgba(255,255,255,.1); backdrop-filter: blur(16px); border-radius: 9999px;`. The solid variant is white. Their large menu panel is `rgba(0,0,0,.5)` + `blur(85px)` + radius 24px.

### 1.5 Radii, spacing, density
Tiles have a radius of about 20–24pt and 16pt inner padding, with rows about 64pt tall. There are 4 round actions, each 44pt with a 13pt label below. Density is **low at the top (one number) and medium below**. This "one hero number, then calm tiles" rhythm is the part to borrow.

### 1.6 Motion (*not verified this session*: Revolut publishes no motion spec and the App Store has no video for this listing)
What the redesign press describes: you switch accounts and currencies "with a tap" from Home, and there are themes, widgets and custom backgrounds (Revolut 10). Implement the expected behaviour with our own tokens:
* **Account swipe:** horizontal scroll-snap. The wallpaper cross-fades between accounts (opacity, 300ms) while the balance does a **digit roll**.
* **Digit roll:** each digit is a vertical strip of 0–9 moved with `translateY(-n×1em)`, using `--ease-snappy` (700ms) and a 25ms stagger starting from the *least* significant digit. Unchanged digits don't move. Use tabular-nums so the width never jumps.
* **Card → details:** a View Transition morph of the card into a sheet (≤400ms, `--ease-sheet`). A "show details" flip uses `rotateY(180deg)` with `backface-visibility:hidden`, over 600ms with `--ease-bouncy`.

---

## 2. Structured: the timeline

### 2.1 Palette (sampled, mean of each colour cluster in the App Store "Timeline" shot)
| Name | Hex | White icon on it (non-text needs ≥3:1) |
|---|---|---|
| coral (brand) | `#FF9895` | ✗ 2.06 |
| steel blue | `#5686AC` | ✓ 3.89 |
| leaf green | `#84BF61` | ✗ 2.19 |
| navy | `#1C5077` | ✓ 8.53 |
| plum | `#A34168` | ✓ 5.98 |
| amber | `#FFBC0A` | ✗ 1.69 |
The marketing background is a pale blush (about `#F8E0E0`), and the year "2026 ›" in the date header uses the coral tint. **Structured's light pastels fail contrast with white icons.** Our versions below are deepened.

### 2.2 Anatomy (iPhone, measured by proportion against the 393pt screen)
* **Spine:** a 2pt vertical line at the centre of the icon column (about 64pt from the leading edge, after a 44pt time gutter). **Each segment takes the colour of the item above it** (coral line from Wake Up down to Yoga, steel from Yoga to Shower). The line runs *behind* the capsules.
* **Capsule (icon bubble):** 44pt wide with a full radius. **Its height is proportional to duration**: 15 min = a 44pt circle, 30 min ≈ 70pt, 1 h ≈ 100pt+. A white glyph (SF Symbol-like, filled, about 20pt) sits **at the top** of the capsule, not in the middle.
* **Text column:** line 1 is the time range in grey at about 13pt ("7:30 – 8:00 AM (30 min)"), line 2 is the title at about 17pt semibold. A small meta row (calendar glyph, subtask count "☑ 1/3", video glyph) is at 11–12pt.
* **Trailing check:** a 22pt ring stroked in the item colour at 1.5pt. When done it fills with the item colour and a white ✓, and the title is struck through and greyed.
* **Now:** the gutter shows the current time **bold** ("9:41"). The current capsule is **filled from the top down to "now" in the item colour; the rest is light grey `#E5E5EA`**. The label above the title switches to "19 min remaining".
* **Free time:** the spine becomes **dashed** (grey) through the gap, with an inline "🕑 **30min** of free time?" in which the number is coral.
* **Not-yet-active / imported events:** these show a **neutral grey capsule with a coloured glyph** (Team Meeting in the web demo). That makes "planned vs live" readable at a glance.
* **All-day/inbox row:** **52pt grey circles with coloured glyphs** and a two-line caption under each ("Stay Hydrated"), in a horizontal row above the timeline. Done items have struck-through captions.
* **Week header:** a large "13. May **2026** ›" with the year in tint. Below it is a week strip with **stacked mini-dots in each day's task colours** (overlapping 8pt circles).
* **Week view (Timetable inspiration):** 7 columns, and each day is a **rounded grey track** holding the day's capsules stacked by time. Future/empty days stay grey and past days are coloured.

### 2.3 CSS spec (our version)
```css
.tl { --gutter: 48px; --col: 44px; --pxmin: 1.6px; }           /* 1 min = 1.6px → 30 min ≈ 48 + min-height */
.tl-item { display:grid; grid-template-columns: var(--gutter) var(--col) 1fr 32px; column-gap:12px; }
.capsule { inline-size: var(--col); min-block-size: var(--col); block-size: calc(var(--min) * var(--pxmin) + 20px);
  border-radius: 999px; display:grid; justify-items:center; align-content:start; padding-block-start: 12px;
  background: var(--c); color:#fff; position:relative; }
.capsule.live { background: linear-gradient(180deg, var(--c) 0 var(--p), var(--track) var(--p) 100%); } /* --p set each minute by JS */
.spine { position:absolute; inset-inline-start: calc(var(--gutter) + 12px + var(--col)/2 - 1px); inline-size:2px; }
.spine-seg { background: linear-gradient(var(--c-prev), var(--c-next)); }      /* Structured uses the upper colour; a 2-stop blend reads smoother */
.spine-gap { background: repeating-linear-gradient(180deg, var(--line) 0 3px, transparent 3px 7px); } /* = Linear's dashed-line recipe */
```

---

## 3. Linear: gradients, glows, hairlines, type (all **(CSS)** from production stylesheets)

**What makes it look that way:** almost no shadow, no saturated fill, and *light that comes from edges*. Surfaces are near-black, separated by **1px translucent-white hairlines plus a 1px dark outer ring**. The "premium" feeling comes from **a hairline that brightens only near one corner** (edge highlight), **a faint radial bloom in that same corner** (edge glow), and **8%-white veils** layered over panels. The type is Inter Variable at in-between weights (510/590) with tight tracking.

### 3.1 Tokens
| | Dark | Light |
|---|---|---|
| bg level 0 / 1 / 2 / 3 | `#08090A` / `#0F1011` / `#141516` / `#191A1B` | `#FFFFFF` / `#F8F8F8` / `#F4F4F4` / `#F0F0F0` |
| panel | `#0F1011` | `#F9F8F9` (secondary) |
| border primary / secondary / tertiary | `#23252A` / `#34343A` / `#3E3E44` | `#E9E8EA` / `#E4E2E4` / `#DCDBDD` |
| border translucent / strong | `#FFFFFF0D` / `#FFFFFF14` | `#0000000D` / `#00000014` |
| line primary…quaternary | `#37393A` `#202122` `#18191A` `#141515` | `#D4D4D6` `#EAEAEB` `#F0F0F0` `#F4F4F4` |
| text 1 / 2 / 3 / 4 | `#F7F8F8` / `#D0D6E0` / `#8A8F98` / `#62666D` | `#282A30` / `#3C4149` / `#6F6E77` / `#86848D` |
| accent / hover / tint | `#7170FF` / `#828FFF` / `#18182F` | `#7170FF` / `#8989F0` / `#F1F1FF` |
| brand | `#5E6AD2` | `#7070FF` |
| shadows | none by default; `0 4px 24px #0003`, `0 7px 32px #00000059` | tiny `0 1px 1px #00000017` · low `0 1px 4px -1px #00000017` · medium `0 3px 12px #00000017` · high `0 7px 24px #0000000F` |
The 2026 refresh (linear.app/now) moved the neutrals from blue-tinged to **warmer, less saturated grey**, dimmed the sidebar "a few notches", made icons smaller and less frequent, and gave the remaining dividers rounded ends and softer contrast. Themes are generated in **LCH** from base, accent and contrast.

### 3.2 The four light techniques (verbatim structure, values from CSS)
```css
/* (a) 1px GRADIENT BORDER: padding + mask exclude (works on translucent cards) */
.gborder { position:relative; }
.gborder::before { content:""; position:absolute; inset:0; border-radius:inherit; pointer-events:none;
  padding: var(--gb-size, 1px); background: var(--gb, linear-gradient(180deg, #ffffff26, #ffffff05 60%));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude; }

/* (b) EDGE HIGHLIGHT: a 2nd hairline, brighter, masked to an ellipse at one corner */
.card { border: 1px solid #ffffff14; isolation:isolate; position:relative;
  --eh-x: 100%; --eh-y: 0;                       /* RTL: leading-top = right-top */
  --eh-w: 100px; --eh-h: 100px; --eh-plateau: 16%; --eh-falloff: 100%; --eh-color: #ffffff1f; }
.card::after { content:""; position:absolute; inset:-1px; border:1px solid var(--eh-color); border-radius:inherit; pointer-events:none; z-index:1;
  -webkit-mask: radial-gradient(ellipse var(--eh-w) var(--eh-h) at var(--eh-x) var(--eh-y), #000 0%, #000 var(--eh-plateau), transparent var(--eh-falloff));
          mask: radial-gradient(ellipse var(--eh-w) var(--eh-h) at var(--eh-x) var(--eh-y), #000 0%, #000 var(--eh-plateau), transparent var(--eh-falloff)); }

/* (c) EDGE GLOW: a radial bloom with an 8-stop "gaussian" falloff, NOT filter:blur */
.glow::before { content:""; position:absolute; inset:0; border-radius:inherit; pointer-events:none; z-index:1;
  background: radial-gradient(ellipse 50% 35.71% at var(--eh-x) var(--eh-y),
    var(--tint) 0%, color-mix(in srgb, var(--tint) 94%, transparent) 15%, color-mix(in srgb, var(--tint) 78%, transparent) 30%,
    color-mix(in srgb, var(--tint) 58%, transparent) 45%, color-mix(in srgb, var(--tint) 35%, transparent) 60%,
    color-mix(in srgb, var(--tint) 16%, transparent) 75%, color-mix(in srgb, var(--tint) 3%, transparent) 90%, transparent 100%); }
/* Linear's default tint is #ffffff08 (3% white). For our coloured glow use the course colour at 18–28%. */

/* (d) VEIL SURFACE + OUTER DARK RING (comment / triage cards) */
.panel { background: linear-gradient(#ffffff08, #ffffff08), var(--bg-panel); border:1px solid #ffffff14;
  border-radius: 9px; box-shadow: 0 0 0 1px #0003; }
```
**Spotlight glows:** `radial-gradient(circle, rgba(255,255,255,.03–.04) 0%, transparent 50%)` on a 400×400 element with `mix-blend-mode: lighten`, moved with `transform: translate(-50%,-50%)` (cursor-following on desktop; on mobile, pin it to the active item). **Shine:** a 1px border masked by `radial-gradient(ellipse 200px 200px at var(--mask-x) var(--mask-y), #000 0%, #0009 30%, #0003 50%, #0000 70%)`.
**Timeline blocks (Linear's own roadmap view, an ideal template for our class blocks):** height 24px, radius 4px, `border:1px solid #ffffff1f`, fill `linear-gradient(#ffffff0d,#ffffff0d), #131415`, **`box-shadow: inset 0 0 12px 0 #0003`** (a recessed look). The progress "tail" is `linear-gradient(90deg, color-mix(in srgb, var(--accent) 0%, transparent), color-mix(in srgb, var(--accent) 20%, transparent))`. The panel sets `font-variant-numeric: lining-nums tabular-nums`. Dashed rules use `linear-gradient(to right, var(--line) 0 2px, transparent 2px 6px)`.
**Gradient text:** `background-clip:text; -webkit-text-fill-color:transparent; box-decoration-break:clone`. The CTA panel uses `linear-gradient(180deg, #08090A 10%, var(--text-2) 100%)` under `radial-gradient(52.53% 57.5% at 50% 100%, #08090a00, #08090a80)`.

### 3.3 Type (Inter Variable, `font-feature-settings: "cv01","ss03"`)
Weights are **400 / 510 / 590 / 680** (not 500/600/700). Hero h1 is **64px/510/−1.408px (−0.022em)/lh 1.0**, and body is 15px/400/−0.165px (−0.011em) in text-3 grey.
| token | size | lh | tracking |
|---|---|---|---|
| tiny / micro / mini | 10 / 12 / 13px | 1.5 / 1.4 / 1.5 | −.015em / 0 / −.01em |
| small / regular / large | 14 / 15 / 17px | 1.5 / 1.6 / 1.6 | −.013em / −.011em / 0 |
| title-1…3 | 17 / 20 / 24px (semibold 590) | 1.4 / 1.33 / 1.33 | −.012em |
| title-4…9 | 32 / 40 / 48 / 56 / 64 / 72px | 1.125 → 1.0 | **−.022em** |

### 3.4 Radii, density, motion
Radius tokens are 4/6/8/12/16/24/32 and 9999. **Cards use 9px, timeline blocks 4px** (Linear stays tight, Revolut stays round: an intentional tension for us). Motion tokens: `--speed-quickTransition .1s`, `--speed-regularTransition .25s`, highlight fade-out .15s (fade-in 0s). The easing family is quad…expo, with ease-out-expo `cubic-bezier(.19,1,.22,1)` and ease-out-quint `cubic-bezier(.23,1,.32,1)`. Keyframes: **scaleIn 0.98→1 + fade**; **dialogBounce** (scale .98 at 50%); **pulse dot** `1.75s cubic-bezier(.66,0,0,1) infinite`, ring `box-shadow 0 0 0 0 → 0 0 0 10px transparent`; **badge shimmer ring** with `background-position 0→120px, 2s linear infinite` on an xor-masked 1px ring at opacity .4; **text reveal** masks `linear-gradient(to right, #000 25%, #000000e6 50%, #0000)` sliding from 150% to 0 over 0.8s.

---

## 4. Flighty: compact data without overwhelm

**What makes it calm:** (1) **one line = one object**, laid out like a departure board; (2) **colour lives inside the data** (the time itself is green or red, so there's no separate badge); (3) **a strict 3-level size ladder**: big countdown, medium value, small caps label; (4) labels are short words, and secondary facts are joined with " • ".

### 4.1 Anatomy
* **List row ("My Flights", light):** a **leading column 56pt** with a status icon and an 11pt caps label ("IN AIR") *or* a giant countdown ("4h" at about 34pt bold over "MINUTES" in 11pt caps). The main column has: line 1 a 20pt airline mark + "AA 1001" in 13pt grey, with "Landing in **3h 30m**" trailing (the value in green); line 2 the route "**Tokyo** to **San Francisco**" at 20pt, cities semibold and "to" regular; line 3 two time chips, each a **status circle-arrow glyph (filled green ↗ / ↘) + code in grey + time in green semibold** ("NRT 6:10PM   SFO 11:45AM"). An inline orange warning row ("55m at JFK … 🏃 Tight ›") sits between legs. Rows are separated by hairlines inset to the text column.
* **Live Activity (dark, "boarding row"):** line 1 is the airline + "AA1001" on the left and the booking ref "#3PSY8S" on the right (13pt grey). Line 2 is **"SFO 11:00AM ·· ✈ ·· 12:00PM JFK"**, with the codes white bold, the times green, and a dotted connector with a plane in the middle. Line 3 is "T3 • On Time" / "5m Early • T3" (13pt, the status word green). A **green progress curve** spans the card, and below it is centred "**1h 20m**" (17pt bold) over "UNTIL GATE ARRIVAL" (11pt caps).
* **Gate badge:** a yellow capsule `#F8B800` with black glyph + "A10". Only actionable "go here" facts are yellow.
* **Smart summary copy:** "Good morning! Your flight today is on time." followed by facts with arrows: "↗ SFO Terminal 2 • Gate 7 at 3:30 PM". **Sentence first, then terse facts.**
* **Mini timeline in detail:** small hollow nodes on a hairline ("My Flight → SFO → New York to San Francisco"), with the delay text red and right-aligned ("35m Delay Predicted").

### 4.2 Colours & type
* **(CSS, flighty.com):** green **`#08A85B`**, red **`#D92D20`**, brand violet `#6100FF`, night bg `#0D0021`, grey text `rgba(0,0,0,.5–.8)`. **(sampled, dark Live Activity):** green ≈`#00F888`, yellow ≈`#F8B800`, on a translucent graphite card.
* **Contrast warning:** Flighty's light-mode `#08A85B` on white is only **3.11:1**, which is fine for its ≥17pt semibold times but not for small text. Use **`#067A42` (5.43:1)** for small green text.
* **Type:** system-ui (SF Pro) only. Codes 32/600, body 17/500/−0.43px (the iOS default tracking), secondary 15/500/−0.15px, captions 13/400 and 11/600 caps.

### 4.3 Boarding-pass card CSS (our version)
```css
.pass { --notch: 10px; --cut: 64%;  border-radius: 20px; background: var(--surface);
  -webkit-mask: radial-gradient(circle var(--notch) at 0 var(--cut), #0000 98%, #000) , radial-gradient(circle var(--notch) at 100% var(--cut), #0000 98%, #000);
  -webkit-mask-composite: source-in; mask-composite: intersect; }
.pass hr { border:0; block-size:1px; margin-inline: calc(var(--notch) + 6px); margin-block: 0;
  background: linear-gradient(to left, var(--line) 0 3px, transparent 3px 7px); }   /* perforation */
.route { display:grid; grid-template-columns: auto 1fr auto; align-items:baseline; font-variant-numeric: tabular-nums; }
.route .dots { block-size:1px; background: linear-gradient(to left, var(--text-3) 0 2px, transparent 2px 6px); margin-inline: 8px; }
.progress { block-size:4px; border-radius:2px; background: var(--track);
  background-image: linear-gradient(to left, var(--ok) 0 var(--p), transparent var(--p)); }  /* RTL fill from the right */
.progress::after { /* glowing head */ content:""; position:absolute; inset-inline-start: var(--p); inline-size:8px; block-size:8px; border-radius:50%;
  background: var(--ok); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ok) 25%, transparent), 0 0 12px 2px color-mix(in srgb, var(--ok) 55%, transparent); }
```

---

## 5. Glossy cards in LIGHT mode

**The problem:** on a light page a dark glossy card looks like a hole, and a pastel card looks flat. What keeps gloss on light backgrounds, seen in Revolut (card art stays fully saturated in every theme; it is an *object*, like the physical card), Apple Wallet, and Flighty's light list over a coloured map:

1. **Keep the hero cards saturated in light mode.** Only the page around them changes. A saturated object on an off-white page reads *more* glossy, not less. Change the shadow, not the card.
2. **Tinted, offset shadow** (a coloured "light spill") instead of a grey blur: the card looks lit and lifted.
3. **A white specular top edge + a dark bottom edge** (inset 1px each) and a **diagonal sheen band** (1.2).
4. **Secondary cards use "pearl" glass:** a pale 2-stop tint of the same hue, a white 1px top highlight, a 1px gradient hairline, and **dark ink text**.
5. Page colour `#F3F4F7` (not white), so white highlights and pearl cards separate from it.

```css
:root { --page:#F3F4F7; --ink:#14161B; --ink-2:#5D6370; }               /* 16.5:1 and 5.48:1 on page */
.gloss { position:relative; border-radius: 24px; color:#fff; overflow:hidden; isolation:isolate;
  background:
    radial-gradient(120% 90% at 0% 100%, color-mix(in oklab, var(--c3) 85%, transparent) 0%, transparent 60%), /* bright corner (trailing-bottom in RTL) */
    linear-gradient(225deg in oklab, var(--c0) 0%, var(--c1) 45%, var(--c2) 80%, var(--c3) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255,255,255,.30),           /* specular top edge */
    inset 0 -1px 0 rgba(0,0,0,.25),                /* bottom edge */
    0 1px 2px rgba(20,22,27,.10),                  /* contact */
    0 18px 36px -14px color-mix(in oklab, var(--c1) 55%, transparent); }  /* tinted spill (light) */
:root[data-theme=dark] .gloss { box-shadow: inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(0,0,0,.35),
    0 0 0 1px #0006, 0 24px 48px -18px color-mix(in oklab, var(--c1) 45%, transparent); }
.gloss::before { /* sheen band: hard highlight next to the dark edge (Revolut metal card) */
  content:""; position:absolute; inset:-40% -60%; z-index:-1; pointer-events:none;
  background: linear-gradient(115deg, transparent 38%, rgba(255,255,255,.26) 46%, rgba(255,255,255,.06) 52%, transparent 60%);
  transform: translateX(var(--sheen-x, 0)); }       /* move with transform only (composited) */
.gloss::after { /* gradient hairline */ content:""; position:absolute; inset:0; border-radius:inherit; padding:1px; pointer-events:none;
  background: linear-gradient(200deg, rgba(255,255,255,.55), rgba(255,255,255,.08) 40%, rgba(255,255,255,.02) 70%, rgba(255,255,255,.18));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; }

.pearl { /* secondary card, light mode */
  border: 1px solid transparent; border-radius: 20px; color: var(--ink);
  background:   /* cheap gradient border on an opaque card, no mask: see §6 */
    linear-gradient(180deg, color-mix(in oklab, var(--c1) 10%, #fff), color-mix(in oklab, var(--c1) 18%, #fff)) padding-box,
    linear-gradient(180deg, #fff, color-mix(in oklab, var(--c1) 30%, #fff)) border-box;
  box-shadow: inset 0 1px 0 #fff, 0 1px 2px rgba(20,22,27,.06), 0 8px 24px -12px color-mix(in oklab, var(--c1) 35%, transparent); }
```
**Card skins (the same in both themes) and where text may sit.** White text needs ≥4.5:1, so text must stay in the dark 0–45% zone, which begins at the **top-right (leading) corner in RTL**. The bright stops are decorative and fall at the bottom-left.
| skin | c0 → c1 → c2 → c3 | white on c0 / c1 / c2 / c3 | white@75% on c1 |
|---|---|---|---|
| **אינדיגו** (now / class) | `#1E1B6E → #4B3BD6 → #8B3FD9 → #D2449A` | 14.6 / **7.25** / 5.51 / 4.17 | 4.80 ✓ |
| **לגונה** (homework) | `#062A3A → #0B5A70 → #0E7C90 → #3CC6D3` | 15.0 / **7.75** / 4.88 / 2.06 ✗ | 5.14 ✓ |
| **גחלת** (exams) | `#2A0716 → #7A0F35 → #C2264A → #F2683A` | 18.4 / **10.8** / 5.72 / 3.08 ✗ | 6.57 ✓ |
| **גרפיט** (neutral) | `#1A1C20 → #3A3F47 → #6B7280` | 17.1 / 10.6 / 4.83 | — |
Rule: **primary white text over c0–c1 only, and secondary text at 75% white over c0–c1 only.** Never put text over c3. If a layout forces text lower, add a scrim: `linear-gradient(0deg, rgb(0 0 0 / .28), transparent 60%)`.
Pearl text: `#14152B` on `#E9E6FF` **14.7:1**, `#4A4D68` on it **6.75:1**. Lagoon pearl `#DDF3F6` with `#3F5560` **6.8:1**. Ember pearl `#FDE3DC` with `#6A3A40` **7.5:1**.

---

## 6. Glow & gradient performance on iOS Safari

| Effect | Cost on iPhone | Recommendation |
|---|---|---|
| **Static** linear/radial/conic gradients (incl. `in oklab`, `color-mix`) | Cheap: rasterised once with the layer | Use freely. Interpolation colour spaces need iOS 16.2+ and `color-mix` 16.2+ (MDN BCD 8.1.8) |
| **Radial-gradient "glow"** (Linear edgeGlow) | Cheap: no blur pass | **The default way to glow.** An 8-stop falloff looks Gaussian. Fade it in and out with `opacity` |
| `box-shadow`, static, blur ≤ 24px | Cheap-ish: painted once, but re-painted whenever the element repaints | OK on cards. Keep large-blur (≥40px) shadows to a handful on screen |
| **Animating** `box-shadow` / `filter` / gradient stops / `background-position` | Repaints every frame on the main thread | **Avoid on large elements.** Put the shadow/glow on a `::after` and animate its `opacity`/`transform`. Linear only animates `background-position` on a 24px badge ring and `box-shadow` on a pulse dot; tiny areas are fine |
| `@property` registered colours/angles (animated conic "border sweep") | Repaint per frame (not composited); iOS 16.4+ | Small rings only (≤ a pill), and pause when off-screen. For the whole-card sheen, translate a gradient strip instead |
| `filter: blur()` | Expensive. Animating it is very expensive. WebKit bug 219729: a filter on a parent is **dropped while a child runs a transform/opacity animation** | Never use for glows. Never blur big areas. Use radial gradients |
| `backdrop-filter` | Most expensive: re-samples what's behind on every scroll frame (prefixed since iOS 9, unprefixed 18) | **At most 2 surfaces** (tab pill + top bar), small. Never animate the value. **An opacity transition on a backdrop-filter element shows a black flash on iPhone Safari** (webcompat #142068), so cross-fade a sibling layer instead |
| `mask` / `mask-composite` (gradient borders, notches) | One extra offscreen layer per element. Fine statically, costly in long lists | Mask borders only on **translucent** cards. For **opaque** cards use the cheap trick: `border:1px solid transparent; background: linear-gradient(var(--surface),var(--surface)) padding-box, var(--gb) border-box;` |
| `mix-blend-mode` | Forces offscreen compositing of the backdrop | At most one element (e.g. the now-glow). Prefer premultiplied colours |
| `transform` / `opacity` (digit roll, carousel scale, sheen translate, 3D flip) | Composited, cheap | All motion goes here. Use `will-change: transform` only during the gesture. For flips set `-webkit-backface-visibility:hidden` |
| Scroll-driven `animation-timeline: view()` | Off-main-thread when only transform/opacity are animated; iOS 26+ | Carousel card scale, title collapse. IntersectionObserver fallback |

Sources: MDN browser-compat-data 8.1.8 (2026-11-02) for `@property` 16.4, `color-mix` 16.2, `oklch` 15.4, `mask-composite` 15.4, `backdrop-filter` 18 (−webkit− 9), `text-box-trim` 18.2, `animation-timeline` 26. WebKit Bugzilla 219729 (animated child drops parent filter; reporter: still in Safari 18.5). webcompat.com issue 142068 (backdrop-filter + opacity black mass, iPhone only). The besthub.dev write-up on a blur-heavy page janking and flashing white on iPhone X. Linear's production CSS (how a pro team builds glows without blur).

**Budget per screen (iPhone 12-class and up):** 1 backdrop-filter pill + 1 top-bar glass, ≤ 3 glossy cards with tinted shadows, any number of radial glows, ≤ 1 blend-mode element, and **zero animated filters**.

---

## 7. Hebrew precise typography

**What the iPhone actually renders** (checked in this session against this Mac's system font files, which match iOS): **SF Hebrew has no digits.** Its cmap has no U+0030, its GSUB features are only `aalt ccmp dlig ss07`, and its axes are `wght 1–1000, opsz 17–28`. **Every digit in a Hebrew string therefore comes from SF Pro** (SFNS: `wdth 30–150, opsz 17–96, GRAD, wght 1–1000`, with features `tnum pnum case frac ss01–ss09 cv01–cv13`…). SF Pro digits are **proportional by default** (advances measured: "1" = 908 units vs "0" = 1242), so **always set `font-variant-numeric: tabular-nums`** on times, counts and countdowns.

**Linear-like crispness with system-ui:**
* Use Linear's in-between weights. Safari maps `system-ui` weights continuously onto SF's variable axis: **labels 510, titles 590, hero numerals 680**, and body 400. Bold Hebrew is dense, so 590 reads like Latin 600–650.
* Tracking: Hebrew body at **0** (never negative under 20px). Hebrew titles 22–28px at **−0.01em**; ≥32px at **−0.015em**. **Numerals** can go tighter, as Linear does: **−0.022em at ≥32px and −0.03em at ≥44px** (digits are Latin glyphs, so Linear's rule applies).
* Line-height: Hebrew body 1.4–1.45; numerals 1.0 (Linear's display lh). Use `text-box-trim: trim-both` (iOS 18.2+) on big numerals so they align optically with the labels.
* Decimal/unit treatment (Revolut): `<span class=n>45</span><span class=u>דק׳</span>`, where the unit is 0.42× the size, weight 510, colour text-2, baseline-aligned, with 2px inline gap. Wrap Latin time ranges in `<bdi dir="ltr">` (round 2).

**Should we bundle a Latin numeral face (Inter tabular)?** Measured: the Google Fonts Inter v20 Latin subset is **73 KB** (variable `opsz 14–32`, `wght 100–900`), and it **keeps `tnum`/`pnum`/`frac` but strips Linear's `cv01`/`ss03`**. A digits-only subset (`0–9 : . , - + % – −`) made with fontTools is **8.2 KB woff2**.
* **On iPhone it adds little:** SF Pro digits are already crisp, match SF Hebrew's metrics, switch optical size automatically (Display cut ≥20pt), and cost 0 KB.
* **It helps off Apple** (Android Noto / Windows Segoe digits are wider and softer). So bundle the 8 KB digits subset **for non-Apple only**:
```css
@font-face { font-family:"Num"; src:url(/fonts/inter-digits.woff2) format("woff2"); font-weight:100 900; font-display:swap;
  unicode-range: U+0025, U+002B-002E, U+0030-003A, U+2013, U+2212; }
:root { --font: system-ui, -apple-system, "Noto Sans Hebrew", "Segoe UI", sans-serif; }
@supports not (font: -apple-system-body) { :root { --font: "Num", system-ui, "Noto Sans Hebrew", "Segoe UI", sans-serif; } }
.num { font-family: var(--font); font-variant-numeric: tabular-nums; font-feature-settings: "tnum" 1; }
```
`-apple-system-body` is a WebKit-only font keyword, so the `@supports` gate keeps SF on Apple devices.

---

## 8. Synthesis: three combination directions

All three use **every ingredient**: Revolut glossy gradient cards in dark *and* light; the Structured timeline drawn with Linear hairlines, edge-glows and type; Flighty compact data rows; Revolut-smooth springs; and the liquid-glass tab pill (`backdrop-filter`, 1 of the 2 allowed glass surfaces). They differ in **which ingredient leads the composition**.
Shared: 5 tabs (היום · מערכת · שיעורי בית · מבחנים · חומרים); card skins אינדיגו (classes) / לגונה (homework) / גחלת (exams) / גרפיט (neutral) from §5; deepened course colours for timeline capsules (white glyph ≥3:1): coral `#D8574F` 3.89 · steel `#4F7FB0` 4.2 · leaf `#3F8A3A` 4.28 · amber `#B07A0E` 3.73 · teal `#16808C` 4.67 · plum `#A33E68` 6.09 · navy `#2B5C8A` 7.0 · violet `#7170FF` 3.84.
Sketches are drawn RTL: **the right edge is the leading edge.**

### Direction A: "ארנק" (Wallet), Revolut-led
**Idea:** Today opens like a banking app. A **swipeable carousel of glossy cards** (now/next class, homework due, next exam) carries the hero numbers, and below it the day is a compact Structured×Linear timeline.

Today (iPhone, dark):
```
┌───────────────────────────────────────┐
│ (⚙)(🔔•)                 יום ג׳ · 5.11 │  13/510 text-2
│ ╭─────────────────────────────────╮ ╭─│
│ │ עכשיו · הרצאה                 ◐ │ │ │  ← אינדיגו card 340×196, radius 24
│ │ מבוא למערכות ספרתיות            │ │ │     title 20/590 white (over c0–c1)
│ │                                 │ │ │  next card peeks 16px (scroll-snap)
│ │ 25 דק׳        נשארו              │ │ │  25 = 56/680 −0.03em tnum, unit 0.42×
│ │ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬░░░░░  וולפסון 206 │ │ │  progress 4px + glowing head
│ │ ░░ sheen ░░ ……… bright corner ↙ │ │ │
│ ╰─────────────────────────────────╯ ╰─│
│            ●  ○  ○                    │  page dots (active = pill 16×6)
│  (+ תרגיל)  (מפה)  (הקלטה)  (עוד)      │  4 round actions 44pt, Revolut-style
│ ╭─ graphite tile, Linear veil ──────╮ │
│ │ 10:00 ●━ מבוא למערכות ספרתיות  ✓   │ │  timeline: capsule 32w, hairline spine
│ │ 12:00 ┃  אותות ומערכות        ◯   │ │
│ │       ┆  45 דק׳ פנויות · תרגיל 4? │ │  dashed gap = offer (Structured)
│ │ 14:00 ●  מעבדה בחשמל          ◯   │ │
│ ╰───────────────────────────────────╯ │
│ ╭ להגשה ─────────── 3 ╮╭ מבחן ── 12 י׳╮ │  2 stat tiles (Revolut "Saved this month")
│ ╰─────────────────────╯╰──────────────╯ │
│     ╭─────────────────────────────╮   │
│     │ חומרים מבחנים ש״ב מערכת [היום]│   │  glass pill + lens
│     ╰─────────────────────────────╯   │
└───────────────────────────────────────┘
```
**Timetable:** the **wallpaper header** (the אינדיגו gradient fading into the page, §1.1 recipe) holds "מערכת" plus a week strip with Structured dot-stacks. Below it, a **day pager** of Linear-style blocks (radius 8, veil fill, hairline, a course-colour tail at 20%). Tapping a block morphs it (View Transition) into a glossy card sheet.
**Palette.** Dark: page `#15171B`, tile `#23262B`, tile-2 `#2E3237`, hairline `#FFFFFF14`, text `#F5F6F8` / `#A3A8B3` (7.53:1) / `#737985` (4.1, ≥17px only). Light: page `#F3F4F7`, tile `#FFFFFF`, text `#14161B` / `#5D6370` (5.48:1), tinted-spill shadows (§5). Accent = the skin of the active card.
**Type:** system-ui. Hero numerals 56/680/−0.03em tnum; card title 20/590/−0.01em; rows 16/510; meta 13/400.
**Motion moments:** carousel scale 0.92→1 and opacity .7→1 for side cards (`animation-timeline: view(inline)`, iOS 26; IO fallback); **digit roll** whenever a countdown or count changes (`--ease-snappy`, 25ms stagger); sheen `translateX` tied to carousel scroll progress; card → sheet View Transition (`--ease-sheet`); action buttons press scale .94.
**Signature moment:** **swiping the cards relights the page.** The wallpaper behind the carousel cross-fades to the active card's hue, and the sheen band slides across the card at the same time, like tilting a metal card in the light.
**Risks:** it can read as "a bank app for school". The carousel hides cards 2–3 (mitigated by the peek, dots, and the stat tiles that repeat their key numbers). It has the most gradients on screen, so performance needs watching.

### Direction B: "מסלול" (Track), timeline-first, Structured × Linear
**Idea:** the **timeline is the hero**, drawn the Linear way: near-black (or near-white), hairlines, a single coloured glow on *now*. Glossy cards appear only for the **now** item (pinned at the top while it runs) and as detail sheets. The Revolut gloss becomes the reward, not the wallpaper.

Today (iPhone, dark):
```
┌───────────────────────────────────────┐
│ (⚙)(🔔•)                               │
│                      יום שלישי 5 בנוב׳ │  28/590 −0.01em
│   ו׳   ה׳   ד׳  [ג׳]  ב׳   א׳          │  week strip, dot-stacks under days
│ ┌ ○ קפה   ○ ספרייה   ○ הגשה 23:59 ┐   │  all-day/inbox row: 44pt grey circles
│                                       │
│ 10:00 ╭──╮ 10:00–11:50 · 1:50 ש׳       │  13/400 text-3 tnum
│  ●now │▓▓│ מבוא למערכות ספרתיות     ◎  │  17/590; capsule live-filled to now
│ 10:25 │▓▓│ נשארו 25 דק׳ · וולפסון 206 │  coloured EDGE-GLOW around capsule
│       │░░│                            │  (radial bloom 28% course colour)
│       ╰──╯                            │
│        ┆   45 דק׳ פנויות · תרגיל 4?   │  dashed spine; number in accent
│ 12:00 ╭──╮ אותות ומערכות           ◯  │  future = graphite capsule + coloured glyph
│       ╰──╯ 12:00–13:30 · תרגול         │
│ 14:00 ( ● ) מעבדה בחשמל            ◯  │
│ ╭─ glossy "next deadline" card ─────╮ │  גחלת skin, small (88pt), at day's end
│ │ דוח מעבדה 2 · מחר 12:00      ⏱ 26 ש׳│ │
│ ╰───────────────────────────────────╯ │
│     ╭─────────────────────────────╮   │
│     │ חומרים מבחנים ש״ב מערכת [היום]│   │
│     ╰─────────────────────────────╯   │
└───────────────────────────────────────┘
```
**Timetable:** the Structured **week view**: 6 day columns (א׳–ו׳), each a rounded `#141516` track with capsules stacked by time (height = duration), a hairline grid every hour, and a **horizontal now-line with a glowing dot** across today. Tapping a capsule opens a glossy sheet in the course's skin.
**Palette.** Dark (Linear): `#08090A` / `#0F1011` / `#141516` / `#191A1B`, hairline `#FFFFFF0D`, strong `#FFFFFF14`, line `#37393A`, text `#F7F8F8` / `#D0D6E0` / `#8A8F98` (5.63:1 on `#141516`), accent `#7170FF` (4.96:1 on `#0F1011`). Light (warm, per the 2026 refresh): `#FBFBFC` / `#F4F4F5` / `#EDEDEF`, hairline `#0000000D`, text `#1D1F24` / `#4A4F59` (7.95) / `#6F6E77` (4.87), accent `#5B5BEA` (4.92). Capsule fill: `linear-gradient(180deg, color-mix(in oklab, var(--c), #fff 14%), var(--c) 55%, color-mix(in oklab, var(--c), #000 12%))` + `inset 0 1px 0 #ffffff40` + a 1px mask gradient border. Light mode glow becomes a tinted shadow `0 6px 18px -6px color-mix(var(--c) 60%)`.
**Type:** the Linear scale mapped to Hebrew: title 28/590; item 17/590; meta 13/400 tnum; gutter times 12/510 tnum, with *now* in 12/680 accent.
**Motion moments:** the **now-glow breathes** (opacity .6↔1 on `::before`, 4s, ease-in-out, paused under reduced motion); live fill ticks each minute (no animation, just a var update); check ✓ fills with `--ease-bouncy`, then the capsule desaturates to graphite; **Linear "scaleIn"** (.98→1 + fade, 250ms) for sheets and menus; the dashed gap "offer" fades in after the list settles.
**Signature moment:** **the now capsule glows like a Linear edge-highlight.** A coloured bloom sits at its leading-top corner and the hairline brightens there only, while the rest of the day stays in graphite. At class end the glow **slides down the spine** to the next capsule (transform on a single glow element, 700ms `--ease-smooth`).
**Risks:** the closest to round 2's "ציר" in structure; the client may see it as "simple again" if the gloss is too scarce. That's why the now card and sheets must be fully glossy. Dark-first; light mode needs the tinted capsule shadows to avoid looking flat.

### Direction C: "לוח" (Board), Flighty-led
**Idea:** a **departure board for the student**. A glossy **Live card** on top (Flighty Live Activity × Revolut gloss) shows now and next as a boarding row with a progress line. Below, everything is **dense one-line rows**: big countdown on the leading side, values coloured by status, facts joined with " • ". The timeline is a compact **"route" strip** inside the Live card and the Timetable.

Today (iPhone, light):
```
┌───────────────────────────────────────┐
│ (⚙)(🔔•)                        היום  │  34/680
│ בוקר טוב! 3 שיעורים היום, הראשון בזמן. │  smart summary 15/400 ink-2
│ ╭─ LIVE · אינדיגו gloss card ───────╮ │
│ │ הרצאה · 0512.1101          #וולפסון│ │  13 caps-ish 75% white
│ │ 10:00 ·· ◉ ·········· ·· 11:50     │ │  boarding row: times 22/680 tnum
│ │ התחיל              נגמר בעוד 1:25  │ │  status words, "בעוד 1:25" in mint
│ │ ━━━━━━━━━━━━━━━━●░░░░░░░░░░░░░░░  │ │  progress + glowing head
│ │        25 דק׳ להפסקה  · 206 ⟶      │ │  centred 17/680 + 11 caps
│ ╰───────────────────────────────────╯ │
│ הבא                                   │  13/590 text-3
│ 1:30   אותות ומערכות                   │  leading countdown 28/680 tnum
│ ש׳     ↗ 12:00  ↘ 13:30 · תרגול  [A10]│  times coloured; yellow room badge
│ ───────────────────────────────────── │
│ 26     דוח מעבדה 2                     │  homework row, countdown in hours
│ ש׳     מחר 12:00 · מעבדה בחשמל  ⚠ צפוף│  amber word "צפוף" (Flighty "Tight")
│ ───────────────────────────────────── │
│ 12     מבחן · מבוא למערכות ספרתיות     │  exam row, גחלת mini-chip
│ ימים   מועד א׳ · 9:00 · אולם 1         │
│     ╭─────────────────────────────╮   │
│     │ חומרים מבחנים ש״ב מערכת [היום]│   │
│     ╰─────────────────────────────╯   │
└───────────────────────────────────────┘
```
**Timetable:** the **week as a board**: one row per class, grouped by day under sticky day headers. Each row has: the time range in tabular figures (status-coloured if moved, with the old time struck through, the Flighty pattern), the course, and a "type • room • lecturer" line. A **compact Structured strip** on top (capsules as a horizontal route for the selected day) gives the shape of the day at a glance. Tapping a row opens a **boarding-pass sheet** (§4.3 notches + perforation) in the course's skin.
**Palette.** Light (lead): page `#F5F5F7`, surface `#FFFFFF`, text `#111318` / `#5F6573` (5.84:1), on-time `#067A42` (5.43), soon/tight `#B45309` (5.02) with the badge fill `#FFC23D` and text `#1A1300` (11.46), late/overdue `#C4271B` (5.75), accent `#5B5BEA` (5.09). Dark: page `#0B0C10`, surface `#14161B`, hairline `#FFFFFF0F`, text `#F2F4F7` / `#9BA1AD` (6.98), on-time `#3DDC84` (10.1), amber `#FFC23D` (11.2), red `#FF6B5E` (6.48), accent `#A99FFF` (7.83). The live card uses the אינדיגו skin in both themes.
**Type:** SF Pro digits do the heavy lifting: leading countdowns 28/680/−0.02em tnum, unit 11/590 caps-style; route times 22/680; titles 17/590; meta 13/400; captions 11/590.
**Motion moments:** the countdown **ticks with a digit roll** every minute; the progress head creeps (a `transform: translateX`, updated every 30s with a 600ms ease); a status change **flashes the time colour** (a 200ms cross-fade of two stacked spans, not a colour animation); the Live card expands into a full-screen detail (View Transition) and collapses on swipe-down (`--ease-sheet` with velocity).
**Signature moment:** **the board flips.** When a class ends, the Live card's rows **split-flap** to the next class: each line rotates `rotateX(-90deg → 0)` with a 40ms stagger (`--ease-snappy`), and the progress line resets with a glow.
**Risks:** the densest option, so the "without overwhelm" promise depends on strict hierarchy (one big number per row, max 2 lines). Gloss is concentrated in the Live card and sheets, so the rest of the screen must stay disciplined white or graphite. The split-flap needs `perspective` and `backface-visibility` care in Safari.

### How the three differ
| | A · ארנק | B · מסלול | C · לוח |
|---|---|---|---|
| Lead ingredient | Revolut glossy carousel | Structured timeline × Linear light | Flighty board rows |
| Gloss amount | high (3 cards + wallpaper) | low-medium (now card, sheets, deadline card) | medium (Live card, pass sheets) |
| Default theme in mocks | dark | dark | light |
| Hero number | countdown on the card | none (the line is the hero) | leading countdown per row |
| Signature | page relights on swipe | glow slides down the spine | split-flap board change |
| Biggest risk | "bank app", perf | "too simple" again | density |

---

## Sources (all URLs)
* Linear: https://linear.app (DOM + CSS bundle at https://static.linear.app/web/_next/static/css/…), https://linear.app/now/how-we-redesigned-the-linear-ui, https://linear.app/now/behind-the-latest-design-refresh, changelog 2026-03-12 UI refresh (via search)
* Revolut: https://www.revolut.com/ (computed styles), https://apps.apple.com/gb/app/revolut-send-spend-save/id932493382 (screenshots, sampled), https://www.revolut.com/blog/post/revolut-10/, https://www.finextra.com/pressarticle/98301/revolut-overhauls-design-and-layout-of-primary-app-account
* Structured: https://apps.apple.com/us/app/structured-daily-planner/id1499198946 (screenshots, sampled), https://structured.app (scroll demo), https://help.structured.app/en/articles/354306
* Flighty: https://flighty.com (computed styles), https://apps.apple.com/us/app/flighty-live-flight-tracker/id1358823008 (screenshots, sampled)
* Performance and support: MDN browser-compat-data 8.1.8 via https://unpkg.com/@mdn/browser-compat-data/data.json · https://bugs.webkit.org/show_bug.cgi?id=219729 · https://webcompat.com/issues/142068 · https://besthub.dev/articles/why-one-css-property-slowed-down-ios-and-how-a-single-line-fixed-it-20c33877cc48
* Fonts: https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,100..900 (inspected with fontTools), local `/System/Library/Fonts/SFHebrew.ttf` and `SFNS.ttf`
