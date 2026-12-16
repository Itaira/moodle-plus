# Homework not handed in (תרגילים לא להגשה)

Owner, 2026-12-04: add the "מטלות בית לא להגשה" to the homework tab; "they're usually published inside the course
material". Moodle has no assignment for these, so they never became tasks. Lecturers put them up as files.

## How they are found (lib/practice.js)
`practiceItems(s.moodle.contents)` reads the materials the sync already keeps. It does not call Moodle again. The rules
come from everyone's real courses, read on 2026-12-04:

**What counts as homework**
* A file, folder file, link or page (never an assignment, quiz or forum) whose name says homework: תרגיל בית, ש"ב,
  מטלה, גיליון, Problem Set, HW, קובץ תרגילים, תרגילים נוספים, …
* Or a numbered item in a homework section: "תרגילי בית … לא להגשה", "תרגילים שבועיים", "תרגילים נוספים".
* In a folder, each file counts on its own. A week's folder holds "קובץ תרגילים 4 - ללא פתרונות" next to
  "… כולל פתרונות".

**What is left out**
* Solutions (פתרון as its own word, Solution, sol, תשובות). "ללא פתרונות" still counts as homework.
* Booklets, instructions, lists, slides, formula sheets, illustrations (חוברת, הנחיות, נהלי, מצגת, המחשה, …).
* Anything handed in:
  * a section with an assignment in it (circuits: "תרגיל בית 1" holds the sheet, its forum and "הגשת תרגיל בית 1")
  * a name with "להגשה" (but not "לא להגשה")
  * extras of a numbered Moodle assignment

**Solutions and duplicates**
* **Solution:** the same number in the same folder or section, else one in the course that starts with the same word.
* **Duplicates:** the same sheet put up twice (the lecturer's weekly section and a TA's folder) is shown once,
  preferring the homework section's copy.

On the real data this found 37 sheets in 6 courses:
* probability: weekly homework and exercise files
* quantum (two course versions): Problem Sets, each with its Solution
* circuits: "תרגילים נוספים", not the submitted "גליון N להגשה"
* digital logic: "מטלה N" with "פתרון N"
* physics lab: an optional homework

**Ids:** `prac-<module id>`, or `prac-<module id>-<n>` for the n-th file of a folder.

## Where they show
* `publicState.practice`: `[{ id, courseId, title, section, folder, url, file, publishedAt, solution, done }]`.
  `done` comes from `user.taskOverrides[id].done`, like a task's, and is set by the same `PUT /api/tasks/:id`.
  `POST /api/practice/done { ids, done }` marks many at once.
* **Homework tab (שיעורי בית):** "תרגילים לא להגשה" under מועדי הגשה (`practiceHtml()`).
  * **Same rows as the due list** (owner 2026-12-04: "the same format and size as the [due] section so it won't look
    weird"). Each sheet is an `.fr` row of the same height (68px):
    * the big side number is the sheet's own number, "תרגיל" under it (✓ "הושלם" when done)
    * the short name (`pracShort`: the topic after " - " dropped, unless the number is there)
    * a grey line with the course dot and name (`pracCourse`: no course number or English half), "יש פתרון" or "עוד אין
      פתרון", and "חדש" for the last 7 days
    * the done ring
  * **Order:** open first, kept together by course (newest course first), by number within a course. The first 6
    show, then "עוד N" / "פחות".
  * **Folds** (owner, same day: "foldable, like you can close this section", phone and Mac): the heading is a button
    with a chevron. Its state is kept on the device in `ui.pracFold`.
  * **Tapping a row** opens its sheet (`pracSheet`): the full name, when it went up, whether there is a solution, and
    the buttons "פתיחת התרגיל", "פתיחת הפתרון", "סיימתי", "כל תרגילי הקורס בוצעו (N)" and "פתיחה ב־Moodle".
  * Earlier the same day it was grouped one-line rows, which the owner found compact but out of place next to the due
    list.
  * "גם מה שהושלם" also shows the done ones. Hidden courses are left out.
* They are not in the study planner: they have no due date.

Tests: `test/practice.test.js`.
