# Claude connector: each person's data in Claude (2026-11-25)

Back to [main](main.md). Code: `lib/mcp.js` (the MCP server and its tools), the "Claude connector" block in `lib/app.js`,
`claudeSection()` / `claudeLinkModal()` in `public/app.js`. Tests: `test/mcp.test.js`.

**Status:** deployed to production by the owner on 2026-11-25 from branch `feat/claude-connector` (off `feat/welcome-popup`, which carries the uncommitted welcome popup),
not committed. 269 tests passing. Hosted: signed-out `/api/claude` is 401, a made-up link is 404. **Not yet tried from
a real Claude account** (that needs the hosted app).

## What it is

Anyone signed in to Moodle+ can make a **personal link** in Settings → חיבור ל־Claude, copy it, and add it in Claude as a
custom connector (Settings → Connectors → Add custom connector, paste the link). Claude can then answer questions such
as "what's due this week?" from that person's own Moodle+ data. It is a remote **MCP server** (Streamable HTTP).

The owner chose this "copy a link" route over OAuth sign-in (2026-11-25): simpler to build and to use, and the trade-off is
accepted: **the link is the key**. Whoever has it can read that person's data until they make a new link or remove it.

## The link

`https://<production host>/api/mcp/<uid>.<secret>`, with `secret` = 24 random bytes in hex (192 bits).

* Kept in the person's state as top-level `claudeLink = { secret, createdAt, lastUsedAt }`, **not** in `state.user`, so
  `publicState` never sends it. The browser gets only `claude: { on, createdAt, lastUsedAt }`; the link itself comes from
  `GET /api/claude`, when the person taps "copy", so the same link can be copied again later.
* `POST /api/claude` makes a link, replacing any old one (which stops working at once). `DELETE /api/claude` turns it off.
  Not offered for the demo.
* The host is `VERCEL_PROJECT_PRODUCTION_URL` when set (so a link copied on a preview URL still points at production),
  else the request's own origin. A link made on a local run points at the computer and cannot be reached by Claude.
  The screen says so.
* Checking a link: the uid part picks whose data is loaded (`userStore`), and the secret is compared in constant time
  (hashes, `timingSafeEqual`). A wrong, replaced or removed link answers **404**, exactly like an unknown address.
* `lastUsedAt` is written at most once an hour and shown in Settings ("Claude השתמש בו …").

## The server

Official SDK `@modelcontextprotocol/sdk` (1.32) with `zod` 4. **Stateless**: each POST builds a fresh server and transport
(`sessionIdGenerator: undefined`, JSON answers, no SSE stream), so it fits the one Vercel function. GET and DELETE answer
405. `lib/mcp.js` is imported lazily, only by requests for `/api/mcp/*`, so the SDK costs other requests nothing.

`lib/mcp.js` never touches the store itself. `app.js` hands it `load()` (this person's state, time zone applied),
`sync()` (`syncNow` for this uid) and `view`: the app's own `courseList`, `mergedTasks`, `computePlan`,
`classOccurrences`, `examSuggestions`, `libraryBlocks`. So Claude sees the same numbers the screens show.

## Tools

All times are strings in the person's time zone, `"2026-11-27 23:59 Fri"`. Courses the person hid in the app are left out
of deadlines and announcements, as on the screens.

| Tool | What it returns |
|---|---|
| `get_overview` | name, last sync, courses, today's classes, open deadlines in 14 days, upcoming exams, unread count |
| `list_courses` | id, name, short name, lecturers, Moodle link, hidden or not |
| `get_timetable` | weekly classes (with `id`, `courseId`), plus every class / own plan / library booking in a range (`from`, `days` ≤ 60) |
| `list_assignments` | Moodle assignments, quizzes, timeline items and own to-dos; `status`, `courseId`, `daysAhead`, `includeDescription` |
| `list_exams` | the person's exams, and exams on the Moodle calendar not yet added |
| `get_study_plan` | the planner's sessions for N days, each item's state (on-track / tight / at-risk), warnings |
| `list_announcements` | forum announcements and Moodle notifications with their text; `courseId`, `unreadOnly`, `limit` |
| `get_course_materials` | one course's sections, activities and files, each Moodle file with a `downloadUrl` (24 h), the course and each section with a `downloadAllUrl` (one zip), own summary, own upload names |
| `get_file` | one course file: its download link, and its contents to read (text / docx / pptx / xlsx as text, PDF as text or the PDF itself, pictures as images) |
| `get_my_notes` | the person's course summaries |
| `sync_moodle` | refreshes from Moodle now |
| `add_classes` | **writes:** adds weekly classes to the timetable (see below) |
| `update_class` | **writes:** changes one weekly class |
| `remove_class` | **writes:** removes one weekly class and its one-off changes |
| `sync_class_changes` / `list_class_changes` | **writes** / reads the one-off class changes (see below) |

**Never exposed:** the Moodle token, the library login, Gmail, the group chat, feedback, other people's data. The only
things written are the weekly timetable (`add_classes`, `update_class`, `remove_class`) and the one-off class changes
(`sync_class_changes`); `sync_moodle` refreshes Moodle data.

## Troubleshooting (2026-11-25)

A friend (Friend B) reported his link "has issues connecting". His Claude did connect: the log shows initialize (200),
initialized (202), tools/list and tool calls (200) from 18:02 on. But most connection attempts also had one or two
**400** answers, and Vercel's request log does not say why.

* **Every refused request is now logged** as `[mcp] refused {status, uid, http, version, accept, type, encoding, bytes,
  methods, error}`: its shape and the SDK's error text, never the body or the link. Read them with
  `vercel logs --project moodle-organizer --environment production --query "[mcp]" --expand`.
* **A protocol version the SDK does not know** (`mcp-protocol-version` header newer than 2025-11-25, SDK 1.32.2 is the
  newest) used to be refused with 400 on every request after initialize. It is now dropped (from `req.headers` and
  `req.rawHeaders`, which the SDK reads) and served as the default version, with a `[mcp] unknown protocol version` line.
  This is a guess at the 400s, not yet confirmed: the new log line will say.
* Other 400s the SDK gives: a body that is not JSON (also logged: `body is not JSON`); 406 when `accept` lacks
  `text/event-stream`. A wrong or removed link is a 404 and is not logged.
* Testing a friend's link means reading his data with his secret: ask the owner first (the agent's auto mode refused it).

## Not done (possible next steps)

* More writing tools (mark done, add a to-do, add an exam). The weekly timetable is done (2026-12-15).
* OAuth sign-in instead of a secret link (the original proposal; see the 2026-11-25 conversation).

## Deploying

`npm install` already added the two dependencies. No new environment variables are needed. After deploying: make a link
in Settings on the hosted app, add it in Claude, and ask "what's due this week?".

## Writing one-off class changes (2026-12-03)

The connector was read-only until now. Two tools were added for Friend A's schedule page ([artifact-schedule.md](artifact-schedule.md)):
`sync_class_changes` replaces the person's whole list of one-off class changes (`user.classChanges`; cancelled, moved,
extra, notice) and is the **only** tool that writes; `list_class_changes` reads it. `get_timetable` now returns each weekly
class's `id` and the changes on every class item. `buildServer` gets `update(fn)` (the person's own `store.update`).


## Course files: download links and get_file (2026-12-08)

A friend asked Claude (through his connector) to download files from a course's materials and it could not: the tools
listed file names only, with no link and no contents. Now:

* **Download links.** Every Moodle file in `get_course_materials` carries `downloadUrl`, and `get_file` returns one too:
  `https://<prod>/api/mcp-file/<uid>.<expiry ms>.<sig>?u=<Moodle file URL>&n=<name>`. It downloads the file (attachment)
  with **no sign-in**, so Claude can hand it to the person in the chat. `sig` = first 40 hex of HMAC-SHA256 keyed by the
  person's connector secret over `file|uid|expiry|url|name`, so: the connector secret never appears in a chat; a link is
  good for that one file for **24 hours**; making a new connector link or removing it ends every file link. A wrong,
  expired or ended link is a 404. The file is fetched from the person's own Moodle only (same origin check as
  `/api/file`, shared in `moodleFile()` in `app.js`) with their token, and streamed. Outside links (`mod_url`) are given as
  `externalUrl`, unsigned.
* **`get_file`** (`courseId`, `file` = file or activity name, exact first, then a unique partial match; several matches
  are listed back to choose from; `offset` for long text). It reads the file (up to 40 MB) and answers:
  text files, **docx, pptx, xlsx** as text (read in `lib/filetext.js` with Node's zlib: a small zip reader, no
  dependency), 60,000 characters per answer with `nextOffset`; a **picture** as an image; a **PDF** as text, page by page
  (`unpdf`, installed and deployed 2026-12-08), or, when it has no text (scanned), **the PDF itself** as an embedded resource (`application/pdf` blob, up to
  2.5 MB, to keep the answer under Vercel's 4.5 MB). Larger PDFs / pictures and other kinds: the link only.
* **PDF text (2026-12-08):** `unpdf` 3 was added at the owner's request. Real course PDFs (e.g. a TAU homework sheet)
  come out in reading order; some machine-made PDFs give Hebrew lines with the words reversed (pdf.js keeps the drawing
  order), which Claude still reads. Not "fixed" by a heuristic, since that would break the correct ones. Whether
  claude.ai reads the embedded-PDF fallback (scanned files) is still unproven.
* Tests: `test/mcp.test.js` (link works without a cookie, tampered / expired / ended links are 404, `get_file` reads,
  ambiguous names) and `test/filetext.test.js` (incl. a Hebrew PDF fixture, `test/fixtures/text-hebrew.pdf`).

### One zip per course or section (2026-12-08)

Claude in a chat cannot download or open anything on the person's computer; it can only hand over links (the app's own
bulk download works because it runs in their browser). So instead of one link per file, `get_course_materials` gives
`downloadAllUrl` for the course and for each section that has files: **one click downloads them all as a zip.**

* `/api/mcp-zip/<uid>.<expiry>.<sig>?c=<course id>&s=<section id>&n=<zip name>`, signed like the file links (`zip|…`
  over uid, expiry, course, section, name; 24 h; ended by a new or removed connector link). No `s` = whole course, a
  folder per section.
* The files are the person's materials **at download time** (Moodle files only, not outside links), fetched three ahead
  and written in order as a stored zip (UTF-8 names, the same format as the app's topic zip in `public/zip.js`, whose
  `crc32` / `zipName` it uses), so the function holds a few files at a time, not the whole zip. Over 400 MB (the app's
  limit) is refused with 413. A file Moodle would not give is skipped and named in `קבצים שלא ירדו.txt` inside the zip.
* Tested in `test/mcp.test.js`: section zip holds exactly its files, course zip has a folder per section, `unzip -t`
  passes, names read back in Hebrew, a link changed to another course is a 404.


## Writing the weekly timetable (2026-12-15)

Owner asked for Claude to be able to add and write the weekly schedule, not only read it. Three tools in `lib/mcp.js`:

* **`add_classes`** `{ classes: [{ day, start, end, title, type?, courseId?, location?, lecturer? }] }`, 1-50 per call.
  `day` is a day name (`Sunday` … `Saturday`, as `get_timetable` prints it), `start`/`end` are `HH:MM`, `type` one of
  lecture / tutorial / lab / seminar / other (default lecture), `courseId` from `list_courses`. Each class is checked on its
  own, and the answer lists `added` (with ids), `skipped` (with a reason: end not after start, unknown course, already in the
  timetable, timetable full at 200) and `overlaps` with other classes. A class with the same day and hours and the same
  course (or, without a course, the same title) counts as already there, so Claude can call it again safely.
* **`update_class`** `{ classId, …any of the fields above }`: only the fields given change. Unknown id, unknown course, end
  not after start, or no field at all: an error, nothing saved. Answers with the class and its overlaps.
* **`remove_class`** `{ classId }`: removes it for the whole semester, and its one-off changes (`user.classChanges` with that
  `classId`), which would otherwise point at nothing.

What they write: `user.timetable`, which is the **active** schedule (the one the מערכת screen applies; the other saved
schedules are not touched). Every class goes through app.js's `cleanEntry` (passed to `buildServer` as `cleanClass`), the
same check the schedules screen uses, so only known fields are stored. A one-date change (cancelled this week, moved once)
is still `sync_class_changes`; the tool descriptions say so.

A class that came from a person's schedule page on Claude (Friend A, `fromArtifact`, [artifact-schedule.md](artifact-schedule.md))
can be changed or removed too; the answer warns that the page's version comes back the next time the page itself changes
(`syncScheduleSource` rewrites those classes only when the page's hash changes). `get_timetable` marks them
`fromSchedulePage`.

Tests: `test/mcp.test.js` ("Claude writes the weekly timetable"). 424 tests pass. Deployed by the owner 2026-12-15 (prod: a made-up link is still 404, signed-out `/api/claude` 401); not yet tried from Claude.
