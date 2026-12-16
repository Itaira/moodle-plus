# UI / front-end (`public/`): "Moodle+"

**Name (2026-11-12):** the app was renamed from "מעגל" to **Moodle+**. It appears in: `index.html` (title, description, iOS home-screen
title), `manifest.webmanifest`, `app.js` (`APP_NAME`: tab titles, login card, Mac sidebar brand), the Mac wrapper (`mac/Info.plist`,
`mac/App.swift` menus, `mac/build.sh` bundle name) and the showcase stage. **RTL gotcha:** in Hebrew text a trailing "+" is drawn
on the wrong side ("+Moodle"), so markup wraps the name in `<bdi>` and plain strings end with a left-to-right mark
(`APP_NAME_TXT`, `\u200e` in the manifest, `\u{200E}` in the Swift menu items). Internal identifiers are unchanged (`Maagal`
executable, `MAAGAL_URL`, bundle id, `mo-theme`, the `.ics` PRODID). Older notes below and under `design/` still say "מעגל".

Back to [main](main.md). **Current design (shipped 2026-11-05): round 3, direction A "ארנק" (Wallet)**, refined per client feedback;
see [round3/brief.md](design/round3/brief.md) (client's words + decision), [round3/research.md](design/round3/research.md)
(Revolut / Structured / Linear / Flighty specs) and [round3/directions/a.md](design/round3/directions/a.md).
History: round 1 "טבעות" (TAU rings, shipped then replaced), round 2 (three Apple-native variations, rejected as "too simple").

## Sign-in screen (2026-11-12, phase 1)

Moodle sign-in replaced the shared-password login. Since phase 2 any TAU Moodle account can sign in, each into their own data
([multi-user.md](multi-user.md)); the footer says so.

### Tabs and the Today circles (changed 2026-11-12 with the group chat)
Phone tab bar: היום · מערכת · שיעורי בית · **חברתי** · חומרים. The exams screen (`#/study`) is no longer a tab; it opens from the
**מבחנים** circle on Today (circles: משימה · מבחנים · מערכת · הזמנת חדר · **קריירה** · סנכרון · **משוב**; **five visible** since the Career
circle was added, the rest by swiping; משוב, added 2026-11-16, is the last one, left of סנכרון: [feedback.md](feedback.md)). The Mac sidebar keeps מבחנים and adds חברתי (⌘8), and has a קריירה row
in its lower group ([career.md](career.md)). The chat screen itself is described in [social.md](social.md).

### הודעות: the text in the list (2026-11-16)
The owner asked to see what a Moodle alert says without opening anything. Three places changed (`newsPreview`, `prose` in
`public/app.js`):
* **The list** (`#/news`): under the title, up to two lines of the alert's own text (`.fr-p`), then the course / kind line.
  The title shares its line with the time; the preview and the kind line run the full width under them (`.news-list
  .fr-main` is `display: contents`, so the row's grid places them). Nothing is shown when the text only repeats the title.
* **Today's alert card**: the same two lines (`.nr-p`) between the title and the "kind · when" line.
* **The sheet** of a Moodle alert: Moodle's one-liner on top when it adds something (`.sh-brief`, usually who posted),
  then the whole text with web addresses as links (a Zoom link in an announcement can be tapped).
What the text is and where it comes from: [moodle-sync.md](moodle-sync.md) "What a notification says". The Mac's small
alerts panel on Today is unchanged (one line per alert); its inspector shows the same full sheet.

### Profile control (2026-11-12, phase 2)
Who is signed in, and sign out. `avatar()` draws a circle with the person's initials (blue→purple) and, on top, their Moodle photo
from `/api/me/photo` when they have one (the image removes itself on error, leaving the initials).
* **Mac:** a row `#sbMe` (avatar + name) in the sidebar directly **above** Settings; in the narrow sidebar just the avatar.
* **Phone:** a circle `#meBtn` (`.gbtn.me-btn`, 30px avatar) last in the **top pill** (`.tb-actions` in `index.html`), so it
  sits at the **left end**, after the settings button; `renderChrome()` fills it. The Mac layout has no top pill.
  (History, all 2026-11-12: first a circle in the theme row of Settings; the owner meant the top pill; then first placed at
  its right end and moved to the left end at the owner's request.)
* Both open the **profile sheet** (`openProfile()`, the normal dialog): large avatar, name, "חשבון TAU Moodle", the account id
  (select-all), a line saying the data is kept separately and sign-out does not delete it, and **התנתקות מהאפליקציה**.
  Dialogs now focus a non-danger button first, so Enter on open never signs out.
* The demo shows "נתוני הדגמה" and no id.
* Since 2026-12-03 the sheet also lets the person upload their own photo instead of the cartoon, or go back to it
  ([app-polish.md](app-polish.md), "Own avatar photo").

**Redesigned 2026-12-16** in the landing page's look (blurred real city behind one panel, the guide beside it): see
[landing/plan.md](landing/plan.md) §20; ids, forms, actions and the guide's logic below are unchanged.

`showLogin()` in `app.js` renders, top to bottom: the **"התחברות עם TAU"** button (opens the launch page with `confirmed=1`, see
[moodle-sync.md](moodle-sync.md)), the paste field -> `POST /api/signin` (errors map to Hebrew messages, `SIGNIN_ERR`), then the guide.
A demo button shows only on a local host. If the server reports `ownerUid` (no owner pinned yet), a modal shows it.

**The guide (2026-11-12, second version the same day; client: "use screenshots and explanations like this"):** one section
`#signinGuide` (classes `gd-*`) that plays **real annotated screenshots**, with the same steps written next to them.
* Pictures: `public/guide/*.webp` (592×1226). `compass`, `press`, `copy` are the owner's own phone screenshots with their red marks
  (source files were 296×613, so they are a little soft; **name blurred, initials covered, key line removed** before saving; redo
  that if they are ever replaced). `start` and `paste` are screenshots of this screen marked the same way.
* `signinSteps()`: **5 steps on any phone**, 4 on a computer. The extra one is "tap the compass" (the page moves to the phone's
  browser): stated plainly inside an iPhone home-screen app (`navigator.standalone`), and as an "if a window without an address
  bar opened" step on every other touch device, because a link opened from WhatsApp or another app lands in the same kind of
  sheet and the page cannot tell. (Until 2026-11-13 it was shown only in the home-screen app; the owner looked for it elsewhere
  and read its absence as "removed".) Long-press / right-click wording follows `(pointer: coarse)`.
* `guideGo(i)` shows a step and, while playing, moves on every 4.6 s; the current picture slowly zooms toward its marked spot
  (`--zo`). The written steps are buttons (tap = show it and stop the autoplay); the round button starts / stops. With
  `prefers-reduced-motion` nothing autoplays or zooms.
* Under the steps: a note for when the Moodle app opens by mistake (TAU always sends a `moodlemobile://` link, so a phone with
  the Moodle app can jump into it). The paste field's placeholder is `moodlemobile://token=…` for the same reason.
* Wide windows (`mac.css`): the picture sits next to the steps. The earlier drawn phone (`GD_SCENE`) and the older `sg-*` / `sga-*`
  guide were removed.

**Real-phone findings (owner's iPhone, 2026-11-12):**
* From the iPhone **home-screen app** the button opens TAU's page in an in-app sheet, and there the long-press menu has no "copy link".
  The owner's working route: use the sheet's own **"open in Safari"** step, then long-press → copy in Safari (Opera also works).
* Tried and **reverted the same day at the owner's request:** sending the page straight to Safari with the `x-safari-https://` link
  type (plus a "copy the address" fallback). The button is back to `window.open(..., '_blank')`. Do not re-add without the owner asking.
* The guide has that step for the home-screen app, using the owner's own screenshot (compass at the bottom right of the sheet).
* **Open question:** the owner's screenshots show a long-press menu with "Open in Private Tab" / "Copy Link Address" and a tab counter,
  which looks like Opera, not Safari. The compass opens the phone's **default** browser. Whether Safari itself offers a copy option for
  this link is still unconfirmed, so a friend whose default is Safari may get stuck at step 3.
* Settings → Moodle connection shows "מזהה החשבון שלך" (`profile.uid`), the id the owner pins as `OWNER_MOODLE_UID`.

## Mac layout "תצפית" (Overview), round 4 (2026-11-06)
Windows **≥ 900px wide and ≥ 520px tall** (the Mac app, a desktop browser, an iPad in landscape) get a desktop layout;
everything smaller (every phone, also in landscape) gets the phone design above, **unchanged** (verified pixel-for-pixel, 20 shots).
Design history: [round 4 brief](design/round4/brief.md) (client words, discovery answers, decision) · [research](design/round4/research.md) ·
[architecture](design/round4/architecture.md) · [direction C](design/round4/directions/c.md).
- **Files:** `public/mac.css` (loaded with `media="(min-width: 900px) and (min-height: 520px)"`, every rule inside the same query),
  the Mac section at the end of `public/app.js` (`MAC` media query, `isMac()` branches, `viewWeek`, sidebar render, shortcuts),
  and `<aside class="side" id="sb" hidden>` in `index.html`. The old ≥1000px block in `style.css` was removed.
- **Sidebar bottom** (2026-12-03, owner): the folding section holds sync, ספרייה (named חדרי לימוד until 2026-12-14, renamed to match the phone's circle, deployed by the owner the same day; the page itself is still titled חדרי לימוד), קריירה, התקדמות, theme and (owner
  only) אדמין. The profile and Settings sit below it in `.sb-keep` and show even when it is folded.
- **Floating sidebar, optional** (2026-12-16, owner: "i like only the floating pill nav menu on mac, add it and add an option
  to switch… default would be the current one"): Settings → מראה → **תפריט הצד → תפריט צף** (shown only in the Mac layout).
  Off by default; per device in `ui.sbFloat` (`mo-ui`), applied as `data-sbfloat` on `<html>` (`applySbFloat()` in `app.js`).
  `mac.css` "floating sidebar": the same sidebar, inset 10px from the window, radius 22, flat translucent glass (tile 72% +
  blur, a hairline, no shadow); `--sb-w` grows to 226px (rail: 82px) so `main`, toasts and centred pages make room. Works with
  every colour theme and the rail. From the round-5 exploration ([round5](design/round5/research.md)); the rest of that look was declined.
- **Logo goes home** (2026-12-03, owner): the sidebar's brand (`.sb-brand`, logo + Moodle+) is a link to `#/today`.
- **Shell:** 208px translucent sidebar on the right (tab-coloured glyphs, ⌘ hints on hover, news count, sliding selection pill,
  satin "בקרוב" card for the next exam/class with digit roll, sync status, theme, settings); 64px icon rail at 900–1099px.
  The bottom section (sync, ספרייה, קריירה, התקדמות, theme, profile, settings) folds behind a small chevron on its top
  line, like the phone's circles fold (owner 2026-12-02): folded by default, ^ while folded, v while open, remembered per
  device (`ui.sbOpen`, `sbFold`, `#sbMore` is `inert` while folded; ⌘, still opens settings). חדשות (⌘9) is in the nav
  for the people who have it ([news.md](news.md)).
  **קורסים** runs the full width: the old narrow course column (`main` as a 190px + rest grid) only applies when the old
  course list (`.mat-pills`) is on the page; the course cards (3 to a row) and a course's own page were squeezed into it
  (fixed 2026-12-02). Category tags show the Hebrew name only (`categoryName` in `lib/moodle.js`: TAU's two-language
  names had been glued into "פיזיקהPhysics").
  The phone's top glass circles and bottom pill are hidden. A 52px toolbar row per screen absorbs the title-bar band and keeps
  the traffic-light corner clear.
- **Screens:** היום = bento (satin "now/next" hero, departure-board deadlines, today's agenda + tomorrow, "השבוע" panel with the
  planned-vs-done curve, next-exam prep ring, news). **שבוע (new, Mac-only)** = 4 KPI panels + 7 day cards (Sunday on the right,
  today's header satin, Shabbat slim when empty): classes, dashed study sessions, deadlines and exams in the all-day row,
  now-line, free time (clickable since 2026-12-02: places your own session, see [timetable.md](timetable.md)), filters, ‹ היום ›, horizon note, hover popover. מערכת שעות = the recurring template as a 6-day board +
  course legend. שיעורי בית, מבחנים, חומרי לימוד (3 panes), הודעות, הגדרות = desktop pane layouts.
- **Details** open in a non-modal **inspector** (the existing sheet content, actions on top): pushes the content at ≥1400px,
  overlays below (always overlays on שבוע). Forms open as a centred panel. Esc closes.
- **Signature:** the week curve: planned study as a dashed line from a dot on "now", logged hours solid before it; hovering a
  day on the curve lifts that day's card (and vice versa); clicking a day on Today opens שבוע with it lifted.
- **Keyboard:** ⌘1–⌘7 tabs, ⌘, settings, ⌥⌘R sync, Esc; on שבוע ← / → weeks and T this week. The Mac app also lists these in its
  "עבור אל" menu ([mac-app.md](mac-app.md)).
- **Known limits:** the planner drops past sessions, so per-day "done" isn't drawable (the past is one logged level); exams have no
  duration, so a timed exam is a marker; not built: ⌘K palette, drag to move sessions, double-click to create.
- **Checks (2026-11-06):** phone parity OK (20 shots, frozen clock/state, tool in the session scratchpad: `phone-parity.mjs`, baseline in
  `variants/r4-baseline/phone`); axe on Today + Week, light + dark: only `meta-viewport`; no overflow at 900/1100/1280/1440; console clean; 32/32 unit tests.

## קריירה: the משרות tab (redesigned 2026-11-15)
The owner asked for the Career screen to "seem professional". What changed, and the rules it follows, are in
[jobs.md](jobs.md) "The screen". In short: tabs beside the title; a three-number summary that doubles as the quick
filters; one search row with collapsible filters; colour-coded field chips (one hue per field, `JB_HUE`, the only place
besides the salary board's families where hues other than the app's blue-purple are used); two-line job rows without
chips; and a job's details in the standard sheet / Mac inspector instead of a dialog. New classes are all `jb-*`
(`public/style.css` next to `.cr-*`, Mac overrides in `public/mac.css`).

## חומרי לימוד (redesigned 2026-11-15, "the same way" as קריירה)
The owner, after the Career redesign: "now redesign the same way the חומרים tab". Code: `viewMaterials` in `public/app.js`;
styles under "חומרי לימוד, redesigned" in `public/style.css`, Mac overrides in `public/mac.css`. No server change.

```
חומרי לימוד
[🔍 חיפוש בכל הקורסים…              ] [★ 3]     search every course; the star button shows only what you starred
(● מעגלים 11) (● מרוכבות 11) (● הסתברות 11) …    one chip per course, with how many items it has
┌ 11 מ־Moodle │ 240 מילים בסיכום │ 2 קבצים שלי ┐   the band: three numbers, and the switch between the course's parts
11 פריטים ב־5 נושאים              הקורס ב־Moodle ↗
┌ כללי                                   2 ⌄ ┐
│ [▤] סילבוס                              ☆  │
│     קובץ · 127 KB · 27 באוק׳               │
```

* **Before:** on the phone the three parts of a course (Moodle's materials, my summary, my own files) were one long
  column, so the summary and the uploads sat under every topic and file; the starred filter was the last chip in the
  course row, usually off-screen; each row carried a download button and a star.
* **The band** (`.sum-band`, shared with קריירה) shows the size of each part and switches between them on the phone
  (`ui.matPane`, remembered). The word count follows the typing. On the Mac the three parts stay side by side as before
  and the band is not shown.
* **Starred** moved next to the search field, with a count. Search and starred look in every course; their results say
  so ("16 תוצאות … בכל הקורסים"), each row says which course and topic, and "ניקוי" goes back to the course.
* **Rows** are two lines: the name (opens in the in-app viewer), then kind · size · date. On the phone the download
  button is gone from the row (the viewer has it); the Mac keeps it.
* **Result line** (`.res-bar`, shared): how many items in how many topics, and the link to the course on Moodle.
* Shared with קריירה since this change, under neutral names: `.sum-band` / `.sum-stat` (summary band), `.res-bar` /
  `.res-bar-t` / `.res-link` (result line), `.pill-n` (a count on a chip), `.cnt-badge` (a count on a button).
* Checked in a browser on the demo semester (2026-11-15): 390px light and dark, 300px (no sideways scroll), the Mac
  layout at 1090px light and dark; each pane, starred, search, a note being typed. Not checked: a real iPhone, a real
  course with hundreds of files, uploading a file.

## Library study rooms (2026-11-11)
New screen **חדרי לימוד** (`#/library`, not a tab): upcoming bookings, weekly rules, the booking form with ordered room chips
and live "תפוס" marks. Entry points: a card on Today (phone, above the unread news row), a toolbar button on the Mac Today and a
sidebar row, and a row in Settings. Bookings render as `_t: 'mine'` items with `lib: true` everywhere `dayItems()` is used and
open their own sheet; notices appear in הודעות with a purple door mark and a "ספרייה" filter. Full description: [library.md](library.md).
Checked on the Mac layout and at 390px (three phone frames); no horizontal overflow.
**Quick actions on the phone Today (same day, client request):** the row is now משימה · מערכת · **הזמנת חדר** (opens `#/library`) ·
סנכרון, and **מבחן** is a fifth circle past the edge: `.qa` is a horizontal scroller (each action 25% wide, scroll-snap, no
scrollbar), so the four main ones look as before and sliding the row reveals the rest. The feature's icon is books on a shelf
(`LIB_IC`), used on the button, the Today card, the sidebar, sheets and the source mark in הודעות.

## עדיפות on היום (2026-12-01)

A tile above (or, by the person's drag, below) הלו״ז של היום with the pinned tasks; grips reorder rows and the two tiles.
Classes `.tmods` / `.tmod` (not `.mod`, which is a Moodle module row in materials), `.prio-tile`, `.pr`, `.grip`,
`.lifted`. See [priority.md](priority.md).

## My own day items ("+" on הלו״ז של היום, 2026-11-07)
* A "+" in the header of today's schedule (phone tile `.tile-add`, Mac panel `.pn-add`) opens **הוספה ללו״ז**: what, day (default today),
  from–to (default: the next quarter hour, one hour), optional course. Stored in `user.dayPlans` (`{ id, title, start, end, courseId, done }`)
  via `POST/PUT/DELETE /api/dayPlans` (server validates title and end > start, max 24h).
* They render everywhere `dayItems()` is used as `_t: 'mine'`: the phone spine (outlined capsule in the course colour, accent without a course,
  ticked + struck through when done), the Mac agenda and tomorrow rows, the Mac week blocks (`.wb-mine`), the hero/"next" card (indigo).
  Tap → sheet/inspector "תכנון שלי": סיימתי / להחזיר, עריכה, מחיקה. They don't count as "study" in the day/week totals (`isStudy`).
* **The planner treats them as busy time** (`computePlan` adds them to `busy`), so auto-planned study never lands on them
  (test: `test/hosted.test.js`, "your own day plans…").

## Current design system ("ארנק", refined)
* **Composition:** Revolut-style swipeable deck of satin gradient cards on Today (now/next class · next deadline · next exam) over a
  page "wallpaper" that blends to the active card's hue as you swipe; round quick actions; a compact Structured×Linear timeline tile
  (live capsule, free-time offer); 2 stat tiles. ~~Each tab has its own muted colour world (indigo / lagoon / ember / graphite).~~
  **Since 2026-11-10 every tab uses ONE colour world**, blue-purple like the logo (`--c0..c3`: #23276A #3D45A8 #5A55C4 #8B63CF,
  defined on `:root` and every `.skin-*`/`.w-*`; one accent `--acc` #5A55C4, no per-skin accents). The skin names stay in the
  markup/JS but resolve to the same stops; course colours and warning colours are unchanged.
  **2026-11-10:** the deck cards are one solid colour (same as the Mac hero: `--c2` 15% on white in light, `--c1` in dark) and
  each card is full width and centred (`scroll-snap-align: center`, 28px gap), so the neighbouring card no longer peeks in.
  The homework summary (`.sum`) and the exam cards (`.exam-card`) got the same flat fill the same day (phone and Mac).
  **Then every card went flat:** the shared `.gloss` style itself is now one solid colour (`--g-bg`: `--c2` 15% on white in light,
  `--c1` in dark), so the Mac hero, sidebar "בקרוב" card, sheets, modal headers, Settings cards etc. all match; the per-card
  overrides were removed. Also flat: Today stat tiles, timeline blocks (`.blk`), Mac today day-header and exam chips; the
  `.tile.lit` corner glow is gone. Gradients remain only on buttons, icons, progress bars and the page wallpaper.
  **2026-11-12, light mode made a little more dominant** (client: "feels a little pale"); dark is untouched. The light tints
  went up one step, same hues: cards `--g-bg` `--c2` 15% → **24%** on white (`#D3D6F4`; card ink still 10.4:1), card rim 15 → 20%
  and shadow tint 38 → 44%; Today stat tiles 10 → 16%; wallpaper stops 32/22/11/4 → **40/28/14/5**% (`--on-wall-2` on the
  darkest point is 5.0:1); `--acc-soft` .12 → .16 (tab indicator, selected rows, soft buttons); Mac today day-header
  15 → 24% and exam chips 14 → 22%. To tune further, change those same numbers together; above ~28% on cards the `--c2`
  progress fill drops under 4:1 against the card.
  **Later the same day (client: "make the gradient background lighter and the card colors a little darker and deeper", light
  only):** wallpaper stops 40/28/14/5 → **26/18/9/3**% and its corner glow 20 → 14%; cards `--g-bg` 24 → **31%** (`#C7CAEF`, card
  ink 9.3:1), rim 20 → 26%; the card's progress fill and bars moved from `--c2` to `--c1` (5.6:1 on the deeper card); Today stat
  tiles 16 → 21%; Mac today day-header 24 → 31% and exam chips 22 → 28%; the chat's own bubbles use `--c2` 24% in light. Dark
  is untouched.
  Homework list: every open deadline, also undated ones ("ללא מועד") and ones taken out of the plan ("לא בתכנית"); see [moodle-sync.md](moodle-sync.md).
* **Cards:** matte satin gradients (no metallic sheen, no hard specular), one soft low shadow, hairline.
  **Light mode is pastel (2026-11-07, client: "more pastel and brighter"):** each world's c2/c3 mixed 15–28% into white, a 50% white top wash,
  text in the world's own deep ink (`color-mix(c0 90%, #000)`); progress bars/chips/wells use `--g-*` tokens set on `.gloss`.
  **Dark mode keeps the deep satin** (white text): the same tokens are reset to the old values under the two dark selectors, so dark is
  pixel-identical to before (phone parity: every dark screen except Today, which gained the "+" below, is unchanged).
  Same pastel treatment in light for the Mac week's today-column header and exam chips. All descendant rules use `var(--g-…, <old dark value>)`
  so anything outside a card is unaffected. axe (light + dark, phone + Mac): only the client-requested `meta-viewport`.
* **Colours:** muted analogous ramps (e.g. indigo `#272B5E→#3E4392→#5A55A6→#8673B4`), wallpaper fades into the page via oklab; pastel in light, deep desaturated in dark. Text on gradients pixel-sampled ≥4.5:1.
* **Tab bar:** flat blurred liquid glass (light: white 74% + `blur(22px) saturate(140%)`, hairline, no shadow), flat tinted draggable indicator (`placeNavIndicator` / `navDrag`).
* **Type:** system-ui (SF Hebrew); every number `tabular-nums` (SF Hebrew has no digits); numerals 650.
* **Motion:** `linear()` springs, scroll-linked deck (script-driven; CSS scroll timelines run backwards in RTL scrollers in Chrome), digit roll, View Transitions card → sheet; reduced-motion fallbacks.
* **Themes added 2026-12-02:** a dark-fantasy theme for the owner (דמדומים: gold ornaments, grain, serif fonts) was
  built and deployed that night, then **removed** at the owner's word ("remove the elden ring theme its bad"); an account
  that still has `palette: "dusk"` saved falls back to purple. In its place, for everyone: **כתום Moodle בהיר** (**removed
  2026-12-09** by the owner: its CSS is gone, `palette: "outline"` falls back to purple)
  (`palette: "outline"`, owner: "a lite orange Moodle version with the cards white with orange only as bold outlines").
  Always light (`PALETTE_SCHEME`, also on first paint in `index.html`). Only the cards that are coloured in the other
  themes carry the 2px Moodle-orange ring (`--mo-ring`, `--mo: #F98012`): Today's deck, the small stats, your own chat
  bubbles, the course cards and the Mac's בקרוב card. They turn white with dark ink (the course pattern is drawn in
  orange through a mask). Everything else (plain cards, Mac panels, circles, buttons, the tab bar, the sidebar, the week)
  keeps the default white look with no outline (owner, same night: "only the colored main cards outlined"). Orange is
  never a card's fill. Styles at the end of `public/style.css` and `public/mac.css`.
* **Date and time boxes** are `direction: ltr; text-align: right` everywhere (`public/style.css`): Safari lays their parts out in the page's RTL order and showed 13:00 as 00:13 and 04/12/2026 as 2026/12/04 (fixed 2026-12-02); Chrome forces ltr on them by itself, so only Safari showed it.
* **Sheets** for every detail and form (class: lecturer + location; deadline: hours inputs, edit/hide; exam; news; session/offer).
* The round-1 fonts and the classic/modern style switch were removed. The in-app file viewer (`viewer.js`) was restyled with the same behaviour.
* **Empty `dir="auto"` fields** read as left-to-right, which flipped Hebrew placeholders (e.g. "מה מתכננים" in הוספה ללו"ז). One rule in `public/style.css` (`:is(input, textarea)[dir=auto]:placeholder-shown { direction: rtl }`) covers every such field; once you type, the field picks its own direction again (fixed 2026-12-04).

---
## Round-1 notes (historical; structure still accurate)
## Structure (`app.js`)
* **State**: `S` = last `/api/state` response. `ui` = view-only preferences (filters, selected course/day),
  persisted in `localStorage` (`mo-ui`) with try/catch.
* **Router**: hash routes `#/today`, `#/timetable`, `#/planner`, `#/study`, `#/materials`, `#/news`, `#/settings`.
  Each view returns an HTML string; route changes move focus to `#app`.
* **Events**: delegated handlers keyed by `data-action` (click), `data-change`, `data-input`, `data-form`.
  `mutate()` calls the API, replaces `S`, re-renders, shows a Hebrew toast.
* **Safety**: all dynamic text goes through `esc()`; Markdown notes (`md()`) escape first and allow only http(s) links;
  Moodle/user text uses `dir="auto"`; every time range is wrapped LTR (`<bdi dir="ltr">`) so it reads 10:00–11:50.
* **Theme**: `localStorage['mo-theme']` = `system | light | dark`, applied by an inline `<head>` script before first
  paint (`data-theme` on `<html>`); the header toggle cycles לפי המכשיר → בהיר → כהה.

## Design system (direction A, "טבעות")
* Tokens: TAU black `#081D27`, TAU cyan `#00C0F3` (fills/rings only on light; text uses `#007594`), TAU grey `#E1E2E3`;
  dark theme on TAU black. Course colours (resistor-code palette) are shown as plain coloured dots (`.res`);
  the resistor-glyph markers were removed at the user's request on 2026-11-04.
* Type: **Miriam Libre** 400/600/700 (UI) + **IBM Plex Sans Hebrew** 600 (date headlines, `--display`; replaced Frank Ruhl
  Libre on 2026-11-04 at the user's request for a more modern look), self-hosted woff2 in `public/fonts/`, `tabular-nums` on times.
* Motion (level 2, calm): ring draw-in, expand-in-place rows, check-ring fill, ●●● loading dots, theme cross-fade;
  all instant under `prefers-reduced-motion`.
* Navigation: right-side rail on desktop; on phone a floating **liquid-glass pill** (backdrop blur + saturate, specular
  highlight, sits just above the iOS home indicator: `bottom: max(10px, safe-area − 10px)`; `.nav-ind` glass indicator that springs to the active tab via `placeNavIndicator()` and can be dragged along the bar (`navDrag`: follows the finger, lifts, opens the tab under it on release; 12px side insets, 54px-tall tabs); no slide under reduced motion).
* Zoom is disabled on phones at the user's request (`maximum-scale=1, user-scalable=no`, `touch-action: manipulation`,
  `gesturestart` blocked, inputs 16px). Trade-off: fails WCAG 1.4.4 / axe `meta-viewport`; revert by restoring the viewport tag.

## Screens
| Screen | What it shows |
|---|---|
| היום | greeting + date headline, **ring clock** (current class progress / countdown to what's next), today's timeline, due soon, unread news |
| מערכת שעות | schedule dropdown + **בנה מערכת חדשה** + preview/Apply for inactive schedules ([schedule-builder.md](schedule-builder.md)), week grid (Sunday at the right, now line, past faded), phone day pager (preview: settles before resizing, never stops between days; see [app-polish.md](app-polish.md)), editable weekly classes, import from Moodle |
| בניית מערכת (`#/builder`) | TAUy-style builder: course search, group cards with הוסף/הסר, weekly grid, .ics export ([schedule-builder.md](schedule-builder.md)) |
| שיעורי בית | day-by-day plan with "עשיתי", deadlines with check rings, expandable rows for estimate/done hours, custom tasks |
| מבחנים | exam cards with prep ring, Moodle exam suggestions, this week per course, next study sessions, weekly review |
| חומרי לימוד | Moodle files per course (token-hiding proxy), search, stars, Markdown summaries (autosave), personal uploads. Files open in the **in-app viewer** (`viewer.js`) |
| הודעות | announcements + notifications + university Gmail ([gmail.md](gmail.md)), each with a source mark (orange M = Moodle, red envelope = Gmail), **the start of its text in the row** (2026-11-16), filters incl. Gmail, unread tracking. For the owner also friends' feedback ([feedback.md](feedback.md)) |
| חדרי לימוד (`#/library`) | automatic library room booking: upcoming bookings, weekly rules, form ([library.md](library.md)) |
| הגדרות | Moodle connection (password / SSO token steps / demo), theme, courses, study hours, planning preferences, calendar, time zone, sign out |

PWA: `manifest.webmanifest` (name Moodle+, `dir: rtl`), ring-mark icons. `robots` noindex (private app).

## In-app file viewer (`public/viewer.js`, added 2026-11-04)
**The circles on היום (2026-12-01 evening, owner's requests):** a small ⌄ under the row unfolds it into rows showing
every circle (five to a row) and folds it back into the one row that scrolls sideways (`qaFold`, animated height, kept
in `ui.qaOpen`). Which circles show and their order: Settings → **עיגולים במסך היום** (a switch per circle, drag by the
grip to reorder, "חזרה לברירת המחדל"), saved as `user.settings.qa = { order, hidden }`; the circles are `QA_ITEMS` in
`public/app.js` (a circle added later lands in its default place). At least one stays on. Default order, right to left (owner,
2026-12-01): משימה, חדשות, מערכת, ספרייה (was "הזמנת חדר"), התקדמות, קריירה, סנכרון, מבחנים, משוב. Someone who already saved an order in
Settings keeps it until "חזרה לברירת המחדל".

**Download a whole topic (2026-12-01, owner's request):** every topic of a course with two files or more has a download
button in its header. It fetches the topic's Moodle files through `/api/file` (3 at a time, "3/12" on the button), packs
them into `<course> - <topic>.zip` in the browser (`public/zip.js`: stored, not compressed; UTF-8 names; a folder module's
files in a folder of its name) and saves it the same way as one file. Links and pages are left out; over 400 MB it
refuses. Tested: `test/zip.test.js` (the CRC, names, Python's zipfile reads it back with Hebrew names).

Full-screen dialog opened by `data-action="openFile"` links (Moodle files via `/api/file`, uploads via `/api/uploads`).
The file is fetched once as a Blob and reused for preview, **הורדה** (`a[download]` with an object URL, so it doesn't leave the
home-screen app) and **שיתוף** (Web Share Level 2 `navigator.share({ files })`, shown only when `navigator.canShare` allows it:
iOS/Android share sheet → Notability, AirDrop, Files). **סגירה**, Escape, and the browser/phone back gesture (a pushed history
entry) close it; focus is trapped inside and restored afterwards. PDFs render with **pdf.js 4.10.38 legacy build**
(self-hosted in `public/vendor/pdfjs/`, Apache-2.0, lazy-loaded, `isEvalSupported: false`), pages rendered lazily with an
IntersectionObserver and − / + zoom (pinch-zoom is disabled app-wide). Images, text, audio/video preview inline; other types
(docx, pptx…) show a card with download/share. Row download icons use `downloadFromUrl()` (same no-navigation download).
Not yet verified on a real device (deployed for the user's manual test).

## Visual styles: "קלאסי" (default) and "מודרני" (optional, 2026-11-04)
`<html data-style>` is set before first paint from `localStorage['mo-style']` (default `classic`; the user reverted the modern default the same day); Settings → **סגנון תצוגה**
switches it (`setStyle`). **Modern** = native system Hebrew font (SF Hebrew on Apple, Segoe UI / Noto elsewhere; no download),
white cards on a soft grey page with soft shadows instead of borders, no ●●● section markers, no row separators, meta icons only
where they carry meaning, timeline rows without the lecturer (still in the expanded details and the timetable), deadline rows in
two lines with "בזמן" hidden (only problems are labelled). All modern rules live in one block at the end of `style.css`, scoped to
`[data-style="modern"]`; **classic** is the original look (Miriam Libre, IBM Plex date) and is untouched.
