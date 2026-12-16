# Market research, round 2: 10 references for an Apple-clean, mobile-first "מעגל"

Back to [round-2 brief](../brief.md) · [round-2 architecture](../architecture.md) · round 1 research: [../../research/inspiration.md](../../research/inspiration.md) · [main](../../../main.md)

Date: 2026-11-05. Protocol: `building-client-websites/references/research-protocol.md`, adapted from websites to **app product UIs**.
The "hero" field is the app's **home/Today screen layout**, and "conversion path" is **how many taps it takes to reach the answer**.
Round 1 is not repeated here. Things 3 was in round 1 too; this time I studied only its iPhone Today screen.

**Context that changed since the brief was written.** iOS 27 shipped in September 2026. It keeps the iOS 26 Liquid Glass language and adds a user
**"glassiness" slider** (WWDC, 2026-06-08). The HIG tab-bar page was updated on 2026-06-08 and the sheets page on 2026-03-24. So
"iOS 26 conventions" in the brief means "the Liquid Glass era", which is still current. One consequence: users can now make glass more
frosted, and our web glass must still read well when it is frosted.

## The 10 references and how each was studied

| # | Reference | URL(s) | Method |
|---|---|---|---|
| 1 | Apple HIG: Liquid Glass, materials, tab bars, sheets, typography, motion, RTL + Newsroom iOS 26 | https://developer.apple.com/design/human-interface-guidelines/materials · …/tab-bars · …/sheets · …/typography · …/motion · …/right-to-left · https://www.apple.com/newsroom/2025/06/apple-elevates-the-iphone-experience-with-ios-26/ · https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/ | Chrome (claude-in-chrome): page text, a zoomed screenshot of the HIG iOS tab-bar art, and the type-size tables read from the DOM. The second newsroom page was read with WebFetch. HIG colour values came from Apple's docs JSON (`/tutorials/data/design/human-interface-guidelines/color.json`) |
| 2 | Apple Calendar + Reminders (iOS 26) | https://apps.apple.com/us/app/reminders/id1108187841 · https://apps.apple.com/us/app/calendar/id1108185179 | Chrome: official App Store screenshots, zoomed |
| 3 | Apple Fitness / Health / Weather | https://apps.apple.com/us/app/fitness/id1208224953 · https://apps.apple.com/us/app/health/id1242545199 · https://apps.apple.com/us/app/weather/id1069513131 | Chrome: official App Store screenshots, zoomed |
| 4 | Things 3 | https://culturedcode.com/things/ | Chrome: product page with the iPhone + Mac mockups, plus a stack check (JS) |
| 5 | Fantastical | https://flexibits.com/fantastical · https://apps.apple.com/us/app/fantastical-calendar-tasks/id718043190 | Chrome: the marketing page (little product UI on it), so the App Store screenshots were the main source |
| 6 | Structured | https://structured.app · https://apps.apple.com/us/app/structured-daily-planner/id1499198946 | Chrome: homepage scrolled through the scroll-linked iPad timeline demo, stack check, App Store screenshots |
| 7 | Flighty | https://flighty.com | Chrome: homepage scrolled, cookie banner **rejected**, stack check. Design intent from Apple's "Behind the Design" coverage (via search) |
| 8 | Apple in Hebrew | https://apps.apple.com/il/app/reminders/id1108187841?l=he · https://support.apple.com/he-il/guide/iphone/welcome/ios · HIG Right-to-left · local SF Hebrew font files | Chrome: Apple's own he-IL RTL web UI, with the computed font stacks read from the DOM. The SF Hebrew font files on this Mac were inspected with fontTools, and a canvas font-fallback test was run. **Swap note:** `apple.com/il/ios/ios-26/` returns 404 (apple.com/il is English-only), and the Hebrew iPhone User Guide uses English-UI artwork, so **no first-party screenshot of iOS UI in Hebrew exists publicly**. The HIG RTL page uses abstract diagrams |
| 9 | bit (Bank Hapoalim), the Israeli pick | https://apps.apple.com/il/app/bit/id1182007739?l=he | Chrome: Hebrew App Store screenshots, zoomed. Also compared: Moovit (https://apps.apple.com/il/app/id498477945?l=he) and Wolt (https://apps.apple.com/il/app/id943905271?l=he) |
| 10 | Linear Mobile (wildcard) | https://linear.app/mobile | Chrome: page scrolled, stack check, easing curves read from the CSS. Linear was chosen over Craft and Arc Search because its page shows real iOS sheets and gestures and ships an iOS-sheet easing curve. Craft and Arc were not opened |

Why bit (Israel): it is the only Israeli app among those checked whose current screenshots show a **native-feeling Hebrew iOS UI with real typographic
contrast**: one huge number, a short question as the headline, round actions, and a clean RTL list. Moovit's screenshots are dense map UIs with blue
promo pills. Wolt's are food photography with almost no UI. Lemonade's App Store page is English-first (not opened).

---

## Per-reference notes

### 1. Apple HIG + Newsroom: Liquid Glass era
Feeling in 3 words: layered · quiet · alive
Typography: SF Pro / **SF Hebrew** (the HIG lists SF Hebrew and **SF Hebrew Rounded** as system variants). Dynamic Type "Large (default)" table read from the HIG page:
Large Title 34/41 · Title 1 28/34 · Title 2 22/28 · Title 3 20/25 · Headline 17/22 semibold · Body 17/22 · Callout 16/21 · Subhead 15/20 · Footnote 13/18 · Caption 1 12/16 · Caption 2 11/13. The iOS default size is 17pt and the minimum 11pt.
Color: the new iOS 26 "unified" system colours (exact values from the HIG colour JSON, light/dark): red #FF383C/#FF4245 · orange #FF8D28/#FF9230 · yellow #FFCC00/#FFD600 · green #34C759/#30D158 · mint #00C8B3/#00DAC3 · teal #00C3D0/#00D2E0 · cyan #00C0E8/#3CD3FE · blue #0088FF/#0091FF · indigo #6155F5/#6D7CFF · purple #CB30E0/#DB34F2 · pink #FF2D55/#FF375F · brown #AC7F5E/#B78A66. Increased-contrast blue: #1E6EF4/#5CB8FF. Grays: gray6 #F2F2F7/#1C1C1E, gray5 #E5E5EA/#2C2C2E, gray4 #D1D1D6/#3A3A3C, gray3 #C7C7CC/#48484A, gray2 #AEAEB2/#636366, gray #8E8E93.
Imagery: none. The content is the image.
Layout & grid: two layers. **Content layer** (lists, cards; standard materials) and a **functional layer** of Liquid Glass (tab bars, toolbars, sidebars) floating above it. HIG: "Don't use Liquid Glass in the content layer" and "Use Liquid Glass effects sparingly". Controls are "concentric with the rounded corners of modern hardware" (Newsroom).
Navigation: the tab bar "floats above content at the bottom of the screen". In the HIG art, the selected tab sits in a **glass bubble** and Search is a separate circle at the trailing end. Tab bars "dynamically shrink when users are browsing… then expand when they scroll back up" (Newsroom). Badges are for critical info only. Labels are single words, icons filled.
Home layout: n/a (guidelines).
Motion:
  - Level: 2 (refined, physical)
  - Scroll: tab bar minimises on scroll down and expands on scroll up. The **scroll edge effect** blurs and fades content under bars
  - Moving parts: glass reacts to touch "with greater emphasis… a more subdued effect when… trackpad" (HIG Motion). Controls "morph" to show more options
  - Transitions: sheets with detents (medium ≈ half, large = full), a grabber that also cycles detents on tap, swipe-down to dismiss
  - Tempo & easing: SwiftUI springs. `smooth` / `snappy` / `bouncy` all default to `duration: 0.5`. `snappy` has base bounce 0.15 (Apple docs). `spring()` defaults to duration 0.5, bounce 0. `interactiveSpring` is duration 0.15 with blendDuration 0.25
  - HIG Motion rules: "brevity and precision", "avoid adding motion to UI interactions that occur frequently", "Let people cancel motion", "Make motion optional"
Signature moment: the glass tab bar collapsing into a small capsule while you read, and blooming back when you scroll up.
Steal: **two layers.** Glass only on the bars. Everything else is quiet, opaque grouped content. Glass earns attention because it is rare.
Avoid: glass on cards or list rows (the HIG says not to), and the clear glass variant over plain backgrounds (it needs rich media behind it).

### 2. Apple Reminders + Calendar (iOS 26)
Feeling in 3 words: tidy · calm · obvious
Typography: large title **in the list's tint colour** ("Today" in blue, "Groceries" in green), bold 34. Section headers ("Morning", "Afternoon") are grey ~15pt semibold, sentence case. Rows: title 17 regular + **one** grey meta line ~15 ("Reminders 9:40 AM"), with exceptions in red ("9:00 AM ↻ Daily").
Color: white page, grey secondary text, one tint per list. Calendar's App Store art uses Calendar red. Event blocks use a pastel tint of the calendar colour with a solid leading bar.
Imagery: none (emoji inside user content only).
Layout & grid: Reminders Today: rows with a **hollow circle** check, a dashed empty circle at the end of each section for quick-add, and full-width hairline separators between sections. The **New Reminder sheet** has a close **X in a glass circle** at the leading edge and a **filled blue ✓ circle** at the trailing edge, a centred title, and grouped inset sections with large corner radii (measured ≈ 24–26pt) at ≈ 16–20pt side insets. Rows hold icon + label + switch. Single-line rows are ≈ 50–52pt tall and two-line rows ≈ 60pt (measured from screenshots, ±2pt). Separators start **after the icon**. A footnote under the group reads "Mark this reminder as urgent to set an alarm." Calendar Day: a week strip (S–S) with the selected day as a **black filled circle**, the full date centred ("Wednesday – Apr 1, 2026"), all-day chips on top, then the hour grid. Top-bar actions are grouped in **one glass capsule** (… and search) next to a separate back circle.
Navigation & path: Today → 0 taps. Detail → 1 tap, which opens a sheet.
Home layout: large title → sections by time of day → rows.
Motion: (from the screenshots + iOS behaviour) checkbox fill then the row slides out; sheet rises with a spring; the parent view is pushed back (visible behind the sheet's top edge).
Signature moment: the Urgent alarm, a full-screen black page with a huge thin "9:00". Big numbers are kept for moments that matter.
Steal: **time-of-day sections** ("בבוקר / אחר הצהריים / בערב") instead of headers per class, and the **sheet with X + ✓ glass circles**.
Avoid: emoji in rows; tinting the large title with a different colour on every screen (that would be our 5 tabs × 5 colours).

### 3. Apple Fitness / Health / Weather
Feeling in 3 words: confident · glanceable · physical
Typography: **big numbers in SF Rounded**, coloured (Fitness: "665/750 CAL" red, "13,818" blue), each with a small caps unit. Weather: one **huge thin numeral** ("61°", light weight, ~90pt) over a small condition line. Health: a number with its unit in a smaller grey ("1,367 steps", "High · 94 points"), and **sentence summaries** ("In the 3 minutes after your last walk, your heart rate went down by 33 beats per minute.").
Color: Fitness is true black #000 with #1C1C1E cards and neon category colours. Health has a soft colour wash behind the large title, then a grey grouped background with white cards. Each card is headed by a coloured category label with an icon and a grey timestamp + chevron. Weather uses sky imagery as the content.
Imagery: data viz (bars, rings, scatter) inside cards; the weather sky.
Layout & grid: **one full-width card per metric** (Health) or **2-up cards** (Fitness step count / distance). Cards have one big number + one mini chart. Weather's hourly row starts with **"Now"** as its first column.
Navigation & path: Summary → tap a card → a full detail page with a back circle.
Home layout: large title "Summary" + "Pinned" section → stacked cards.
Motion: Fitness rings draw in. Weather's background animates with the conditions. Cards push into detail. Numbers update in place (SwiftUI `numericText` content transition).
Signature moment: Weather's "Now · 61°": the present gets the biggest type on the screen.
Steal: **one number per card, the unit small, the label coloured**, and "Now" as the first column of any time row.
Avoid: neon on black for a study app (it reads as fitness), gradient sky washes everywhere (Weather earns its sky; we don't).

### 4. Things 3: https://culturedcode.com/things/
Feeling in 3 words: crafted · light · humane
Typography: system font on the site (`ui-sans-serif, -apple-system, system-ui`). In the app: a bold title with a coloured glyph ("★ Today"), 15–17 rows, and a tiny grey project name under the title.
Color: almost white, with blue as the only accent (the Magic Plus button). Coloured list glyphs (yellow star, pink calendar, teal stack).
Imagery: crisp app-icon-like glyphs only.
Layout & grid: iPhone Today shows a **grey inset box listing today's calendar events** ("7:00 AM Hit the gym…") above the to-dos, then a **"This Evening" (☾) section**. Rows: a square-ish checkbox + title + one grey line. The floating blue **Magic Plus** button can be dragged into the list to insert at a position.
Navigation & path: 0 taps to today's list. Tapping a to-do **expands it in place** into a card.
Motion: Level 2. Rows expand in place, the Magic Plus drag-to-insert, and a checkbox fill. Stack: no GSAP/Lenis/Three; one video; `prefers-reduced-motion` CSS present.
Signature moment: the to-do that opens in place into a white card, with no navigation.
Steal: **events box above tasks** (classes as a compact block on top, the plan below), and an **evening section** for homework sessions.
Avoid: Things' square checkboxes (round is the iOS convention); a floating "+" on top of a floating tab bar (two floating layers fight).

### 5. Fantastical
Feeling in 3 words: dense · clever · polished
Typography: month name bold + **year in red** ("September 2025"). List day headers in small caps blue ("TODAY 9/15/25") with the weather at the end of the line. Event rows: coloured dot + grey time range + bold title + grey location.
Color: dark or light, with red as the brand. Calendar colours appear as dots, never as fills, in the list.
Imagery: marketing only (floating 3D app-icon tiles, an App Store award badge: not for us).
Layout & grid: the **DayTicker**, a horizontal day strip with event bars/dots per day, sits above an **infinite agenda list**. Pulling the ticker down expands it into a month. A floating "Join" pill appears on online events.
Navigation & path: 0 taps to the next event. Natural-language add.
Motion: the ticker scrolls horizontally in sync with the list and expands to a month with a spring.
Signature moment: the DayTicker and the list scroll as one.
Steal: a **Sun–Fri ticker above the day's list** for the timetable (6 days, Hebrew letters א׳–ו׳), with the selected day as a filled circle like Calendar's.
Avoid: Fantastical's density (3 metas per row), red year accents, and award badges.

### 6. Structured: https://structured.app
Feeling in 3 words: visual · rhythmic · friendly
Typography: site in Inter, with weight contrast in the hero ("your all in one" light 300 / "**focus timer**" bold, with the last word rotating). In the app: date headline "7. October **2025**" with the year in the tint colour, and time ranges in small grey ("8:15 – 8:45 AM (30 min)").
Color: each word state recolours the whole page background (coral, then pink). In the app, each task colour fills its **icon capsule**.
Imagery: hand-drawn notebook and ruler illustrations (marketing).
Layout & grid: **a vertical timeline spine**. Each item is an icon in a **capsule whose height is proportional to its duration**, the time labels sit in the leading gutter, and a **hollow check circle** sits at the trailing edge. The current item's capsule is **partially filled** with "19 min remaining", and a "9:41" now marker sits in the gutter. Gaps show as a **dashed spine with "30min of free time?"**. A week strip with per-day colour dots is above, and a floating "+" sits at the bottom trailing corner.
Navigation & path: 0 taps to now and next.
Motion: Level 3 on the site. Scrolling the page scrolls the iPad's timeline inside the mock (scroll-linked), and the headline word rotates while the background colour changes. Stack: Next.js, no GSAP/Lenis/Lottie, 4 videos.
Signature moment: the "free time?" gap. Empty time is shown and offered, not hidden.
Steal: **capsule-height = duration**, the **live fill of the current capsule**, and **gaps as offers**. Our planner can say "45 דק׳ פנויות · תרגיל 4?" because it already knows the homework plan.
Avoid: "let AI plan your day ✨" sparkles, laurel badges, and a rotating hero word (marketing tricks).

### 7. Flighty: https://flighty.com
Feeling in 3 words: precise · calm-under-pressure · trustworthy
Typography: system UI (`system-ui, -apple-system…`). In the app: **big countdown numerals leading each row** ("1h / 38 MINUTES"), and departure and arrival times with the **time coloured by status** (green on time, red late). The old time is struck through next to the new one ("11:40AM ~~11:30AM~~"), and statuses are written as words ("Departs On Time", "43m late"). Yellow gate badges ("↗F4").
Color: white app with green and red status colours. The marketing site goes deep navy/purple at night. Yellow is the brand accent (the segmented "Preflight / At the airport / After landing" switcher).
Imagery: the plane, the airport tower, the map.
Layout & grid: list rows of a large countdown + route + 2 coloured times. Detail is a full card with the map on top.
Navigation & path: 0 taps for "how long until". Live Activity / Dynamic Island on the lock screen.
Motion: Level 3 (site). A sticky bottom **segmented control with a sliding yellow pill** that switches the phone state; notification cards fade and stack around the phone; Framer-built (`framerusercontent.com`), 4 canvases, 5 videos. Design intent (Apple "Behind the Design"): the Live Activity and Dynamic Island recall **airport departure boards**, one line per flight. Ryan Jones wants it to feel "almost boringly obvious" and to "shine when things go awry".
Signature moment: the status colour living **inside the time itself**, so there is no separate badge.
Steal: **colour the time, not a badge** ("12:00" turns coral when you're late for a deadline), **struck-through old time** when a class moves, and the **board metaphor** (one line per class) for the now/next row.
Avoid: the dark purple night theme, notification-card collages, the press-logo grid.

### 8. Apple in Hebrew (App Store he-IL web, Support he-IL, SF Hebrew files, HIG RTL)
Feeling in 3 words: mirrored · native · restrained
Typography (verified from the DOM): Apple's **Hebrew App Store** (`apps.apple.com/il/...?l=he`, `dir=rtl`) sets
`font-family: -apple-system, system-ui, "Apple Color Emoji", "SF Pro", "SF Pro Icons", "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif`.
The app title "תזכורות" is **34px / 700 / letter-spacing −0.68px (−0.02em) / line-height 40px**, which is the iOS Large Title. The Apple **Support he-IL** page uses
"SF Pro Display" (whose Latin web font falls back to the system for Hebrew) at **48px / weight 500 / +0.288px** and 40px / 500. **Apple sets Hebrew headings at medium (500) weight on its editorial pages and bold (700) in app chrome.**
SF Hebrew on this Mac (`/System/Library/Fonts/SFHebrew.ttf`, internal name `.SF Hebrew`): **variable, wght 1–1000, opsz 17–28**, with instances
Ultralight → Black. `SFHebrewRounded.ttf` is a variable wght 1–1000 font. The hidden "." name means CSS can't call it by name. In a canvas test in Chrome,
`"SF Hebrew"` fell back to the default serif, while `system-ui` reached it. Hebrew digits are the Latin digits from SF Pro.
Color: same as English Apple. Nothing is localised by colour.
Layout (App Store he-IL): the whole layout mirrors. The sidebar is on the **right**, icons sit at the **leading (right) side of labels**, the share button's icon follows its label, and metadata columns read right to left.
HIG RTL rules worth building in: right-align 1–2-line text in RTL, but align **paragraphs by their own language**; **never reverse the digits of a number**; **reverse progress/sequence order** (sliders, progress bars and ordered rows flip); **back points right**; don't flip clocks, checkmarks or logos; **raise Hebrew ~2pt** when it sits next to uppercase Latin.
Motion: n/a (static pages). On device, iOS mirrors push transitions in RTL (the new page enters from the left) and the back-swipe edge becomes the right edge.
Observed bidi pitfall (our own test page): an RTL span holding "10:00–11:50" **rendered as "11:50–10:00"** until it was wrapped in `<bdi dir="ltr">`. This confirms the current app's rule.
Signature moment: none; Apple's Hebrew simply looks native.
Steal: **the exact App Store stack and the 34/700/−0.02em title**, and mirror everything directional through logical CSS (`inset-inline-start`, `margin-inline-end`, `translate` sign flipped by `:dir(rtl)`).
Avoid: positive letter-spacing on Hebrew body text; uppercase Latin labels next to Hebrew.

### 9. bit (Bank Hapoalim): Hebrew App Store screenshots
Feeling in 3 words: bold · friendly · direct
Typography: a custom geometric Hebrew sans (it looks like a commercial AAA-style face; it is not the system font). **The headline is a question**: "כמה?" / "מאיפה?" at ~34pt, with the amount "54 ₪" in **huge light weight (~80pt)**. On the home screen, "היתרה שלך" sits small above a giant "389 ₪". List rows: name bold 17, a grey meta line ("לאנץ׳") and a grey date line ("היום · ממתין").
Color: white UI on a cyan/pink brand world. Amounts in black; ± markers in tiny coloured circles.
Imagery: abstract avatar blobs in the list.
Layout & grid: **one number, three round actions (העברה / בקשה / עוד), then a list**. The RTL list puts avatars on the right and amounts on the far left. Filter chips with the active chip filled dark.
Navigation & path: 2 taps to pay.
Motion: not observable from stills. Chips toggle filled/outlined.
Signature moment: "כמה?" asked in huge Hebrew type, with the number answering it.
Steal: **Hebrew microcopy as the headline** ("מה עכשיו?", "מה להגיש?"), **one giant number on the main screen**, and round labelled actions under it.
Avoid: their **three-line rows** (name + meta + date): this is exactly the crowding the client dislikes. Also their saturated cyan brand (too close to round 1's TAU cyan).

### 10. Linear Mobile (wildcard): https://linear.app/mobile
Feeling in 3 words: dark · precise · quiet
Typography: Inter Variable at weight 590 (not 600) with tight tracking (48px / −1.056px). In the app: a bold large title "Inbox" under a small grey team name, and rows with one bold line + one grey line.
Color: near-black, monochrome product shots. Status icons are the only colour (yellow In Progress, green In Review, blue Done).
Imagery: black-and-white photography of the phone in hand.
Layout & grid: the **Snooze sheet** has a grabber, a bold title, and rows of `[clock icon] relative label …… absolute value in grey` ("In an hour …… 17:48", "Next week …… 6 Sep at 09:00"). The status list is a popover over a **blurred** issue. Swipe gestures are annotated on the mock ("SWIPE RIGHT TO MARK AS UNREAD").
Navigation & path: inbox first; swipe right = unread, swipe = delete, snooze for later.
Motion: Level 2. CSS easings found in Linear's stylesheet include **`cubic-bezier(0.32, 0.72, 0, 1)`**, the curve the Vaul drawer uses to imitate the iOS sheet, plus a family of expo/quart outs. No GSAP or Lenis, 1 canvas. "Fully native… Swift and Kotlin".
Signature moment: the **relative + absolute pair** in the snooze sheet: a human phrase, with the exact time shown quietly beside it.
Steal: **"בעוד 25 דק׳ ······ 10:00"**: the human phrase leads, the exact time sits in grey at the far edge. Also: **swipe right on a homework row = done**, a gesture every row can share.
Avoid: all-dark monochrome (it gets cold for a student daily-use app) and photography-led marketing.

---

## Synthesis

### 1. Conventions (7+ of 10 do it, so users expect it)
* **The large title leads each screen** and sits at the leading edge (Reminders, Calendar, Fitness, Health, Weather, Things, Fantastical, Structured, Linear, Apple he-IL web). In RTL that is the right side.
* **One tint colour per app/list** + neutral greys. Colour marks state or category and is never decoration (all 10).
* **Rows: one primary line + one quiet secondary line** (Reminders, Things, Fantastical, Structured, Flighty, Linear, Calendar sheet lists). bit's 3-line rows are the exception and feel crowded.
* **Details live in sheets or push pages, not inline** (Reminders, Calendar, Linear, Health, Flighty, HIG).
* **"Now" is visually privileged**: a filled current item, a now marker, a countdown, or "Now" as the first column (Structured, Flighty, Weather, Calendar, Fantastical, Fitness, Things' "Today", bit's balance).
* **System font or a neutral sans** (Apple × 5, Things, Flighty, Linear-ish; bit is the custom exception).
* **Floating glass controls** at top and bottom since iOS 26 (Apple apps, Calendar, Reminders, Structured's floating "+").
* **Light + dark** both shipped (all).

### 2. Clichés in this space (avoid)
* **Glass on everything.** iOS 26 over-glassed and got legibility complaints, and iOS 27 added a slider. The brief already restricts glass to the bars.
* **AI sparkles** ("let AI plan your day ✨", Structured), laurel badges, "App of the Year" pills, press-logo grids (Flighty, Fantastical).
* **Emoji inside rows** (Reminders' own App Store art), **3D floating app-icon tiles** (Fantastical).
* **Neon-on-black dashboards** (Fitness) and **gradient sky/colour washes** used as decoration (Health header, Structured's page colours).
* **Notification-card collages** around a phone (Flighty).
* **Rainbow per-item colours** (Structured's capsules, Calendar's pastel blocks), which becomes noise with 6 courses.

### 3. Gap / opportunity
* **No Hebrew-native app reaches Apple-grade polish.** bit comes closest visually but crowds its rows. Apple itself publishes no Hebrew UI imagery. A Hebrew student app that *feels like a built-in iOS app* is unclaimed.
* **"Free time as an offer"** (Structured) + **a planner that already knows the homework** = gaps that say *"45 דק׳ פנויות · תרגיל 4 במבוא?"*. No reference has the data to do this; this app does.
* **The status colour inside the time** (Flighty) is unused in student tools, which shout with badges ("עבר המועד" pills).
* **The draggable glass selection lens** that the client asked for is exactly what iOS 26's own tab bar does (press and slide across tabs). On the web, nobody does it well. It is the one piece of "liquid glass" we keep, so it should be the best-made element in the app.

### 4. Motion inventory (ranked for "iOS-native & refined")
| Rank | Moment | Seen in | Their tech | Our adaptation (web technique) |
|---|---|---|---|---|
| 1 | **Sheet rises with a spring, drags to detents, parent pushed back** | HIG sheets, Reminders, Linear snooze | UIKit sheet; Linear CSS `cubic-bezier(.32,.72,0,1)` | `<dialog>` + `transform: translateY` with `--ease-sheet` (linear() spring); pointer-driven drag; release velocity picks the detent; parent `scale(.94)` + radius on large detent |
| 2 | **Glass selection lens slides between tabs and follows the finger** | iOS 26 tab bar (HIG art), Flighty's yellow segmented pill | UIKit; Framer | Existing `navDrag` kept; release uses `--ease-pill` (spring 0.35 s, bounce 0.2); lens stretches slightly (scaleX 1.08) while moving |
| 3 | **Large title → inline title on scroll** | every Apple app | UIKit | `animation-timeline: scroll()` (Safari 26+) on the large title (translate/opacity) and inline title (opacity), with an IntersectionObserver sentinel fallback |
| 4 | **Tab bar minimises on scroll down, expands on scroll up** | Music/News/Podcasts (Newsroom) | UIKit | Scroll direction detected in a passive listener → class → `transform: scale(.86) translateY(…)` with `--ease-snappy`; never hidden (HIG: keep it visible) |
| 5 | **Live progress fill of the current item** | Structured capsule, Fitness rings, Flighty countdown | native | CSS custom property `--p` (0–1) updated once a minute → `transform: scaleY(var(--p))` on a fill layer; no continuous animation |
| 6 | **Numeric text roll when a countdown changes** | Weather/Fitness (`.numericText`), Flighty | SwiftUI content transition | Per-digit spans; the changed digit translates −100% → 0 with opacity, 250 ms `--ease-smooth`; **digits only**, never the Hebrew words |
| 7 | **Card / row expands into its detail** | Things (in place), Health/Fitness (push), App Store Today cards | native | Same-document **View Transitions** (Safari 18+) with `view-transition-name` on the tapped element's title/time → shared-element morph into the sheet or page header |
| 8 | **Swipe a row to act** | Linear, Reminders | UIKit swipe actions | Row as a horizontal `scroll-snap` container (native momentum + rubber band in WebKit) with the action buttons in the scroll area; RTL handled by the browser |
| 9 | **Scroll edge effect** (soft blur/fade under bars) | iOS 26 HIG | system | A fixed strip under the top bar: `backdrop-filter: blur(8px)` + `mask-image: linear-gradient(...)`; **verify on device** |
| – | Rotating hero words, scroll-linked device mocks, card collages | Structured, Flighty marketing | Next.js / Framer | **Not used.** These are marketing-site motion |

### 5. Name check
"מעגל" is unchanged from round 1 (checked there). No new risk.

---

## A) iOS 26 anatomy for a web PWA (buildable specs)

Units: 1pt = 1 CSS px on iPhone. "Verified" = from Apple's HIG/docs. "Measured" = from official screenshots (±2pt). "Secondary" = third-party write-up (learnui.design) and marked as such.

**Screen & safe areas.** Design frame 393×852 (iPhone 15/16), largest 440×956 (secondary). Use `viewport-fit=cover`, `env(safe-area-inset-*)`,
`<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">` so content runs under the status bar. iOS 26 opens **every Home-Screen site as a web app, with no manifest required**
(WebKit, Safari 26 features). Keep the manifest for the name and icon. Side margin 16pt (20pt on ≥ 430-wide phones). Tap targets ≥ 44×44 (verified).

**Navigation bar + large title (collapse).**
* Bar row: 44pt tall below the status bar. At rest it has **no background**. Leading = back circle (RTL: right, chevron pointing right). Trailing = actions grouped in one glass capsule (RTL: left), each button a 44pt glass circle (measured ~44).
* Large title row: **34/41 bold**, leading-aligned, ~52pt row (verified sizes; row measured), sits under the bar row. Optional subtitle 15/20 secondary (e.g. the date).
* Collapse: the large title **scrolls up with the content** (it is not scaled down). When its baseline passes under the bar, the **inline title (17/22 semibold, centred)** fades in over ~8pt of scroll and the scroll edge effect appears. On overscroll (pulling down at the top) the large title scales up to ~1.08 anchored at its leading edge (`transform-origin: right center` in RTL).
* CSS (Safari 26+):
  ```css
  .large-title { animation: lt-out linear both; animation-timeline: scroll(root); animation-range: 0 52px; }
  @keyframes lt-out { to { opacity: 0; transform: translateY(-8px); } }
  .inline-title { opacity: 0; animation: it-in linear both; animation-timeline: scroll(root); animation-range: 40px 56px; }
  @keyframes it-in { to { opacity: 1; } }
  @supports not (animation-timeline: scroll()) { /* IntersectionObserver on a 1px sentinel under the large title toggles .is-collapsed */ }
  ```

**Grouped inset list (Settings/Reminders).**
* Page background: systemGroupedBackground **#F2F2F7 / #000000**. Cells: **#FFFFFF / #1C1C1E** (tertiary #F2F2F7 / #2C2C2E).
* Group inset 16pt from the screen edges (20 on large phones). **Corner radius ≈ 24–26pt in iOS 26** (measured; it was 10pt before iOS 26). Groups 32–36pt apart. Header 15/20 secondary, 8pt above the group, inset 16pt inside the group edge. Footer 13/18 secondary.
* Row: min **44pt**. iOS 26 single-line rows measure **≈ 52pt**, two-line ≈ 60pt. Padding 16pt on both sides. Leading icon tile 30×30, radius 7–8, white SF-style glyph on a solid colour; gap to text 12pt.
* **Separator:** a hairline (0.33pt ≈ `0.5px` in CSS on @3x, or `transform: scaleY(.333)` on a 1px line) in `rgba(60,60,67,.29)` light / `rgba(84,84,88,.6)` dark (UIKit separator values since iOS 13; iOS 26 looks the same). It **starts at the text's leading edge, not the row's**: `inset-inline-start: calc(16px + 30px + 12px)` = 58pt for rows with an icon, 16pt without one. It never reaches the trailing edge's padding and is hidden on the last row.
* Trailing accessories (RTL: left): chevron `‹` (it points left in RTL, which is still "forward"), a value in secondary + chevron, a switch, or a checkmark. Destructive actions in red.
* Secondary text: use iOS **accessible gray #6C6C70** on white (5.23:1). The default #8A8A8E is **3.44:1 and fails AA** at 15pt. Dark: #98989F on #1C1C1E = 5.94:1.

**Sheets & detents.**
* Detents: **medium ≈ 50% of the screen height**, **large = full height minus the top safe area minus ~10pt** (verified concept; measured heights). Grabber 36×5, radius 2.5, 5pt from the top, `rgba(127,127,127,.4)`; tapping it cycles detents (HIG).
* Header: close **X glass circle at the leading edge**, the sheet title centred 17 semibold, the primary action as a **filled tint circle with ✓** at the trailing edge (Reminders). HIG (2026-03-24): Cancel/Close at leading and Done at trailing; never show Cancel + Done + Back together.
* Corners: iOS 26 partial sheets are **inset from the screen edges and follow the device corner radius** (observed). The large detent attaches to the edges with ~38pt top corners (concentric with the display).
* Parent at the large detent: `transform: scale(.94); border-radius: 12px; filter: brightness(.9)` with `--ease-sheet`. Dim layer `rgba(0,0,0,.2)` (light) / `.4` (dark).
* Dismiss: drag down past 25% of the sheet height **or** a release velocity > 0.5 px/ms. If the content has unsaved changes, confirm first (HIG). Inner scroll uses `overscroll-behavior: contain`, and dragging the sheet only starts when the inner scroller is at `scrollTop === 0`.
* Build with `<dialog>` + `showModal()` (Safari 15.4+; focus trap and Esc for free) plus `@starting-style` (Safari 17.5+) for the entry state.

**Tab bar (Liquid Glass).**
* A **floating capsule**, inset **≈ 21pt from the sides and bottom** (secondary source; it overlaps the 21pt home-indicator zone). Height ≈ 62pt (measured from HIG art; the classic tab bar was 49pt + 34pt safe area). 2–5 tabs (HIG; our 5 fit), so there is no "More" tab.
* Items: filled icon 24–26pt over a label **10–11pt medium** (secondary says 11 regular). Single-word labels (HIG). The selected item has a **glass bubble/lens** behind it (inset 4pt, capsule) and its icon + label take the tint. Unselected #1A1A1A / #F5F5F5 (secondary).
* The tab bar **minimises on scroll down** to a smaller capsule and expands on scroll up or on tap (Newsroom/HIG). It is never hidden on top-level screens (HIG).
* Badges: a red oval for critical only (HIG). For us that means unread news.
* RTL: the first tab (היום) sits at the **right**.

**Segmented control.** iOS 26 style: a **capsule track** (radius = height/2), height 32pt, track `rgba(118,118,128,.12)` light / `.24` dark, thumb white (light) / #636366 (dark) with `0 3px 8px rgba(0,0,0,.12)`, labels 13–15 semibold. The thumb slides with `--ease-snappy`. RTL: the first segment is at the right. (Observed; Apple doesn't publish numbers.)

**Swipe actions.** Each action button ≈ 74pt wide, full row height, solid colour (done = green #34C759, delete = red #FF383C, snooze = orange #FF8D28), white glyph + 13pt label. A full swipe past ~60% of the row width commits the first action, and the row rubber-bands back with `--ease-snappy`. Web build: the row as `display:flex; overflow-x:auto; scroll-snap-type:x mandatory; overscroll-behavior-x:contain` with the content at `scroll-snap-align:start` and the actions after it. You get WebKit's native momentum, and RTL mirrors automatically (`scrollLeft` is ≤ 0 in RTL).

**Typography scale (verified HIG, "Large (default)").** Large Title 34/41 · Title 1 28/34 · Title 2 22/28 · Title 3 20/25 · Headline 17/22 (600) · Body 17/22 · Callout 16/21 · Subhead 15/20 · Footnote 13/18 · Caption 1 12/16 · Caption 2 11/13. Emphasised weights: Bold for titles, Semibold for the rest. Hebrew is bigger visually per point than uppercase Latin and smaller than Latin x-height text. Raise Hebrew ~2pt only next to uppercase Latin (HIG RTL).

**Corner radii.** Apple uses **continuous corners** (a squircle-like curvature). CSS `corner-shape: superellipse()/squircle` is **Chrome 139+ only**: Safari has it only in Technology Preview and **not in iOS Safari** (MDN BCD 8.1.8). Approximation that works today: plain `border-radius` with **concentric radii** (inner = outer − padding). Optional progressive enhancement: `@supports (corner-shape: squircle) { border-radius: calc(var(--r) * 1.4); corner-shape: squircle; }` (the factor needs a visual check). Scale: grouped cell 24–26 · card 22 · sheet top 38 · glass circle 50% · capsule 999px · icon tile 7–8 · chip 999px.

**Materials (CSS that works in iOS Safari).** `backdrop-filter` is unprefixed since Safari 18; keep `-webkit-backdrop-filter` for iOS 17.
```css
:root { --glass-bg: rgb(255 255 255 / .58); --glass-edge: rgb(255 255 255 / .7); --glass-shade: rgb(0 0 0 / .06); }
:root[data-theme="dark"] { --glass-bg: rgb(40 40 44 / .52); --glass-edge: rgb(255 255 255 / .16); --glass-shade: rgb(0 0 0 / .3); }
.glass {                     /* bars only */
  background: var(--glass-bg);
  -webkit-backdrop-filter: blur(14px) saturate(180%); backdrop-filter: blur(14px) saturate(180%);
  border: .5px solid var(--glass-edge);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / .55),          /* specular top edge */
              inset 0 -1px 0 var(--glass-shade), 0 10px 30px rgb(0 0 0 / .12);
}
.material-thin  { background: rgb(255 255 255 / .7);  backdrop-filter: blur(20px) saturate(160%); }  /* content-layer "thin" */
.material-thick { background: rgb(246 246 248 / .92); backdrop-filter: blur(30px) saturate(140%); }
@media (prefers-contrast: more) { .glass { background: var(--bg-elevated); backdrop-filter: none; } }
```
Refraction (the "liquid" lensing) needs `backdrop-filter: url(#svg-displacement)`. **WebKit does not apply SVG filters through backdrop-filter, so it can't be done in iOS Safari.** Fake the lens with a radial highlight that follows the pointer (`background: radial-gradient(circle at var(--x) var(--y), rgb(255 255 255 / .35), transparent 60%)`) on the selection bubble only.
`prefers-reduced-transparency` is **not supported in Safari or iOS** (BCD), so offer an in-app "פחות שקיפות" setting and also honour `prefers-contrast: more` (Safari 14.5+).

**Haptics alternatives.** `navigator.vibrate` is **unsupported in Safari/iOS** (BCD). From iOS 18, toggling an `<input type="checkbox" switch>` (Safari 17.4+) gives a **system haptic**. The `ios-haptics` package (https://npmjs.com/package/ios-haptics) programmatically clicks a hidden `<label>` for such a switch. It works only inside a user gesture, the pattern is fixed, and it could stop working in any release. Use it for 3 moments at most: homework done, pill lands on a new tab, sheet snaps to a detent. Always pair it with **visual tactility**: press `scale(.97)` + highlight 80 ms, release with `--ease-snappy`, and a check that "pops" with `--ease-bouncy`.

---

## B) "Smooth on the web": iOS-like motion in Safari / WebKit

Support status below is from **MDN browser-compat-data 8.1.8 (2026-11-02)** unless another source is named.

| Feature | iOS Safari | Use for |
|---|---|---|
| CSS `linear()` easing | **17.2** | spring curves below |
| Same-document View Transitions (`document.startViewTransition`) | **18.0** | tab switches, row → sheet/page morphs |
| `view-transition-class`, transition **types**, `:active-view-transition-type()` | **18.2** | direction-aware (RTL) slides |
| Cross-document `@view-transition` | **18.2** | not needed (SPA) |
| `view-transition-name: match-element` | 18.4 | auto-naming list items |
| Scroll-driven animations (`animation-timeline: scroll()/view()`, `animation-range`, `scroll-timeline`) | **26.0** | large-title collapse, scroll edge effect, tab-bar minimise |
| `backdrop-filter` unprefixed | 18.0 (prefixed since 9) | glass bars |
| `content-visibility` | 18.0 | long news and materials lists |
| `@starting-style` | 17.5 | sheet and toast entry |
| `<input type=checkbox switch>` | 17.4 (haptic on iOS 18+) | haptic trick |
| `overscroll-behavior` | 16 (**partial**: no effect on containers without scrollable overflow) | sheets, carousels |
| `text-wrap: pretty` | 26.0 | Hebrew paragraphs in news |
| `corner-shape` / `superellipse()` | **no** (Safari TP only) | progressive only |
| `prefers-reduced-transparency` | **no** | in-app toggle instead |
| `interpolate-size` / `calc-size()` (animate to `height:auto`) | **no** | use grid-rows 0fr→1fr or View Transitions |
| `navigator.vibrate` | **no** | switch trick |

Sources: MDN BCD (https://github.com/mdn/browser-compat-data, via https://unpkg.com/@mdn/browser-compat-data/data.json) · WebKit, Safari 18.2 (https://webkit.org/blog/16301/webkit-features-in-safari-18-2/): "adds support for cross-document View Transitions with @view-transition", classes and types, pageswap/pagereveal · WebKit, Safari 26.0 (https://webkit.org/blog/17333/webkit-features-in-safari-26-0/): scroll-driven animations (`animation-timeline: view()`, `animation-range`), `text-wrap: pretty`, `contrast-color()`, anchor positioning, Home-Screen web apps · Chrome docs listing Safari 26 for scroll-driven animations (https://developer.chrome.com/articles/scroll-driven-animations).

**Spring easings as CSS `linear()`.** Generated from Apple's spring model. A SwiftUI `Spring(duration:d, bounce:b)` has stiffness (2π/d)², mass 1 and damping ratio ζ = 1 − b (bounce 0 = critically damped). Each curve was sampled until within 0.1% of rest and simplified with Ramer–Douglas–Peucker (tolerance 0.0025). The generator is `scratchpad/tools/spring.py` (session-only; re-derive with the formula above). `smooth`/`snappy`/`bouncy` default to `duration: 0.5` (Apple docs); snappy's base bounce is **0.15** (Apple docs); bouncy's 0.3 is from WWDC23 "Animate with springs" (not stated on the docs page).

```css
:root {
  /* iOS default / .smooth: spring(duration: 0.5, bounce: 0) → use 740ms */
  --ease-smooth: linear(0, 0.004 1%, 0.019 2.2%, 0.043 3.5%, 0.080 5%, 0.163 7.8%, 0.366 13.8%, 0.461 16.8%, 0.555 20%, 0.636 23.2%, 0.705 26.5%, 0.767 30%, 0.821 33.8%, 0.863 37.5%, 0.901 42%, 0.931 46.8%, 0.955 52.2%, 0.972 58.5%, 0.984 65.5%, 0.992 74%, 1);
  --dur-smooth: 740ms;
  /* .snappy: spring(duration: 0.5, bounce: 0.15) → use 700ms */
  --ease-snappy: linear(0, 0.006 1.2%, 0.026 2.8%, 0.057 4.2%, 0.096 5.8%, 0.191 8.8%, 0.413 15%, 0.514 18%, 0.613 21.2%, 0.698 24.5%, 0.765 27.5%, 0.825 30.8%, 0.873 34%, 0.914 37.5%, 0.946 41.2%, 0.971 45.5%, 0.989 50.2%, 1.000 55.5%, 1.006 67.2%, 1);
  --dur-snappy: 700ms;
  /* .bouncy: spring(duration: 0.5, bounce: 0.3) → use 820ms (4.6% overshoot) */
  --ease-bouncy: linear(0, 0.008 1.2%, 0.029 2.5%, 0.062 3.8%, 0.113 5.2%, 0.216 7.8%, 0.484 13.5%, 0.594 16%, 0.702 18.8%, 0.787 21.2%, 0.858 23.8%, 0.920 26.5%, 0.967 29.2%, 1.001 32%, 1.022 34.5%, 1.036 37%, 1.044 39.8%, 1.046 42.8%, 1.042 47.2%, 1.014 61.3%, 1.003 70.2%, 0.998 81.2%, 1);
  --dur-bouncy: 820ms;
  /* extras: sheet = spring(0.45, 0) → 670ms; tab lens = spring(0.35, 0.2) → 480ms */
  --ease-sheet: linear(0, 0.004 1%, 0.019 2.2%, 0.043 3.5%, 0.081 5%, 0.156 7.5%, 0.368 13.8%, 0.464 16.8%, 0.558 20%, 0.639 23.2%, 0.708 26.5%, 0.770 30%, 0.820 33.5%, 0.862 37.2%, 0.901 41.8%, 0.931 46.5%, 0.955 52%, 0.972 58.2%, 0.984 65.2%, 0.992 74%, 1);
  --ease-pill: linear(0, 0.005 1.2%, 0.025 2.8%, 0.055 4.2%, 0.101 6%, 0.198 9%, 0.432 15.5%, 0.535 18.5%, 0.635 21.8%, 0.716 24.8%, 0.785 27.8%, 0.847 31%, 0.895 34.2%, 0.933 37.5%, 0.964 41%, 0.987 45%, 1.003 49.5%, 1.012 54.5%, 1.015 63.5%, 1);
  /* non-spring fallback for the iOS sheet (Vaul / Linear): */
  --ease-ios-sheet-bezier: cubic-bezier(.32, .72, 0, 1);
}
@media (prefers-reduced-motion: reduce) { :root { --dur-smooth: 1ms; --dur-snappy: 1ms; --dur-bouncy: 1ms; } }
```
These start from rest, like UIKit springs with zero initial velocity. For **gesture releases** (sheet flick, lens throw), compute the spring in JS with the release velocity and run it through WAAPI (`el.animate(keyframes, { duration, easing: 'linear' })` with sampled keyframes). This keeps velocity continuous, the way iOS does.

**View Transitions in iOS Safari (18+).**
* Tab switch: `document.startViewTransition(() => render(route))`. Name the tab bar `view-transition-name: tabbar` and give `::view-transition-group(tabbar)` `animation: none`, so the glass doesn't snapshot-flicker. Content gets a 12px slide + cross-fade, with the direction from transition **types** (Safari 18.2): `types: ['forward']`. In RTL, forward = the new page enters **from the left**.
* Shared element: give the tapped row's time and title `view-transition-name: hero-time` / `hero-title` just before starting. The sheet header uses the same names, so WebKit morphs position and size. Remove the names after the transition finishes (names must be unique).
* Keep each transition ≤ 400 ms. The page is non-interactive while one runs (HIG: "let people cancel motion"). Skip the transition under reduced motion: `if (matchMedia('(prefers-reduced-motion: reduce)').matches) render(); else startViewTransition(...)`.

**Scroll-driven animations (Safari 26+).** Use them for the large-title collapse, the tab-bar minimise and the scroll edge effect. Feature-detect with `CSS.supports('animation-timeline: scroll()')`; older iOS gets an IntersectionObserver fallback. They run off the main thread where possible. Animate transform and opacity only.

**Momentum, overscroll, status-bar tap.** Let the **document** scroll, not a `height:100vh; overflow:auto` wrapper. Then WebKit keeps native momentum and rubber-banding, and **tapping the status bar scrolls to the top** only for the root scroller. Inner scrollers (sheets, day pager, swipe rows) get `overscroll-behavior: contain`. Use `100dvh`/`svh` (Safari 15.4+). Don't block `touchmove` globally (it kills momentum). Use `touch-action: pan-y` on horizontally draggable rows and `touch-action: none` only on the tab-bar lens.

**Avoiding jank.** Animate **transform and opacity only**; set `will-change: transform` only during a gesture and remove it afterwards. Keep **one** backdrop-filter surface per screen (two at most: top bar + tab bar), and keep it small (it is costly on iPhone GPUs). Never animate `backdrop-filter` values; cross-fade two layers instead. Use `content-visibility: auto; contain-intrinsic-size: auto 64px` on long lists (Safari 18). Use passive scroll listeners, `pointermove` with `setPointerCapture`, and reads batched in `requestAnimationFrame`. Never animate box-shadow; fade a pre-rendered shadow layer's opacity instead. Fonts: system-ui needs no download, so there is no FOUT.

---

## C) Hebrew type, Apple-like

**What the system stack gives.**
* **iPhone / Mac Safari:** `system-ui` (and `-apple-system`) → SF Pro for Latin and digits, and **SF Hebrew** for Hebrew through Core Text's cascade. SF Hebrew is variable (wght 1–1000, **opsz 17–28**, verified from the font file), so Safari can use any weight (e.g. 650) and applies optical size automatically.
  Apple's own he-IL App Store uses exactly `-apple-system, system-ui, …` with the Large Title at **34px/700/−0.02em**.
* **Chrome on Mac:** `-apple-system` **did not resolve** in a canvas test, but `system-ui` did. Put `system-ui` first.
* **Windows:** Segoe UI has Hebrew. **Android:** Noto Sans Hebrew is the system font.
* **Rounded:** `ui-rounded` (Safari only) → SF Pro Rounded for digits. Whether Hebrew under `ui-rounded` falls back to **SF Hebrew Rounded** (present on the system) is **untested; check on an iPhone**.
* **Numbers:** SF Pro digits are proportional by default, so use `font-variant-numeric: tabular-nums` for times. Keep the time ranges in `<bdi dir="ltr">` (observed reversal without it).
* Recommended stack:
  `font-family: system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans Hebrew", "Segoe UI", Arial, sans-serif;`

**Three bundled alternatives** (Google Fonts metadata read 2026-11-05; the Hebrew woff2 subsets were downloaded and inspected with fontTools. Heebo, Assistant, Rubik, Miriam Libre and Frank Ruhl are excluded per the brief):

| Face | Hebrew subset | Weights / axes | Tabular figures | Feel | Notes |
|---|---|---|---|---|---|
| **Noto Sans Hebrew** (Google) | yes, 17 KB variable woff2 | **wght 100–900 + wdth 62.5–100** | digits are **tabular by default** (equal advances; no `tnum` needed) | neutral, mono-linear, open counters | **Closest to SF Hebrew**: same construction and proportions, slightly wider. The width axis allows a condensed time column. It is also Android's system Hebrew, so it is consistent cross-platform |
| **Google Sans** (Google, on Google Fonts since 2025-12-09) | yes, 12 KB | wght 400–700 (+ GRAD −50–200, opsz 17–18 in the full font) | `tnum` feature present (proportional by default) | friendlier, taller, a "product" voice | The most modern-looking and distinctive. Its minimum weight is 400, so no thin hero numerals. Using Google's brand face in an Apple-like app is a semantic oddity worth a conscious decision |
| **IBM Plex Sans Hebrew** (Bold Monday) | yes, ~4 KB **per static weight** | 100–700, 7 static weights | tabular by default | squarer, engineered, slightly technical | Distinctive but less Apple; it was round 1's display face (dropped with round 1's look, and also a reason to avoid it) |
| *(also checked)* Open Sans Hebrew | yes | wght 300–800 + wdth | — | very close to SF / Arial Hebrew | Generic, so it adds nothing over the system font |
| *(also checked)* Fredoka (Hafontia) | yes | wght 300–700 + wdth 75–125 | **no `tnum`**, proportional digits | rounded, playful | Rounded headings only. Never for times |
| *Commercial (mention only)* Ploni / Almoni (AlefAlefAlef), Simpler (Fontef) | — | full families | yes | the Israeli product-UI standard (bank and telecom apps) | A paid licence; worth it only if the client wants a custom voice |

**Recommendation.** Use **system-ui as the primary face in all three directions**: it is literally SF Hebrew on the client's iPhone, costs 0 KB, scales with variable weight and optical size, and matches Apple's own Hebrew pages. Bundle **Noto Sans Hebrew** (variable, `unicode-range: U+0590-05FF, U+FB1D-FB4F`, with `local("Noto Sans Hebrew")` first) **only as the non-Apple fallback**, so desktop Windows doesn't drop to Arial. Hebrew-specific tuning:
* Bold Hebrew is denser than Latin. Large Title **700 at 34px** (as the App Store does), but section titles at **600**, and editorial headings (empty states, sheet titles over 22px) at **500**, as Apple's he-IL Support does.
* `letter-spacing: normal` for Hebrew text below 28px. At most −0.02em on large titles; never positive tracking on body text.
* Line-height 1.35–1.45 for Hebrew body text (17/24). Hebrew has no ascender/descender rhythm like Latin, and tighter leading looks cramped.
* *Note for the anti-generic audit:* "system font as the display face" is on the tell list. It is kept on purpose, because the client asked for "resembling Apple" and SF Hebrew *is* Apple's Hebrew. Typographic contrast (34/700 against 13/400, and the numerals treatment of each direction) carries the personality instead.

---

## D) Three style directions

All three share the following: mobile-first 393×852; light + dark; **glass only on the floating tab bar** (plus the small glass circles in the top bar, as in iOS 26); the draggable lens; large titles; details in sheets; one primary line + one secondary line per row; 5 tabs (היום · מערכת · שיעורי בית · מבחנים · חומרים) with news and settings as glass circles in the top bar; system-ui Hebrew.
They differ in **composition, colour, numerals and signature motion**. The ASCII sketches are drawn **RTL: the right edge is the leading edge**.

### Direction 1: "סדר" (Order), native grouped lists
**References:** Reminders (time-of-day sections, sheet with X/✓), Settings (grouped inset), Calendar (week strip in the Timetable), Linear (relative + absolute pairs, swipe = done), Things (events box above tasks).
**Idea:** the app looks like **a built-in Apple app that ships with Hebrew**. Nothing on screen is new to an iPhone user, and its quality shows in metrics and restraint.

Today on iPhone:
```
┌───────────────────────────────────────┐
│ 9:41                           ▮▮ ◔ ▮ │
│ (⚙)(🔔•)                              │  ← glass circles (left = trailing in RTL)
│                                  היום │  34/41 bold, ink
│                   יום שלישי, 5 בנובמבר │  15 secondary
│ ╭───────────────────────────────────╮ │
│ │ עכשיו · מבוא למערכות ספרתיות     ● │ │  grouped cell, course dot at leading
│ │ ·········· נשארו 25 דק׳ · 10:00–11:50│ │  relative phrase leads, exact time grey
│ ╰───────────────────────────────────╯ │
│                            בהמשך היום │  15/20 semibold secondary
│ ╭───────────────────────────────────╮ │
│ │ אותות ומערכות            12:00  ● │ │
│ │      ────────────────────────────  │ │  separator starts after the dot+gap
│ │ מעבדה בחשמל               14:00  ● │ │
│ ╰───────────────────────────────────╯ │
│                               להגשה   │
│ ╭───────────────────────────────────╮ │
│ │ תרגיל 4 · מבוא          מחר 23:59 ○ │ │  round check at leading
│ │ דוח מעבדה 2          יום ה׳ 12:00 ○ │ │
│ │ הכול (5)                         ‹ │ │
│ ╰───────────────────────────────────╯ │
│     ╭─────────────────────────────╮   │
│     │ חומרים מבחנים ש״ב מערכת [היום]│   │  glass capsule, lens on היום
│     ╰─────────────────────────────╯   │
└───────────────────────────────────────┘
```
Timetable on iPhone: large title "מערכת שעות" → a **Calendar-style week strip** (א׳ ב׳ ג׳ ד׳ ה׳ ו׳, today a filled ink circle) → the day's classes as **one grouped list** (time at the trailing edge in tabular grey, course name primary, type "הרצאה / תרגול" as the single secondary line). Tap → a **medium-detent sheet** with lecturer, location, building map link and edit. A swipe on the week strip pages days (scroll-snap).
Palette (light / dark):
* page #F2F2F7 / #000000 · cell #FFFFFF / #1C1C1E · ink text #000000 / #FFFFFF · secondary #6C6C70 / #98989F · separator rgba(60,60,67,.29) / rgba(84,84,88,.6)
* **one tint: "pencil" orange**: fills #F26B1D, text/icons on white **#C2410C (5.18:1)**, on grouped grey #B93D0B (5.04:1) / dark **#FF8F4A (7.52:1 on #1C1C1E)**. *Why orange:* it's the colour of the **source the student lives in (Moodle's brand orange)** and of a pencil. It is unused by the references (Things blue, Fantastical red, Structured coral, Flighty yellow) and far from round 1's TAU cyan.
* Course colours become **small 8pt dots** only (system palette, desaturated 10%).
Type pairing: system-ui only. Large Title 34/700, Headline 17/600, Body 17/400, Subhead 15/400, Footnote 13. Times in tabular-nums.
Motion moments: sheet spring with the parent pushed back (`<dialog>` + `--ease-sheet`); large-title collapse (scroll-driven, IO fallback); check circle fills, then after 600ms the row **collapses its height** (grid-rows 1fr→0fr, `--ease-smooth`) and the list closes up; swipe-to-done rows (scroll-snap); tab lens `--ease-pill`.
**Signature moment:** **"Done" flows like Reminders.** Tapping the circle fills it in pencil orange with a bouncy pop (+ haptic via the switch trick), the row lingers 0.6 s, folds away, and the "להגשה" count in the header ticks down with a digit roll.
Deliberately avoids: cards, colour fills, big numbers, any decoration; more than one tint; glass anywhere except the bars and circles.

### Direction 2: "ציר" (Axis), the live day, now-first
**References:** Structured (spine, capsule height = duration, live fill, gaps as offers), Flighty (status colour inside the time, board-like now line, big countdown), Fantastical (DayTicker over the list), Weather ("Now" first).
**Idea:** the home screen is **the day as a living line**. You see where you are on it, and the colour tells you whether you're fine.

Today on iPhone:
```
┌───────────────────────────────────────┐
│ (⚙)(🔔•)                  יום ג׳ 5.11 │  compact bar; no large title on Today
│  ו׳  ה׳  ד׳ [ג׳] ב׳  א׳               │  day ticker, dots = load per day
│ ╭───────────────────────────────────╮ │
│ │ 25          עכשיו                 │ │  "board" row: 25 in SF Mono 44 / 'דק׳'
│ │ דק׳   מבוא למערכות ספרתיות         │ │  course 17/600
│ │       וולפסון 206 · עד 11:50       │ │  one secondary line
│ ╰───────────────────────────────────╯ │
│ 08:00 ┃▓▓ פיזיקה 1 (עבר, דהוי)        │
│ 10:00 ┃██▒ מבוא למערכות ספרתיות  ◀ now│  capsule filling: ██ done, ▒ left
│ 11:50 ┊  45 דק׳ פנויות · תרגיל 4?  ＋│  dashed spine = gap offer
│ 12:30 ┃▓ אותות ומערכות                │
│ 14:00 ┃▓▓▓ מעבדה בחשמל                │  capsule height ∝ duration
│ 18:00 ┊  ○ תרגיל 4 · מבוא · 1 ש׳ 30 ד׳ │  planned homework session (hollow)
│     ╭─────────────────────────────╮   │
│     │ חומרים מבחנים ש״ב מערכת [היום]│   │
│     ╰─────────────────────────────╯   │
└───────────────────────────────────────┘
```
(Times are in the leading gutter, the spine sits right next to them, and the text runs toward the trailing side. The now-line is a hairline across the spine with the current time in mono.)
Timetable on iPhone: the same spine per day. Swipe horizontally between days (scroll-snap pager, native momentum) with the ticker synced on top. Pulling the ticker down expands it to a **6-column week overview** (Fantastical's gesture) of thin capsules only. Tap a class → a sheet with lecturer + location; the capsule's time and title morph into the sheet header (View Transition).
Palette (light / dark):
* background #FFFFFF / #0B0B0C · surface #F5F5F7 / #161618 · spine #E5E5EA / #2C2C2E · text #111113 / #F5F5F7 · secondary #6C6C70 / #98989F
* **status colours carry the meaning**: **now/on-track "live mint"** #007A69 text (5.27:1) with fill #00C8B3 / dark **#2EE6C8 (11.9:1)**; **late/at-risk** #D7263D (4.96:1) / #FF6B6B (6.8:1). Courses show only as the capsule's icon tint (16% fill).
* *Why mint:* Flighty's "on time" green + iOS 26 mint, kept apart from round 1's TAU cyan by using a greener hue and only for state.
Type pairing: system-ui for Hebrew + **`ui-monospace` (SF Mono) for times and the countdown digits only**: the departure-board voice from Flighty, distinct from directions 1 and 3. Fallback for digits: Noto Sans Hebrew's tabular digits. Countdown 44/300 mono; gutter times 13/500 mono.
Motion moments: the current capsule's **fill** updates every minute (`scaleY(var(--p))`, a 600ms smooth step); the now-line glides to its new position each minute; when a class ends its capsule **settles** (desaturates, `--ease-smooth`) and the next one **lifts** (scale 1.02 → 1, `--ease-snappy`); the countdown digits roll; day pager scroll-snap; ticker expand with `--ease-sheet`; the capsule → sheet header morph via View Transitions.
**Signature moment:** **the gap offer.** In free time, the dashed spine shows "45 דק׳ פנויות · תרגיל 4?" with a ＋. Tapping it drops a homework session capsule into the gap with a bouncy spring, and the planner's plan updates. Structured's "free time?" becomes useful because this app knows the homework.
Deliberately avoids: grouped cards, big titles on Today, multicolour capsules (course colour is only an icon tint), badges (status lives in the time's colour), glass on the timeline.

### Direction 3: "לוחות" (Tiles), cards & big numbers, expand-to-detail
**References:** Health Summary (one metric per card, coloured category label, chevron), Fitness (rounded coloured numerals, 2-up cards), Weather (huge thin hero numeral, "Now" first), bit (one giant number + a question as the headline), App Store Today cards (tap → card expands to full screen).
**Idea:** **each part of student life is one tile with one number**. Glance at the numbers, tap the one you care about, and it grows into its screen.

Today on iPhone:
```
┌───────────────────────────────────────┐
│ (⚙)(🔔•)                      סיכום   │  large title 34/700
│ ╭───────────────────────────────────╮ │
│ │                    ● שיעור הבא  ‹ │ │  category label in class-blue
│ │        25                         │ │  hero numeral 72/200 ui-rounded
│ │        דק׳   מבוא למערכות ספרתיות │ │
│ │              וולפסון 206          │ │
│ ╰───────────────────────────────────╯ │
│ ╭────────────────╮ ╭────────────────╮ │
│ │ ● מבחן קרוב    │ │ ● להגשה השבוע  │ │  2-up row (only once on the screen)
│ │ 12 ימים        │ │ 3              │ │  numerals 34/600 rounded, tinted
│ │ אלגברה ליניארית │ │ הבא: מחר 23:59 │ │
│ ╰────────────────╯ ╰────────────────╯ │
│ ╭───────────────────────────────────╮ │
│ │ ● הודעות               2 חדשות  ‹ │ │  full-width text card
│ │ "המעבדה ביום ה׳ עוברת לחדר 011"    │ │  one-line preview
│ ╰───────────────────────────────────╯ │
│     ╭─────────────────────────────╮   │
│     │ חומרים מבחנים ש״ב מערכת [היום]│   │
│     ╰─────────────────────────────╯   │
└───────────────────────────────────────┘
```
Timetable on iPhone: a capsule **segmented control** א׳–ו׳ on top. The day appears as **stacked full-width class cards**, each with the start time as a 34/600 rounded numeral in class-blue at the leading edge, the course 17/600, and "וולפסון 206 · הרצאה" as one secondary line. The current class card shows a thin progress bar along its bottom edge (RTL: it fills right to left). Tap → the card **expands to a full-screen detail** (lecturer, location, materials for that course, next homework).
Palette (light / dark):
* background #F2F2F7 / #000000 · cards #FFFFFF / #1C1C1E · text #000 / #FFF · secondary #6C6C70 / #98989F
* **category tints (iOS 26 system colours, verified)**: classes **blue** #0088FF fill, text #1E6EF4 (4.57:1) / #0091FF (5.26:1 on #1C1C1E) · homework **orange** #FF8D28, text #C55300 (4.55:1) / #FF9230 (7.62:1) · exams **pink** #FF2D55, text #E7124D (4.57:1) / #FF375F (4.83:1) · news **indigo** #6155F5 (5.09:1) / #6D7CFF (4.84:1). Tints appear only on the category label + numeral, never as card fills.
Type pairing: system-ui for Hebrew + **`ui-rounded` (SF Pro Rounded) for all numerals**, as Fitness does. The hero numeral is **72/200** (thin, like Weather) and tile numerals **34/600**. The fallback for numerals on non-Apple devices is system-ui tabular.
Motion moments: card press `scale(.97)` + release `--ease-snappy`; **card → full-screen detail** via a View Transitions shared element (card background, numeral and label each named), `--ease-smooth`, with the back gesture/close reversing it; the hero numeral rolls digits each minute; the 2-up tiles fade up 8px with a 40ms stagger on first load only; the exam countdown never animates (it's days).
**Signature moment:** **the hero card becomes the class.** Tap "25 דק׳ · מבוא…": the card grows to fill the screen, the numeral glides up to become the detail's title row, and the lecturer, room and materials slide in beneath. Close it and it shrinks back into its slot on Today.
Deliberately avoids: a uniform 2×2 grid (only one 2-up row per screen; the rest are full width), gradient sky headers, neon-on-black, more than one hero numeral per screen, charts for the sake of charts (only the class progress bar), glass cards.

### How the three differ
| | 1 סדר (Order) | 2 ציר (Axis) | 3 לוחות (Tiles) |
|---|---|---|---|
| Composition | grouped inset lists | a vertical timeline spine | stacked cards, one 2-up row |
| Today's first element | large title + "now" cell | board-style countdown + day ticker | hero card with a giant numeral |
| Colour logic | one tint (pencil orange) + course dots | status colours (mint / coral) in the times | 4 category tints on labels and numerals |
| Numerals | SF tabular, body size | **SF Mono**, board voice | **SF Rounded**, thin hero / semibold tiles |
| Signature motion | done → row folds away (Reminders) | gap offer → session drops in (spring) | card expands into its screen (shared element) |
| Feels like | Reminders / Settings | Structured × Flighty | Health × Weather × bit |
| Risk | too plain without perfect metrics | timeline needs care at RTL edges | could drift into "dashboard" |

---

## What failed or was swapped
* `https://www.apple.com/il/ios/ios-26/` → **404**; apple.com/il is English-only. Apple's Hebrew iPhone User Guide (support.apple.com/he-il) uses **English-UI artwork**, and Apple's Hebrew App Store pages show **English screenshots**, so **no official Hebrew iOS screenshots exist**. Apple's Hebrew web UI (App Store he-IL), the HIG RTL rules and the SF Hebrew font files stood in for them.
* The HIG publishes **no pixel metrics** for the tab bar, lists or sheets. Those numbers are **measured from official screenshots (±2pt)** or come from a **secondary** source (learnui.design) and are marked as such.
* Safari itself couldn't be run here (Chrome on macOS only). Safari support data comes from MDN BCD 8.1.8 and the WebKit release notes; `ui-rounded` + Hebrew and the backdrop-filter + mask-image scroll edge effect need **on-device verification**.
* Fantastical's marketing page shows almost no product UI, so its App Store screenshots were used. Craft and Arc Search were not opened (Linear was enough for the wildcard).
* The WebKit Safari 26.0 post (via WebFetch) does not cover View Transitions; their support came from BCD + the Safari 18.2 post.
* The bouncy spring's base bounce of 0.3 is not on Apple's docs page (smooth and snappy are); it comes from WWDC23 "Animate with springs".

## Sources (all URLs)
Apple: https://developer.apple.com/design/human-interface-guidelines/materials · https://developer.apple.com/design/human-interface-guidelines/tab-bars · https://developer.apple.com/design/human-interface-guidelines/sheets · https://developer.apple.com/design/human-interface-guidelines/typography · https://developer.apple.com/design/human-interface-guidelines/motion · https://developer.apple.com/design/human-interface-guidelines/right-to-left · https://developer.apple.com/design/human-interface-guidelines/color (values via https://developer.apple.com/tutorials/data/design/human-interface-guidelines/color.json) · https://developer.apple.com/tutorials/data/documentation/swiftui/animation.md · https://developer.apple.com/tutorials/data/documentation/swiftui/animation/snappy(duration:extrabounce:).md · https://developer.apple.com/tutorials/data/documentation/swiftui/spring/init(duration:bounce:).md · https://www.apple.com/newsroom/2025/06/apple-elevates-the-iphone-experience-with-ios-26/ · https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/ · https://support.apple.com/he-il/guide/iphone/welcome/ios
App Store: https://apps.apple.com/us/app/reminders/id1108187841 · https://apps.apple.com/il/app/reminders/id1108187841?l=he · https://apps.apple.com/us/app/calendar/id1108185179 · https://apps.apple.com/us/app/fitness/id1208224953 · https://apps.apple.com/us/app/health/id1242545199 · https://apps.apple.com/us/app/weather/id1069513131 · https://apps.apple.com/us/app/fantastical-calendar-tasks/id718043190 · https://apps.apple.com/us/app/structured-daily-planner/id1499198946 · https://apps.apple.com/il/app/bit/id1182007739?l=he · https://apps.apple.com/il/app/id498477945?l=he · https://apps.apple.com/il/app/id943905271?l=he
Products: https://culturedcode.com/things/ · https://flexibits.com/fantastical · https://structured.app · https://flighty.com · https://linear.app/mobile
Web platform: https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ · https://webkit.org/blog/16301/webkit-features-in-safari-18-2/ · https://developer.chrome.com/articles/scroll-driven-animations · https://github.com/mdn/browser-compat-data (data.json 8.1.8, 2026-11-02) · https://npmjs.com/package/ios-haptics · https://github.com/ionic-team/ionic-framework/issues/29942
Fonts: https://fonts.google.com/metadata/fonts · https://fonts.google.com/specimen/Noto+Sans+Hebrew · https://fonts.google.com/specimen/Google+Sans · https://fonts.google.com/specimen/IBM+Plex+Sans+Hebrew
Secondary: https://learnui.design/blog/ios-design-guidelines-templates.html (iOS 26 metrics) · https://www.tweaktown.com/news/112090/apple-is-adding-a-liquid-glass-slider-in-ios-27-after-a-year-of-user-complaints-about-readability/index.html · https://siliconangle.com/2026/06/08/apple-refines-liquid-glass-design-expands-child-safety-tools-wwdc/ · https://en.wikipedia.org/wiki/Flighty · https://blakecrosley.com/guides/design/flighty (commentary)
