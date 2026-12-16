# Visual research, round 4: the Mac window (≥ 900px) → buildable specs

Back to [round-4 brief](brief.md) · [main](../../main.md) · builds on [round-3 research](../round3/research.md) (Revolut / Structured /
Linear / Flighty tokens, gradient-border, edge-glow and timeline CSS) and the shipped "ארנק" system in [ui.md](../../ui.md).
Mac wrapper: [mac-app.md](../../mac-app.md).

Date: 2026-11-06. This round answers one question: **what does the Wallet design look like with desktop grammar?** The phone is
not touched. Round-3 tokens (`--c0…--c3` skins, `--tile`, `--hair`, `--acc*`, `linear()` springs) are the starting point and are
referred to by name. Screenshots were looked at but are **not saved in the project** (copyright); they are only described.

## How each reference was studied

| # | Reference | Method | Confidence |
|---|---|---|---|
| 0 | **Apple HIG (macOS 26/27)**, sidebars + WWDC25 sessions 310/356 | HIG fetched as Apple's JSON (`/tutorials/data/design/human-interface-guidelines/sidebars.json`), WWDC notes via WebFetch, apple.com/macos hero image viewed | Guidance verified; **Apple publishes no pixel metrics** for Tahoe sidebars |
| 1 | **Apple Calendar** (macOS 26) | Prior knowledge + Mail toolbar image from apple.com; no current Calendar screenshot found | *Not verified this session* |
| 2 | **Fantastical for Mac** | Mac App Store screenshots (1440×900) viewed, measured by proportion | Layout verified, numbers approximate |
| 3 | **Notion Calendar** | App Store (the listing only has iPad/iPhone art) + web search for shortcuts | Chip style verified on iPad; Mac sidebar *unverified* |
| 4 | **Things 3 for Mac** | Mac App Store screenshots (1600×1000) measured | Verified by proportion |
| 5 | **Linear desktop** | Chrome: the app mock on linear.app is live DOM, so **computed styles were read with JS** + linear.app/now redesign post | **Numbers verified (CSS)** |
| 6 | **Structured** (iPad/Mac) | App Store iPad screenshot viewed; round-3 measurements reused | Verified (iPad) |
| 7 | **Revolut web / Business** | revolut.com/business loaded in Chrome: marketing art only, no dashboard; app.revolut.com needs login | *Desktop dashboard not verified*; round-3 tokens apply |
| 8 | **Craft (Mac)** | Mac App Store screenshot viewed | Verified by proportion |
| 9 | **Raycast** | Raycast blog "A fresh look and feel" + community DESIGN.md extractions | Behaviour verified; radii *unofficial* |
| 10 | **Flighty for Mac** | Mac App Store screenshots (1440×900) viewed | Verified by proportion |
| 11 | **Copilot Money for Mac** (wildcard, gradient dashboard) | Mac App Store screenshots (1600×1000) viewed, measured | Verified by proportion |

**Important context found:** macOS 27 "Golden Gate" (apple.com/macos now shows it) **drops the inset floating sidebar**: sidebars
go edge to edge again, icons keep their colour, toolbars regain dividers (mjtsai.com, 2026-06-09, quoting MacRumors). The client's
Mac is on macOS 26 (Darwin 25). So: *design must look native on both* → a translucent sidebar that is **flush by default** and
can be drawn as a floating pane is the safe choice (Direction A floats on purpose, B and C are flush).

**Wrapper facts (from `mac/App.swift`):** default window **1180×820**, min 380×560, transparent title bar, `--safe-t: 28px`,
page draws its own background (`drawsBackground=false` over `windowBackgroundColor`). Menu already owns **⌘R (reload), ⌘+/−/0
(zoom), ⌃⌘F, ⌘M, ⌘W, ⌘H, ⌘Q**. Keys with no menu item (⌘1…⌘7, ⌘K) reach the page. Backdrop blur in the page only blurs
**the page's own wallpaper**, not the desktop (real desktop vibrancy would need an `NSVisualEffectView` + transparent page; a
wrapper change, not needed for this round).

---

## 0. Apple HIG for macOS 26 sidebars / toolbars (what Apple actually says)
* "Sidebars can float above content in the Liquid Glass layer". **Extend visually rich content beneath the sidebar** (or mirror it
  with a background-extension effect). → our tab wallpaper should run *under* the sidebar.
* Row height, text and glyph size **depend on the user's sidebar size (small / medium / large)**. Community values (macos_ui):
  small 24pt row / 12pt icon, **medium 28pt / 16pt (default)**, large 32pt / 20pt. *Unverified against Apple.*
* Max **two levels** of hierarchy; succinct group titles; icons in the accent colour, fixed colours only when they mean something.
* **Auto-hide the sidebar when the window shrinks** (Mail does); offer Show/Hide Sidebar in the View menu (standard key ⌃⌘S).
* **Don't put critical information or actions at the bottom of a sidebar** (people drag windows so the bottom is off-screen).
  → sync *status* at the bottom is fine; the sync *action* must also live in the toolbar/palette.
* WWDC25-310: sidebar = "a pane of glass that floats above the window's content"; **inspectors use edge-to-edge glass beside the
  content**; toolbar items are grouped on shared glass capsules; mini/small/medium controls stay rounded-rect, large/xl are
  capsules. WWDC25-356 concentricity: **inner radius = outer radius − padding**; capsules = half height. Tahoe gave toolbar
  windows a larger corner radius than titlebar-only windows (ours is titlebar-only); exact values not published.
* apple.com Mail image (verified): toolbar actions as **grouped glass capsules** (~44pt tall at large size), selected message row is
  a **solid accent-filled rounded rect (~12pt radius) inset from the column edge**; content scrolls under the toolbar with a soft
  scroll-edge fade.

---

## 1. Apple Calendar (macOS 26) *(not verified this session; from prior knowledge)*
**Feeling:** quiet, system, trustworthy.
* **Sidebar:** glass, ~220pt; calendars list with coloured checkboxes, mini-month at the bottom; hides with ⌃⌘S.
* **Layout:** toolbar capsules on top: `Today`, `‹ ›`, a segmented `Day | Week | Month | Year`, search. Week view fills the rest.
* **Week grid:** hour gutter on the leading side, hour hairlines (half-hour fainter), **all-day row on top**, today's date in a red
  filled circle, **red now-line with the time in the gutter** (faint across other days), events = **tinted fill + 3pt leading bar** in
  the calendar colour, title semibold 11–12pt, time regular. Free time = empty grid.
* **Hover / select:** selected event becomes the saturated colour with white text; double-click → popover inspector next to the event.
* **Keyboard:** ⌘T today, ⌘1–4 Day/Week/Month/Year, ⌘←/⌘→ previous/next, ⌘N new event.
* **Signature:** the popover-inspector anchored to the event. **Steal:** solid-selected vs tinted-unselected event states; ⌘-number
  view switching. **Avoid:** its flat, colourless chrome (our identity is the gradient).

## 2. Fantastical for Mac (App Store, 1440×900 art)
**Feeling:** friendly, colourful, fast.
* **Sidebar:** dark floating glass (Tahoe style) ≈ 23% of window: mini-month with **coloured event dots under each date**, then a
  day-by-day event list (dot + time + title), calendar-set picker at the bottom.
* **Week grid:** day header = 7–8pt caps weekday over a 14pt date; **today's date in a filled blue circle**; all-day row of **tinted
  pills**; events = **pale tint + 2pt leading bar, time on line 1 in the event colour, title line 2**; red 1px now-line with a dot on
  today's column and a red time label in the gutter; hour hairlines only; overlapping events split the column.
* **Toolbar:** `‹ Today ›` + capsule segmented `Day | Week | Month` + search pill.
* **Signature:** linked sidebar list ↔ grid (select one, the other follows). **Steal:** time-in-colour on line 1 (Flighty's
  "colour inside the data"), dot-stacks on the mini-month. **Avoid:** marketing-level saturated orange/purple blocks; reviewers note
  dense overlaps get cramped.

## 3. Notion Calendar (iPad art; Mac assumed same grammar)
**Feeling:** editorial, calm, keyboard-native.
* **Chips (verified):** text-only event lines with a **2px leading colour bar**, multi-day events as tinted bars; **past events are
  drawn in a faded tint, today/future in full colour** — time is legible without a now-line.
* **Keyboard (search):** single keys W/M/D views, T today, C create, digits = number of days shown, **⌘K command menu** (find
  "time zone" etc.). Time-zone columns can be dragged in. Event details open in a **right side panel** (*unverified on Mac*).
* **Steal:** past = faded; single-key view switching; side-panel details. **Avoid:** text-only chips at our density (classes need a
  block that shows duration).

## 4. Things 3 for Mac (App Store, 1600×1000 art, measured)
**Feeling:** airy, crafted, gentle.
* **Sidebar:** light translucent grey, **27% of the window**; row pitch ≈ 11.5% of sidebar width (→ **28px at 240px**); 16px
  coloured glyphs; **grey rounded selection (≈6px radius) inset ~6px**; red count badge + grey count trailing; **groups separated by
  space, not lines** (Inbox / Today… / Logbook / Areas); bottom bar `+ New List` + filter icon.
* **Content:** one generous column, big 22pt title with a glyph, calendar events pinned as a **tinted inset block above tasks**,
  "This Evening" section with a hairline under the header. Detail opens **in place / in its own window**, not a sheet.
* **Popover:** "When" picker is a dark rounded popover (radius ≈ 12) with a mini-month: popovers can be dark even in light mode.
* **Signature:** the item expands in place into a card. **Steal:** space-not-lines grouping, count badges, calm 28px rows.
  **Avoid:** its single column at 1600px wide (wasted width for a dashboard app).

## 5. Linear desktop (computed CSS from the live app mock on linear.app)
**Feeling:** precise, dark, fast.
| Part | Verified value |
|---|---|
| Window | radius **12px**, bg `#090A0B`, **8px padding around everything** |
| Sidebar (`nav`) | **232px** wide, padding `8px 16px 16px 8px`, flush on the window bg, **no glass, no border** |
| Row | **28px** high, 2px gap (30px pitch), `padding: 0 7px`, radius **8px**, icon **14px**, 13px / **510**, `#D0D6E0` |
| Selected / active row | bg `rgba(255,255,255,.04)` (barely there; the label stays the same colour) |
| Section header ("Workspace ▾") | 24px row, **12px / 510, `#62666D`**, collapsible chevron |
| Content pane | **inset card**: radius **8px**, `border: 1px solid rgba(255,255,255,.05)`, bg 1% white, `box-shadow: 0 0 0 2px rgba(0,0,0,.2)` |
| Page title | 20px / 590 / −0.24px |
| Agent panel | a second inset card floating at the inline-end with its own header (= an inspector) |
* 2026 redesign post: neutrals warmer, sidebar dimmed, smaller/fewer icons, headers simplified, themes generated in **LCH** from
  base + accent + contrast; layouts = list / board / timeline / split + **side panel for properties**.
* **Signature:** the content pane as one inset card on a darker frame. **Steal:** that composition, 28px rows, near-invisible
  selection, edge-light (round-3 §3.2). **Avoid:** its monochrome; our gradients must stay.

## 6. Structured (iPad art)
**Feeling:** playful, linear, motivating.
* Week strip on top: weekday + date, **stacked mini-dots in each day's task colours**; today's date in a filled coral circle.
* Timeline: capsules sized by duration, white glyph at top, **live capsule filled to "now"**, done = strikethrough + filled check;
  spine segments take the colour of the item above; dashed spine = free time ("30 min of free time?").
* **Steal:** the dot-stack per day (for the sidebar mini-week and the Week header), free time as an *offer*. **Avoid:** 44pt
  capsules on a desktop grid: too big; keep the capsule only on Today's day timeline.

## 7. Revolut web / Business *(desktop dashboard not verified)*
**Feeling:** bold, glossy, confident.
* Round-3 verified tokens still hold: wallpaper that fades into the page, graphite tiles (`#2F3336` on `#191D20`), pill glass
  `rgba(255,255,255,.1) + blur(16px)`, menu panel `rgba(0,0,0,.5) + blur(85px)` radius 24, one hero number with small decimals.
* Expected desktop grammar (*unverified*): left icon+label nav, a centred column with the account hero over its wallpaper, a right
  column of cards (cards, transactions). **Steal:** "wallpaper behind the hero, calm tiles below" at window scale. **Avoid:** a
  narrow centred phone-width column on a 1280px window.

## 8. Craft (Mac, App Store art)
**Feeling:** soft, editorial, Tahoe-native.
* Toolbar: **separate glass capsules** (sidebar toggle with chevron, round `+`, title, segmented `Inbox | Today | Upcoming | All`).
* Calendar: agenda of **day cards**: a tinted day label block (radius ≈ 12, light blue wash, "Sep 1. **Today** Tuesday") beside a
  list of **coloured `time · title` lines**, then tasks with flag chips (`⚑ Aug 28` in red tint) and `Inbox` grey tags.
* Content sits on a **white rounded card (radius ≈ 20) inset in a light grey window** → the same inset-pane idea as Linear, softer.
* **Steal:** tinted date-label block, flag chips for due dates, segmented capsule filters. **Avoid:** serif marketing tone.

## 9. Raycast
**Feeling:** instant, keyboard, compact.
* Blog: bigger search field, bigger leading icons, **bottom action bar**: current title/toast on one side, **available actions with
  their shortcuts** on the other; **⌘K opens the action panel**; compact mode hides chrome.
* Community extractions (*unofficial*): rows radius 6, buttons/inputs 8, palette card 10, keycaps 4, canvas `#07080A`, 1px `#242728`.
* **Steal:** the ⌘K palette as the second navigation (go to tab, open course, "plan free slot", sync), **shortcut hints rendered as
  keycaps** in menus and tooltips. **Avoid:** a launcher-only UI; our users also click.

## 10. Flighty for Mac (App Store art)
**Feeling:** cinematic, data-calm.
* **Floating list pane** (≈26% of window, inset ~8px, radius ≈16, white) over a **full-bleed map** that is the content;
  rows ≈72px: leading column with a **big countdown "16 / HOURS"**, then flight code 10pt grey, route 13pt semibold, two time chips
  (status glyph + code + time), status word coloured ("On Time" green), hairlines inset to the text column.
* **Signature:** the content runs under the floating list (HIG "extend content beneath the sidebar"). **Steal:** countdown
  column for exams/deadlines, rows-as-departure-board. **Avoid:** a map-like hero we don't have; our equivalent is the wallpaper.

## 11. Copilot Money for Mac (wildcard; App Store art, measured)
**Feeling:** premium, nocturnal, data-rich.
* **Sidebar:** ≈20% of window on navy `≈#0B1222`; search field (radius 6, 1px border) under the traffic lights; rows pitch
  ≈ 34px, 16px glyphs; **selected = solid soft-blue fill (`≈#6E9CF0`) radius ≈6 with dark text**; trailing counts; section headers
  11px caps (`MY ACCOUNTS`), then accounts with coloured dots + right-aligned amounts.
* **Content:** 60px header ("Dashboard") with a hairline; **2-column grid of panels**, panel radius ≈8, 1px lighter border, padding
  ≈32px, ≈46px gutters; panel header = title + caps link "TRANSACTIONS ↗"; gradient lives in **the data** (yellow→green spend line,
  red/green progress bars, tinted category chips), not in panel fills; big values 20px semibold.
* **Steal:** colour-in-data, panel header with trailing "הכול ↗", sidebar mini-list with values. **Avoid:** its 46px gutters
  (too loose for 1280×800) and English caps headers (Hebrew has no caps).

---

## Synthesis

### 1. Desktop conventions to keep (7+ references do this)
| Convention | Who |
|---|---|
| Sidebar with **28–34px rows**, 14–16px glyphs, **inset rounded selection**, groups separated by space or a small header | Apple, Fantastical, Things, Linear, Craft, Copilot, Notion, Flighty |
| **Top toolbar** with `‹ היום ›` + segmented view switch + search, not a bottom bar | Apple, Fantastical, Notion, Craft, Linear, Copilot, Things |
| Details in a **popover or side panel** next to the content, never a bottom sheet | Apple, Fantastical, Notion, Things, Linear, Craft, Flighty |
| Calendar events = **tinted fill + 2–3px leading bar**, time + title, colour = source | Apple, Fantastical, Notion, Craft, Linear (timeline), Structured (spine) |
| Today marked by a **filled circle on the date** + now-line in the gutter | Apple, Fantastical, Notion, Structured, Craft (text) |
| **Hover states** on every row/chip; selection ≠ hover | all |
| **Keyboard**: ⌘-numbers or single keys for views, ⌘K/⌘F search, arrows move selection | Apple, Notion, Linear, Raycast, Things, Fantastical, Craft |
| Count badges / trailing values in the sidebar | Things, Copilot, Linear, Apple Mail, Fantastical |

### 2. Mobile-isms to avoid on the Mac
* Bottom pill / tab bar; draggable nav indicator; thumb-sized 54px tabs.
* Full-width stacked tiles in one column; horizontal swipe deck as the main Today composition (turn it into a row of cards).
* Bottom sheets with grabbers; full-screen modals for details (→ inspector / popover / centred dialog for forms only).
* 16px inputs everywhere, 44px+ rows, 20–24px tile radii on small panels.
* Long 670–820ms springs for every state change: pointer UIs feel sluggish over ~250ms.
* Hidden-until-swipe actions, pull to refresh, long-press menus (→ hover actions + right-click context menu).
* English-style caps section labels (Hebrew has no case: use 11–12px / 600 in `--ink-2`).

### 3. Gap / opportunity for מעגל
No Mac app shows a **student's whole week in one grid**: fixed classes (timetable), *planned* study sessions (planner), due dates
(Moodle), exams (with prep), and **free time inside the user's study-hour availability**. Calendars show events but not
deadlines-as-pressure; Things/Linear show tasks but not time; Structured shows time but one day at a time. Also: **correct Hebrew
week** (Sunday at the right, short Friday, Shabbat) is unserved by every reference. The opportunity: a Week view where free
gaps are *offers* ("פנוי 1:30 · לתכנן חזרה?"), exams pull colour across the days before them, and the Wallet satin card is kept
for exactly one thing per screen.

---

## 4. Buildable specs (all behind `@media (min-width: 900px)`; logical properties so RTL is automatic)

### 4a. RTL sidebar
| Token | ≥ 1100px (full) | 900–1099px (rail) |
|---|---|---|
| width `--sb-w` | **232px** (Linear, verified) | **64px** icon rail |
| padding | `calc(var(--safe-t) + 10px) 10px 10px` | `calc(var(--safe-t) + 10px) 8px 10px` |
| row | **28px**, gap 2px, padding-inline 8px, radius **8px** | 48×40 centred icon button, radius 10 |
| icon | **16px** (macOS medium), stroke 1.6 | 18px |
| label | 13px / 500 (SF Hebrew has no 510), `--ink-2`; active `--acc-ink` 600 | tooltip after 500ms (+ keycap hint) |
| section header | 11px / 600 `--ink-2`, 20px high, 12px above | hidden; groups separated by 10px |
| count | 11px / 500 tabular, `--ink-2`; urgent = 18px pill `--bad` 12% | 6px dot at the icon's top-inline-end corner |

Order (top → bottom): **nav** (היום ⌘1, שבוע ⌘2, מערכת שעות ⌘3, שיעורי בית ⌘4, מבחנים ⌘5, חומרי לימוד ⌘6, הודעות ⌘7) →
header "בקרוב" → **mini-card** (next exam *or* next class, whichever is sooner) → flexible space → **sync status** row → הגדרות.
Settings sits at the bottom as the macOS-conventional ⌘, item (not critical, so HIG-safe).

```css
@media (min-width: 900px) {
  .shell { display: grid; grid-template-columns: var(--sb-w, 232px) minmax(0, 1fr) var(--insp-w, 0px);
           block-size: 100dvh; }                    /* RTL: column 1 = right edge, inspector = left edge */
  .sb { position: relative; display: flex; flex-direction: column; gap: 2px; overflow: hidden auto;
        padding: calc(var(--safe-t) + 10px) 10px 10px;
        background: color-mix(in oklab, var(--page) 64%, transparent);
        -webkit-backdrop-filter: blur(24px) saturate(150%); backdrop-filter: blur(24px) saturate(150%);
        border-inline-end: 1px solid var(--hair); }          /* the tab wallpaper runs under it (HIG) */
  .sb a { display: grid; grid-template-columns: 16px 1fr auto; align-items: center; gap: 8px;
          block-size: 28px; padding-inline: 8px; border-radius: 8px;
          font: 500 13px/1 var(--font); color: var(--ink-2); text-decoration: none;
          transition: background-color .15s ease-out, color .15s ease-out; }
  .sb a:hover { background: color-mix(in oklab, var(--ink) 6%, transparent); transition-duration: 0s; } /* Linear: in 0s, out 150ms */
  .sb a[aria-current="page"] { color: var(--acc-ink); font-weight: 600; }
  .sb-ind { position: absolute; inset-inline: 10px; block-size: 28px; border-radius: 8px;
            background: var(--acc-soft); box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--acc) 18%, transparent);
            translate: 0 var(--ind-y); transition: translate 220ms var(--ease-snappy); }  /* one shared pill */
  .sb a:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
}
@media (min-width: 900px) and (max-width: 1099px) { :root { --sb-w: 64px; } .sb .lbl, .sb-h, .sb-card .txt { display: none; } }
```
**Mini-card** (the only gradient in the sidebar, a jewel not a tile): 212×64, radius 12, satin of the item's skin
(`linear-gradient(135deg in oklab, var(--c1), var(--c2) 60%, var(--c3))`), 7% top wash, `--on-wall` text: line 1 course 12/600,
line 2 **countdown 20/650 tabular** ("בעוד 3 ימים", or "עוד 0:42 לשיעור"), line 3 room/date 11px. Rail mode → 40px circle with
the day count. Click → opens that item in the inspector.
**Sync row:** 8px status dot (`--ok` synced · `--warn` stale > 6h · `--bad` error, pulse ring as Linear `1.75s`), text
"סונכרן לפני 4 דק׳" 11px `--ink-2`; hover reveals "סנכרון ⌥⌘R". The action also lives in the palette (HIG: nothing critical at the bottom).
**Collapse:** < 1100px auto-rail (HIG/Mail), ⌃⌘S toggles hidden ↔ visible (stored in `ui`), < 900px the phone design takes over.
**Traffic lights:** top-*left*, i.e. over the content/inspector side in RTL, not over the sidebar. Recommended: a **unified
toolbar row** that starts at the window top (it absorbs the 28px title-bar band): `block-size: 52px`, controls vertically centred
with the lights (y ≈ 14–20), and `padding-inline-end: 80px` on whichever column touches the left edge (content, or the inspector
when open) so nothing sits under the lights. The sidebar uses `--safe-t` as its top padding.

### 4b. The 7-day Week grid (שבוע)
**Frame at 1280×800 (sidebar 232):** toolbar 52 → week header 44 → all-day row 28–76 → hour grid fills the rest **without scrolling**.
```css
.wk { --gut: 44px; --h0: 8; --h1: 22;                                   /* 08:00–22:00 = 14 h */
      --hr: clamp(36px, calc((100dvh - var(--safe-t) - 210px) / 14), 64px);  /* ≈ 40px at 800 tall */
      display: grid; grid-template-columns: var(--gut) repeat(7, minmax(0, 1fr));   /* RTL: gutter right, Sunday next to it */
      grid-template-rows: 44px auto calc(var(--hr) * 14); font-variant-numeric: tabular-nums; }
.wk[data-sat="slim"] { grid-template-columns: var(--gut) repeat(6, minmax(0,1fr)) minmax(0,.45fr); } /* empty Shabbat */
.wk-day { position: relative; border-inline-start: 1px solid var(--hair); }           /* hairline between days */
.wk-day::before { content:""; position:absolute; inset:0; pointer-events:none;           /* hour lines, half-hours fainter */
  background: repeating-linear-gradient(180deg, var(--hair) 0 1px, transparent 1px calc(var(--hr)/2),
              color-mix(in oklab, var(--hair) 45%, transparent) calc(var(--hr)/2) calc(var(--hr)/2 + 1px), transparent 0 var(--hr)); }
.wk-ev { position: absolute; inset-block-start: calc((var(--s) - var(--h0)*60) * var(--hr) / 60);   /* --s, --e = minutes */
         block-size: max(18px, calc((var(--e) - var(--s)) * var(--hr) / 60 - 2px));
         inset-inline-start: calc(var(--lane) * 100% / var(--lanes) + 2px); inline-size: calc(100% / var(--lanes) - 4px); }
```
| Item | Look | Why |
|---|---|---|
| **Header** | weekday 11/500 `--ink-2` over date 15/650; **today = date in 24px `--acc` circle, white**; under it a Structured **dot-stack** (≤4 overlapping 6px dots in the day's course colours); exam day gets a small ember satin dot | Apple/Fantastical/Structured |
| **Week summary** (in toolbar, sentence first) | "השבוע: 11 שיעורים · 3 הגשות · מבחן בחמישי · 9 ש׳ פנויות" 12px, numbers 600 | Flighty |
| **All-day row** (deadlines/exams) | lanes of 22px chips, max 3 lanes then "+2 עוד"; deadline chip = 1px `--hair-2` outline, ⚑ glyph in course colour, title 11/600, due time 11 tabular; overdue = `--bad` ink + 10% fill; done = struck, 50% | Craft flag chips |
| **Class block** | `background: color-mix(in oklab, var(--k) 15%, var(--tile)); border-inline-start: 3px solid var(--k); border-radius: 6px; padding: 3px 6px 3px 8px;` title 12/600 ink mixed 70% `--k` 30%, time + room 11/400 `--ink-2`; ≤ 30 min → one line | Apple/Fantastical |
| **Study session** (planned) | `background: color-mix(in oklab, var(--k) 7%, transparent); border: 1.5px dashed color-mix(in oklab, var(--k) 65%, transparent); radius 6;` leading ○ ring 10px; **done** → solid 18% fill + ✓ filled ring; **live** → Structured fill-to-now (`linear-gradient(180deg, tint 0 var(--p), …)`) | Structured |
| **Exam** (timed) | **the only satin block in the grid**: skin ember `linear-gradient(160deg in oklab, var(--c1), var(--c2) 55%, var(--c3))`, `--on-wall` text, radius 8, round-3 gradient border; the day column gets `color-mix(in oklab, var(--c2) 6%, transparent)` wash; the 3 days before get 4% / 3% / 2% ("exam gravity") | Wallet identity |
| **Due time inside hours** | 2px tick across the day column at the due minute in course colour at 60% + a 14px ⚑ marker at inline-end; hover joins it to its all-day chip | new |
| **Now-line** | today: 2px `--now` (`#D9423B` light / `#FF6B5E` dark), 8px dot at the inline-start (gutter side), gutter time in `--now` 11/650; other days 1px at 25% | Apple/Fantastical |
| **Past** | blocks `opacity:.55; filter: saturate(.6)`; past hours of today get a 3% `--ink` veil | Notion Calendar |
| **Free time** | computed gaps ≥ 45 min **inside the user's study-hour windows** (Settings → study hours): `background: color-mix(in oklab, var(--ok) 5%, transparent)`, no border at rest; **hover** → 1px dashed `--ok` 50% outline + label "פנוי 1:30 · תכנון" 11px; click → popover "לתכנן חזרה ל־…" with the 2–3 most urgent tasks | Structured "free time?" |

**Hover popover:** opens after **350ms** on a block/chip (0ms if another popover is already open), closes 120ms after leave;
280px wide, radius 12, `background: color-mix(in oklab, var(--tile) 82%, transparent); backdrop-filter: blur(20px) saturate(150%);`
1px `--hair`, shadow `0 10px 30px -12px rgb(0 0 0 / .35)`; placed beside the block on the side with more room; content: title,
time range (`<bdi dir="ltr">`), room · lecturer, course chip, footer hints in keycaps `↩ פתיחה  ⌫ הסתרה`. Never interactive except links.
**Click / ↩** → inspector (4d). **Double-click empty slot** → new study session at that time (inspector in create mode).
**Drag** a study session to move it (snap 15 min; optional, phase 2).

### 4c. Dense desktop panels
| Token | Value | Source |
|---|---|---|
| content padding | 20px (rail mode 16px); max content width 1320px | Copilot (tightened) |
| grid | 12 columns, **gap 12px** | Linear/Copilot |
| panel | radius **12px**, padding **14px 16px**, `background: var(--tile-bg)`, `border: 1px solid var(--hair)`; light shadow `0 1px 2px rgb(20 22 27 / .04)`; dark `0 0 0 1px rgb(0 0 0 / .2)` (Linear ring) | Linear/Things |
| panel header | 28px: title 13/600 `--ink`, trailing link "הכול ‹" 12/500 `--acc-ink`; 8px below | Copilot |
| rows | **32px** (list) / **44px** (two-line Flighty row); hairline separators inset to the text column; hover 5% `--ink` | Flighty/Things |
| inner radii | chips 6, rows 8, panels 12, hero 16 (concentric: hero 16 − 4 padding ring → 12 inner) | HIG 356 |
| type | page title 22/650 −0.01em; panel title 13/600; body 13/400; meta 11–12 `--ink-2`; KPIs 20–28/650 tabular | Linear/Flighty |
| gradient border | round-3 §3.2(a) `.gborder` on **hero + focused panel only** | Linear |
| edge glow | round-3 §3.2(c) in the panel's course colour at 14–20%, inline-start-top corner (right-top in RTL) | Linear |
| satin | **hero only** (one per screen): `linear-gradient(135deg in oklab, var(--c0), var(--c1) 40%, var(--c2) 75%, var(--c3))` + 7% top wash + `--card-shadow` | Wallet |
| wallpaper | the tab's skin fades from the window top: `linear-gradient(180deg in oklab, color-mix(in oklab, var(--c2) 22%, var(--page)) 0, var(--page) 360px)`; runs under the sidebar | Revolut/HIG |

### 4d. Inspector (replaces bottom sheets on Mac)
* **Placement:** left edge (inline-end in RTL), full height, **edge-to-edge glass** (WWDC 310), `--insp-w: 340px`.
  ≥ 1240px: **pushes** content (grid column grows); 900–1239px: **overlays** content with `box-shadow: 0 0 40px rgb(0 0 0 / .18)`.
* **Anatomy:** 52px header aligned with the toolbar (title 15/650, close ✕ with "Esc" tooltip, reserve 80px for traffic lights
  on its inline-end side); a 96px **satin strip** in the item's skin with the countdown (the Wallet card, shrunk); sections with
  12/600 headers, 32px property rows (label `--ink-2` 12px, value 13px), actions as a top button row (not the bottom).
* **Content per type:** class (time, room, lecturer, Moodle link, this week's materials) · deadline (due, hours estimate/done steppers,
  "עשיתי", hide) · session (move/resize time, link to task) · exam (prep %, study plan list) · news (full text) · file (opens viewer).
* **Forms** (new task, edit class) use the same inspector; destructive confirmations use a centred 400px dialog, radius 14.
* Keyboard: Esc closes and returns focus to the originating block; ↑/↓ moves to the next item *while open* (Mail-like).
```css
.insp { grid-column: 3; position: relative; inline-size: var(--insp-w); padding: var(--safe-t) 16px 16px;
        background: color-mix(in oklab, var(--tile) 80%, transparent); backdrop-filter: blur(28px) saturate(160%);
        border-inline-start: 1px solid var(--hair); }
@media (max-width: 1239px) { .insp { position: fixed; inset-block: 0; inset-inline-end: 0; z-index: 20; } }
```

### 4e. Motion (desktop tempo: shorter than the phone's 670–820ms springs)
Reuse the existing `linear()` springs at **shorter durations** (the curve is a shape, the duration is set per use), and add
`--ease-out-quint: cubic-bezier(.23,1,.32,1)` and `--ease-out-expo: cubic-bezier(.19,1,.22,1)` (both Linear, verified).
| Interaction | Animation | Duration / easing | Reduced motion |
|---|---|---|---|
| Hover on rows/chips | bg fade in **0ms**, out **150ms** | ease-out | same (no movement) |
| Sidebar selection | shared pill slides | **220ms** `--ease-snappy` | instant |
| Tab switch (⌘1…) | outgoing fade 80ms; incoming opacity 0→1 + `translateY(6px)` | **180ms** `--ease-out-quint`, via View Transitions `::view-transition-new(main)` | opacity 120ms |
| Wallpaper hue between tabs | cross-fade of two layers | 400ms ease-out | instant |
| Week ← / → | grid columns slide 24px in the time direction + fade | 200ms `--ease-out-quint` | opacity only |
| Hover popover | `scale(.98)→1` + fade (Linear scaleIn), origin at the block | 140ms in / 100ms out | fade 100ms |
| Inspector open | `translateX(-16px)→0` (from the left edge) + fade; content column reflow via View Transition | **240ms** `--ease-out-expo`; close 180ms | fade 120ms, no slide |
| Panel enter (first paint of a tab) | stagger 24ms per panel, max 6, opacity + 4px | 220ms | none |
| Countdown change | round-3 digit roll | 600ms `--ease-snappy`, 25ms stagger | number swaps |
| Now-line | moves each minute with `transition: translate 1s linear` | – | jumps |
| Sync pulse | ring `0 0 0 0 → 0 0 0 8px transparent` | 1.75s `cubic-bezier(.66,0,0,1)` infinite, only while syncing | static dot |
Rules: transform + opacity only; never animate `backdrop-filter` or `grid-template-columns` directly; no overshoot on anything
bigger than a pill; nothing > 300ms on pointer feedback.

### 4f. Keyboard
| Key | Action | Note |
|---|---|---|
| ⌘1 … ⌘7 | היום, שבוע, מערכת שעות, שיעורי בית, מבחנים, חומרי לימוד, הודעות | free in the wrapper (no menu items); add them to the "תצוגה" menu later for discoverability |
| ⌘, | הגדרות | macOS standard; needs a menu item in `App.swift` |
| ⌘K | command palette (go to tab, open course/file, "תכנון זמן פנוי", sync, theme) | Raycast/Linear |
| ⌃⌘S | show / hide sidebar | Apple standard |
| ⌥⌘I | show / hide inspector | Apple apps (Keynote, Xcode) |
| ⌥⌘R | sync now | ⌘R is already *Reload* in the wrapper |
| ⌘F | search in the current tab (Materials: files) | |
| T | jump to today / this week | Notion/Apple (single key only when focus isn't in a field) |
| ← / → | Week: previous/next **day selection** in *visual* direction (← = later in RTL); ⇧← / ⇧→ = week | mirrors RTL |
| ↑ / ↓ | previous/next item within a day or list | |
| ↩ / Esc | open in inspector / close inspector, popover, palette | |
| Space | Quick-look a file (Materials) or toggle "עשיתי" on a task | Finder convention |
| N | new task / study session (at selection) | Things/Notion use C/N |
| ? | shortcut cheat sheet (keycaps grid) | Linear |
Tooltips show the keycap (`⌘2`) after 500ms hover; keycaps: 18px high, radius 4, 1px `--hair-2`, 11px SF Mono.

---

## 5. Three style directions (same Wallet palette family, light + dark)

### A. "זכוכית" (Glass): Calendar-native
**Concept:** "A Mac calendar that happens to be gorgeous": Tahoe glass floating over the tab's gradient wallpaper; few boxes, lots of canvas.
**Draws on:** Apple Calendar + Mail (Tahoe), Fantastical, Flighty Mac (content under a floating pane), Craft toolbars, HIG.
* **Sidebar:** **floating glass pane**, inset 8px from the window's top/right/bottom, radius **18px** (concentric with the window),
  232px, `blur(28px) saturate(170%)` over the wallpaper which runs edge to edge beneath it; selection = Mail-style **solid `--acc`
  fill with white label** (radius 10). Mini-card satin. (On macOS 27 it can drop the inset with one variable: `--sb-inset: 0`.)
* **Toolbar:** grouped glass capsules (36px tall): `‹ היום ›` · segmented `יום | שבוע | חודש` (Week tab) · search · sync.
* **Today @1280×800:** wallpaper of the current/next item's skin across the top 360px. Row 1: **three satin cards side by side**
  (the phone deck unrolled: now/next class 1.4fr, next deadline 1fr, next exam 1fr; 168px tall, radius 18). Row 2 (fills the rest):
  right 60% = Structured day timeline (capsules 32px wide, free-time offers inline); left 40% = "הגשות קרובות" Flighty rows +
  "הודעות" 3 rows, no panel borders, separated by 24px whitespace and 11px headers.
* **Week @1280×800:** borderless canvas grid, hairlines only, wallpaper faint behind the header; exam blocks satin; free time
  green-washed; hover popover glass; inspector = edge-to-edge glass from the left.
* **Panels:** almost none: glass for chrome, whitespace for grouping, satin for heroes.
* **Signature moment:** **the wallpaper follows attention**: hovering or selecting an item cross-fades the window wallpaper to its
  skin (indigo class → ember exam), refracted through the floating sidebar.
* **Motion:** soft and spatial: popovers scale from the block, inspector glides, wallpaper 400ms cross-fades, pill spring 220ms.
* **Avoids:** boxes inside boxes, dense tables, dark-only looks, keyboard-first UI chrome (shortcuts exist but are invisible).

### B. "דיוק" (Precision): pro-tool, Linear-dense
**Concept:** "Linear for your semester": one inset pane on a darker frame, keyboard-first, everything visible at once; gradients
become *light* (edge glows, gradient borders) instead of fills.
**Draws on:** Linear (verified CSS), Raycast, Notion Calendar, Things (rows), Copilot (colour in data).
* **Sidebar:** **flush, no glass**, on the window frame colour (light `#EEF0F3`, dark `#0E0F11`), 232px, Linear rows (28px, 8px radius,
  selected = 5% ink fill + `--acc-ink` label + 2px `--acc` bar at the inline-start edge). Mini-card is a hairline card with a
  16% course-colour edge glow, not satin. Collapsible sections ("קורסים ▾" lists courses with colour dots + open-task counts).
* **Content pane:** one inset card, 8px from the frame, radius 10, `1px --hair`, Linear outer ring; 44px header inside the pane
  with breadcrumbs + view switch + filter chips; the toolbar *is* the pane header.
* **Today @1280×800:** a 72px **satin "now strip"** across the top of the pane (the only satin: "עכשיו: מבני נתונים · עוד 0:42 ·
  חדר 104"). Below, **three equal columns** of dense 32px rows, separated by hairlines not gaps: היום (timeline as rows with a 3px
  coloured duration bar) · הגשות (Flighty rows, countdown in colour) · מבחנים (exam rows with a prep progress tail). News collapses
  into the sidebar count. Everything fits without scroll.
* **Week @1280×800:** tight grid, hour 40px, blocks **radius 4** with Linear's recessed `inset 0 0 12px #0003` look in dark, 12px
  type; a **persistent split**: grid 68% | inspector 32% always docked (empty state = week stats). Keyboard selection ring
  (2px `--focus`) travels across blocks with arrows.
* **Panels:** hairline sections, not cards; gradient border only on the focused section.
* **Signature moment:** **⌘K palette** with Hebrew fuzzy search: type "פנוי" → a list of this week's free slots, ↩ plans the
  most urgent task into it, and the block lands in the grid.
* **Motion:** fast and flat: 100–180ms, ease-out-quint, no spring overshoot except the sidebar bar; hover in 0ms / out 150ms.
* **Avoids:** big hero cards, wallpaper washes, decorative blur, anything over 200ms; the phone's playfulness.

### C. "תצפית" (Overview): dashboard of panels, Revolut × Flighty
**Concept:** "Your semester's flight board": a bento grid of rich panels on the Wallet wallpaper; numbers big, colour in the data,
one satin hero per view.
**Draws on:** Revolut (wallpaper + hero number), Flighty Mac (countdown rows, progress curves), Copilot Money (panel grid),
Structured (week tracks), Craft (day cards).
* **Sidebar:** flush translucent (`blur(20px)` over the wallpaper), slimmer **208px**, larger mini-card (208×96 satin with digit-roll
  countdown), nav rows 30px with 16px glyphs in the tab skin colour (HIG: fixed colours that carry meaning: indigo / lagoon /
  ember / graphite).
* **Today @1280×800:** wallpaper top 320px; 12-col bento, 12px gaps, panels radius 14:
  row 1 = **satin hero "עכשיו/הבא" 6 cols × 200px** (big countdown 40/650, Revolut balance treatment: hours big, minutes small) +
  "הגשות" Flighty board 6 cols (4 rows × 44px, leading countdown column "2 / ימים"); row 2 = "השבוע" mini week (7 dot-stack
  columns + hours-planned curve) 4 cols · "מבחן הבא" prep ring 4 cols · "הודעות" 4 cols.
* **Week @1280×800:** a **week board**: summary strip of 4 KPI panels (52px: classes, study hours planned / free, deadlines, exam)
  then **7 day cards** side by side (RTL, 8px gutters, radius 14), each a rounded track with its own hour scale ticks, class
  blocks and dashed sessions; today's card gets the skin's satin header (date + dot-stack); Shabbat card slim. The grid is
  airier than A/B (hour ≈ 36px, blocks radius 8).
* **Panels:** every group is a card: `--tile-bg`, 1px `--hair`, 14px radius, header + trailing "הכול ‹"; colour lives in data
  (progress tails, coloured times, ember exam chips).
* **Signature moment:** **the week curve**: a Flighty-style progress curve in the "השבוע" panel showing planned vs done study
  hours, the dot on "now"; hovering a day lifts that day's card on the Week board.
* **Motion:** richest of the three: panel stagger on enter, digit rolls on countdowns, hover lift (`translateY(-1px)` + shadow,
  150ms), hero cross-fades between now/next with the wallpaper.
* **Avoids:** hairline-grid density, command-line feel, glass-on-glass; never more than one satin hero per screen.

### How the three differ
| | A זכוכית | B דיוק | C תצפית |
|---|---|---|---|
| Composition | canvas + floating chrome | one inset pane, columns/split | bento of cards |
| Density | medium | high (everything above the fold) | medium-low, big numbers |
| Sidebar | floating glass, solid accent selection | flush, 5% selection + bar | flush translucent, coloured glyphs, big mini-card |
| Gradient use | wallpaper follows attention + satin heroes | edge glows, gradient borders, one satin strip | wallpaper + one satin hero + colour in data |
| Week | borderless grid + glass inspector | tight grid + docked inspector, keyboard ring | 7 day cards + KPI strip |
| Tempo | soft spatial 180–400ms | flat fast 100–180ms | rich, staggered, digit rolls |
| Risk | Tahoe glass may date with macOS 27 | can feel cold vs the Wallet phone | can drift back toward "mobile tiles" |

---

## Not verified / open
* Apple Calendar macOS 26 week-view metrics (no screenshot found); Apple's Tahoe sidebar/window radii (not published).
* Revolut desktop dashboard (login-walled); Notion Calendar's Mac sidebar and side-panel layout (listing shows iPad only).
* Raycast radii (community extraction). macOS sidebar row heights per size (community values).
* All screenshot measurements are by proportion from marketing art (device frames and scaling vary ±10%).
* Contrast of course-colour text inside 15% tinted blocks must be pixel-checked (≥ 4.5:1) in both themes before shipping.

## Sources
* Apple HIG Sidebars: https://developer.apple.com/design/human-interface-guidelines/sidebars (JSON: https://developer.apple.com/tutorials/data/design/human-interface-guidelines/sidebars.json)
* WWDC25-310 Build an AppKit app with the new design: https://developer.apple.com/videos/play/wwdc2025/310/ · notes: https://wwdcnotes.com/documentation/wwdc25-310-build-an-appkit-app-with-the-new-design/
* WWDC25-356 Get to know the new design system: https://wwdcnotes.com/documentation/wwdc25-356-get-to-know-the-new-design-system/
* SwiftUI SidebarRowSize: https://developer.apple.com/documentation/swiftui/sidebarrowsize · macos_ui sizes: https://pub.dev/documentation/macos_ui/latest/macos_ui/SidebarItemSize.html
* macOS 27 sidebars/toolbars: https://mjtsai.com/blog/2026/06/09/golden-gate-sidebars-and-toolbars/ · apple.com/macos: https://www.apple.com/macos/
* Tahoe reviews: https://www.macrumors.com/2025/08/01/macos-tahoe-review · https://blog.kaleidoscope.app/2025/09/15/kaleidoscope-6-3-embraces-macos-tahoe/
* Fantastical (Mac App Store): https://apps.apple.com/us/app/id975937182?platform=mac
* Notion Calendar (App Store): https://apps.apple.com/us/app/notion-calendar/id1607562761 · settings: https://www.notion.com/help/notion-calendar-settings
* Things 3 for Mac: https://apps.apple.com/us/app/id904280696?platform=mac
* Linear: https://linear.app · https://linear.app/now/how-we-redesigned-the-linear-ui
* Structured: https://apps.apple.com/us/app/id1499198946?platform=mac
* Revolut Business: https://www.revolut.com/business/
* Craft: https://apps.apple.com/us/app/id1487937127?platform=mac
* Raycast: https://www.raycast.com/blog/a-fresh-look-and-feel · (unofficial) https://www.shadcn.io/design/raycast
* Flighty: https://apps.apple.com/us/app/id1358823008?platform=mac
* Copilot Money: https://apps.apple.com/us/app/id1447330651?platform=mac
