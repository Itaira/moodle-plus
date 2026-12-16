# App polish: offline, push, motion, the new look, lighter (added 2026-11-26, for everyone the same day)

Back to [main](main.md) · related: [UI](ui.md), [deploy](deploy.md), [library](library.md).

The owner asked (2026-11-26) for the home-screen app to feel more like a real app, **for themselves only until they
approve it for everyone**. Everything here sits behind one switch.

## The switch

**Opened to everyone by the owner on 2026-11-26** (after trying it alone all day). It still sits behind one switch:
* `previewOn(uid)` in `lib/app.js` is true for every signed-in person unless `POLISH_FOR_EVERYONE=0` is set on the
  server; then only the owner (`OWNER_MOODLE_UID`) and `PREVIEW_UIDS` (comma-separated ids) get it, and everyone else
  the earlier app (a deploy is needed after changing the variable). `publicState` sends `preview: true|false`.
* The app sets `html.v2` and remembers it on the device (`localStorage['mo-preview']`), so `index.html` puts the class
  on before the first paint. Every new CSS rule is under `html.v2`; every new behaviour checks it. A device's first
  opening after the switch paints the earlier look once, then switches.
* Without it: the app removes any service worker and `mo-*` caches it finds.
* "Preview" below means this switch.

## Opens instantly, works offline (`public/sw.js`)

* A service worker (preview only) keeps the app shell (page, `app.js`, styles, icons) on the device:
  stale-while-revalidate, so it opens from the device and fetches the new version in the background. When that
  version differs it tells the page: within its first 8 seconds and before a touch, the page reloads to it at once (so
  one opening after a deploy is enough); later, the next time it goes to the background. A new `sw.js` taking over
  (`controllerchange`) does the same.
* Fixed 2026-11-26 (`mo-shell-v2`): v1 compared the download with the copy it had already handed to the page, whose
  body was used up, so the compare threw and the copy was never replaced: after a deploy the old version stayed.
  Found when the owner did not see the new card colour; reproduced and checked in headless Chrome. `/api/*` and other
  pages (the guide) are never touched by it.
* The last state is kept in the Cache API (`mo-data`, `/__last-state`) after each load. On opening, the app paints it
  at once, then the server's answer replaces it. Offline it stays, with a note "אין חיבור. מוצג המידע מ־HH:MM".
  Signing out, or the sign-in screen, deletes it (the next person must not see it).

## Push notifications (`lib/push.js`)

* Web Push with VAPID (`web-push`). Needs `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` on the server (optional
  `VAPID_SUBJECT`, default the site's https address). Without them Settings says so and nothing is sent.
* Settings → התראות: "הפעלת התראות במכשיר הזה" asks for permission (from the tap), subscribes and stores the device in
  the person's state as `push.subs` (top-level, never sent to the browser: the app sees only a count). Up to 5 devices.
  Per-kind switches (`push.prefs`), a test button, turn off on this device. **iPhone:** only from the app opened from
  the Home Screen (iOS 16.4+); in Safari the section explains how.
* Only the browsers' own push services are accepted as device addresses (Apple, Google, Mozilla, Windows), so the
  server never POSTs to an address someone typed.
* **What is sent, each once** (keys in `push.seen`, 60 days):
  * library: every new item of the room bot's news (booked, extended, taken, trying the next hour…);
  * deadlines: from 20:00, one digest of what is due tomorrow and still open ("מחר: X", or "מחר N הגשות");
  * news: new announcements in a visible course's forum.
  Only items newer than the first device's sign-up and newer than 3 days. Quiet 23:00–07:00 (it waits). More than 4
  at once: 3 and "ועוד N עדכונים". A device the push service calls gone (404/410) is removed.
* **When it runs:** after every library run (after all bookings, so it never delays a shot on the hour); after every
  Moodle sync; and the Vercel Schedule `push-hourly` at :30 (`/api/cron/push`, `CRON_SECRET`), which syncs each preview
  person with a device when their data is older than 50 minutes, otherwise just runs a pass (the evening digest).
  A change the person made in the app (library) is marked as told without a push.

## Motion and feel (preview)

* **Screens slide:** only the new screen moves: `<main>`'s enter animation (`pg-in`, 380ms) slides it in from the
  side it comes from (RTL: the next tab from the left; `routeSwap` sets `data-dir`, which sets `--vt-x`); Settings
  sub-pages slide in as one level deeper. No View Transition (changed 2026-11-26, owner: "sometimes the frost
  disappears when changing tabs"): one needed the bars to carry a view-transition-name, which made them backdrop roots
  drawn from a snapshot without their blur, and taking the snapshot cost time on the phone. The chat route never moves
  `<main>` (its chat is fixed). Not with reduced motion or a sheet open.
* **Haptics on iPhone:** Safari has no vibration API, but a native `<input type=checkbox switch>` ticks on iOS 18. The
  app's switches carry `switch` in preview, and a hidden one is toggled for tabs, marking done and a few sheet actions.
* **Optimistic:** marking homework done shows at once; the server's answer settles the plan; on failure the app
  refreshes back to the truth.

## The softer look (`html.v2` in `public/style.css`)

What makes Apple's apps feel finished, applied:
* native, not webby: no long-press link previews (`-webkit-touch-callout`) or accidental selection on controls;
* depth from tone and soft light, not outlines: tiles, groups, cards and the satin cards lose their 1px rings;
  separators become half-pixel hairlines; dark mode separates by tone only;
* filled controls: secondary buttons are fills with a soft shadow, fields are translucent fills with an accent focus ring;
* touch: the press shows in 90 ms and springs back; row highlights appear at once and fade slowly;
* type: balanced headings, `text-wrap: pretty` in prose; the toast is frosted.
* light-mode satin cards: deep purple with white text, like dark mode (owner 2026-11-26). First made a more saturated
  pastel; then the owner compared pale / deep / white side by side and chose deep: indigo (c1) pulled 45% toward the
  purple (c3), #6053B9, white text 6.1:1. Plain lists and groups stay white, so only the key cards carry colour.
  Dark mode unchanged.
* the two small stat cards on Today (due this week, next exam) and your own chat bubbles wear the same colour as the
  main cards (owner 2026-11-26): `--card-deep` (deep purple in light, the dark cards' indigo in dark), white text;
  inside a bubble the quote, link, time and voice player turn white to match. Written as `html.v2:root …` so they
  outrank the older dark-mode rules.

## Settings like the iPhone's (preview, owner 2026-11-26)

`viewSettings` returns `viewSettingsV2()` in preview; everyone else keeps the old two-column page.
* **Main page:** the account row on top (photo, name, Moodle sync state, like the Apple Account banner), then short
  groups of rows with solid coloured icons, a grey value and a chevron: Gmail · library rooms · Claude; notifications ·
  appearance · courses; study times · planning · calendar and time zone; feedback; sign out (red, centred).
* **Each row opens its own page** at `#/settings?p=<page>` (`SET_PAGES`: moodle, gmail, claude, push, look, courses,
  avail, plan, calendar): a back link "‹ הגדרות", an icon header (big icon, title, one line), then the groups.
  Removing actions (disconnect, sign out, turn off) sit alone at the end, red and centred. Appearance is a check-mark
  list. The page slides in like a push (`routeSwap` treats `?p=` as one level deeper). Back from Google's Gmail
  consent lands on the Gmail page.
* **No paragraphs:** every explanation that used to sit under a group is behind a small (i) by the group's heading
  (`secH(title, info)`); tapping it opens the note in place as a soft card (`setInfo`).
* Icon colours are iOS's system colours (`AI`); helpers `navRow`, `valRow`, `actRow`, `subHead`.
* The notifications section (`pushSection`, preview only) was rewritten in the same style.

## Chat tab name (preview, owner 2026-11-26)

In preview the חברתי tab is called **צ׳אט** (tab bar, page title, window title); `render()` sets the label from
`S.preview`, so everyone else still sees חברתי.

## The library screen, cleaner (preview, owner 2026-11-26)

`viewLibrary` returns `viewLibraryV2()` in preview (old screen for everyone else); details in [library](library.md).
* **The next live booking is the one card** (deep, like the main cards): "מחר / יום רביעי", the date, the hours big,
  the room (or the rooms in order) and a status chip with a coloured dot. Tap opens its sheet as before.
* **"עוד הזמנות"**: the other upcoming ones as rows with a small calendar tile (weekday, day number), hours, room
  and a coloured status; the group ends with "+ הזמנה חד־פעמית".
* **"כל שבוע"**: the weekly bookings (day · hours, rooms in order, on/off switch); ends with "+ הזמנה קבועה".
  The + in the title is gone: each group adds its own kind.
* **"החשבון בספרייה"**: who bookings are made as, change, remove. When no login is saved it comes first.
* **"הספרייה"**: check now (with when it last checked) and the library's booking site.
* No paragraphs: how booking works, what weekly means, the library's rules and the login note are (i) notes; in the
  add/edit form the room-order hint is an (i) by "חדרים, לפי סדר העדיפות".

## Sharp glass (preview, owner 2026-11-26)

On the iPhone the top pill, its icons and the date beside it looked blurred (the status bar stayed sharp). The only
blur near them was the pill's own `backdrop-filter` (`.glass`), and on iOS a backdrop-filter on the element itself can
draw the element and the strip around it into one soft layer. In preview the frosting moved to a `::before` layer
behind the content (`isolation: isolate`, `z-index: -1`, same colour and blur), for all three glass surfaces: the top
pill, the tab bar and the chat's message field. Looks identical on a computer; to be confirmed on the phone.

## Sheets open once (preview, owner 2026-11-26)

Tapping a class or homework morphs the card into the sheet (View Transition; the sheet's own slide-up is off while it
runs, `.sheet.vt`). Taking `.vt` off when the morph ended turned the slide-up animation back on, so the browser played
it again from the bottom: "it opens twice" (seen in Chrome too: `sheet-in` started at ~514ms, after the morph). In
preview `.vt-done` keeps it off until the sheet closes (`close` removes it); closing and dragging still animate.
Then (owner: "still takes a second until the card shows… the card loads before and then shows on the slide-up"): the
morph itself was the problem: iOS first snapshots the whole screen (the delay), and the card flew to the header on its
own while the sheet slid up under it. In preview there is no morph any more: the sheet, card included, slides up in
one piece at once (`sheet-in`, 520ms instead of 670ms), as iOS's own sheets do. Everyone else keeps the morph.
Smoother start (owner: "more fps"): the sheet is its own layer ahead of time (`will-change: transform`) and opens
with its slide paused at the bottom (`.pre`) for two frames, so the heavy first frame (layout and paint of the whole
sheet) is not counted into the slide and its first frames are not skipped.

## Pop-ups stay put sideways (preview, owner 2026-11-26)

"שינוי מועד ההגשה" could be dragged left and right on the iPhone. `.modal .box` scrolls vertically, which in CSS makes
it scroll sideways too once anything inside is wider, and iOS draws date/time inputs with a native minimum width that
ignores `width: 100%`. In preview: the box is `overflow-x: hidden` and `touch-action: pan-y`, the form parts may
shrink (`min-width: 0`), and date/time/datetime inputs drop the native look (`appearance: none`) so they fit.

## The tab bar is frosted again (preview, owner 2026-11-26)

`.tabbar` always carried `view-transition-name: tabbar` (so it stays put while a screen slides). A view-transition-name
makes its element a backdrop root, so the glass inside it had nothing behind it to blur: the bar showed the page
through, sharp, instead of frosted (seen side by side in Chrome). In preview the name is set only during a slide
(`html.v2[data-vt] .tabbar`), like the top bar's.

## Tab bar: Liquid Glass (preview, owner 2026-11-26)

Four mock-ups were made on the real app (A Liquid Glass, B classic docked iOS bar, C deep-purple active pill, D
compact icons with the active tab's name); the owner picked **A**. The bar: 64px, clearer glass (`blur(26px)
saturate(190%)` over 38% white), a thin light rim and inner top highlight, a deeper soft shadow; the active tab sits on
a raised glass lens (`.nav-ind`, white 82% with a top highlight). Dark mode has its own values (smoky glass, a faint
lens). Colours are `--lg-*` variables on `.nav-items`.
Then (owner: "dont make it pop… keep it flat in dark mode… keep the pill flat, not popping up"): the pill has no
shadow and no top highlight in either mode, and in dark mode the bar itself is flat too (no shadow, no inner
highlight, a faint 9% border). Light mode keeps the bar's soft shadow and rim.

## Schedule: swiping between days lands on a day (preview, owner 2026-11-26)

"It sometimes passes the next day and lands in between." `initPager`'s scroll handler changed the pager's height (to
the nearest day's) and the pages' `inert` on every frame of a swipe, changing the scroll-snap container under the
finger, which can break iOS's snapping. In preview only the ticker's indicator follows the swipe; height and inert
wait until the scroll settles (160ms quiet), and a swipe that still stops between two days glides onto the nearest
one (`goToPage`). Checked by dropping the pager at 1.4 pages: it settled on 1.0, then resized.

## The later trials (`lab`, 2026-11-26; for everyone since that evening)

With the polish open to everyone, the owner tried new things alone first: `publicState` sends `lab`, the app sets
`html.lab`. Opened to everyone by the owner the same evening (`labOn`: every signed-in person; `LAB_FOR_EVERYONE=0`,
then a deploy, takes it back to the owner and `PREVIEW_UIDS`). Note: the course page's מ־Moodle / מילים בסיכום /
קבצים שלי switch is gone for everyone with it (summaries and own files are kept, just not shown there). In lab:
* **קורסים instead of חומרי לימוד** (like Moodle's "My courses"): the tab has Moodle's graduation cap and the name
  קורסים; the screen is a card per course (a patterned banner in the course's colour, name, code, first lecturer and
  item count, Moodle's category tag, the completion progress bar), with a search that filters the cards in place. A card
  opens the course at `#/materials?c=<id>`: a back link, the course's banner and details, then the same materials /
  summary / files as before (the course chips are gone). Banners are all the app's deep purple (the main cards'
  colour; the category tag and progress bar too, a small dot keeps the course's own colour) with a line-art pattern
  chosen from the course's name (`crsPattern`): circuits, a lab, complex analysis, probability, quantum/physics,
  algebra, code, else geometric (owner: "all purple… a pattern fitting each course"); "חשמל" / "אלקטרוניקה" count only
  when nothing more specific matched (they are in many course names).
  Inside a course every topic starts closed (owner: "don't open them for me"); a topic you open stays open through
  redraws (`matOpen`) until you leave the screen.
  The three-way switch (מ־Moodle / מילים בסיכום / קבצים שלי) is gone in lab (owner: "unneeded"): a course shows only
  its Moodle materials; the summary and own files are kept, just not shown there. The sync now keeps each course's `category` (Moodle's
  `coursecategory`) and `progress` (when Moodle tracks it) for everyone; the demo Moodle sends both.
* **Themes:** purple (default), כתום Moodle, כחול ים, ירוק יער, אפרסק, in Settings → מראה → צבע. A theme swaps the
  four palette colours (`--c0`–`--c3`, `--p2`) on `html[data-palette]` and inside every skin, and derives the accent from
  them (light: between c2 and c1; dark: c2 lightened), so cards, the wall, chat bubbles, the avatar, buttons and the
  tab bar follow. Contrast checked: white on each theme's deep card ≥ 4.4:1 (orange: see below), the accent ink on white ≥ 7:1. Saved on
  the account (`settings.palette`) and on the device (`mo-palette`, set before the first paint by `index.html`).
  כתום Moodle is Moodle's own bright orange (#F98012; cards #F07710, owner: "brighter like Moodle's theme color"):
  white on its cards is ~2.9:1, as on Moodle's orange buttons; orange text on white is a deeper burnt orange (#B35206,
  5.1:1).
* **Back by swiping right-to-left:** on a course (`#/materials?c=`), a Settings page (`#/settings?p=`), the library or
  Career (back to the screen they were opened from, remembered on the way in, else Today), a swipe that
  starts at the right edge (28px) moves the page with the finger; past a third of the width or a quick flick it slides
  away and returns to the list, otherwise it springs back (`edgeBack`, `backTarget`). iOS's own back gesture comes from
  the left edge and cannot be turned around; it still works. Checked with simulated touches (long, short, mid-screen).
* **חדשות** in Today's circle menu where מבחנים was (מבחנים moved next to סנכרון and משוב): see [news.md](news.md).
* **No bounce past the ends of the page** (owner: "I can swipe it too far up and it shows white"): `overscroll-behavior-y:
  none` on the page; inner scrollers keep their own.
* **No scroll bars** (owner: "don't show the scrolling thing on the right"): `scrollbar-width: none` and the -webkit
  rule on the page and every scroller; scrolling is unchanged.
* **Tab bar thinner and springy** (owner: "thinner, reactive to touch, bounce like Instagram"): 56px instead of 64
  (pill 48). Springy taps, driven from `navDrag`'s pointer events (CSS `:active` never applied there: the bar's own
  touch handling keeps iOS from setting it; owner: "it isn't jumpy"): finger down squeezes the icon to .76, finger up
  runs a Web Animation .76 → 1.24 → .92 → 1.05 → 1 over 560ms; dragging the pill cancels it. Off with reduced motion.
* **הודעות: the source filter in one row** (owner: "הודעות קורס" wrapped onto two lines once ספרייה and Gmail joined):
  every button one line and the same height; too many to fit, the row scrolls sideways.
* **Cartoon avatars** (owner: "a different nerdy cartoon-like avatar for each user"; style 4 of six shown, "funny faces,
  nerdy, all male"): `lib/avatar.js` draws DiceBear's Adventurer (Lisa Wischofsky, CC BY 4.0, credited in Settings →
  מראה) on this server from the person's id, so the same id is always the same face and no id leaves the app. Short
  hair only, glasses always (no sunglasses), the funny mouths and eyes, no earrings, a third with a moustache, freckles
  or a birthmark. `GET /api/avatar/:uid` (signed in; SVG with a strict CSP, cached a week). Replaces the Moodle photo
  in the top circle, the profile, Settings and the chat.
* **Own avatar photo** (2026-12-03, owner: "an option to change to your own profile pic you upload instead of the auto
  default one"): the profile sheet has **העלאת תמונה משלי** (then **החלפת תמונה**) and **חזרה לדמות**, with a line that
  others see it in the chat. The app crops the middle square and shrinks it to a 320px JPEG (`avatarBlob()`), then
  `POST /api/me/avatar` (raw bytes, up to 400 KB; JPEG/PNG/WebP by their bytes only, no GIF or SVG; not in the demo)
  keeps it as the person's file `avatar`, its version in `user.avatarV` and in the users registry (`av`).
  `DELETE /api/me/avatar` removes it. `GET /api/avatar/:uid` serves the photo when there is one (sandboxed CSP,
  nosniff), else the cartoon. The app always asks for `/api/avatar/<uid>?v=<version>` (`avSrc()`): its own from
  `S.user.avatarV`, others' from `avatars` ({ uid: version }, cached 30 s on the server) in the answers of
  `/api/chat`, `/api/convos`, `/api/convos/:cid/chat` and `/api/people`, so a new photo is a new address and the week-long
  cache never shows an old one. An uploaded photo shows even if the cartoons are rolled back (`LAB_FOR_EVERYONE=0`).
* **Search bars without the outline:** the field inside the pill drew its own focus ring (and, in the polish, its own
  grey fill); now neither, and the whole pill tints a little while typing. Every `.search`.

## Swirl ("סגול נע", 2026-12-04): built and removed the same day
An owner-only moving purple theme: canvas specks swirling behind the app, and turning, glittering swirls inside the
purple cards. Owner, after trying it on the phone: "looks bad remove it". It was removed whole: `public/swirl.js`, its
styles, and the palette. A saved `swirl` choice falls back to purple. Don't re-propose it in that form.

## Wrapped (owner only, 2026-12-04): built and removed the same day
A dark theme after a mock-up the owner sent, "a little animated like spotify wrapped". The cards became layered artwork:
glowing orbs, a silky twisted ribbon of fine lines, orbit lines, a sweeping shine and film grain. It was rebuilt once,
then made grainier and smudgier at the owner's request. Owner, after seeing it on the phone: "looks bad remove it". It
was removed whole: the palette, app.js `WR_ART` and `wrDecorate`, the dark-mode lock, and every style.

## Lighter

* The course-materials tree was ~80% of the owner's state (346 of 430 KB) and went to the phone with every load and
  every change. In preview `publicState` leaves it out (`moodle.contentsRev` instead); the app fetches
  `GET /api/contents` once per sync and puts it back into each state it receives.
* `GET /api/state` (and `/api/contents`) carry an ETag; in preview the 5-minute check sends it back and an unchanged
  state answers 304 with no body, and the app skips redrawing. The tag leaves out what moves with the clock alone
  (the plan's `from`, an unsaved schedule's `created`).
* Long lists (materials, news) use `content-visibility: auto`, so rows off screen are not drawn.

## Tests

`test/push.test.js`: device address check, device limit, what is pushed and when (quiet hours, sign-up time, hidden
courses, prefs, the digest), once only, gone devices, quiet passes, the "and N more", the API gate (owner yes,
others 403, `PREVIEW_UIDS`), the cron secret, the lighter state and its 304.

## Not done yet (ideas, owner to decide)

* Minifying `app.js` (406 KB, 123 KB gzipped) with a build step: the service worker already makes it free to fetch,
  only parsing would get faster.
