# Moodle connection & sync (`lib/moodle.js`)

Back to [main](main.md).

## Authentication (sign-in, 2026-11-12)

Uses the **`moodle_mobile_app`** web service, the same one the official Moodle app uses. Signing in **is** connecting:
there is no shared password and no username/password path (`/api/login` and `APP_PASSWORD` are gone). Only the launch
**token** reaches the server; the Moodle password never does. See [spec](superpowers/specs/2026-11-12-multi-user-moodle-design.md)
and [plan](superpowers/plans/2026-11-12-moodle-signin-phase1.md).

1. The sign-in screen's **"התחברות עם TAU"** button opens
   `https://moodle.tau.ac.il/admin/tool/mobile/launch.php?service=moodle_mobile_app&passport=N&urlscheme=moodleplus&confirmed=1`.
   `confirmed=1` makes Moodle render a page with a long-pressable "copy link" (otherwise it redirects straight into an app scheme,
   which a phone can't copy). TAU ignores the `urlscheme` we ask for and always answers `moodlemobile://token=BASE64` (seen on the owner's phone, 2026-11-12), so a phone with the Moodle app may open it instead. The link looks like `moodlemobile://token=BASE64`; the base64 decodes to `signature:::TOKEN:::privatetoken`.
2. The user pastes it into the screen (guided steps, see [ui.md](ui.md)) -> `POST /api/signin {token}`.
   `decodeLaunchToken()` accepts the link, the blob, or a raw token; the token is checked with `core_webservice_get_site_info`.
3. The server derives `uid = moodleUid(TAU_BASE, userid)` (`lib/identity.js`: first 16 hex chars of sha256; `TAU_BASE = https://moodle.tau.ac.il`)
   and sets the session cookie `mo_session=<uid>.<exp>.<hmac>`, hmac = HMAC-SHA256(`SESSION_SECRET`, `uid|exp`).
4. **Open to any TAU Moodle account (phase 2).** The connection is written into the signer's **own** store
   (`userStore(root, uid)`), the person is added to the users index, and their first sync runs. For `OWNER_MOODLE_UID`
   this also brings the old single-user data along. If that variable is unset the response returns `ownerUid` so the
   owner can pin it. See [multi-user.md](multi-user.md).

Errors: `badtoken`, `tokeninvalid` (400), `noconfig` (500, hosted without `SESSION_SECRET`). `POST /api/connect`
is **demo-only** (a real connect returns 403 `usesignin`; demo is refused on a hosted deployment, 403 `nodemo`). Details: [deploy.md](deploy.md).

**Per-user sync (phase 2):** `syncNow(uid, store)` keeps one running sync per person; `syncDueUsers()` is the background
sync for everyone (daily cron, local timer). Details in [multi-user.md](multi-user.md).

`normalizeBaseUrl()` still accepts pasted addresses like `moodle.uni.ac.il/my/` (used by the client for non-TAU/demo bases).

## Sync (`syncAll`)

Each step is wrapped so a disabled function only produces a warning (stored in
`moodle.warnings`, shown in Settings). If `core_webservice_get_site_info` returns a function
list, calls to unavailable functions are skipped up front.

| Data | Function(s) |
|---|---|
| user, site | `core_webservice_get_site_info` |
| current courses | `core_course_get_enrolled_courses_by_timeline_classification` **inprogress** + **past courses that started within 150 days** (TAU sets wrong end dates: courses started 17 Oct were set to end 31 Oct, so Moodle filed the running "מעגלים ומערכות ליניאריות" as past; fixed 2026-11-05) → fallback `core_enrol_get_users_courses` filtered by end date (same recent-start exception) |
| lecturers | `core_course_get_courses_by_field` → `contacts` |
| assignments | `mod_assign_get_assignments` (**all**, also those with no due date → `due: null`) + `mod_assign_get_submission_status` for recent/upcoming and undated ones (max 100, one retry per call) |
| quizzes | `mod_quiz_get_quizzes_by_courses` (`timeclose` = due) |
| other to-dos | `core_calendar_get_action_events_by_timesort`, **paged** with `aftereventid` (50 per page, up to 10 pages), deduplicated against assign/quiz |
| calendar | `core_calendar_get_calendar_events` (−7 to +150 days); events with a duration and no module = class meetings / exams |
| materials | `core_course_get_contents` per course |
| news | `mod_forum_get_forums_by_courses` (type `news`) → `mod_forum_get_forum_discussions` (fallback `_paginated`) |
| notifications | `message_popup_get_popup_notifications`; the text is read by `noticeBody()` (below) |

Normalised shapes are documented inline in `syncAll`. Task ids are `assign-<id>`, `quiz-<id>`,
`event-<id>`; user overrides are keyed by these ids, so they survive re-syncs.

Submitted assignments (`status === 'submitted'`) are treated as done unless the user overrides.

**Fixed 2026-11-10: "homework doesn't show all the assignments to submit".** Checked read-only against the real TAU account:
three causes. (1) Assignments with no due date were skipped (`if (!a.duedate) continue`): TAU's Physics Lab has 8 lab reports
with none; now synced with `due: null` (shown as "ללא מועד", sorted last, never planned or counted as late). (2) "הסתרה מהתכנית"
set `hidden`, which hid the deadline everywhere with no way back (3 open assignments were hidden); now `hidden` only keeps a task
out of the study plan, the deadline stays listed with "לא בתכנית" and the sheet offers "החזרה לתכנית". (3) The timeline call
took only the first 50 events; a hidden course with ~60 weekly forum/H5P items filled it. Also: a status call can fail transiently
mid-sync (seen once), so each is retried once. Tests in `test/moodle.test.js`; the demo Moodle has an undated lab report.

**Display clean-up** (applied when serving, in `courseList()`): `cleanCourseName()` turns bilingual
catalogue names like TAU's `0509284399 - אנליזה הרמונית0509284399 - Harmonic Analysis` into
`אנליזה הרמונית`, and `isSystemContact()` drops non-people such as "TAU Digital" / "Virtual TAU"
from the lecturer lists.

**Known TAU gap:** TAU doesn't enable `mod_forum_get_forum_discussions(_paginated)` for the app service,
so course announcements don't sync as forum posts. They still arrive as **notifications**, and since 2026-11-16 with their
whole text (next paragraph).

### Zoom links (`courseZoom`, 2026-12-14)
Before section and activity HTML becomes plain text, the sync collects each course's Zoom links from it, and from the
course's own description (`core_course_get_courses_by_field` → `summary`, now kept for this). Result: `zoom` next to
`contents`. Details: [zoom.md](zoom.md).

### Which course a notification is about (`noticeCourse`, 2026-12-14)
A notification used to have `courseId: null`, so at TAU, where every announcement is a notification, picking a course
in הודעות showed nothing. Now the sync gives each one a course, in this order: Moodle's `customdata` (`courseid`, or
`cmid` looked up in the course contents and tasks); a link in the notification to a page that takes the course's id
(`course/view.php`, `mod/*/index.php`, `grade/report/*/index.php`); a link to a module (`mod/*/view.php?id=<cmid>`);
and last, the course's name in the subject or text (Moodle's forum mails start with a breadcrumb such as
`מעגלים ומערכות ליניאריות -> פורומים -> …`). With names, the longest one found wins, and a tie between two courses
gives no course. Only the person's own courses count. When nothing points at a course, the notification keeps no
course and still shows under "כל הקורסים". Existing notifications get their course at the next sync. Tested on the demo
data and made-up cases (`test/moodle.test.js`); **not yet seen on a real TAU notification.** A notification that now has
a course also follows that course's "hidden" setting, like forum posts always did.

### What a notification says (`noticeBody`, 2026-11-16)

The owner asked to "show the Moodle alert message content so I won't have to open the app each time". Until then an alert
kept only Moodle's `smallmessage`, which for a lecturer's post is no more than "X posted in Y", so reading it meant opening
Moodle. Moodle sends every notification three ways: `smallmessage` (one line), `fullmessage` (plain text) and
`fullmessagehtml`. `noticeBody(n)` returns:

* `message`: the full text (`fullmessage`, else `fullmessagehtml`, else `text`, else the one-liner), up to 6000 characters.
  The full text comes framed like an e-mail (a breadcrumb and a link, a line of dashes, the text, a line of dashes,
  unsubscribe links): with two such lines or more only what is **between the first and the last** is kept; with one, the
  line is dropped and both sides stay (no telling which is the text). HTML is turned into text only when the format says
  HTML or tags are found, so plain text such as `a < b` is left alone.
* `brief`: the one-liner, when it says something the text does not (usually who posted, and where). Empty otherwise.

How the app shows it: [ui.md](ui.md) "הודעות: the text in the list". The frame rule was written from Moodle's e-mail
templates and tested on a made-up post in the demo data (`lib/fakeMoodle.js`, notification 3); **it has not been compared
with a real TAU notification yet**. If a real one shows leftovers (a breadcrumb, a footer), that is where to look. Existing
alerts get their full text at the next sync (`state.moodle` is replaced on every sync).

## Auto-sync

Locally, `server.js` checks every 15 min and syncs if the last sync is older than
`settings.autoSyncHours` (default 6; 0 = off). Hosted: daily Vercel Cron plus a sync when the app
is opened with stale data (see [deploy.md](deploy.md)). Concurrent syncs share one promise per instance.

## Demo mode

`lib/fakeMoodle.js` answers the same calls with data relative to "now". `fakeFetch()` is injected
into `MoodleClient` for demo connections (base URL `https://demo-moodle.invalid`), so demo mode runs
the real sync path in-process, both locally and on Vercel. Tests use the same fake.
