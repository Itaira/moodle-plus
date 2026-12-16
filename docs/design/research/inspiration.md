# Market research: 10 reference sites

Back to [brief](../brief.md) · [main](../../main.md) · process: building-client-websites → research-protocol (adapted for an app redesign)

Research date: 2026-11-04. The goal is inspiration, not imitation: these notes record principles to borrow,
not layouts, copy, logos or imagery to copy. For an app, the most useful parts were each reference's **product UI**
(now/next/due hierarchy, calendar grid, task rows, colour systems, density). The marketing-page "hero" mattered less.

## The 10 sites and how each was studied

| # | Slot | Site | URL | Method |
|---|---|---|---|---|
| 1 | Global leader | Todoist | https://www.todoist.com · inner: /features | Chrome: screenshots (home + features, scrolled), JS computed styles + library detection. Cookie banner: "Deny non-essential". |
| 2 | Global leader | Things 3 | https://culturedcode.com/things/ · inner: /things/features/ | Chrome: screenshots (home + features, scrolled), JS styles/libs |
| 3 | Global leader | Notion Calendar | https://www.notion.com/product/calendar | Chrome: screenshots + zoom on product shot, scrolled, JS styles/libs |
| 4 | Global leader | Motion | https://www.usemotion.com · inner: /features/ai-calendar | Chrome: screenshots, JS styles/libs |
| 5 | Local (required deep-dive) | Tel Aviv University | https://www.tau.ac.il · https://english.tau.ac.il · brand PDF (below) | Chrome: screenshots, JS colour census and element usage, font inventory (`document.fonts`), image pixel sampling. TAU International Brand Guidelines 2021 PDF: WebFetch (binary saved), PDF stream decompression for fonts/colours, then read in Chrome's PDF viewer (pp. 1–2, 15–16, 19–20) |
| 6 | Local (**swap**) | ~~monday.com/he~~ → **Pepper** (Israeli digital bank, Hebrew-first) | https://www.pepper.co.il | monday.com no longer has Hebrew: `monday.com/he` gives a 404, `monday.com/lang/he` redirects to English, the site's hreflang list has no `he`, and `support.monday.com/hc/he` redirects to Japanese. Also tried `he.wix.com` (404). Swapped to Pepper as the Israeli Hebrew-RTL type reference. Chrome: screenshots, JS styles |
| 7 | Local | TAU Faculty of Engineering (+ School of EE) | https://engineering.tau.ac.il · inner: https://ee.tau.ac.il (via /School-of-Electrical-Engineering) | Chrome: screenshots, JS colour census, banner inspection |
| 8 | Design-forward challenger | Amie | https://amie.so | Chrome: screenshots, page text, scrolled to the "Calendar & Todos" section, JS styles/libs |
| 9 | Design-forward challenger | Tiimo | https://www.tiimoapp.com · inner: /product/visual-planning | Chrome: screenshots + zoom on phone mockups, scrolled; cookie banner "Decline all"; JS styles/libs |
| 10 | Wildcard | Teenage Engineering | https://teenage.engineering · inner: /products/op-1 | Chrome: screenshots (home + OP-1 page, scrolled), JS styles/libs |

Extra checks:
* Google Fonts Hebrew catalogue: read from `fonts.google.com/metadata/fonts` in Chrome (36 families with a `hebrew` subset, not counting the Rubik display spin-offs).
* Each font was loaded in the browser and digit widths measured with and without `font-variant-numeric: tabular-nums`, to verify tabular numerals.
* A rendered Hebrew specimen ("מה עכשיו, מה הבא ומה להגיש" plus a class line with times) for 16 candidates.

No site blocked the browser, so WebFetch was used only for the TAU brand PDF. No logins, sign-ups, downloads to the user's machine or form submissions.

---

## TAU brand extraction (deep-dive)

### A. Official palette: TAU International Brand Guidelines 2021, p. 19 ("Colors")
Source: `international.tau.ac.il/.../Brand Kit/TAUi-Style-guide-2021-pdf.pdf`. The guide says its palette "is based on the Tel Aviv
University color palette (black and light blue, with the addition of light grey)".

| Role | Hex | RGB | Print | Single colour |
|---|---|---|---|---|
| **TAU light blue / cyan** | `#00C0F3` | 0 192 243 | C70 M0 Y0 K0 | Pantone 306 |
| **TAU black** (a blue-black) | `#081D27` | 8 29 39 | C40 M0 Y0 K100 | Black |
| **TAU light grey** | `#E1E2E3` | 225 226 227 | C0 M0 Y0 K12 | Cool Grey 2 |

The PDF's artwork also uses tones that aren't on the swatch page (found by decompressing the PDF streams). They are a deep teal-cyan
gradient `#0093BA → #0088AD → #007594`, slate `#2D424A`, and greys `#636466` and `#A8AAAD`.

### B. Official type (same guide, pp. 15–16, plus the fonts embedded in the PDF)
* Primary: **Myriad SemiCondensed** (Light, Regular, Semibold, Bold, Black). Digital fallback is named in the guide: **Open Sans**.
* Secondary, for headlines: **Aleo** (Light / Regular / Bold), a soft slab serif on Google Fonts. Light and bold weights can be mixed in one headline.
* Hebrew in the PDF: **FbReforma** (Fontbit, commercial) and **WinSoft Pro** (embedded font names).

### C. Graphic language (guide p. 20, "Our Main Graphic Language")
* "Extensions of TAU's circles": big solid circles, quarter-arcs and cut-outs, **ring segments** (thick arcs in cyan + black,
  partly faded) and **dot matrices** (a grid of dots in cyan, black and grey, some missing, like a constellation or LED panel).
* The **dot triplet** ●●● (cyan, black, grey) is used as a bullet in front of section titles ("●●● Contents"), and around the slogan as `• • •  NON-STOP DISCOVERY  • • •`.
  The live site uses the same idea ("●●● What's New", "●●● אירועים").
* The logo is three circular marks (black). **Do not use** the logo (see brief/compliance). The motifs above are generic shapes (circles, dots, arcs) and can be echoed.

### D. Live website (www.tau.ac.il, english.tau.ac.il, engineering.tau.ac.il and ee.tau.ac.il share one Drupal theme)
Computed with `getComputedStyle` across about 4,000 elements per page (counts are from the Hebrew homepage):

| Token | Hex | Where found |
|---|---|---|
| Ink / heading navy | `#001721` | h3 news titles, header button text (מערכת פניות, אזור אישי לסטודנטים), dark spans (78 text + 13 bg uses) |
| Body text | `#696969` (also `#595959`, `#808080`) | body, links, footer (842 uses) |
| Page background | `#F7F7F7` | body |
| Azure category tag / tiles | `#1692E8` / `#1690E8` | `.masonry-item-cat-text` ("אירוע", "דרכי הגעה", "חדשנות") and the full-colour promo tile |
| Link blue / event date | `#157BE4`, `#147CC2` | `label.event-date`, selected slider tab |
| CTA "להרשמה" | `#2B5988` | header registration button background |
| Menu tint | `#E9EFF9` | mega-menu dropdown background |
| Search accent | `#45ADE6` | active search scope |
| Hairlines | `#E5E5E5`, `#AFAFAF` | separators, carousel dots |

Fonts on the live site (`document.fonts`): **Open Sans Hebrew** (Light 300, Regular 400, Bold 700, Extra Bold 800 + italics), Arial (body fallback),
**Bitter** 400/700 (a slab, echoing Aleo), **Oswald** 400/700, **AlmoniTzar AAA** 800 (a commercial Hebrew display face by AlefAlefAlef) and an icomoon icon font.
Headings are Open Sans Hebrew 700 at 20px. The site has no h1 on the homepage. jQuery is present, with no animation libraries.

Visual motifs on the live site: the engineering and EE banners frame photos with **large white quarter-circle cut-outs and an azure crescent**, with a dark
translucent slate text panel (baked into the banner images). There are dot-triplet section bullets, square category tags in azure, and a dense masonry news grid.

Contrast facts (WCAG):
* TAU cyan `#00C0F3` on white = **2.14**. It **cannot** be used as text or thin icons on light backgrounds; use it only for fills, rings and large shapes.
* TAU black on TAU cyan = **8.09**, so dark text on cyan buttons is fine. TAU cyan on TAU black = 8.09, which is great for dark mode.
* Deck teal `#007594` on white = 5.29: an **official-derived "cyan for text"** in light mode. White on `#007594` = 5.29.
* `#0093BA` on white = 3.57 (non-text only). Site `#1692E8` on white = 3.33 (non-text only). `#2B5988` on white = 7.27.

**Takeaway:** the TAU world is black-ink + cyan + cool grey, built from circles, arcs and dot grids. That is a calmer and more distinctive base than
"university navy + gold". The dot matrix and ring segments are the natural bridge to the EE seasoning (LED matrices, PCB vias, gauge arcs).

---

## Per-site notes

### 1. Todoist: https://www.todoist.com
Feeling in 3 words: dependable, warm, brisk.
Typography: Graphik (custom-hosted) 600 for headings (55px h1, -0.55px tracking), 15.5–16px UI; a serif italic for testimonials. The type contrast is mostly weight and size.
Color: warm off-white bg `oklch(0.9945 0.0017 67.8)`, ink `#25221E` with alpha steps (0.66, 0.49) for secondary text, brand red `#E44232` on CTAs only. Product: **priority shown as the colour of the checkbox ring**
  (red P1, orange P2, blue P3, grey none); `#` project and label chips in their own colours; a peach gradient behind product shots.
Imagery: real product UI in soft gradient frames; small isometric illustrations (desk, monitor, mug) for platform sections.
Layout & grid: centred and roomy; the features page uses an accordion list (active item tinted peach) next to a changing phone mock.
Product UI patterns: task row = circle checkbox + title + one meta line (date in colour: "Tomorrow 10:00 AM" orange-ish, "in 5 days"); voice capture with a waveform; "+ Add task" inline at the end of each list.
Navigation & conversion: top nav + one red "Start for free"; 1 click to sign-up.
Hero layout: centred headline + single CTA + large product frame below.
Motion:
  - Level: 2
  - Scroll: gentle fade/slide reveals; product demos are **videos** (9 `<video>` elements)
  - Moving parts: accordion with tint change; looping product video; hand-cursor animation in the hero demo
  - Transitions & loaders: none
  - 3D/WebGL: none
  - Tempo & easing: brisk, short
  - Detected tech: no GSAP/Lenis/Three/Lottie; CSS with `prefers-reduced-motion` rules present
Signature moment: the priority-coloured checkbox ring, which carries a whole category system in a 16px circle.
Steal: **colour the control, not the card.** Course colour can live on the checkbox ring or a slim stripe, so lists stay calm.
Avoid: laurel award badges and press quotes; the peach gradients would fight TAU cyan.

### 2. Things 3: https://culturedcode.com/things/
Feeling in 3 words: serene, precise, crafted.
Typography: system UI (`ui-sans-serif`, i.e. SF), 18px body / 1.4, h2 36px bold `#2C3138`. The calm comes from generous size and spacing, not from a special face.
Color: cool pale bg `#F2F5F7`, text `#303336`, muted `#8E9196` / alpha inks, link blue `#2576EB` / `#5C9CF5`. Product: each list has **one icon colour**
  (yellow star Today, red calendar Upcoming, teal stack Anytime, beige box Someday, green Logbook); projects get a **pie progress icon**.
  The site has `prefers-color-scheme: dark` CSS.
Imagery: product screenshots only (Mac, iPhone, iPad, Watch), with one perspective-tilted window in the hero.
Layout & grid: single centred column, lots of air, alternating grey and white bands.
Product UI patterns (key for us):
  - **Today view = a compact calendar summary box at the top** (a grey rounded box listing timed events with coloured times: "7:00 AM Hit the gym…"), then tasks, then a **"This Evening" section** marked with a moon icon. That is now/next/later without any grid.
  - Project page: headings in blue with "…" menus; checkboxes; tags as pill outlines ("Important"); date chips ("Nov 13").
  - Watch: an "All Done" ring that fills with completed to-dos.
  - The red badge count sits next to "Today" in the sidebar.
Navigation & conversion: 3 text links; the path is "Watch Introduction Video" and App Store; no hard sell.
Hero layout: app icon + name + short paragraph, centred; a tilted product window below.
Motion:
  - Level: 2
  - Scroll: the hero window un-tilts and settles as you scroll; quiet section fades
  - Moving parts: a to-do card demo with a "Play" button (the to-do opens into a white "piece of paper")
  - Transitions & loaders: none
  - 3D/WebGL: CSS 3D perspective only
  - Tempo & easing: slow, soft
  - Detected tech: no libraries; one `<video>`; `prefers-reduced-motion` CSS present
Signature moment: a to-do that "smoothly transforms into a clear white piece of paper" when opened (their words). The row expands into a card in place.
Steal: **Today = short time summary on top, then the work, split by part of day.** Also: expand in place instead of navigating away.
Avoid: the yellow-star / red-calendar icon set (iconic to Things); a pure-white minimalism that would erase the TAU and EE flavour.

### 3. Notion Calendar: https://www.notion.com/product/calendar
Feeling in 3 words: crisp, efficient, neutral.
Typography: NotionInter (Inter) 700, h1 64px with heavy negative tracking (-2.1px), 14–16px body. This is the "Inter everywhere" tell.
Color: white, ink `rgba(0,0,0,.9)`, link blues `#097FE8` / `#0075DE`, warm grey panels `#F6F5F4`; pastel event tints (`#DDFCFA`, `#FFEBE3`, `#FFE9D3`).
Imagery: a laptop + phone product shot on an orange-blue macOS wallpaper; sticker-like illustrations (clock, checkbox) that drift.
Layout & grid: centred hero, then a bento of feature cards on warm grey.
Product UI patterns (key for us, from a zoom on the product shot):
  - Week grid: **pastel-tinted event blocks with a saturated bar on the start edge**; title bold + time line below.
  - **Past events are de-emphasised** (outlined, struck through or faded); future ones are filled.
  - **Now line**: a red horizontal line with a time label in the gutter ("10:16 AM"); today's date is a red pill in the header.
  - All-day row at the top; dual time-zone gutters; a sidebar mini-month + calendars list with colour dots.
  - Phone: single-day column with the same now line.
  - Menu bar and sidebar: **"Upcoming in 45 min"** countdown header, then a list of the day's events with colour bars.
Navigation & conversion: top nav; "Get Notion Calendar free" + "Download for macOS".
Hero layout: centred short headline ("It's time.") + two buttons + product frame.
Motion:
  - Level: 2
  - Scroll: sticker illustrations parallax slightly; card fade-ins
  - Moving parts: play button over the product video
  - Transitions & loaders: none
  - 3D/WebGL: none
  - Tempo & easing: snappy
  - Detected tech: Next.js; no animation libraries; `prefers-reduced-motion` CSS present
Signature moment: the "Upcoming in 45 min" countdown, which turns the calendar into an answer instead of a grid.
Steal: **tinted block + strong start-edge bar** (perfect for the resistor-band course colour); **fade the past**; **a countdown phrase for "next"**.
Avoid: Inter-everywhere; the pastel rainbow (too many hues at once looks busy).

### 4. Motion: https://www.usemotion.com
Feeling in 3 words: busy, salesy, systematic.
Typography: Albert Sans 600 headlines (88px, -2.2px), Inter body.
Color: white, ink `#000` / `#495161`, CTA blue `#2C77E7`, success green `#1CAC5E`, pale blue panels `#EEF5FF`; a **pink→blue gradient word** in the hero ("double productivity").
Imagery: product UI snippets, many looping videos (22 `<video>`).
Layout & grid: classic SaaS template (badge pill → headline → CTA → logo strip → testimonials → features).
Product UI patterns (key for us, the closest analogue to our planner):
  - Auto-scheduled day column: **tasks are grey blocks with a check-circle and a purple start bar; meetings are blue blocks**. A planned task looks different from a fixed event.
  - "Automatically re-plans your day whenever something comes up": the demo shows blocks re-flowing.
  - Project board with dependency arrows between task cards (pink, blue and green swim lanes).
Navigation & conversion: "Try Motion for free" everywhere.
Hero layout: centred headline with a gradient word + CTA + interactive tool picker.
Motion:
  - Level: 2–3
  - Scroll: section fades
  - Moving parts: looping videos of blocks re-shuffling; tool picker
  - Transitions & loaders: none
  - 3D/WebGL: none
  - Tempo & easing: fast
  - Detected tech: no libraries detected, video-driven; **no reduced-motion CSS found**
Signature moment: watching the calendar re-pack itself after a change.
Steal: **visually separate "fixed" (class) from "planned" (study session)**, and animate a re-plan so the user sees what moved (FLIP).
Avoid: gradient headline words, "#1 rated", invented big numbers, a busy feel. The client wants *understandable*, and Motion's scheduling is a black box.

### 5. Tel Aviv University: https://www.tau.ac.il (+ english.tau.ac.il)
Feeling in 3 words: institutional, dense, dependable.
Typography: Open Sans Hebrew (700 headings at 20px, 400 body) with an Arial body fallback; Bitter / Oswald / AlmoniTzar loaded for special uses. Low type contrast (20px headings).
Color: see the brand extraction above. Site: grey text `#696969` on `#F7F7F7`, navy ink `#001721`, azure tags `#1692E8`. Brand: cyan `#00C0F3` + blue-black `#081D27` + cool grey `#E1E2E3`.
Imagery: campus and people photography; news thumbnails; an AI-themed purple render in one promo tile.
Layout & grid: header with logo, search, utility buttons (פניות, אזור אישי, להרשמה), mega-menu; full-width hero carousel; a news strip of 4 cards; a **masonry grid** of square-tagged cards; an events column with blue dates.
Navigation & conversion: top utility buttons; the student-portal link is the main task path.
Hero layout: full-bleed photo carousel with centred white headline + dots.
Motion:
  - Level: 1
  - Scroll: none
  - Moving parts: hero carousel (slick)
  - Transitions & loaders: none
  - 3D/WebGL: none
  - Tempo & easing: n/a
  - Detected tech: jQuery + slick; Drupal; no animation libraries
Signature moment: the brand guide's dot matrix and ring segments (the website barely uses them, apart from ●●● bullets).
Steal: **cyan + blue-black + cool grey; circles, arcs, dot grids and the ●●● triplet**; the academic clarity of dates in blue.
Avoid: the dense masonry, low-contrast grey body text, the carousel and the logo.

### 6. Pepper (swap for monday.com/he): https://www.pepper.co.il
Feeling in 3 words: bold, young, direct.
Typography: custom **Pepper Neo** (Regular 400 / 700 / Black 900). The Hebrew display is set huge (h1 200px/152px line-height, 900 weight;
  h2 96px). Body 20–24px. **Numbers carry the design**: "1,234.56" with the decimals smaller and grey, and "₪2,000 /" as a quiet context value.
Color: white/light grey, ink `#303030`, hot magenta `#FB48C4` as the only brand colour (CTA pill, nav links); product cards in magenta, black, green and lime.
Imagery: grainy flash photography of young people; cards with bar charts.
Layout & grid: RTL nav at the top right (links stacked), CTA pill at the top left; giant headline aligned right; a **horizontally scrolling row of product cards**.
Navigation & conversion: one pill CTA "פתיחת חשבון" fixed in the header.
Hero layout: full-bleed photo with an oversized wordmark.
Motion:
  - Level: 2–3
  - Scroll: header photo strip; horizontal card scroller
  - Moving parts: bar-chart cards
  - Transitions & loaders: none observed
  - 3D/WebGL: none
  - Tempo & easing: snappy
  - Detected tech: no libraries; one video; `prefers-reduced-motion` CSS present
Signature moment: the giant right-aligned Hebrew headline, set with no letter-spacing and tight leading, which proves Hebrew can be the hero.
Steal: **Hebrew display can be big and tight**; **numeric typography with a quiet secondary part** (e.g. "23:59" big, "יום ה׳" small), and a budget bar under a number (→ hours planned vs. available).
Avoid: magenta, grainy-flash photo art direction, the black-weight shouting. It is too loud for "calm".

### 7. TAU Faculty of Engineering: https://engineering.tau.ac.il (inner: ee.tau.ac.il)
Feeling in 3 words: institutional, technical, optimistic.
Typography: same theme as TAU (Open Sans Hebrew).
Color: same tokens (`#001721`, `#1692E8`, `#157BE4`, `#E9EFF9`); hero banners with **azure crescent arcs and white quarter-circle cut-outs**, plus a dark slate panel.
Imagery: engineering photography (drones, satellites, Earth-from-orbit with a network-line overlay).
Layout & grid: identical to tau.ac.il; the EE school page adds an events column (seminars) and a "●●● אירועים" header.
Navigation & conversion: course-relevant links sit in the menu: **"מערכת שעות" → IMS timetable search, "לוח שנת הלימודים" → www.tau.ac.il/calendar**.
Hero layout: carousel, photo framed by big circular arcs + a text panel at the start side.
Motion:
  - Level: 1
  - Scroll: none
  - Moving parts: carousel
  - Transitions & loaders: none
  - 3D/WebGL: none
  - Tempo & easing: n/a
  - Detected tech: jQuery/slick, Drupal
Signature moment: the circular cut-out framing, a real TAU motif applied to engineering imagery.
Steal: **arcs as frames** (e.g. a quarter-arc corner on the Today "now" card), and the faculty's own vocabulary (סמינר, מערכת שעות, לוח שנה).
Avoid: stock "engineer with drone" imagery and network-line-over-globe clichés.

### 8. Amie: https://amie.so
Feeling in 3 words: clean, clever, light.
Typography: Inter variable, 16px/28px, 500-weight subheads; bold black headlines with a **grey-highlighted lead phrase** ("Within 47 seconds:").
Color: `#FAFAFA` bg, black ink, sky-blue CTA `#11A8FF`, green labels `#01CA45`.
Imagery: product UI and small inline diagrams.
Note: Amie has pivoted from its playful calendar to an **AI note-taker**. The calendar/todo product appears in one section ("Organize your day on autopilot").
Layout & grid: narrow single column, document-like; testimonials as tweet-style cards.
Product UI patterns:
  - "AI Scheduling" mini demo: a todo list (checkbox rows) where one task is **connected by a dashed line with a dot** to a blue block in a calendar grid ("Send newsletter 09:00–09:45"). The task is literally wired into its slot.
  - Task card with a **duration chip "48m"** and a small "now playing"-style indicator.
Navigation & conversion: "Get started" (blue), "Download".
Hero layout: left-aligned headline + 2 buttons + large app screenshot.
Motion:
  - Level: 2
  - Scroll: section fades
  - Moving parts: the connector/slot demo; a changelog ticker
  - Transitions & loaders: none
  - 3D/WebGL: none
  - Tempo & easing: quick, light
  - Detected tech: Next.js; no animation libraries; **no reduced-motion CSS found**
Signature moment: the dashed wire from a todo to its calendar slot.
Steal: **show the link between a homework item and its planned session**. In our world this is a circuit trace, which makes the plan *understandable*.
Avoid: the "#1 Product of the Day" pill, star-rating rows, the meeting-AI copy.

### 9. Tiimo: https://www.tiimoapp.com
Feeling in 3 words: gentle, reassuring, playful.
Typography: **Recoleta** (soft serif) 400 for display (64px), SF Pro Text body; "Wednesday" and "Monday" in the app are set in the serif too. That warmth makes a planner feel human.
Color: lavender gradient fields (`#D0C4FD → #DCD4FD`) with grain noise; ink `#161613`; purple `#4B3D91` / `#9F85FF`; warm off-white `#F7F3F0`.
  The app has both light and **dark** screens (the timer is shown in dark).
Imagery: phone mockups; emoji-like 3D icons in pastel circles (laundry basket, books).
Layout & grid: centred, a fan of 5 phones; bento cards.
Product UI patterns (key for us):
  - Day view in **parts-of-day groups** with pill headers: "ANYTIME (2)", "MORNING (3)", "DAY (2)", each with a count.
  - Rows: coloured round icon + title + time range "8.00 → 8.30" + a round checkbox at the end.
  - **Current task timer**: a big ring countdown (purple arc), the task name in serif, "13.00 · Starts in 01:29 hours", "05:00", and "Start now".
  - Week strip (M T **W** T F) with the current day boxed.
  - On completing a row: a small purple **particle burst**.
  - Stats card: "1200 COMPLETED" with a progress bar; streak flowers.
Navigation & conversion: "Try Tiimo for free"; award marquee.
Hero layout: centred headline + phone fan.
Motion:
  - Level: 2–3
  - Scroll: **scroll-linked text colour fill** (headline goes grey → black as it enters); fade-ups; logo marquee
  - Moving parts: completion confetti in product shots; marquee
  - Transitions & loaders: none
  - 3D/WebGL: none
  - Tempo & easing: soft, slow
  - Detected tech: Webflow; no GSAP/Lottie detected
Signature moment: the ring countdown for "what I'm doing now". It removes the "where am I in the day" anxiety.
Steal: **a ring for "now" progress** (and TAU's ring segments already exist for it); **group the day into parts with counts**; a friendly serif for the day name.
Avoid: lavender + grain (now a planner cliché), 3D emoji icons (the brief says no emoji-as-icons), and confetti as a default (keep it tiny).

### 10. Teenage Engineering: https://teenage.engineering (inner: /products/op-1)
Feeling in 3 words: witty, technical, tactile.
Typography: custom **te-20** at weights 100/300 (ultra-light), with Unicode / TechnoType fallbacks; tiny 3-line sub-links under each nav word.
  On the OP-1 screen: **huge thin numerals ("12", "48") with small rotated labels ("DELAY", "FEEDBACK")** in the knob colours.
Color: black site (`#000`, text `#F1F2F2`); products in warm grey with **colour-coded encoders (blue, orange, white, red/green)**. The screen is black with cyan, orange and red line art.
Imagery: studio product renders; line-drawn pictograms as nav icons (four-leaf clover = products, box = store, frame = latest).
Layout & grid: a nav row of pictogram + word + 3 micro links; then one product render per screen.
Product UI patterns: the OP-1 screen shows a **tick-mark scale on the edge, a segmented level meter (red→white blocks), a dial with a needle**, and colour = which knob controls what.
Navigation & conversion: products / store / latest / finder.
Hero layout: full-screen product render on black.
Motion:
  - Level: 2
  - Scroll: the product render scrolls past like a long object; image swaps
  - Moving parts: few
  - Transitions & loaders: content fades in after load
  - 3D/WebGL: none (pre-rendered)
  - Tempo & easing: calm
  - Detected tech: no libraries; `prefers-reduced-motion` CSS present
Signature moment: the OP-1 display, where colour-coded labels map 1:1 to physical knobs.
Steal: **colour = mapping** (each course colour always means that course, like an encoder colour); **thin big numerals + tiny labels**; segmented meters for load; pictogram nav icons drawn with one line weight.
Avoid: the ultra-light weights for body text (unreadable in Hebrew at small sizes), and making it look like a synth.

---

## Practical Hebrew/RTL findings (from testing in the browser)
* **Time ranges flip under bidi.** In an RTL paragraph, "10:00–11:50" rendered visually as "11:50–10:00" (the en dash is bidi-neutral). Decide once:
  wrap every time range in `<bdi dir="ltr">` (or `unicode-bidi: isolate; direction: ltr`) so it always reads 10:00–11:50, the way Israeli timetables print it.
* Hebrew has no capitals, so **the uppercase letter-spaced eyebrow doesn't exist**; and letter-spacing harms Hebrew. Build hierarchy with size, weight and colour.
* Hebrew needs more leading than Latin: 1.5–1.6 for body, ~1.15–1.2 for big display (Pepper goes to 0.76 at 200px, which works only for 1–2 words).
* Mirror direction-bearing UI: progress fills start at the right, "next" arrows point left, the start-edge colour bar sits on the right, and the week grid runs Sunday at the right → Thursday/Friday at the left.
  Digits and times stay LTR inside.
* `Intl.DateTimeFormat('he-IL')` gives "יום ג׳" and "4 בנובמבר". Use the geresh forms for short days (א׳–ו׳, ש׳).

---

## Synthesis

### 1. Category conventions (7+ of 10 do it, so users expect it)
* **Light theme by default with a dark theme available** (Things, Notion Calendar, Todoist and Tiimo show or ship dark UIs; Things' site carries `prefers-color-scheme: dark` CSS; 5 of the 9 sites checked (Things, Todoist, Notion, Pepper, Teenage Engineering) carry `prefers-reduced-motion` CSS).
* **Round checkboxes** and one-line task rows: title + one quiet meta line (Todoist, Things, Tiimo, Amie, Motion).
* **One colour per list, calendar or project, shown as a small mark** (dot, bar, ring, icon), not as a full card fill (Todoist, Things, Notion Calendar, Motion, TE).
* **A "now" signal**: a now line, a countdown or a ring (Notion Calendar, Tiimo, Motion, Things' calendar box).
* **Today = time summary + task list**; Upcoming and week are separate views (Things, Todoist, Tiimo, Notion, Motion).
* Neutral grotesk sans for UI; big spacing; sentence case.
* Product shown in device frames on the marketing page (not relevant to the app itself).

### 2. Category clichés (avoid)
* **Inter / system sans everywhere** (Notion, Motion, Amie) and **Heebo/Assistant/Rubik** on Hebrew sites.
* **Purple/lavender + grain** (Tiimo, Motion CTA, monday), **pink→blue gradient words** (Motion).
* Pastel rainbow event blocks with every hue at once (Notion Calendar).
* 3D emoji icons (Tiimo), confetti on every check, streak flowers.
* Award laurels, "#1 Product of the Day" pills, logo strips, star ratings (Todoist, Amie, Motion, Tiimo).
* University clichés: navy + gold, crests, campus-lawn stock photos, dense news masonry (TAU's own site).
* "EE theme" clichés: glowing green-on-black PCBs, neon circuit backgrounds, Matrix-style code. All are the opposite of calm.

### 3. Gap / opportunity
* **None of the references is Hebrew-native.** Pepper is the only RTL reference, and none of the productivity apps handle RTL, Hebrew numerals in time ranges, or he-IL dates.
* **No one shows the academic week as one picture**: fixed classes (with lecturer + room) + flexible homework sessions + deadlines + exam countdowns. Motion comes closest but is a black box.
* **"Understandable" planning is unclaimed.** Amie's dashed wire hints at it. A planner that **shows why** each session sits where it does (a trace from session to deadline) would be distinctive and fits the client's word "understandable".
* **TAU's own graphic language (rings, dot matrices, ●●●) is unused in any student tool**, and it overlaps naturally with EE imagery (gauges, LED matrices, vias). This lets us be "a little TAU + a little EE" without a logo and without a circuit-board cliché.

### 4. Motion inventory (ranked for level 2, calm)
| Rank | Moment | Seen on | Tech there | Our adaptation |
|---|---|---|---|---|
| 1 | Task row **expands in place** into a detail card | Things | CSS/video demo | Tap a homework or class → the row grows into a card (height via grid-rows 0fr→1fr, or a View Transition); 220–280ms, ease-out |
| 2 | **Re-plan reflow**: blocks glide to their new slots after a change | Motion | video | FLIP on planner sessions when the plan is recomputed (transform only, 300ms, `cubic-bezier(.2,.7,.2,1)`) |
| 3 | **Wire from task to slot** | Amie | animated SVG/CSS | Circuit-trace path draws (`stroke-dashoffset`) from a session to its deadline node on tap/hover; 400ms; static under reduced motion |
| 4 | **Ring progress for "now"** | Tiimo, TAU ring segments | app UI | TAU-style ring segment fills across the current class or session; updates each minute (no continuous animation) |
| 5 | **Now line + countdown phrase** ("עוד 45 דק׳") | Notion Calendar | static UI, live data | A now line in the week grid with a gutter time label; "next" card reads "בעוד 45 דק׳ · וולפסון 206" |
| 6 | **Checkbox ring fills** in the course colour | Todoist | CSS | Ring → filled dot + check stroke draw, 180ms; a tiny 3-dot (●●●) spark instead of confetti |
| 7 | **Segmented meter steps up** | TE OP-1 screen, Pepper budget bar | static/CSS | Weekly load meter fills segment by segment (stepped, 40ms per segment) when the screen opens |
| 8 | Accordion with tinted active item | Todoist features | CSS | Study-plan exam sections open with a tint change |
| – | Scroll-linked text fill, logo marquee, perspective un-tilt | Tiimo, Things | CSS/Webflow | **Not used.** Marketing-page motion; wrong for a daily-use app |

All of these use transform, opacity and stroke-dashoffset only, and each has an instant fallback under `prefers-reduced-motion: reduce`. No GSAP/Lenis needed:
the references themselves ship almost no animation libraries (only monday.com's English site loads GSAP), which confirms that level 2 is CSS-native.

### 5. Name check
"Moodle Organizer" is a working name for a personal tool. "Moodle" is a registered trademark of Moodle Pty Ltd. Fine for private use, but if the app is ever shared publicly, avoid "Moodle" in the
product name (e.g. a Hebrew name such as "יומן סמסטר" or "מה עכשיו"). Flag only; no action needed now.

---

## Hebrew type (Google Fonts, verified 2026-11-04)

Verified against Google Fonts' live metadata (`hebrew` subset) and measured in the browser for tabular figures. "Default digits" means without
`font-variant-numeric`; "tnum" means `tabular-nums` produces equal-width digits.

| Family | Category | Weights on Google Fonts | Default digits | tnum | Point of view |
|---|---|---|---|---|---|
| **IBM Plex Sans Hebrew** | Sans | 100, 200, 300, 400, 500, 600, 700 (static) | tabular | yes | Engineered and clear; slightly squarish curves read "technical but humane". Times align without extra CSS. **Best fit for the EE/technical seasoning as the UI face.** |
| **Miriam Libre** | Sans | 400–700 (variable wght) | proportional | yes | A libre take on Miriam, the long-standing Hebrew system face familiar from Israeli documents. Geometric, open, calm. **Strong "friendly + smart + comfortable" UI or heading face**, with a familiar academic accent. |
| **Noto Sans Hebrew** | Sans | 100–900 (variable wght) + width 62.5–100 | tabular | yes | The neutral workhorse. Its **width axis** is unique: condensed numerals for the dense week grid on a phone. Risk: generic if used alone. |
| **Lunasima** | Sans | 400, 700 | tabular | yes | Soft, open humanist shapes; warm without being childish. A "comfortable" body alternative; only two weights. |
| **Varela Round** | Sans (rounded) | 400 only | tabular | yes | The friendliest of the readable faces; one weight limits hierarchy. Use for short labels or the day name only. |
| **Frank Ruhl Libre** | Serif | 300–900 (variable wght) | proportional | yes | Classic Israeli book/newspaper serif; academic gravitas. Great for a **date headline** ("יום ג׳, 4 בנובמבר") or course titles in Materials; echoes TAU's use of a serif (Aleo) for headlines. |
| **Handjet** | Display | 100–900 + element-shape (ELSH 0–16) and grouping (ELGR 1–2) axes | tabular | yes | Modular "element" letters that look like an LED/dot-matrix panel; slashed zero. **EE seasoning for the "now" clock and countdown only** (2–4 places in the UI), never for text. |
| Fredoka | Sans (rounded) | 300–700 + width 75–125 | proportional | **no** | Friendly, but no tabular figures: avoid for times. |
| Secular One / Suez One | Sans / Serif display | 400 only | proportional | no | Heavy single-weight display; too loud for calm. |
| Karantina | Display (condensed) | 300, 400, 700 | proportional | no | Poster face; not for UI. |
| Bona Nova | Serif | 400, 700 | proportional (old-style looking) | yes | Elegant, but its old-style digits rendered "11:50" with descending figures. Not for times. |
| Google Sans | Sans | 400–700 (+ GRAD, opsz) | proportional | yes | Now on Google Fonts with Hebrew; reads as "Google product", so it is generic. |
| Cascadia Mono | Mono | 200–700 | tabular | yes | Hebrew in a monospace grid looks awkward (wide gaps). Not recommended. |
| Heebo / Assistant / Rubik | Sans | — | — | — | Excluded by the brief's anti-generic rule (Assistant also lacks tnum). |

Recommendations:
* **Friendly + smart + comfortable:** **Miriam Libre** (UI and headings) or **Lunasima** (body), with **Varela Round** as an accent for the day name.
* **EE / technical seasoning:** **IBM Plex Sans Hebrew** (UI, tabular by default) and **Handjet** (now-clock numerals only).
  **Noto Sans Hebrew** is the utility pick for a condensed week grid.
* **Academic / TAU gravitas:** **Frank Ruhl Libre** for one display role (date headline), the Hebrew counterpart to TAU's Aleo headlines.
* Load at most 2 families (≤ 5 files) with `display=swap`. Set `font-variant-numeric: tabular-nums` on every time, date and count.

---

## EE motifs (subtle, usable in UI)

| # | Motif | How to use it in the UI | How to keep it subtle | Informed by |
|---|---|---|---|---|
| 1 | **Circuit-trace dividers and connectors** | Section dividers that run straight, turn 45° and end in a small via (open circle). A trace connects a planned session to its deadline node | 1px, `--line` colour at ~40% contrast; only the tapped/selected trace turns cyan. At most one visible trace per card | Amie (wire to slot), TAU dot-and-line graphics |
| 2 | **Resistor colour code as course colours** | 7 courses → black, brown, red, orange, yellow, green, blue, violet, grey (skip white/gold). Shown as a **start-edge band** on class blocks and a checkbox ring, never as full fills | WCAG-adjusted pairs, e.g. light (on white): black `#3D4A52` 9.1, brown `#8A5A3B` 5.8, red `#C8423B` 4.9, orange `#C45F00` 4.2, yellow `#A07800` 4.1, green `#2F8A4C` 4.3, blue `#0077B6` 4.9, violet `#7B4FC4` 5.6, grey `#6B7378` 4.8. Dark (on `#10181D`): `#9AA7AE`, `#C9A07E`, `#F08A80`, `#F5A35C`, `#F2CF4A`, `#6FD08F`, `#5CC4F2`, `#B79AF0`, `#A9B1B6` (all ≥ 7). Bands and rings need ≥ 3:1; course-name text uses the main ink, not the course colour. Option: a 3-band mini resistor as the course "swatch" in Settings only | Todoist priority rings, Notion start-edge bars, TE colour = mapping |
| 3 | **LED status dots** | One 8px dot per item: on track (green), tight (amber), late (red), synced/live (cyan). The "now" class gets a softly glowing cyan LED | No pulse except the single "now" LED (opacity 0.6↔1 over 2.4s, off under reduced motion). Always paired with a text label (never colour alone) | TE screens, TAU cyan dots |
| 4 | **Schematic grid paper** | A faint 8px dot grid (TAU dot matrix) or square grid behind the timetable and empty states | 4–6% opacity in light mode, 6–8% in dark; never behind body text blocks; off in high-contrast mode | TAU dot-matrix graphic language, engineering paper |
| 5 | **Junction dots on timelines** | The Today timeline is a vertical trace with a filled junction dot per class and an open via per planned session; deadlines are a "ground" symbol-like tick | Dots 6–8px; the trace is a hairline; only the now dot uses cyan | TAU ●●● triplet, PCB vias, Things' calendar box |
| 6 | **Gauge / ring segments** | Current class progress as a ring arc; exam prep % as a 3/4 gauge; study-plan completion | Thick but short arcs, cyan on grey track; no needle animation, updates per minute | TAU ring segments, Tiimo timer, OP-1 dial |
| 7 | **Segmented LED bar meters** | This week's planned hours vs. available, per course workload | 10–12 segments, rounded 2px, grey until lit; the label and number carry the meaning | TE OP-1 level meter, Pepper budget bar |
| 8 | **Sine / oscilloscope line** | A single low-amplitude sine as the empty-state illustration ("אין משימות היום", a flat-line pun) or a loading line that phases | Thin stroke, one cycle; animation only while loading, static otherwise | Oscilloscope traces; TE line art |

The **●●● triplet** (cyan, black, grey) as a section bullet is the TAU nod. Use it in 2–3 headers at most (e.g. "●●● היום", "●●● להגשה").

---

## Three style directions

All three serve *smart · organized · understandable · comfortable · friendly*, use light + dark themes with a "follow system" default,
season with a little EE + TAU, and stay at **motion level 2 (calm)**. They differ in type, palette, composition and motion.

### Direction A: "טבעות" (Rings), TAU-graphic calm
**Draws on:** TAU brand guide (circles, ring segments, ●●●, cyan/black/grey), Tiimo (ring for now, day parts), Things (calendar summary on top of Today), Notion Calendar (now line, faded past).
**Palette (anchored in TAU):**
* Light: paper `#FFFFFF`, surface `#F3F4F5`, panel = TAU grey `#E1E2E3`, ink = TAU black `#081D27`, secondary ink `#4A5A63`, cyan fill `#00C0F3` (rings and large shapes only), cyan-for-text `#007594` (5.3:1).
* Dark: bg `#081D27` (TAU black), surface `#0F2733`, ink `#E1E2E3`, cyan `#00C0F3` (8:1 on bg) as both fill and text.
* Course colours: resistor bands (motif 2) on the start edge.
**Type:** Miriam Libre (UI, 400/600/700) + Frank Ruhl Libre 500 for the date headline. Tabular numerals on.
**Today: phone.** The top is a "now" card: a large TAU-style **ring segment** (cyan arc on grey track) around the remaining minutes, with course, room and lecturer inside the card ("מעגלים ומערכות ליניאריות · וולפסון 206 · ד״ר …").
Below it, "●●● הבא" shows the next class with a countdown phrase, then "●●● להגשה" with due items as rows with resistor-coloured check rings, then planned sessions grouped by part of day (בוקר / צהריים / ערב).
**Today: desktop.** Two columns: the start side (right) has the now ring + next + due; the end side (left) has the day's timeline as a vertical list of circles (classes = filled, sessions = rings).
**Timetable.** Phone: a day-pager with circular day pucks (א׳–ה׳) on top; the selected day is a filled cyan circle. Desktop: a Sunday-first week grid; blocks are white cards with a start-edge course band;
past blocks fade; a cyan now line with a time label. A quarter-arc cut-out graphic sits in the empty corner of the grid (TAU banner motif).
**Motion moments:** the ring draws in on open (500ms) and then updates per minute; row expand-in-place; the ●●● dots fade in sequence as the loading state; the check ring fills.
**Signature moment:** **the TAU ring clock.** The current class or session is an arc that fills across its duration, so "where am I in the day" reads at a glance in TAU's own shape language.

### Direction B: "שרטוט" (Schematic), understandable planning on graph paper
**Draws on:** Amie (task wired to slot), Motion (fixed vs. planned, re-plan reflow), TAU dot matrix, Teenage Engineering (line pictograms), Todoist (colour on the control).
**Palette (anchored in TAU):**
* Light: cool paper `#F7F9FA` (deliberately cool, not cream) with a **cyan dot grid at 5%**; ink `#081D27`; traces `#9FB3BD`; active trace and links `#007594`; TAU cyan `#00C0F3` for "now" and the live junction.
* Dark ("blueprint"): `#0B1A22` with a cyan grid at 7%, ink `#DDE6EA`, traces `#3E5866`, active `#00C0F3`.
* Course colours: resistor code, shown as 3px bands and junction-dot fills.
**Type:** IBM Plex Sans Hebrew (UI 400/500/600, tabular by default) + Handjet for the now clock and countdowns only (ELSH ~2, weight 400).
**Today: phone.** A single vertical **trace timeline** along the start (right) edge: each class is a junction dot with a card beside it (time · course · room · lecturer).
Planned homework sessions are open vias with dashed cards. Due items sit as nodes at the bottom of the trace with their deadline time in Handjet. A sticky header shows the Handjet clock "10:42" and "הבא: 11:00 · שרת 001".
**Today: desktop.** The trace timeline is in the centre; on the end side (left), a "deadlines rail" lists what's due. **Selecting a session draws a trace across to the deadline it serves**, with a one-line reason ("כי ההגשה ביום ה׳ ויש לך 3 שעות פנויות ביום ג׳").
**Timetable.** The grid is graph paper. Classes are solid tinted blocks with a resistor band; planned sessions are dashed-outline blocks (fixed vs. flexible, from Motion). Phone: a 3-day horizontal pager with a condensed header; desktop: the full week.
The now line is a cyan trace with a junction dot at the gutter.
**Motion moments:** trace draw-in when a plan is computed (stroke-dashoffset, 400ms); FLIP reflow when the plan changes; junction "now" dot glow; dashed outline → solid when a session is marked done.
**Signature moment:** **"why is this here?" wire.** Tap any planned session and a circuit trace draws to its deadline node with the reason. This turns the planner from a black box into an explanation, the most *understandable* option.

### Direction C: "לוח בקרה" (Soft panel), friendly instrument
**Draws on:** Teenage Engineering (OP-1 screen, colour = mapping, segmented meters, pictograms), Pepper (big Hebrew numerals with quiet secondary parts, budget bar), Todoist (check rings), Tiimo (gentle tone, dark timer screen).
**Palette:** one TAU anchor plus status LEDs, with dark mode as the hero.
* Light: warm-neutral grey surfaces `#EEF0F1` / modules `#FFFFFF` with soft 1px borders; ink `#111619`; TAU cyan as the single "LED" accent (`#007594` for text).
* Dark: device black `#0E1418`, modules `#172027`, ink `#EEF2F4`, cyan `#00C0F3` LEDs.
* Status LEDs: on track `#2F8A4C` / `#6FD08F`, tight `#C45F00` / `#F5A35C`, late `#C8423B` / `#F08A80` (light/dark). Course colours: resistor code on knob-like dots.
**Type:** Noto Sans Hebrew variable (UI at 400/600; **width 75 for the dense week grid**) + big thin numerals (Noto Sans Hebrew 200 or IBM Plex Sans Hebrew 200) for times, à la OP-1. Small labels in 600 at 12–13px (no uppercase in Hebrew, so weight carries the label).
**Today: phone.** A stack of rounded "modules" like the keys of an instrument (≥ 56px tap targets):
"עכשיו" (big thin "10:00–11:50", course, room, lecturer, cyan LED), "הבא" (countdown), "להגשה" (rows with status LEDs), and a **weekly load meter** (12 segments: planned hours vs. free hours).
**Today: desktop.** The modules sit in an asymmetric grid: a wide "now" module, a tall "due" module and small square modules for exam countdowns ("12 ימים · הסתברות"), like OP-1 keys.
**Timetable.** Phone: the day list in condensed width with big thin start times on the start side. Desktop: a compact week grid; block = module with course knob-dot + LED for status; the now line is a thin cyan rule with a small "screen" label.
**Motion moments:** module press = 0.98 scale + shadow drop (100ms); LEDs fade on (200ms); the load meter steps up segment by segment; the theme toggle is a small physical-looking switch that slides.
**Signature moment:** **the week load meter.** A segmented LED bar that shows at a glance whether this week's homework fits the free hours (green segments → amber when tight), with "פנוי: 6 ש׳" in big thin numerals.
Friendly through rounded modules and plain-spoken copy, technical through the meter.

### How the three differ
| | A · Rings | B · Schematic | C · Soft panel |
|---|---|---|---|
| Type | Miriam Libre + Frank Ruhl Libre | IBM Plex Sans Hebrew + Handjet | Noto Sans Hebrew (width axis) + thin numerals |
| Palette lead | TAU cyan rings on white / TAU black | Cool graph paper / blueprint, cyan traces | Neutral modules, cyan LED + status LEDs, dark-first |
| Composition | Card stack with one big ring | Vertical trace timeline + deadline rail | Modular key grid |
| EE seasoning | Gauge ring, ●●● | Traces, vias, grid paper, dashed planned blocks | LEDs, segmented meter, thin readout numerals |
| TAU seasoning | Strongest (rings, arcs, ●●●, palette) | Dot grid, palette | Palette only + ●●● |
| Signature | Ring clock for "now" | "Why is this here?" wire | Week load meter |
| Motion | Ring draw, expand in place | Trace draw, FLIP re-plan | Press, LED fade, stepped meter |

### Sources
* TAU International Brand Guidelines 2021 (PDF): https://international.tau.ac.il/sites/english.register.tau.ac.il/files/media_server/TAU%20international/Brand%20Kit/TAUi-Style-guide-2021-pdf.pdf
* Google Fonts metadata: https://fonts.google.com/metadata/fonts (hebrew subset)
* All 10 site URLs are in the table at the top.
