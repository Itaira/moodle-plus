# Library study rooms: automatic booking (added 2026-11-11)

Back to [main](main.md) · related: [deploy](deploy.md), [UI](ui.md), [planner](planner.md), [sharing with friends](library-share.md).

The app books a group study room in the Exact Sciences & Engineering library (https://scilib.tau.ac.il/study-rooms) the
second it becomes bookable. You set up what you want (a weekly rule or a one-off, hours, rooms in order of preference);
the result shows on Today, in the week / day schedule, and as a notice in הודעות.

## What the library's system is (researched 2026-11-11)

* **Booked Scheduler 3.8.3** at `https://schedule.tau.ac.il/scilib/Web/`, schedule id 3 ("Study Rooms").
* Its official REST API (`Web/Services`) is **disabled**. The site's own booking page is a React app that calls internal
  JSON endpoints, and that is what `lib/library.js` uses:
  * login: `POST index.php` (form fields `email`, `password`, `captcha=""`, `login=submit`); no captcha, no SSO redirect;
  * the anti-forgery token and the user id are read from `reservation/?rid=…&sid=3` (`const csrf = "…"`, `const userId = …`);
  * create / update: `POST api/reservation.php?action=create|update`, multipart: `request` (JSON
    `{ reservation, retryParameters: [], updateScope: "full" }`), `CSRF_TOKEN`, `BROWSER_TIMEZONE`; header `X-Csrf-Token`;
  * delete: `POST api/reservation.php?api=delete` with JSON `{ referenceNumber, scope: "full", reason: "" }`;
  * answers look like `{ data: { success, referenceNumber, errors: [...] } }`.
* **Availability is public**: `POST view-schedule.php?dr=reservations` (`beginDate`, `endDate`, `scheduleId=3`) needs no login.
  It also carries the names of the students who booked. `fetchBusy()` keeps only room + times; names are never stored or shown.
* Do **not** call `api/reservation.php?api=load`: it returns the whole user directory (names and e-mails, ~2.8 MB). The engine
  builds the reservation JSON itself instead.
* Rooms (resource ids): 013–016 = 23–26 (about 3 seats), 018 = 28, 019 = 29 (about 5), upper floor 108–111 = 125–128 (about 5),
  study booth 1 = 129. Sunday–Thursday, 08:00–21:00, one-hour slots, 1–3 hours.
* Library rules: one booking a day (up to 3 hours), two a week, at least 2 people, the room is held for 20 minutes.

## The rule everything is built on: a booking opens by its END

A booking can be saved once its **end** is at most 7 days away (Booked's "maximum notice" is checked on the end time).
Confirmed live: at 19:34 the site answered *"The latest date and time that can be reserved is 18/11/2026 19:34:16"*.

So Wednesday 18:00–21:00 next week can be saved whole only at 21:00 this Wednesday, but its first hour opens at 19:00.
Whoever waits for the whole block loses to anyone who takes one hour earlier. The engine therefore:

1. **creates** the first hour the second it opens (first room in your order; if it is taken, the next one);
2. **extends** the same booking by one hour at each following full hour (an *update*, so it stays one booking and
   respects "one a day").

Both steps were verified against the real site on 2026-11-11 (see "Verification" below).

## How it runs

**Two triggers, both inside Vercel** (the second one added and deployed 2026-11-22):

```
Vercel Schedule "0 * * * *"  ──GET──▶  /api/cron/library (Bearer CRON_SECRET)     hh:00–hh:15 (Hobby jitter)
                                          ├─ queueTick(): delayed message, topic "library-tick", due 75 s before the next hour
                                          └─ runLibraryHour(): book what is already open (the backup path)

Vercel Queue "library-tick"  ──push──▶  api/library-tick.js (private, no URL)       hh:58:45
                                          └─ runLibraryHour() → runLibrary(): load state → anything due now / at the next hour?
                                               nothing → return (no login, no request to the library)
                                               something → login → book what is already open → save it →
                                               only if an hour opens exactly at hh:00: wait → re-read the stored bookings →
                                               create / extend just that → save result + notice
```

* **Why two:** on Hobby a schedule starts anywhere in the 15 minutes after its minute (not configurable; this one always
  came at :01:35) and a function lives at most 300 s, so no cron minute can promise "before the hour, close enough to wait".
  A queue message can be delayed exactly, so the schedule's only timing job is to leave that message.
  Until 2026-11-22 there was only the schedule, so the exact-second code never ran from a trigger.
* **Queue facts** (Vercel docs, 2026-11-22): `@vercel/queue` (beta, pinned 0.11.0); 1,000,000 operations a month included
  on Hobby (this uses a few thousand). A message goes back to **the deployment that sent it**, so after a deploy the tick
  already queued still runs the OLD code once, and the new code's first tick follows its first scheduled run. Do **not**
  `schedules invoke` after replacing a deployment that queues: the old and the new tick would then start at the same second
  (the run lock is not atomic). An idempotency key per hour drops double sends. No queue retries: the schedule is the backup.
  If a schedule run is missed, or the queue is down (`queued: false` in the log), that one hour is only booked late.
* **Edits during the wait** (fixed 2026-11-22): what was booked before the wait is saved first, and 3.5 s before the hour the
  stored bookings are read again, so a cancel, a skip or a change of rooms / hours made meanwhile counts. In those last
  3.5 s it is too late: a room that got booked is shown as booked and can be cancelled.
* **The log line** (`[cron/library]`, `[cron/library-tick]`; Hobby keeps logs one hour):
  `errors` = people per error code (`login`, `site`, `network`, `running` = another run held the lock);
  `attempts` = `{ result, late }` with `late` in seconds after that slot opened, and `result` one of `ok`, `conflict`,
  `quota`, `early`, `full` (the public schedule showed no free room), `other` (an answer we do not recognise: handled
  as "taken", worth a look). No names or content. `failed` still counts only runs that threw.
* **The burst (2026-11-25, the owner's request after losing 2.12 18:00):** on the hour the bot no longer sends one request
  and waits. It opens `SHOT.WARM` = 8 connections at T−2.5 s and T−0.7 s, then from `SHOT.EARLY` = 150 ms before the
  moment a request would land on the second it fires a request every `SHOT.GAP` = 15 ms **without waiting for answers**
  (at most `SHOT.IN_FLIGHT` = 24 waiting, `SHOT.MAX` = 200 in all; constants in `lib/library.js`). All shots go at the
  first room in the student's order until it answers "taken", then at the next. "Too early" answers just mean keep going;
  a shot that gets an error page is a miss, not a failed run. The first acceptance wins; if the site accepted two shots
  (a race on its side), the extra reservations are cancelled at once. **Every room in the list is asked:** a room the
  burst did not hear "taken" from gets one request of its own afterwards, in order. The hourly off-peak checks are
  unchanged (they read the public schedule first and ask only free rooms). Tests: "the burst on the hour" in
  `test/library.test.js`.
* **One accepted change per opening (2026-12-01).** Every change the library accepts mails the student ("Reservation
  created / updated / deleted"). Until then extensions used the burst too, on the idea that repeated updates of one's own
  reservation are harmless. They are not: the site accepts **every** update that lands after the opening, and at an
  opening it answers slowly, so all shots in flight landed. On 1.12 at 21:00 the owner's 8.12 booking (room 019, 19–20 → 21)
  was extended once and mailed 16+ "Reservation updated for Room 019" (the run finished 8.9 s after the hour), a
  pattern the library could block. Now:
  * **Extensions** send **one request at a time**: aimed to land `SHOT.LAND` = 30 ms after the second (by the measured
    round trip; with no measurement it assumes 0, so it lands a little late rather than early). "Too early" is resent
    at once. Exactly one update is accepted, so one mail. Cost: if the library's clock runs behind ours, each "too early"
    costs one round trip (slow at an opening).
  * **Creates** keep the burst (the site itself refuses a copy: the student's own reservation conflicts, or "one a
    day"), but no new shot goes out once it would land more than `SHOT.WINDOW` = 300 ms after the second. The early
    shots already hold the place in the site's queue; later ones only added requests.
  * Repro and tests: "one accepted change per opening" in `test/library.test.js`. The fake site takes a `lag` (it decides
    on arrival, answers `lag` ms later). With the old code the extension test got 24 accepted updates.
  Trade-off accepted by the owner: up to a few dozen requests in a second at each opening; the library could notice.
* **The next hour as well (2026-11-25):** when every room on the list is taken at a week's start hour (at its opening
  second, or on an hourly check), the week moves its start one hour later and keeps its end (18–21 → 19–21), remembering
  `wantedStart`, with one notice. An hour that is already open is booked at once; one that is not yet open is booked at
  its own opening second, with the burst. It keeps moving until only the last hour is left; then it keeps watching that
  hour (`trying`), as before. If a cancellation frees an earlier hour later, the hourly check moves the start back to the
  earliest hour a room on the list has free again. A week that failed used to fail at its first start; now at the start
  it finally has. Tests: "the next hour as well" in `test/library.test.js`.
* **Exact second (before the burst):** the tick arrives 75 s early (it must stay under `lead` = 100 s). The function logs in, warms a connection
  2.5 s and 0.7 s before the hour (idle connections are closed after a few seconds), measures the round trip, and sends the
  request so that it lands just after hh:00:00. "Too early" answers are retried immediately for up to 12 s: the library's
  clock decides, not ours. Requests are sequential (never parallel), so a double booking is impossible. (Since 2026-11-25
  creates burst; extensions are still sent this way, see "One accepted change per opening".)
* **Already open** (a booking added late, or a late trigger): the engine first reads the public schedule and picks the room
  from your list that is free the longest from your start hour (ties: your order), so nothing is tried blindly.
* **Everything taken:** status "מחפש חדר פנוי"; each hourly run re-reads the public schedule (no login) and books when
  someone cancels. At the start time it gives up ("לא הוזמן").
* **Extension blocked** (someone took the next hour in your room): the booking keeps what it has, one notice is posted, and
  later runs extend if that hour frees up.
* **Limits:** the library's "one a day / two a week" answer ends the attempt with its message.
* **A booking that already exists** (made on the library site, or by another copy of the app): when the site answers "one a
  day" or every chosen room looks taken, the engine reads your own bookings for that day (`LibraryClient.mine()`); one that
  starts at the wanted hour is taken over ("נמצאה הזמנה קיימת שלך") and extended like any other.
* A lock (`library.runningUntil`, 150 s) stops two overlapping runs.

## Whose login (per person, 2026-11-12)

The library has no token sign-in, so booking needs a university **username and password**. Since phase 2
([multi-user.md](multi-user.md)) each person adds **their own** on the חדרי לימוד screen. It is separate from the Moodle
sign-in (which never sees a password).

* `PUT /api/library/account { user, password }`: the server first signs in at the library with it (wrong → 400 `badlogin`,
  library unreachable → 502 `libdown`, nothing saved), then stores `state.libraryCred = { user, enc, savedAt }` in **that
  person's** data. `enc` is the password sealed with AES-256-GCM (`lib/secretbox.js`, key = SHA-256 of `LIBRARY_ENC_KEY`).
  It is top-level, not under `state.user`, because `publicState` sends `state.user` whole to the browser.
* The password is never sent back and never logged. The browser only gets `library.account = { user: "ab•••", source }`.
* `DELETE /api/library/account` removes it. The users index keeps `hasLibrary` so the hourly run knows whom to visit.
* No `LIBRARY_ENC_KEY` on the server: `library.canSave` is false and saving answers 400 `nokey`.
  Key changed later: a saved login cannot be opened, `library.accountBroken` is true, nothing is booked for that person,
  and the screen asks them to enter it again.
* **The owner** may keep theirs in the server's environment instead (`LIBRARY_USER` / `LIBRARY_PASSWORD`, as before).
  It counts only for `OWNER_MOODLE_UID` (`source: "env"`); a login the owner saves in the app takes precedence, and if
  that saved one can no longer be opened the server login is used again.

**The hourly run for everyone** (`libraryCron`): one call. The **owner goes first and alone**, so their booking still fires
on the exact second; then everyone else in the users index, together, each from their own data with their own
login (whether someone has a login is read from their own data; the index's `hasLibrary` is only a hint) (a few seconds late at most; the owner's decision). One person's trouble never stops the others: a refused login is
written to that person's `lastError` and הודעות; an unexpected error is counted in `failed` and logged as
`library <uid>: <message>`. Answer: `{ ok, did, users, failed }`, or `{ skipped: "not configured" }` when nobody has a login.

## Data (`state.user.library`)

```
rules:    [{ id, day (0–4), start "18:00", end "21:00", rooms: [resource ids in order], active }]
bookings: [{ id, ruleId | null, date "YYYY-MM-DD", start, end, rooms, status, roomId, ref, bookedEnd, blocked, note, custom }]
news:     [{ id "lib-<booking>-<n>", source: "library", subject, message, time, ok, url }]   → shown in הודעות
```

* `status`: `waiting` (not open yet) · `trying` (open, no free room yet) · `booked` (`bookedEnd` < `end` while still
  extending) · `failed` · `skipped` (one week of a rule turned off).
* Weekly rules are expanded into bookings for the next 14 days by `ensureInstances()`; one week can be changed (hours,
  rooms) or skipped without touching the rule. Editing or pausing a rule rebuilds only the weeks not booked yet.
* All times are **Israel wall-clock** (`zoned()`), whatever the server's or the student's time zone.
* `publicState().library` = `{ configured, account, accountBroken, canSave, rooms, hours, blocks, lastError, checkedAt }`
  (`configured` is per person: do **I** have a usable login). `blocks` are the wanted / booked
  rooms as day items; the planner treats them as busy time (like your own day items), so auto-planned study never lands on them.
  Your own sessions may: the room's card offers **מפגש לימוד בחדר** (2026-12-02, [timetable.md](timetable.md)).

## One live booking a day (2026-11-25)

Production had copies: Friend B's Thursday 26.11 three times (two one-offs and a rule's week), his Wednesday 2.12 twice (two
identical Wednesday rules), the owner's 18.11 twice (a rule added over a one-off). Every copy "adopted" the same
reservation, so the screen listed it two or three times. The cause: `ensureInstances` made a rule's week whenever *that
rule* had none for the date, without looking at other bookings that day, and nothing stopped a second rule on a weekday.

* `dedupe(lib)` (run by every `ensureInstances`, and again at the end of each run's write-back): identical rules (same day,
  hours, rooms) merge into the first; on each day the live booking furthest along is kept (one with a reservation, the
  longest, a rule's week before a one-off so a cancel still skips the week). Copies with no reservation or the same one go;
  a **different** reservation on the same day is never dropped. Existing copies in production clean themselves up on the
  next run or change after the deploy.
* A rule's week is not created on a day that already has a live booking of any kind.
* The API refuses a second weekly rule on the same weekday (also when an edit moves one there): "כבר יש הזמנה קבועה ליום …".
* The list on the screen shows a day's failed or skipped try only when that day has no live booking.
* Tests: the four at the end of `test/library.test.js`.
* **Confirmed in production** by the 19:01 run after the 18:04 deploy: Friend B's two Wednesday rules became one, and his
  26.11, 2.12 and 9.12 and the owner's 18.11 are each listed once.

**Observed 2026-11-25 19:00 (owner's Wednesday 2.12, 18:00–21:00, rooms 018, 019, 108–111):** the queued tick started at
18:58:45.93 and asked as 19:00 turned. All six answered `conflict`, the first 1.79 s after the hour (the site answered slowly
under the opening load), the rest by 5.25 s. Afterwards every room except the booth was taken at 18:00 on 2.12, five of them
by bookings that started earlier and were extended into 18:00 at that same second. So a booking that starts at a popular
hour competes with extensions too; a booking that starts an hour earlier is an extension at that second itself. The week
stays `trying` (checked every hour for a cancellation); the engine never moves the start later.

## API (`lib/app.js`)

| Route | What |
|---|---|
| `GET /api/library/availability?date=` | taken hours per room for one day (public schedule, names stripped) |
| `POST /api/library/rules` · `PUT/DELETE /api/library/rules/:id` | weekly rules |
| `POST /api/library/bookings` | one-off booking |
| `PUT /api/library/bookings/:id` | change one week before it is booked, or `{ restore: true }` |
| `DELETE /api/library/bookings/:id` | cancel at the library (if booked) / skip the week / delete |
| `PUT / DELETE /api/library/account` | save (after checking it at the library) / remove my library login |
| `POST /api/library/check` | run a pass now |
| `GET|POST /api/cron/library` | the hourly trigger, which also queues the on-the-hour tick; `Authorization: Bearer $LIBRARY_CRON_SECRET` (or `CRON_SECRET`) |
| `GET /api/cron/library?probe=1` | health check with the same secret and the **owner's** login: can this server read the schedule and sign in? Books nothing |

Every change books immediately whatever is already open, so adding a booking for a free room answers with the result.

## UI (`public/app.js`, section "חדרי לימוד בספרייה")

* **`#/library` "חדרי לימוד"**: upcoming bookings with their state, weekly rules with an on/off switch, "הזמנה קבועה",
  "הזמנה חד־פעמית", "בדיקה עכשיו". Reached from the Today card (phone), the Today toolbar and the sidebar (Mac), and Settings.
* **"החשבון שלך בספרייה"** (`libAccountSection()`): no login yet → a card explaining it and **הוספת פרטי התחברות** (a dialog
  with username + password, **שמירה ובדיקה**; errors shown in the dialog); saved → "מזמינים בשם ab•••" with **החלפה** and
  **הסרה**; login no longer readable → a banner with **הזנה מחדש**; server cannot save logins (or the demo) → a plain note.
* **The form**: day (rule) or date (one-off), from / to (1–3 hours), and the 11 rooms as chips. You tap rooms in the order
  you want them; the number on a chip is its place. For a dated booking the chips show "תפוס" for rooms already taken in
  those hours. Defaults: Wednesday 18:00–21:00, rooms 018 → 019 → 108 → 109 → 110 → 111.
* **Today / week / day schedule**: bookings appear through `dayItems()` as `_t: 'mine'` items with `lib: true`
  ("חדר 108 · ספרייה", second line "הוזמן" / "הוזמן עד 19:00" / "עוד לא הוזמן"); tapping one opens the library sheet
  (cancel, change this week, open on the library site).
* **הודעות**: library notices with a purple door mark, a "ספרייה" filter, counted as unread like the others.

## Setup (hosted)

1. **Credentials** (the student does this; they are stored as sensitive Vercel variables and never reach the browser or the
   app's database): put `LIBRARY_USER` and `LIBRARY_PASSWORD` in the local file `.env.library` (git- and deploy-ignored,
   mode 600), then run `sh scripts/library-env.sh`. It also creates a random `LIBRARY_CRON_SECRET`. Then `vercel deploy --prod`.
2. **Triggers.** Nothing to set up beyond a production deploy from a current CLI and `CRON_SECRET` (which the project has):
   `npx vercel@latest deploy --prod`. Deploy before hh:00 of the hour before the opening that matters (see "Queue facts").
   No QStash or cron-job.org is needed.
3. Check: `curl -H "Authorization: Bearer $LIBRARY_CRON_SECRET" 'https://moodle-organizer.vercel.app/api/cron/library?probe=1'`
   → `{"reach":true,"login":true}`.

Locally (`npm start`) the screens work, but nothing triggers the hourly pass and the server does not read `.env.library`;
export the two variables yourself to try it.

## Verification (2026-11-11, against the real site)

* Raw requests: create (Mon 16.11 08:00–09:00, room 019) → update to 10:00 → delete; "too early", "one a day" answers captured.
* Through the app (local copy with the real login): a one-off for Wed 18.11 18:00–21:00 with rooms 018, 019, 108–111 was
  booked in room 108 for 18:00–19:00 in 1.5 s (018 and 019 were already taken, which the public schedule showed). The
  hourly trigger sent at 19:59:15 extended it to 20:00 at **20:00:00.586**, confirmed on the library's public schedule
  (reference C82A8C75), and the 20:59:15 trigger extended it to 21:00 at **21:00:00.898**: the full 18:00–21:00, one
  booking, with the "ההזמנה הושלמה" notice. A second trigger sent by mistake at the same moment was refused by the run lock
  (`skipped: running`), so the lock is verified too.
* Hosted app: `/api/cron/library?probe=1` answered `{"reach":true,"login":true}` (Vercel's US servers can reach the site and
  sign in); a call without the secret gets 401. The hourly trigger itself was not yet set up that evening.
* 2026-11-16: a friend reported that bookings only happen after pressing "בדיקה עכשיו". Checked: the project's only
  integration was Neon (no QStash), `vercel.json` had no library trigger, and the hosted request log showed no call to
  `/api/cron/library` at 17:59 that day. Cause: no trigger existed. Fix: the Vercel Schedule above; a preview deploy
  accepted the setting. The owner deployed it to production at 21:16; the schedule registered as active
  (`vercel schedules list` with CLI 65: `library-hourly`, source `static`), and its **first run fired on its own at
  22:01:35** (`GET /api/cron/library` → 200, about 4 s; `vercel schedules executions list library-hourly` shows it as
  `scheduled`, `succeeded`). So that hour the delay was 1.5 minutes; the plan allows up to 15. By 14:01 the next day it
  had fired 17 hours out of 17, **every time at exactly :01:35**: the delay looks like a fixed offset of this schedule,
  not a new draw each hour (observed, not something Vercel promises). CLI 54 (installed here) has
  no `schedules` command: use `npx vercel@latest schedules …`.
* **2026-11-22, why it lost rooms, and the fix (branch `fix/library-on-the-hour`; deployed by the owner at 19:16).**
  * The owner reported that the bot does not work. The last 20 scheduled runs all started at :01:35, so the wait for the
    hour had never run from a trigger.
  * Measured on the public schedule when Sun 29.11 18:00–19:00 opened at 19:00:00 (counts and rooms only): 0 of 11 rooms
    taken before, **4 within 1.6 s**, 5 within 4.4 s, still 5 at 110 s. The five were 018, 108, 110, 111 (four of the six
    5-seat rooms) and 015; four of them were extensions of the booking of the hour before. So at that edge hour lateness
    costs the wanted rooms, not every room. The middle of the day was not timed; those hours end up 11 of 11 taken.
  * Verified offline: the repro with the production timing fails at +95 s; schedule → SDK message → consumer → engine books
    0.095 s after opening. `vercel build` registers the consumer with its topic and Node helpers (the SDK handler needs
    `req.body` and `res.status`).
  * Checked after the deploy: the schedule is active on it, the route answers 401 without the secret, and
    `/api/library-tick` answers 404 from the internet (private).
  * First run on the new code, 20:01:35: `queued: true`, no errors, and one attempt `full` for a slot that had opened
    Wed 18.11 19:00:00 (so an hour starting Wed 25.11 18:00). The public schedule agreed: 11 of 11 rooms taken then. So the
    failure repeated every hour was a really full slot, not a misread answer from the library.
  * **Queue delivery verified 21:00:** the tick started at 20:58:46 and its first request landed 0.07 s after the hour.
  * **Bug in that deploy, fixed the same evening (approved by the owner; committed, deployed 21:58):** on the hour the engine
    also fired blind for every long-open full booking, one request per chosen room, every hour (21:00: six `conflict`s for a
    slot open since 18.11), ahead of the slot that really opened, which then landed about 1.5 s late; friends waited too.
    Now only a booking whose next hour opens exactly at that second is fired (`opening()` in `runLibrary`); anything already
    open goes through the public schedule, twice an hour. Checked by five regression tests and a sweep of 2,880 cases (40
    dates over both DST changes, every start hour and length, with and without a full booking alongside): every hour
    booked within 0.25 s of its opening, no request for a full slot.
  * **That fix verified live 22:58:49** (first tick on the 21:58 deploy): one `full` from the schedule look, no `conflict`,
    no errors, finished without waiting for 23:00.
  * **Not yet verified:** a successful real booking on the hour. An hour opens 7 days before its END (next Monday 10-11
    opens this Monday 11:00), so read the log within the hour after such a time.
* `test/library.test.js`: tests against a fake copy of the site with a fake clock (opening by end time, the exact-second
  wait and "too early" retries, room fallback, hourly extension, blocked extension, limits, cancellations, late adds,
  names never leaving the module, the API routes, the password never reaching the browser).

## Known limits

* When the owner has something to book on the hour, friends start only after the owner's request has finished (the owner's
  decision, 2026-11-12), so they land one login and one schedule read later, likely a second or two.
* A booking added in the last minute before its opening, while a run is already waiting for someone, or when that run had
  nothing to do, may be left to the :01 backup.
* Cancelling or moving a booking directly on the library site is not read back; cancel through the app. (A booking *made*
  there is picked up, see above.)
* The site's error texts are matched in English (the account's language on the library site). If that language is changed,
  "too early" would be read as "taken" and the attempt would move to the next room.
* The function runs in Vercel's default US region, about 150 ms from the library; the send time is corrected by the measured
  round trip. Moving the function closer (Frankfurt) would cut jitter but slow every database call.
* The library's rules do not mention automated booking either way. The engine stays polite: no polling of the booking
  endpoint, one login per run and only when something is due, sequential requests.

## Preview layout (2026-11-26)

In the owner's preview the screen is `viewLibraryV2()`: the next booking as one card, grouped rows, explanations behind (i). See [app polish](app-polish.md#the-library-screen-cleaner-preview-owner-2026-11-26).
