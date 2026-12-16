# Handing in homework from the app

Owner, 2026-12-04: "let me publish homework straight from moodle+? instead of going in the moodle site everytime".

## What the person sees
* **Where it starts:** a Moodle assignment's sheet (שיעורי בית, היום…) has **הגשה** (**עדכון ההגשה** once handed in). It
  was first called "הגשה מכאן", renamed the same day.
  It opens the submit sheet:
  * **Status:** "עוד לא הוגש", "טיוטה: עוד לא הוגש לבדיקה" or "✓ הוגש לפני…", and the assignment's limits (how many files,
    which types, the size).
  * **Files:**
    * the files already handed in (each can be removed or put back), and the new ones (wrong type or too big is
      marked)
    * **בחירת קובץ**; for a single-file assignment it reads **החלפת הקובץ** and the new file replaces the old
  * **Text:** a box, when the assignment takes online text.
  * **Statement:** a switch, when Moodle asks for one before grading.
  * **Buttons:** **הגשה** (**עדכון ההגשה**). Where the assignment keeps drafts: **הגשה לבדיקה** and **שמירה כטיוטה**.
    Below them, **פתיחה ב־Moodle**.
* **While it works:** "מעלה קובץ 1 מתוך 2…", then "שולח ל־Moodle…". At the end a toast, and the task shows as handed in
  (done).
* **Locked:** a locked submission, or one whose time has passed (`canedit` false), only says so and links to Moodle.

## The opened homework's buttons and its own file (2026-12-13)
Owner, 2026-12-13: organize the buttons in the opened homework, and let the homework itself be opened or downloaded from
there. Before this, the homework in the course materials only opened Moodle.
* **The panel** (`taskActions` in public/app.js; the Mac inspector and the phone sheet) has three groups:
  1. **הגשה** and **סיימתי**, side by side.
  2. **The homework's files:** one row each, with the name (no extension, which a Hebrew name shows reversed) and
     "PDF · 240 KB". The row opens the file in the app's viewer; the arrow downloads it. Shown only when the assignment
     has files.
  3. **פתיחה ב־Moodle, שינוי מועד, נעיצה בעדיפות, הסתרה מהתכנית**, two to a row (an odd last one takes the whole row).
* **Where the files come from:** `assignFiles(a)` in lib/moodle.js reads `introattachments` from
  `mod_assign_get_assignments`, then the files in `introfiles` that are not pictures. It keeps up to 10 and saves them as
  `task.files`, in the same shape as a course material's files, so they open through `/api/file`. Moodle sends them only
  once the description is shown to students.
* **Course materials:** an `assign` item there has no files from `core_course_get_contents`. The sync now gives it the
  assignment's files, so its row opens the file and has the download arrow, like any material.
* **Seen on real Moodle (2026-12-13):** the owner's homework file showed after a sync (not before: files only arrive with a sync on the new code). If a lecturer posts the sheet as a separate file in the course, rather than attaching it
  to the assignment, the assignment has no files, and the panel shows no file row. The files arrive on the next sync after
  the deploy.

## How (lib/moodle.js, lib/app.js)
These are the Moodle app's own steps, with the person's token. The browser never sees the token.
1. `POST /api/assign/:aid/files?name=&item=` sends one file per request, with the file as the body. That keeps each
   request under Vercel's ~4.5 MB limit, so `store.maxUpload` caps one file at 4 MB. `MoodleClient.upload()` passes it to
   `webservice/upload.php` (draft area) and returns the draft `itemid`. Later files join it with `item`.
2. `POST /api/assign/:aid/save { itemid, keep, text, final, accept, removeAll }`:
   * Moodle replaces the whole file set on each save, so kept files are downloaded and put into the same draft first.
   * Then `mod_assign_save_submission`: `files_filemanager` = itemid; `onlinetext_editor` with the text escaped.
   * When the assignment keeps drafts and `final` is set, `mod_assign_submit_for_grading` follows, with the
     statement if required.
   * Nothing new plus `final` skips the save. A save without files would empty them; the draft test caught that.
   * Moodle's warnings come back as a 422 with Moodle's own message.
   * Finally, the status is read again and `task.submitted` is updated. The answer is `{ submission, state }`.
3. `GET /api/assign/:aid` returns `{ rules, submission }` (`submissionOut`). Handed-in files open through `/api/file`.

**Checks:**
* Only the person's own assignments from their last sync (`assign-<id>` in `s.moodle.tasks`).
* The file type is checked against the assignment's list, on both sides.
* The size is checked against the assignment's limit and the 4 MB per request.

**Rules per assignment** (`submitRules`, kept on each assign task as `submit` at sync): `file`, `maxFiles`, `maxBytes`,
`types`, `text`, `wordLimit`, `drafts`, `statement`, `team`. Tasks synced before this have no `submit` until the next
sync. The button shows anyway, and the server then accepts any type.

## Checked
* **The owner's TAU token (read-only, 2026-12-04):** `uploadfiles: 1`; `mod_assign_save_submission`,
  `mod_assign_submit_for_grading` and `mod_assign_get_submission_status` are on. The owner's assignments take one PDF
  with no drafts, which is TAU's usual.
* **The fake Moodle (lib/fakeMoodle.js):** upload.php, save/submit, status and handed-in files, with the three rule
  shapes. `test/submit.test.js` covers it, and so did a headless-Chrome run of the whole sheet.
* **Not yet tried against real Moodle.** The first real hand-in is the owner's.
* **Admin log:** each hand-in from the app is a `submit` event (filter הגשות).
