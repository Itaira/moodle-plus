# Moodle+: project overview

**Name:** the app is called **Moodle+** since 2026-11-12 (before: "מעגל"; working title "Moodle Organizer"). The folder, npm package,
Vercel project and URL (`moodle-organizer.vercel.app`) keep the old `moodle-organizer` name. Where the name lives: [ui.md](ui.md) "Name".

A personal web app (runs locally, and hosted on Vercel for phone use) that connects to a university Moodle account and organises (since 2026-11-12 for
several people, each with their own data, plus one **group chat** they all share):
the weekly **timetable** (time, lecturer, location), a day-by-day **homework plan**, an
**exam study plan**, **course materials + personal summaries**, **news** (announcements
and notifications), and **automatic booking of library study rooms**.

## Run it

```bash
npm start          # → http://localhost:4545
npm test           # node:test suite (planner + Moodle sync against a fake Moodle)
```

Node ≥ 18. The npm dependencies are `@modelcontextprotocol/sdk`, `zod` and `unpdf` (the Claude connector, loaded only for `/api/mcp/*`), `@vercel/queue` (the library bot's on-the-hour trigger, Node ≥ 20) and
`@neondatabase/serverless`, both loaded only by the hosted
version. Local env vars: `PORT` (default 4545), `HOST` (default 127.0.0.1), `DATA_DIR` (default `./data`),
`SESSION_SECRET` (required on Vercel; session cookie signing), `OWNER_MOODLE_UID` (who the owner is), `LIBRARY_ENC_KEY`
(seals library passwords). See [multi-user.md](multi-user.md).

**Hosted:** https://moodle-organizer.vercel.app. See [deploy.md](deploy.md).
**Mac app:** `/Applications/Moodle+.app`, a native window around the hosted site (`mac/build.sh`). See [mac-app.md](mac-app.md).

## Architecture

```
browser (public/)  ──fetch /api/*──▶  server.js (local) │ api/index.js (Vercel)
   app.js  (SPA, hash router)                 └──▶ lib/app.js  handleApi(): routes, auth, file proxy
   style.css, manifest, icons                       │  lib/moodle.js     sync + login + token ──▶ university Moodle
                                                    │  lib/planner.js    scheduling engine (pure)
                                                    │  lib/timetable.js  weekly classes → occurrences
                                                    │  lib/dayplans.js   own items (one-off / weekly) → occurrences
                                                    │  lib/catalog.js    TAU course catalogue (Arazim) for the builder
                                                    │  lib/gmail.js      university Gmail (OAuth, read-only) → alerts
                                                    │  lib/mcp.js        Claude connector: MCP tools over one person's data (/api/mcp/<link>)
                                                    │  lib/filetext.js   text of course files (txt, docx, pptx, xlsx; PDF via unpdf) for get_file
                                                    │  lib/library.js    library study rooms: login, book, extend, cancel ──▶ schedule.tau.ac.il
                                                    │  lib/store.js      FileStore | NeonStore | RedisStore, each with forUser(uid) scopes + users index
                                                    │  lib/users.js      whose data a request works on; the owner's claim of the old single-user data
                                                    │  lib/auth.js       signed session cookie carrying the user id
                                                    │  lib/identity.js   Moodle account → stable user id
                                                    │  lib/secretbox.js  AES-GCM sealing of stored library passwords
                                                    │  lib/chat.js       the group chat's rules (ids, what counts as a picture or a recording)
                                                    │  lib/jobs/         open jobs for electrical engineers: readers per career site, classifier, daily scan ──▶ employers' sites, techmap
                                                    └  lib/fakeMoodle.js in-process demo Moodle (fakeFetch)
```

* **lib/app.js** holds the whole API with a tiny regex router; `server.js` (local) adds static files
  and a 15-minute auto-sync timer, and `api/index.js` (Vercel) just calls `handleApi`.
* Every request loads **the signed-in person's own** state from the store (`ctx.store`, needed for serverless), applies
  their time zone, and acts. No user route touches anyone else's data ([multi-user.md](multi-user.md)).
* Every mutating API call returns the full computed state (`publicState()`), including a
  freshly computed plan, so the UI just re-renders.
* Data split: `state.moodle` is replaced on each sync; `state.user` (timetable, exams, notes,
  overrides, uploads, settings, own day items `dayPlans`) is never touched by sync.

## Feature docs

* [Multi-user: each person's own data, the owner's claim, rollout](multi-user.md)
* [חברתי: the group chat everyone shares](social.md)
* [משוב: feedback from friends to the owner](feedback.md)
* [קריירה: EE roles and what they pay (data from the TAUy project)](career.md)
* [משרות: open jobs for electrical engineers in Israel, read daily from employers' own sites](jobs.md)
* [Moodle connection & sync](moodle-sync.md)
* [Planner / study-plan engine](planner.md)
* [Timetable](timetable.md)
* [Schedule from a Claude page](artifact-schedule.md) (Friend A only)
* [Admin panel and analytics (ניהול)](admin.md) (owner only)
* [Homework not handed in (תרגילים לא להגשה)](practice.md)
* [Handing in homework from the app](submit.md)
* [Saved schedules + schedule builder (בנה מערכת חדשה)](schedule-builder.md)
* [University Gmail in הודעות](gmail.md)
* [Library study rooms: automatic booking](library.md)
* [Personal welcome popup (`user.welcome`, set by hand per person)](welcome.md)
* [Claude connector: each person's own link, their data in Claude (MCP)](claude-connector.md)
* [Sharing library bookings with friends](library-share.md)
* [Zoom links in each course](zoom.md)
* [App polish in preview: offline, push notifications, motion, softer look, lighter state](app-polish.md)
* [חדשות: the daily Hebrew news digest (Claude, 18 feeds, pictures)](news.md)
* [Owner-only themes, round 3 (נתונים · אריחים · עקבות)](themes/research.md): research of four sites, three direction briefs ([a](themes/a.md), [b](themes/b.md), [c](themes/c.md)); `public/themes.css` + `public/themes.js` + `scripts/square-corners.mjs`. 2026-12-05: built A נתונים and C עקבות for every screen; the owner kept only **נתונים**, now for everyone as a limited-time theme until 12.12 (it leaves Settings → מראה by itself; delete its code after that)
* [מה חדש: a one-time popup of new features + Settings → מה חדש](whats-new.md) (2026-12-05, for everyone)
* [Welcome and tour on a first sign-in, Mac layout](intro.md) (2026-12-13)
* [פרדס](themes/glass.md#פרדס-grove-removed-2026-12-10) and [נתונים](themes/a.md#removed-2026-12-10), the limited-time themes, removed by the owner 2026-12-10
* [סגול זכוכית: the purple theme as flat liquid glass, the purple-blue in the cards, a near-white background](themes/glass.md) (2026-12-06; **permanent** since 2026-12-09, listed under סגול; dark-mode panels neutral grey glass; `public/themes.css` part B). כתום Moodle בהיר (`outline`) was removed the same day.
* [Every colour under glass: כתום / כחול ים / ירוק יער / אפרסק זכוכית](themes/glass.md#the-other-colours-under-glass-part-d) (2026-12-10; permanent, each under its colour; `<colour>-glass` = the colour theme + `data-glass`; `public/themes.css` part D)
* [שרת הוידאו: TAU's Panopto lecture recordings, one tap through Moodle, per course](recordings.md) (2026-12-06, for everyone; the 7th circle opens a per-course sheet, the Mac sidebar row "שרת הוידאו", between הודעות and חברתי, opens Panopto directly)
* [הדרייב המלא: the degree's shared Google Drive, browsed live from קורסים](drive.md)
* [עדיפות: the priority list on היום, tasks without a due date](priority.md)
* [(i) on a course: syllabus, staff, official exams (university syllabus page + Arazim)](syllabus.md)
* [תרשים התקדמות: topics per course, ticked off, a ring on היום](progress.md)
* [ללמוד: study each course week by week, from a friend's sites (with her approval)](learn.md)
* [סיכומים של סטודנטים: summaries shared per course, in the app's own database](summaries.md)
* [UI / front-end](ui.md)
* [Hosted version on Vercel](deploy.md)
* [Mac app (native window, `mac/`)](mac-app.md)
* [Mac showcase video (`media/`)](showcase.md)
* **Current design (2026-11-05): round 3 "ארנק" (Wallet)**, Revolut-style satin cards + Structured×Linear timeline + Flighty-style compact rows; see [ui.md](ui.md), [round 3 brief](design/round3/brief.md). Earlier: **round 1 (2026-11-04): "מעגל"**, Hebrew RTL, light/dark, direction A "טבעות" (see [ui.md](ui.md), [review](design/review.md)). Process docs: [design brief](design/brief.md) · [research](design/research/inspiration.md) ·
* **Design/architecture options (2026-12-06, not planned):** [options.md](design/options.md), a list kept as options only at the owner's request.
* **Mac layout (2026-11-06): round 4 "תצפית" (Overview)**, ≥900×520 windows only; phone unchanged. Sidebar, dense panels, new Week tab (שבוע). See [ui.md](ui.md) · [brief + decision](design/round4/brief.md) · [research](design/round4/research.md) · [architecture](design/round4/architecture.md) · directions [A](design/round4/directions/a.md) · [B](design/round4/directions/b.md) · [C](design/round4/directions/c.md). Variations A/B/C in `variants/r4-*`. Includes the fix for the "purple line" (no focus ring on `#app`).
* **2026-11-07:** "+" on today's schedule for your own items (`user.dayPlans`, planner treats them as busy) and **pastel, brighter cards in light mode only** (dark unchanged). See [ui.md](ui.md). 33 tests passing.
  [compliance](design/compliance.md) · [architecture & Hebrew copy](design/architecture.md) · directions
  [A Rings](design/directions/a.md) / [B Schematic](design/directions/b.md) / [C Soft panel](design/directions/c.md) ·
  [variation brief](design/variant-brief.md). Variations live in `variants/<a|b|c>/` (git- and deploy-ignored);
  `PUBLIC_DIR` lets `server.js` serve any of them. Demo data is now a Hebrew EE semester (`lib/fakeMoodle.js`).
* **Redesign round 2 (in progress, 2026-11-05):** Apple-clean, mobile-first. [brief](design/round2/brief.md) · [architecture](design/round2/architecture.md) · [research + 3 directions](design/round2/research/inspiration.md).
* **Redesign round 3 (in progress, 2026-11-05):** client picked Revolut gloss cards (dark + light), Structured timeline with Linear gradients/glows/type, Flighty compact data. [brief](design/round3/brief.md) · [research + 3 directions (ארנק / מסלול / לוח)](design/round3/research.md).

## GitHub (2026-12-17)

Uploaded to GitHub as `Itaira/moodle-plus`; GitHub's `main` is this repo's `feat/whats-new` (local `main` fast-forwarded to it).
`README.md` is the portfolio page; its screenshots in `.github/readme/` were taken from the built-in demo semester
(`[data-action="demo"]` on a local run with an empty `DATA_DIR`), never from real accounts.

## Security decisions

* **Survey 2026-12-10:** [security.md](security.md): what is stored in plain text, what the owner can see in the app and
  outside it, weak spots. The owner said they do not want access to people's data.
* Local: binds to `127.0.0.1`, and `/api/*` rejects non-localhost `Host` headers (DNS-rebinding guard).
  Hosted: Moodle-token sign-in with a signed HttpOnly cookie (see [deploy.md](deploy.md)).
* Non-GET requests need the `x-mo: 1` header (CSRF guard: other sites can't send custom
  headers cross-origin without a preflight we never answer).
* The Moodle **password is never stored**; it is exchanged once for a mobile-app token.
  The token lives in the store (local file with mode 600, or the Neon database) and never reaches the browser. Files
  are downloaded through `/api/file`, which only proxies URLs on the connected Moodle's origin.
* Moodle HTML is converted to plain text on the server (`htmlToText`); the UI escapes everything.
* **Exception to "no stored password" (2026-11-11, the student's decision):** unattended room booking needs the library login.
  The owner's lives as sensitive Vercel variables (`LIBRARY_USER` / `LIBRARY_PASSWORD`). Since phase 2 each friend may save
  their own in the app: it is kept in their own data, the password **sealed with AES-256-GCM** (`LIBRARY_ENC_KEY`), never
  logged and never sent back to any browser. It is the university account's password. See [library.md](library.md).
* **People are separated by construction:** a handler gets only `ctx.store` (the session's own scope); user ids are plain
  `[a-z0-9]` so they are safe in keys and paths; the old single-user data can go only to `OWNER_MOODLE_UID`.
* **Claude connector link (2026-11-25):** `/api/mcp/<uid>.<secret>` is public and the secret is the only check, so the
  link works like a password to that person's data (read-only; never tokens or logins). Wrong or old links answer 404.
  See [claude-connector.md](claude-connector.md).
* **Connector file links (2026-12-08):** `/api/mcp-file/<uid>.<expiry>.<sig>?u=&n=` (one file) and `/api/mcp-zip/…?c=&s=&n=`
  (a course or section as a zip) download Moodle files with no
  sign-in for 24 h; the signature is keyed by the connector secret, so a new or removed connector link ends them all.

## State on 2026-12-16, later: Mac floating sidebar option (branch `feat/whats-new`, uncommitted, not deployed)

A whole-app redesign was explored ([design/round5/research.md](design/round5/research.md): three new layouts, then a flat
glass layer); the owner kept only the Mac floating sidebar, as an opt-in: Settings → מראה → תפריט צף, off by default, per
device ([ui.md](ui.md), "Floating sidebar, optional"). 424 tests pass; checked locally in Chrome.

## State on 2026-12-16, deployed: the landing page (/welcome/) and the new sign-in are live

Deployed by the owner 2026-12-16 (twice: the first upload missed `public/welcome/media/`, because `.vercelignore`'s
`media/` matched any folder of that name; every rule is now anchored to the top level, 78f7e76). Live check: all 50
`/welcome/` files answer 200; Chrome renders the landing page (Mac light/dark, phone) and the signed-out sign-in with no
errors. Lesson: a `.vercelignore` folder rule without a leading `/` applies at every depth.

## State on 2026-12-16, committed: landing page + sign-in + the branch's pending work (c414bec on feat/whats-new)

Everything uncommitted on `feat/whats-new` was committed as c414bec (landing page, sign-in redesign, and the earlier
sessions' work listed below as "uncommitted"). Generated media (renders, footage, satellite masters) are kept out of git by
`.gitignore`; their scripts are committed. Waiting for the owner's production deploy. No git remote.

## State on 2026-12-16, night: the sign-in redesigned (uncommitted, not deployed)

The app's sign-in now matches the landing page (blurred real city, one panel, the guide beside it), with the same
behaviour; its two own guide pictures re-shot. Fixed on the way: the hidden Mac sidebar still covered the sign-in's start
edge. [landing/plan.md](landing/plan.md) §20.

## State on 2026-12-16, evening: the whole landing page is built at /welcome/ (uncommitted, not deployed)

Fonts hosted locally, the four chapters played on real app screens inside the dive's pinned stage, a soft hand-off from
the hero (no white band), and sections 06–09 + footer. Next: the sign-in redesign. [landing/plan.md](landing/plan.md) §19.
Found: a signed-out visitor who edits the `#/…` address gets the app's error page instead of the sign-in (not fixed).

## State on 2026-12-16, later: real satellite imagery and the dive (uncommitted, not deployed)

The hero now uses real Copernicus Sentinel-2 imagery of Tel Aviv (graded; credited), not AI footage, and the second section,
the dive, is built: the week ring drawn over the real city, centred on the campus, then the app rises. See
[landing/plan.md](landing/plan.md) §17–18.

## State on 2026-12-16: landing page hero built at /welcome/ (branch `feat/whats-new`, uncommitted, not deployed)

The approved landing design ([landing/plan.md](landing/plan.md) §11–16) has its first section: the hero, at `public/welcome/`,
with the owner's Gemini/Veo coast footage (day loop video, night still), light by default with a day/night toggle that the
app shares (`mo-theme`), entrance and scroll motion without libraries. `/` is unchanged. `server.js` serves folder pages,
byte ranges and video locally; the service worker skips `/welcome/`. 424 tests pass; checked in Chrome (Mac + phone,
light + dark). Assets still to come from the owner: [landing/prompts.md](landing/prompts.md) (B1, C1, C2 first).

## State on 2026-12-15, later: landing page + sign-in redesign planned, paused (nothing built)

Owner asked for a heavy, professional landing page with storytelling scroll (inspired by dark-moon.org, Awwwards) in the
app's blue→purple, and a sign-in redesign for Mac and phone in the same design. Plan first, approval before building.
Research of Darkmoon done (plus a quick look at Linear and Raycast); draft concept "the semester as one ring of light", open
questions and Gemini video prompts are in [landing/plan.md](landing/plan.md). Research finished ([landing/research.md](landing/research.md)); plan shown to the owner 2026-12-15, waiting for answers.

## State on 2026-12-15: Claude can write the weekly timetable (branch `feat/whats-new`, uncommitted; deployed by the owner 2026-12-15)

The Claude connector gets three writing tools for the weekly מערכת: `add_classes` (one class or a whole week; a class
already there is skipped, overlaps are reported), `update_class` (only the fields given) and `remove_class` (with its
one-off changes). They write the active schedule (`user.timetable`), each class checked by the app's own `cleanEntry`.
424 tests pass. Not yet tried from a real Claude account.
[claude-connector.md](claude-connector.md#writing-the-weekly-timetable-2026-12-15).

## State on 2026-12-14, night: Zoom links in each course (branch `feat/whats-new`, uncommitted; deployed by the owner 2026-12-14, live code verified)

Each course page has a **זום** group: the lecture, tutorial and office-hours links the course posts in Moodle (course
description, sections, link and Zoom activities), with whose it is and the meeting number; a class's sheet offers
"הצטרפות לזום". Collected by the sync from the raw HTML (`lib/zoom.js`), so they appear after each person's next sync.
[zoom.md](zoom.md). 411 tests pass; checked in headless Chrome on the demo.
Then (owner: "where is it?", a course with no Zoom in Moodle): the group is always shown, also lists Zoom links from
the course's announcements, and takes links you add yourself (e.g. from an e-mail). 413 tests pass. Deployed by the owner 2026-12-14 (live verified).
Then: the sync also opens each course's מבוא files (syllabus PDFs, link files: Word, PowerPoint, text), reads the Zoom
links in them (clickable PDF links too), once per file; on the Mac the group is compact, first in the left column
("הסיכום שלי" moved below). 417 tests pass. Deployed by the owner 2026-12-14 (live code verified).
Then, from the owner's real courses: staff tables are read row by row (role from the row, office hours from the column,
the person from the row); Zoom-inside-Moodle links (which expire) are kept as the meeting's own link; and "הוספת קישורי
זום" takes a whole pasted list, reading each link's label, role and person. 422 tests pass. Deployed by the owner 2026-12-14 (live code verified).
Then the group folds (closed by default, remembered), keeping its camera icon, on the phone and the Mac. Deployed by the owner 2026-12-14 (live code verified).
Then "ללמוד את החומר" matches the Zoom row, the icons share one colour, and on the Mac the Zoom rows are the size of the file rows. Deployed by the owner 2026-12-14 (live code verified).
Then Zoom links added to a course are shared with everyone in the app who has that course (who added it shown; only they or the owner can change it). Deployed by the owner 2026-12-14.
And the owner's links for פונקציות מרוכבות, פיזיקה קוונטית and אנליזה הרמונית are built in (`lib/zoom-seed.js`, until 2027-03-15), for everyone with those courses. Deployed by the owner 2026-12-14 (live: new code served, the links file not public).
Then: on the phone "ללמוד את החומר" and "זום" sit at the bottom of the course page (in that order); on the Mac both are first in the left column, and Zoom starts closed on each course. Deployed by the owner 2026-12-14 (live code verified).
Then on the phone "סיכומים של סטודנטים" moved to the very bottom, under those two. Deployed by the owner 2026-12-14 (live code verified).

## State on 2026-12-14, evening: library sharing is mutual (branch `feat/whats-new`, uncommitted; deployed by the owner 2026-12-14, live verified)

Owner: one sharing request instead of "share with" plus "ask". Now "בקש שיתוף מחבר" sends one request; the friend
approves with a button in הודעות or on a card in your chat together, and from then on you both see each other's
bookings and rooms, until either stops. The one-time mode is gone; one-way shares from the first version became
requests from their sharer. 405 tests pass; checked in headless Chrome with two fake students. [library-share.md](library-share.md).

## State on 2026-12-14, later: sharing library bookings with friends (branch `feat/whats-new`, uncommitted; deployed by the owner 2026-12-14, live verified)

On חדרי לימוד: share your bookings with friends, permanently or one time, so nobody books the same hours twice; ask a
friend to share theirs (the ask reaches them in הודעות and as a message in your chat together, and they approve or
decline); and send your booked rooms into a chat as an editable message. Friends who share with you appear under
"משותף איתך", with any booking at the same hours as yours marked. Read-only, day/hours/room only. [library-share.md](library-share.md).
406 tests pass; checked in headless Chrome with two fake students (phone, Mac, dark).
Then (owner's iPhone): the people search works with the keyboard up, and sharing, asking ("בקש שיתוף מחבר") and
sending to chat are one "שיתוף" section. Deployed by the owner 2026-12-14 (live code verified).

## State on 2026-12-14: הודעות filters by course again (branch `feat/whats-new`, uncommitted; deployed by the owner 2026-12-14)

Picking a course in הודעות showed no messages. At TAU every course announcement arrives as a Moodle notification (the
forum functions are off), and notifications had no course. The sync now works out each notification's course from
Moodle's ids and links, then from the course name in the text (`noticeCourse` in `lib/moodle.js`,
[moodle-sync.md](moodle-sync.md#which-course-a-notification-is-about-noticecourse-2026-12-14)). Gmail mail still has no
course. 398 tests pass; checked in headless Chrome on the demo (course 101 now also lists the lecturer's notification).
Each person sees it after their next sync.
Then, by the owner's choice, every message icon in הודעות is in the theme's colour again, not its course's (with courses
on notifications they had all turned course-coloured; `public/style.css`, `.news-item.unread .nl-ic`). The course still
shows as the dot by its name. Checked in headless Chrome; deployed by the owner 2026-12-14 (live CSS verified).

## State on 2026-12-13, later: welcome and tour for first sign-ins, Mac layout (branch `feat/whats-new`, uncommitted; deployed by the owner 2026-12-13, live code verified)

A first sign-in (`settings.intro = 'pending'`, set by `/api/signin`) gets a centred welcome card on its first Mac-layout
opening: a hello, a theme picker ("שיהיה שלך": ten swatches and light/dark), and "סיור קצר באפליקציה" / "דילוג". The tour
spotlights twelve sidebar rows one by one (with חדרי לימוד, קריירה and התקדמות from the folding bottom section), with the page behind following, and "דילוג על הסיור" on every step. Settings → סיור
באפליקציה shows it again. The glass themes' main button in sheets now uses the cards' glass. [intro.md](intro.md). 396
tests pass. Previewed locally in Chrome.

## State on 2026-12-13: the opened homework's buttons, and the homework's own file (branch `feat/whats-new`, uncommitted; deployed by the owner 2026-12-13)

The opened homework (the Mac inspector and the phone sheet) groups its buttons in three parts: הגשה and סיימתי; the
homework's own files, each opening in the viewer or downloading; then the other four actions, two to a row. The sync
keeps each assignment's attached files (`task.files`). A homework row in the course materials opens that file instead of
Moodle. [submit.md](submit.md#the-opened-homeworks-buttons-and-its-own-file-2026-12-13). 396 tests pass. Checked in
Chrome on the Mac layout against the fake Moodle. Not yet seen with real TAU assignments.

## State on 2026-12-08: course files through the Claude connector (branch `feat/whats-new`, uncommitted; deployed by the owner 2026-12-08)

* A friend could not download course materials through his connector: the tools gave file names only. Now every Moodle
  file in `get_course_materials` has a 24-hour download link, and a new tool `get_file` reads one file (text, docx, pptx,
  xlsx as text; PDF as text via `unpdf`, a scanned PDF as the PDF itself; pictures as images). Later the same day: one
  `downloadAllUrl` per course and per section, a single zip of all its files (`/api/mcp-zip/…`), deployed by the owner 2026-12-08. 394 tests passing.
  See [claude-connector.md](claude-connector.md#course-files-download-links-and-get_file-2026-12-08).

## State on 2026-12-04, evening: a "Wrapped" theme, tried and removed

The owner-only dark "Wrapped" theme (animated art cards, from the owner's mock-up) was deployed, tuned twice, and then
removed at the owner's request ("looks bad"). The removal is deployed. [app-polish.md](app-polish.md) "Wrapped".

## State on 2026-12-04, later: a moving purple theme, tried and removed

The owner-only theme "סגול נע" was deployed, then removed the same day at the owner's request ("looks bad"). The
removal is deployed too, along with the foldable "תרגילים לא להגשה" section in the due list's row format.
[app-polish.md](app-polish.md) "Swirl".

## State on 2026-12-04: homework not handed in, and handing in from the app (on main, committed 2026-12-05; deployed by the owner 2026-12-04, with the compact rows and the "הגשה" rename)

The homework tab has a new section, "תרגילים לא להגשה". It lists homework sheets found in the course materials
(`lib/practice.js`): weekly sheets, problem sets and extra exercises. It leaves out solutions, booklets and anything
handed in through Moodle. Each sheet is paired with its solution, can be marked done, and is grouped by course.
[practice.md](practice.md).

Homework can be handed in from the app. "הגשה מכאן" in an assignment's sheet uploads the files with the person's own
token and saves them, or submits them where the assignment keeps drafts. [submit.md](submit.md). Not yet tried against
real Moodle. 377 tests pass. Checked in headless Chrome against the fake Moodle.

## State on 2026-12-03, evening: admin panel and analytics (on main, committed 2026-12-05; deployed by the owner 2026-12-03, phone fix and rename deployed too)

The owner has an **אדמין** page (first called ניהול): the last circle on היום on the phone, and a row in the sidebar's folding bottom section on web and Mac. There, the profile and Settings now always show. Phone layout fixed for overflow and made compact. The top half
is the admin: health, background jobs, actions, and the people with a details sheet each. The bottom half is the
numbers (KPIs, 30-day charts, feature use, devices, hours) and the event log. A new event log (`lib/analytics.js`,
30 days) records sign-ins, failed sign-ins, visits, syncs, server errors, background jobs and admin actions. The
numbers start from the deploy. [admin.md](admin.md). 367 tests pass. Checked in headless Chrome on a phone-sized and a
Mac-sized screen.

## State on 2026-12-03, later: own avatar photo, logo goes home (committed 181446c, merged to main by fast-forward, deployed by the owner 2026-12-03)

Anyone can upload their own photo as their avatar from the profile sheet, instead of the cartoon, and go back to the
cartoon; it shows everywhere the avatar does, the chat included ([app-polish.md](app-polish.md), "Own avatar photo").
On web and Mac, the sidebar logo goes to היום ([ui.md](ui.md)). 362 tests pass; deployed, the live app has the new code and the upload route answers. Not yet looked at in a browser.

## State on 2026-12-03: Friend A's schedule from his Claude page (same branch, not committed; deployed by the owner 2026-12-03 ~13:13)

Friend A's weekly schedule, which he keeps on a Claude page that follows his mails, was loaded into his timetable (13 classes)
and is re-read on every sync of his, for him only. Timetable entries can now meet on some dates only (his lab). The page's
one-off mail changes live in its private database, so the page will send them to a new connector tool
(`sync_class_changes`); every screen then shows cancelled / moved / extra classes. Waiting for Friend A to connect and update his
page. [artifact-schedule.md](artifact-schedule.md).

## State on 2026-12-02 (night): the Mac app for friends (same branch, not committed, not deployed)

Settings → Moodle+ ל־Mac: in a Mac browser, the download and six illustrated first-open steps; inside the app, its version
and update state. The app (1.1, build 2) updates itself from `/download/mac.json`; `mac/build.sh --release` publishes a new
build ([mac-app.md](mac-app.md)). The news now picks with Opus and writes with Sonnet, 21 stories ([news.md](news.md)). Since 2026-12-05 a story that already ran in the last 3 editions keeps its Hebrew text instead of being written again, the choosing step prefers new events, Opus writes the headlines and summaries while Sonnet writes "למה זה חשוב", and the screen shows the newest stories on top. The morning edition now goes through the Message Batches API at half price, with an instant fallback, and the Sonnet "why" call runs at low effort ([news.md](news.md)).

## State on 2026-12-02 (late evening): Mac polish (same branch, not committed, not deployed)

From the owner's screenshots: the Mac sidebar's bottom section folds ([ui.md](ui.md)); קורסים runs the full width and
category tags lose the glued English ([ui.md](ui.md)); the news has a sidebar link (⌘9) and a wide layout
([news.md](news.md)); on the week, hovering free time shows the exact hours a click places, and sessions can go on past
days ([timetable.md](timetable.md)). Date and time boxes read left to right in Safari ([ui.md](ui.md); deployed 22:40).
351 tests passing; each change checked in headless Chrome with a check that failed first.

## State on 2026-12-02: the planner paused, sessions placed by hand (same branch, not committed; deployed by the owner 2026-12-02 ~18:35)

The owner: no automatic planner unless someone turns it on; plan sessions manually. `settings.autoPlan` (off by default,
for everyone) gates the planner ([planner.md](planner.md)). On the Mac שבוע a click on a free window opens the free-time
panel with a length and a "כל שבוע" switch; the phone's מערכת tap gets the same panel. A session placed for a homework
logs its time there; own items can repeat weekly ([timetable.md](timetable.md)). Design and plan in `docs/superpowers/`.
Checked in headless Chrome (Mac + phone, light + dark). Friends' automatic sessions are gone until they turn it on.

## State on 2026-12-01 (23:00): the room bot extends once, not 16 times (same branch, not committed; deployed by the owner 2026-12-01 ~23:05)

At 21:00 the bot's on-the-hour burst extended the owner's 8.12 booking, and the library accepted 16+ identical updates,
mailing each one. Extensions now go one request at a time (exactly one accepted, one mail). Creates keep the burst, but it
stops at 300 ms after the second. Details and repro in [library.md](library.md) ("One accepted change per opening").
340 tests passing.

## State on 2026-12-01 (late night): התקדמות + ללמוד redesigned (branch `feat/progress-learn-redesign`, off `feat/app-polish`; deployed by the owner 2026-12-01, not merged)

* Heavier, in the app's style: patterned course banners, rings, a page per course with week
  cards, a week stepper, contents, lettered options and "לשאלה הבאה". 337 tests passing; checked in headless Chrome at
  phone and Mac size. [progress.md](progress.md), [learn.md](learn.md). The "המשך מכאן" card was removed afterwards (owner).

## State on 2026-12-01 (night): ללמוד, a friend's study sites merged in (same branch, not committed; deployed by the owner 2026-12-01)

* Her five courses (quantum, circuits, probability, complex functions, harmonic analysis): their weeks' topics replace
  the topics on התקדמות, and a study screen per week with lessons, worked examples, 1,351 questions with hints and
  solutions, checklists and summaries, in the app's design, math by KaTeX. Imported and cleaned by
  `scripts/learn-import.mjs`. 337 tests passing; checked in headless Chrome (phone; Mac in dark mode). [learn.md](learn.md).

## State on 2026-12-01 (evening): the owner's list of seven requests (same branch, not committed; deployed by the owner 2026-12-01)

The owner asked for seven things and said to skip what exists or is not needed. Built (for everyone, no flag; 330 tests
passing; checked in headless Chrome at phone and Mac size against the fake Moodle, two people):
* **Download a whole topic** in a course (a zip made in the browser). [ui.md](ui.md) "חומרי לימוד".
* **תרשים התקדמות**: a ring circle on היום, each course's topics from its syllabus (or Moodle), ticked by hand. [progress.md](progress.md).
* **Private chats**: the chat tab is now a list (כולם first), new chat with a search of the app's users, groups with a
  name, add people, leave. [social.md](social.md) "Private chats".
* **סיכומים של סטודנטים** per course, in the app's existing database within a 200 MB budget (no new service, no cost). [summaries.md](summaries.md).
* **Tap a free time in מערכת** to put homework, exam prep or anything else there. [timetable.md](timetable.md).

Later the same evening, from the owner's follow-ups: chat list rows like WhatsApp's (last message, unread count, the last
sender's picture); the progress screen's coloured card, syllabus topics filled in on their own, labs left off; in מערכת
a dashed rectangle where the tapped item will go and a compact sheet whose task list scrolls and has a search; the
circles on היום fold and unfold, and Settings → עיגולים במסך היום chooses and orders them. 331 tests passing; deployed by the owner 2026-12-01.

Skipped as already there: **exam-period schedule** (מבחנים + the study plan already plans prep per exam, staggered before
each one; own blocks via "+") and **Moodle email summaries and alerts** (Moodle's announcements and notifications are in
הודעות with push for new ones; the university Gmail reader exists and waits for the owner's Google setup, [gmail.md](gmail.md)).

## State on 2026-12-01 (later): (i) on every course (same branch, not committed; deployed 2026-12-01 01:20)

* A grey (i) beside each university course's name on קורסים (and on the course page) opens the syllabus: official
  exams (with "add to my exams"), lecturer with e-mail and office hours, the teaching assistants, when and where, the
  content, assignments, prerequisites and the detailed syllabus. From the university's syllabus page and Arazim, read
  live by the server and cached. 317 tests passing; checked in the app's browser on real course numbers.
  [syllabus.md](syllabus.md).

## 2026-12-01: the owner's exams copied to everyone (data only, no code)

* At the owner's request, their 10 exams (מועד א׳ and ב׳ of probability, harmonic analysis, quantum, circuits, complex
  functions) were copied straight into the 7 other people's `user.exams` in the production database: only for courses
  each person is enrolled in (quantum mapped to whichever of 0512283001 / 05122830 they have; the owner's two circuits
  exams had no course and were set to 05122832), skipping any course + day the person already had, `doneMin` 0. A copy:
  later changes on either side do not carry over. Friend B kept his own 6 (his harmonic analysis מועד א׳ is at 9:00, the
  owner's at 14:00) and got the 5 מועד ב׳; Guy got 8 (not enrolled in complex functions); the others 10 each.

## State on 2026-12-01: עדיפות, from Friend B's feedback (same branch `feat/app-polish`, committed; deployed 2026-12-01)

* A priority list on היום (pin any task, with or without a due date; drag rows to reorder; drag the list above or below
  הלו״ז של היום; shown only once something is pinned) and own tasks without a due date. For everyone, no flag. 312 tests passing; checked in the app's
  browser at phone and Mac size. [priority.md](priority.md).

## State on 2026-11-26 (evening): the later trials (`lab`), for everyone

* Tried by the owner alone, then opened to everyone the same evening (`LAB_FOR_EVERYONE=0` takes it back): קורסים like Moodle's "My courses" (purple cards with a pattern per
  course), themes (5 colours), swipe back from the right edge, search bars without an outline, and **חדשות**, a daily
  Hebrew news digest made by Claude from 18 feeds with a picture per story ([news.md](news.md); needs
  `ANTHROPIC_API_KEY` on the server). 302 tests passing.

## State on 2026-11-26: app polish, for everyone (branch `feat/app-polish`, off `feat/claude-connector`; committed, not merged; no git remote)

* Tried by the owner alone all day (deployed after each step), then opened to everyone the same evening
  (`POLISH_FOR_EVERYONE=0` takes it back). What it is: an offline-first home-screen app (service worker + last data),
  push notifications (library news, the 20:00 "due tomorrow" digest, new announcements; `VAPID_*` env, schedule
  `push-hourly`), a lighter state (materials load on their own, 304s), and the new look and feel: deep purple cards,
  iPhone-style Settings with (i) notes, a cleaner library screen, the chat tab named צ׳אט, a Liquid Glass tab bar with
  a flat pill, screens and sheets that slide without snapshots, haptics. Fixed on the way: the chat's tab bar after the
  iOS keyboard, sheets opening twice, pop-ups scrolling sideways, the day pager stopping between days, the tab bar not
  being frosted. Paused by the owner: the top band looking soft on the iPhone. 297 tests passing.
  [app-polish.md](app-polish.md), [social.md](social.md).

## State on 2026-11-25 (night, later): the next hour as well (same branch, committed 2026-11-25, not merged; deployed by the owner ~19:20)

* A week whose first hour is taken in every room moves its start an hour later (19–21 instead of 18–21) and books that
  at its own opening, and moves back if the first hour frees up. 287 tests passing. [library.md](library.md).
* Seen live: the owner's 2.12 week (moved by hand to 19–21) got room 019 at 20:00, and at 21:00 the burst extended it
  to 21:00, 0.59 s after the hour. All of the branch's work (welcome popup included) is committed in five commits.

## State on 2026-11-25 (night): the room bot shoots a burst on the hour (same branch, not committed; deployed by the owner 19:13)

* At 19:00 every room for the owner's 2.12 18:00 was gone within 1.8 s while the bot's single request waited 3.5 s for
  its answer. Now: 8 warm connections, a request every 15 ms from 150 ms before the hour without waiting for answers,
  room after room down the list, every room asked, extra acceptances cancelled. Also logs why Claude-connector requests
  are refused and serves newer MCP protocol versions. 284 tests passing. [library.md](library.md) "How it runs".

## State on 2026-11-25 (evening): library duplicates fixed (same branch, not committed; deployed by the owner 18:04)

* Copies of one day's room booking (identical rules, a rule over a one-off) are merged, and a second rule on a weekday is
  refused. 278 tests passing. Checked live at 18:00: both triggers ran for the 2 people with a library login, no errors;
  the owner's 25.11 18:00 had no free room (it opened 18.11, before the on-the-hour fix). [library.md](library.md).

## State on 2026-11-25 (later): own due dates (same branch, not committed; deployed by the owner)

* Any homework's due date can be set or changed in its sheet (קביעת / שינוי מועד), e.g. lab reports that Moodle leaves
  without a date; Moodle's date stays the default and a new Moodle date wins. 274 tests passing; checked in a headless
  phone-size Chrome. [planner.md](planner.md) "Own due dates".

## State on 2026-11-25: Claude connector (branch `feat/claude-connector`, off `feat/welcome-popup`; not committed; deployed by the owner 2026-11-25)

* Settings → חיבור ל־Claude: each person makes a personal link and adds it in Claude as a custom connector; Claude then
  reads their timetable, deadlines, exams, study plan, announcements and materials (read-only, plus "sync now"). The owner
  chose a secret link over OAuth: the link is the key, and a new link or "remove" turns the old one off. New dependencies:
  `@modelcontextprotocol/sdk`, `zod`. 269 tests passing; checked locally. Not yet tried from a real Claude account.
  [claude-connector.md](claude-connector.md).

## State on 2026-11-24: welcome popup for one friend (branch `feat/welcome-popup`, off `fix/library-on-the-hour`; not committed; deployed by the owner 2026-11-24)

* A greeting sheet on opening the app for anyone whose state has `user.welcome.messages`, cycling through them. Set for
  חבר, whose timetable was also filled with a copy of the owner's. 263 tests passing; checked locally on phone and Mac
  layouts. [welcome.md](welcome.md).

## Current state (2026-11-22): the library bot books on the hour (branch `fix/library-on-the-hour`, committed, not merged; first part deployed 19:16)

* **Cause of "the bot doesn't work":** its only trigger came at :01:35, and the popular rooms go within 2–4 seconds of the
  opening (measured at 19:00). The hourly schedule now queues a Vercel Queues message that starts the run 75 s before the
  next hour; the schedule stays as the backup. No external scheduler is needed.
* Fixed with it: a cancel or edit during the wait is honoured; a failed warm-up request no longer costs the slot; the log
  says how late each request landed and which errors occurred. 258 tests passing.
* Confirmed at 21:00: the tick started at 20:58:46 and fired 0.07 s after the hour. It also showed a bug: long-full
  slots were fired blind on the hour and delayed the slot that really opens. Fixed, committed and deployed by the owner at 21:58;
  its first tick (22:58:49) was clean: one `full` look, no blind requests, no errors. Not yet seen live: a booking made as
  its slot opens (needs a booking with an hour that opens then; Mon 23.11 09:00 is only the first possible time);
  263 tests passing. [library.md](library.md).

## State on 2026-11-17: are the daily runs really running? (branch `chore/cron-run-lines`; all of it deployed by the owner by 14:20; not merged)

* The owner asked to make sure the job scan runs every day and works. Checked on the hosted app: its cron is registered,
  and a run triggered through Vercel's cron mechanism found 1,310 jobs with 177 of 208 sources answering, in 66 seconds
  (the same picture as the scans from the owner's Mac).
* **The daily job scan is now a Vercel Schedule (`jobs-daily`), no longer a Cron Job.** The automatic 05:00 run could not
  be confirmed: a cron job on the Hobby plan leaves only a log line that lasts an hour, and the watch on the Mac slept. A
  schedule keeps a readable run history. Registered and active since the 14:20 deploy; its first automatic run (2026-11-18,
  05:00–05:15) is still to confirm.
* The library schedule fired 17 hours out of 17, each time at :01:35 (a minute and a half after the room opens). [jobs.md](jobs.md) "Checking that it ran".
* Every background run (job scan, Moodle sync, library) now writes one line with its result (counts only) to the function
  log, because the hosted request log shows only "200". 243 tests passing (one timetable test that failed on Tuesdays
  between 14:00 and 16:00 was made independent of the time of day).

## State on 2026-11-16: room-bot trigger, alert text, feedback (deployed to production by the owner 2026-11-16 21:16, merged to `main` the same evening)

* **The library bot now has a trigger of its own.** A friend reported it only worked after pressing "בדיקה עכשיו": nothing
  was calling the hourly run. `vercel.json` now has a Vercel Schedule for it (every hour, within 15 minutes after the
  hour). Confirmed on the hosted app: the first run fired by itself at 22:01:35 and answered 200. The exact-second booking
  was left to an external trigger then (replaced by Vercel Queues on 2026-11-22). [library.md](library.md) "How it runs".
* **Alerts show what they say.** A Moodle notification now carries its whole text (not just "X posted in Y"), the list and
  Today's card show the first two lines, and the sheet shows everything with links. [moodle-sync.md](moodle-sync.md) "What a
  notification says", [ui.md](ui.md) "הודעות: the text in the list". Not yet compared with a real TAU notification.
* **משוב**, a seventh circle on Today (left of סנכרון): friends write feedback and ideas; the owner gets them as alerts.
  [feedback.md](feedback.md).
* 242 tests passing. **Stickers in the chat: dropped by the owner (2026-11-16).** They wanted a one-step import of their WhatsApp stickers;
  on an iPhone that does not exist (WhatsApp has no copy or share on a sticker, and a home-screen web app cannot be a share
  target). The closest route offered, importing a WhatsApp "Export Chat" file, they did not like: "dont add stickers then".

## Earlier (2026-11-15): live job openings on the Career screen, merged and deployed

* **משרות**, a new default tab on קריירה: about 1,290 current openings for electrical engineers in Israel at about 150
  companies, read once a day from 26 big employers' own career sites (NVIDIA, Elbit, Apple, Amazon / Annapurna, Mobileye,
  Google, Intel, Cisco, KLA…), about 180 Israeli companies' hiring systems, and techmap. Grouped by company with logo,
  searchable, filtered by field, level and area; each job with its description and link. The salary board is the שכר tab.
  Independently reviewed; 233 tests passing. Everything, including what is not read and why: [jobs.md](jobs.md).
* **Redesigned the same day** ("make it seem professional"): tabs beside the title, a summary band that is also the
  quick filters (all / new / student and junior), collapsible filters, colour-coded fields, and job details in the
  app's sheet (the inspector on the Mac). [jobs.md](jobs.md) "The screen".
* **חומרי לימוד redesigned the same way** (2026-11-15, the owner's request): starred toggle beside the search, course chips
  with counts, a band that switches between Moodle's materials / my summary / my files on the phone, two-line rows.
  [ui.md](ui.md) "חומרי לימוד".
* **Still to confirm:** the first scan on the hosted app (open קריירה once signed in; it takes a few minutes), then that
  the daily cron keeps it fresh. [jobs.md](jobs.md) "Deploying".

## Earlier (2026-11-12, late night): Career screen (קריירה) merged and deployed

* **קריירה**, a fifth circle on Today (left end of the row): 71 researched electrical-engineering roles with salary ranges,
  copied from the owner's TAUy project. See [career.md](career.md).
* The same evening: the chat's keyboard handling on the iPhone went through four versions ([social.md](social.md)), and
  light mode got a lighter wallpaper and deeper cards ([ui.md](ui.md)).

## Earlier that night: group chat (חברתי) merged and deployed

* **חברתי** replaces the מבחנים tab on the phone: one chat for everyone, with replies, photos, GIFs and voice messages.
  Exams open from a circle on Today (and stay in the Mac sidebar). Independently reviewed; 150 tests passing. Details, and
  what was not checked on a real phone: [social.md](social.md).

## Earlier the same evening: phase 2 (each person's own data) merged and deployed

* **Each person's own data.** Per-user storage (`store.forUser(uid)`), a users index, the owner's old data copied over on
  first sight (never overwritten, never deleted), one sync lock per person and a background sync for everyone, a profile
  control with sign-out (Mac sidebar above Settings; phone: the circle at the left end of the top pill), and library booking with each
  person's own sealed login (owner first, on the second). Sign-in is open to any TAU Moodle account. Independently
  reviewed; 121 tests passing.
  Deployed with `LIBRARY_ENC_KEY` set; the owner confirmed their old data came along.
  Everything: [multi-user.md](multi-user.md).
* Gmail stays dormant: its Settings section is hidden unless the server has Google credentials.

## Earlier the same day: phase-1 Moodle sign-in

* **Multi-user groundwork shipped.** The shared `APP_PASSWORD` is gone: each person signs in with their **own** TAU Moodle through the
  official app-launch token (`POST /api/signin`, token only, password never reaches the server); the session cookie carries a stable
  per-user id (`lib/identity.js`). Sign-in was **owner-gated** in phase 1 (`OWNER_MOODLE_UID`) because storage was still one global blob;
  the demo is local-dev only (403 `nodemo` when hosted). Docs: [moodle-sync.md](moodle-sync.md) (auth), [ui.md](ui.md) (sign-in screen),
  [deploy.md](deploy.md) (env vars). Design: [spec](superpowers/specs/2026-11-12-multi-user-moodle-design.md) · [plan](superpowers/plans/2026-11-12-moodle-signin-phase1.md).

## Earlier state (2026-11-11)

* **Library study rooms** ([library.md](library.md)): weekly rules and one-off bookings on the new **חדרי לימוד** screen
  (`#/library`); the server books the first hour the second the library opens it and extends hour by hour; results on Today,
  in the week / day schedule and in הודעות (purple door mark). 64 tests passing.
  Deployed with the library login set (health check passed). The hourly trigger was missing until 2026-11-16 (see the
  current state above); until then a booking was only made at the moment you added or changed one, or pressed "בדיקה עכשיו".
* **2026-11-12, light mode colour is a step stronger** (cards, wallpaper, stat tiles, selection tints; dark unchanged). Numbers
  in [ui.md](ui.md). Deployed to production the same day.

## Earlier state (2026-11-10)

* **Saved schedules + builder:** "Main", "Schedule 2", … in a dropdown on מערכת שעות; **בנה מערכת חדשה** opens a
  TAUy-style builder over the TAU course catalogue; **החלה** (Apply, confirmed) makes a schedule drive the whole app.
  See [schedule-builder.md](schedule-builder.md). 2026-12-09: it was showing last year's hours (Arazim's stale
  `currentSemester`); the semester now comes from the date.
* **Homework completeness fix:** undated assignments (TAU lab reports) are synced, "hide" only removes a task from the plan,
  the Moodle timeline is paged past 50. See [moodle-sync.md](moodle-sync.md). Flat-colour cards on Today, homework and exams.
* **One colour for all tabs:** blue-purple like the logo (see [ui.md](ui.md)); all cards flat.
* **New app mark:** round "m" + mortarboard in blue→purple (`public/logo.svg`); web icons, favicon, Mac sidebar and Mac app icon.
* **University Gmail → הודעות** with a Moodle/Gmail source mark on every alert. Code is live; it needs the one-time Google
  setup (`GOOGLE_CLIENT_ID/SECRET`) before "חיבור Gmail" works. See [gmail.md](gmail.md). 47 tests passing.

## Earlier state (2026-11-04)

* v1 complete; redesigned as "מעגל" (Hebrew/RTL, TAU + subtle EE look). 31 tests passing
  (planner, Moodle sync incl. TAU timeline dedupe, hosted login/storage/time zones). Server messages are Hebrew.
* Deployed to Vercel with Neon storage, password login, daily cron sync and home-screen install.
  Mobile layout checked at 390px width.
* Connected to the student's real TAU Moodle (SSO token via the app-launch link). TAU doesn't enable forum-discussion
  functions for the app service, so lecturer announcements don't sync (notifications do). The sync tolerates disabled
  web-service functions and lists what it couldn't read under Settings → Moodle connection.
* Known limits / ideas: no iCal export yet; no push/desktop notifications; the timetable
  only auto-imports classes that the university publishes in the Moodle calendar.
