# Zoom links in each course (added 2026-12-14)

Back to [main](main.md) · related: [Moodle sync](moodle-sync.md), [UI](ui.md), [timetable](timetable.md).

**Status:** built 2026-12-14 on `feat/whats-new`, uncommitted, **deployed by the owner 2026-12-14** (live code verified). 6 tests in `test/zoom.test.js` (411 in
all). Checked in headless Chrome on the demo (phone and Mac): the course page's "זום" group and the class sheet's
"הצטרפות לזום". **Not yet seen with real TAU courses**: the links appear after each person's next sync.

## What the owner asked for

"Add the link to each lecturer's zoom inside each course; make it organized and designed well in the app's theme."

## Where the links come from (`lib/zoom.js`, run inside the sync)

Lecturers post Zoom links in three places in Moodle, and the sync reads all of them:
* the **course's own description** (`core_course_get_courses_by_field` → `summary`; often office hours);
* **sections**: links inside a section's text, and link activities (`mod_url`, whose address is in `contents[].fileurl`),
  and links inside an activity's description;
* **Zoom activities** (`mod_zoom`), and (2026-12-14, after the owner did not see any) **Zoom added as an external
  tool** (`lti`) or **a link activity whose name says Zoom / זום** but whose address is not zoom.us (a redirect): no
  meeting address to read, so the row opens the activity's Moodle page, which goes on to the meeting ("נפתח דרך
  Moodle"). Other external tools are left out.

The sync turns Moodle's HTML into plain text, which drops every `href`, so the links are collected from the **raw HTML**
before that (`courseZoom`, called per course in `syncAll`). Only Zoom hosts count (`*.zoom.us`, `zoom.com`, zoomgov);
hidden activities are skipped. The result is `s.moodle.zoom = { <courseId>: [ { url, label, role, who, id, where,
activity } ] }`, sent with the app state (small).

* **role** (`zoomRole`): from the words around the link, its own text and the line or paragraph it sits in: שעות קבלה /
  office hours → `office` (checked first: it mentions the lecturer too), תרגול / מתרגל / tutorial / TA → `tutorial`,
  הרצאה / מרצה / lecture → `lecture`, otherwise none.
* **who** (`zoomWho`): a lecturer from the course's own contact list named in that text (full name, or the family name
  as a whole word; titles like ד״ר / פרופ׳ ignored). A course with one lecturer: a lecture link that names nobody is
  theirs. Nobody is guessed otherwise.
* **id**: the meeting number from `/j/…` (also `/w/`, `/s/`, `/wc/join/`, `?confno=`), shown as "812 3456 7890". A
  personal link (`/my/name`) has none and shows as "חדר אישי".
* **One entry per meeting**: the same meeting posted twice (say in "כללי" and again in week 2) is one row; the first
  place gives the section, and the role / who / label are taken from wherever says the most. Lecture first, then
  tutorial, office hours, others; at most 12 a course.

## On screen (`public/app.js`, "Zoom links of a course")

* **The course page** (קורסים → a course): a **זום** group under the course header, with an (i) explaining where the
  links come from. One row each: a camera icon in the course's colour, "הרצאה · ד״ר נועה לוי" (or the link's own name
  when its role is unknown), below it the link's name, the meeting number and the section. The row opens the meeting
  (the Zoom app on a phone); a copy button copies the link. On a Mac or wide screen a soft "הצטרפות" pill is shown too;
  on a phone the row itself joins and the text gets the room. Nothing is shown for a course with no Zoom links.
* **A class in the timetable / week / Today**: the class's sheet offers **הצטרפות לזום** when the course has a link
  of the class's kind (lecture or tutorial; for a class from the Moodle calendar, from its title), or a single link with
  no kind. It is the main button while the class is on or starts within 15 minutes, and names the person when it is not
  the class's own lecturer.

## "Where is it?" (owner, 2026-12-14, right after the deploy)

The owner's screenshot (Mac, אנליזה הרמונית, synced 3 minutes earlier) showed no Zoom group: that course posts no Zoom
link in Moodle (sections מבוא, חומר עזר, רשימות תרגול, תרגילי בית, מבחני עבר), and the first version showed the group
only when links were found, so it looked broken. Many lecturers send the link in an announcement or by e-mail instead.
So, the same night:
* **The group is always on the course page.** With nothing found it says so ("לא נמצא קישור זום בקורס ב־Moodle או
  בהודעות שלו…").
* **Links from the course's announcements:** Zoom addresses in the course's own messages in הודעות (forum posts and
  notifications that now carry their course, from the last 4 months, newest 3), with "מהודעה לפני…" first in the line.
* **Links you add** ("הוספת קישור זום"): paste a link, pick הרצאה / תרגול / שעות קבלה / אחר, optionally whose (the
  course's lecturers are offered). Kept only for you, per course, in `s.user.zoomLinks[cid]` (at most 10); the pencil
  on its row edits or deletes it. They also feed the class sheet's "הצטרפות לזום". Routes: `POST
  /api/courses/:cid/zoom {url, role, who}`, `PUT`/`DELETE /api/courses/:cid/zoom/:id` (only zoom addresses, only your
  own courses; tested in `test/libshare.test.js`).
* External-tool (LTI) and Zoom-named activities count (above).
One list, de-duplicated by meeting number: your own first, then Moodle's, then announcements. Reading the owner's real
synced data to see where their courses keep Zoom was not allowed in that session; it remains the way to find out why a
course with a known link shows none.

## Links inside course files, and the Mac layout (owner, 2026-12-14 evening)

"Usually the zoom links are in files in the מבוא section in the materials. Search for it on every course. Also make
the zoom section smaller on mac, on the left side instead of הסיכום שלי."

* **Files read** (`zoomFileCandidates`): every file of the course's opening section (the first one, or one named
  מבוא / כללי / general / intro / סילבוס / מידע / פתיחה / הודעות), and any file anywhere whose name or item says זום /
  zoom / קישור / links / סילבוס. PDF, Word (docx), PowerPoint (pptx), text and HTML; up to 8 MB; 8 files a course.
* **What is found in them** (`zoomInFile`): in a PDF, the visible addresses and the clickable links (pdf.js keeps those
  apart from the text), each with the words on its line ("הרצאה – לחצו כאן"), so the role and the lecturer are read as
  for any other link; in Word / PowerPoint, the hyperlinks (from the part's relationships) with their paragraph; in text,
  the line. A row shows "מתוך <file name>" (without the extension, which flips around in Hebrew).
* **Each file is read once:** the sync keeps `s.moodle.zoomFiles` ("<file url>|<modified>" → links; not sent to the
  browser) and passes it to the next sync (`syncAll(client, { zoomFiles })`), so a file is downloaded again only when
  Moodle says it changed. A file that could not be fetched is tried again next sync. 20 s per file.
* **Mac:** the group is the first thing in the left column (where "הסיכום שלי" was; that moved under "הקבצים שלי"),
  in a compact style: smaller icons and text, no "הצטרפות" pill (the row joins; the copy button stays). The phone keeps
  it under the course header.
* Tests: a hand-made PDF with a link annotation, a hand-made docx, text, the file choice, and a full demo sync that
  reads course 103's syllabus once and not again (`test/zoom.test.js`, 11 tests; 417 in all). Demo: course 103's
  syllabus now carries two Zoom lines. Checked in headless Chrome at Mac and phone size.

## The owner's real courses (2026-12-14, night)

The owner sent what three courses really look like:
* **אנליזה הרמונית: a staff table** (שם | תפקיד | דוא"ל | קישור זום להרצאה/לתרגול | שעות קבלה | הקלטות), each link
  saying only "לינק לזום" / "קישור" / "בזום". `zoomInHtml` now reads a table **row by row**: the link's role comes from
  its row (מרצה → הרצאה, מתרגל/ת → תרגול), or "שעות קבלה" from its column's header; whose it is from the row (matched to
  the course's lecturers, else the row's name cell). An e-mail or Panopto link is not Zoom; "אין שידור זום" has none.
  Such a table sits in a section's text, a label, or a page (whose index.html is read as an opening-section file).
* **פונקציות מרוכבות, פיזיקה קוונטית: Zoom inside Moodle (the LTI tool).** Its links are
  `applications.zoom.us/lti/rich/j/<number>?…&x_zm_session_id_token=…`, with a token that expires within the hour, and
  the tool's page needs a signed-in browser, so the sync cannot read it. So:
  * `stableZoom` keeps such a link as the meeting's own `https://zoom.us/j/<number>` (wherever it comes from);
  * **"הוספת קישורי זום" takes a pasted block** (`POST /api/courses/:cid/zoom { text, role?, who? }`, `zoomFromPaste`):
    a course's "label: link" lines, the Zoom tool's own list (label on the line above; "Today (Recurring)", "1:00 PM"
    and the meeting number are skipped), or a staff table's HTML. Each link keeps its label; its role and person are
    read from it (`whoInLabel`: "של מייק", "- דני", "(אלעד)", "תרגולי יום שני- נגה", "שעות קבלה רונית", "לאבי"; a first
    name counts as a course lecturer when only one has it). A label that starts with the course's number ("05122830 -
    Quantum…") is the course's own meeting: a lecture, and the number is dropped. The form's "אוטומטי" (default) keeps
    what was read; a role or person picked there counts when the block holds one link. Up to 30 a course; a meeting
    already kept is not added twice, and pasting again refreshes its label, role and person (`zoomUpdated`).
* Tests use the owner's two pasted lists (tokens cut) and the table (names and e-mails replaced):
  `test/fixtures/zoom-paste-*.txt`, `zoom-staff-table.html`; 15 tests in `test/zoom.test.js`, the route in
  `test/libshare.test.js`; 422 in all. Checked in headless Chrome: the quantum list pasted into a demo course.

## A folding section (owner 2026-12-14, "collapsible, keep the icon", phone and Mac)

The group is one row when closed: the camera icon in the course's colour, "זום", how many links and of which kinds
("4 קישורים · הרצאה · תרגול · שעות קבלה", or "עוד אין קישורים לקורס"), and a chevron. A tap opens the links below it
(each with its own camera icon), the add row, and a one-line note on where they come from (it replaced the (i)). Closed
until opened; the choice is remembered for every course (`ui.zoomOpen`, the device's own settings) and toggles in place
without redrawing the page. Same on the phone and the Mac (compact there). Checked in headless Chrome, both sizes.

## Matching rows (owner 2026-12-14)

* "ללמוד את החומר" is now built from the Zoom row's own parts (`lrnCta`: `.zm.lrn-row`), so the two match in icon,
  text and height on every screen; its arrow points left (it opens a page) and never turns with the Zoom fold.
* The Zoom icons use the course's colour flat, like the learn row's icon (they were a darker gradient of it).
* On the Mac the Zoom rows, its head row and the learn row have the size of a materials file row (`.mod` in mac.css:
  40px rows, 26px icon, 13px name, 11.5px details, 28px copy button).

## Shared with the course (owner 2026-12-14: "add those links to everyone who has this course")

Links added with "הוספת קישורי זום" are no longer kept per person: they go to a shared log, `store.shared('zoomlinks')`,
one entry per meeting `{ id, cid, url, role, who, label, uid, by, at }`, and everyone in the app who has that course in
their own Moodle sees them (like the shared summaries). So one person pastes a course's list once and the whole class
has it. A row says "הוסיף/ה <first name>" (or "הוספת"); only the one who added it, or the app's owner, can change or
remove it (403 `notyours` otherwise), so others get the copy button and the adder the pencil. The same meeting added
again is one entry; a pasted list (by anyone) refreshes its label, role and person. Up to 40 a course.
`GET /api/state` carries `zoomShared: { <courseId>: [{ id, url, role, who, label, by, at, mine, canEdit }] }` for the
person's own courses (null until this server has read the log; the app keeps what it had). Links saved per person
before this (`s.user.zoomLinks`) still show, to their owner only, and can be edited or deleted as before.
Tests: `test/libshare.test.js` (A adds, B in the course sees it and cannot change it, C without the course sees none;
a pasted list shared and refreshed by someone else). 422 in all.

## Links built in (owner 2026-12-14: "you can't put those links yourself…? I sent you the literal links")

The CLI session cannot write into the live data, so the owner's links are part of the app: `lib/zoom-seed.js` holds
them per course (matched by the course's name or number: פונקציות מרוכבות 12, פיזיקה קוונטית 6, אנליזה הרמונית 7),
read with the same parser as a pasted list, and sent as `zoomShared` (marked `seed`, not editable, "נוסף בקורס") to
everyone in the app who has that course. Only the meetings' own links are kept (no Zoom-in-Moodle session tokens); the
staff table without e-mails. They stop showing after `until` (2027-03-15, end of the semester). A meeting someone adds
themselves replaces its built-in row. To change them: edit `lib/zoom-seed.js` and deploy. Test in
`test/libshare.test.js`; 423 in all.

## Where the two rows sit (owner 2026-12-14)

* **Phone:** under the course files: "ללמוד את החומר" first, "זום" under it (`.crs-foot`, inside the materials pane),
  and "סיכומים של סטודנטים" last, at the very bottom (owner, later the same day).
* **Mac:** first in the left column (`.crs-side`): "ללמוד את החומר" above "זום", then "הקבצים שלי", then "הסיכום שלי".
* **Mac:** a course always opens with the Zoom section closed (opening another course, or coming back to one, closes it);
  on the phone the open / closed choice is remembered.

## Not built

* Links posted only in announcements (one-off "this week on Zoom") are not collected: they go stale.
* The Claude connector does not list Zoom links yet.
