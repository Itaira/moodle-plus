# Admin panel and analytics (אדמין)

Built 2026-12-03 for the owner only. The owner asked for "an analytics tab … showing logs, user data and log in info
and statistics", and then: "make it like an admin panel, split it to 2 parts, top part will be the admin, bottom
analytics and logs".

## Where it is
Called **אדמין** (renamed from ניהול the same day, owner's request).
* **Phone:** Settings → **אדמין** (its own group above מה חדש, only when `S.isOwner`, with the user count once the panel
  has loaded). The page has a "הגדרות" back link and the edge swipe returns to Settings. Until 2026-12-05 it was the last
  circle on היום; the owner asked to move it ("move the admin tab for me to the settings … instead of the circle menu").
* **Web / Mac:** an **אדמין** row in the sidebar's folding bottom section (`.sb-more`), owner only. The profile and
  Settings rows moved out of the fold into `.sb-keep`, so they show even when it is folded.
* Route `#/admin` (`viewAdmin()` at the end of `public/app.js`). For anyone else the route shows a one-line refusal.
  The server refuses them too (`ownerOnly`, 403).

## What it shows
One page, `GET /api/admin` (owner only), loaded on opening and again with **רענון**.

**Top half: ניהול**
* **Health tiles:** the server (environment, store, region, when this instance started), server errors in the
  last 24h, background jobs, settings (env vars set or not), today's news edition, and the jobs scan.
* **Chips:** each env var as set or missing, the `*_FOR_EVERYONE` switches, and the Node version.
* **Actions:**
  * **סנכרון לכולם** runs `syncDueUsers` for everyone whose auto sync is due.
  * **חדשות היום** builds the edition if it is missing.
  * **סריקת משרות** runs `jobsScan`.
  * **התראת בדיקה** sends a test notification to the owner's own devices.
  * Every action is logged as `admin`.
* **Background jobs:** each scheduled job (`CRON_JOBS`, from `vercel.json`), when it last ran, and whether it worked.
  A short summary of its answer is shown too.
* **Users:** search by name. Each row shows the avatar, name, last device and app (home screen, browser or Mac app),
  and when they were last seen. Five dots show Moodle, Gmail, library, Claude and notifications. Tapping a row opens a
  sheet:
  * **Sign-in and use:** joined, last sign-in, number of sign-ins, last seen, devices, visits, syncs and the last
    failure, and errors.
  * **Connections:** Moodle (error, last sync, courses and tasks, auto sync), Gmail, library, Claude, notifications,
    the Claude schedule page.
  * **In the app:** timetable size, own tasks, planner, own photo, theme, and the id.
  * The person's recent log entries, and **סנכרון עכשיו** (`POST /api/admin/users/:uid/sync`).

**Bottom half: אנליטיקה ויומן**
* **KPIs:**
  * users, and new this week
  * active today / 7 / 30 days
  * visits in 7 days
  * sign-ins in 7 days, and failed ones
  * syncs in 7 days, with the failure rate and average duration
  * errors
  * chat messages and private chats
* **30-day bar charts** (Israel days): active people per day, visits, syncs (ok / failed), errors (server errors plus
  failed background jobs), sign-ins and new users, and chat messages. Today is at the left edge.
* **Feature use:** the share of users with each feature: Moodle, auto sync, timetable, library, notifications, Gmail,
  Claude, planner, own photo.
* **Devices, how people open the app, and visits by hour of day.**
* **Where errors came from:** routes, over 7 days.
* **Log:**
  * The newest 500 entries, grouped by day. Filter chips: all, sign-ins, visits, syncs, errors, background, admin.
  * Search by name, error or path.
  * **רשומות ישנות יותר** pages back through `GET /api/admin/log?before=<id>`.

## On the phone
Owner, 2026-12-03: "goes out of boundaries on mobile and looks too big".
* **Overflow:** a grid column's minimum was its widest content (the log's filter row), so at 360–375px the whole
  page was 391px wide. Fixed with `minmax(0, 1fr)` columns and `min-width: 0` on the items. The filter row now scrolls
  sideways, and long codes and messages wrap. Checked at 320/360/375/390px: nothing wider than the screen.
* **Compact under 600px:**
  * two columns for health, actions and charts; three for the key numbers
  * smaller type and padding; action descriptions hidden
  * long texts cut to two lines (full text on hover)
  * the env chips folded into "משתני סביבה ומתגים"
  * the log shows 40 rows, then "עוד 40 רשומות"

## The event log (lib/analytics.js)
* `shared('analytics')`, one entry per event, time-ordered ids (`newId`), kept 30 days.
* `track()` prunes old entries now and then. It never throws: the panel must not break what it watches.
* Events:
  * `signin`: device; `why` is `new` or `again`.
  * `signin_fail`: `badtoken` or `tokeninvalid`, plus the device.
  * `visit`: at most one per person per 30 minutes, written from `GET /api/state` (`noteVisit`).
  * `sync`: `why` is manual, signin, auto, push, claude or admin; plus ok, ms, and the error.
  * `error`: any 500 from `handleApi`, with its route pattern and the person.
  * `cron`: every `cronDone`, with a small summary (`smallOut`: numbers and short words; lists become their length).
  * `admin`: the panel's own actions.
* **No names or secrets are stored in the log.** Names come from the users registry when the panel is drawn.
  `/api/admin` never sends tokens, passwords, links or push addresses, only whether each is set up. A test checks this.
* **Users registry additions:** `lastSignInAt`, `signIns`, `seenAt`, `dev`, `browser`, `app`.
* **How the app is opened:** the app sends `x-mo-d: pwa|web` on every request (from the home screen or in a browser
  tab). The Mac app is recognised by its user agent (`MaagalMac/`).

## Limits
* The numbers start on the day this was deployed. Before that there are no visits, sign-ins or syncs. Sign-ups come
  from the registry's `createdAt`, and chat counts from the chat itself, so both go back further.
* `/api/admin` reads every person's whole state. That is fine for tens of users; with hundreds it would want a
  summary kept on each sync.
* Visits are counted per server instance. Two instances can each write one in the same half hour, which is rare.

Tests: `test/admin.test.js`.
