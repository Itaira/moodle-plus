# תרשים התקדמות: topics per course, ticked off (2026-12-01)

Back to [main](main.md) · related: [syllabus](syllabus.md).

The owner's request: "Track the topics in each course with a progress chart that follows the syllabus. You mark which
topics you've covered. A circle on the Today page called Progress Chart."

## Redesign (2026-12-01, branch `feat/progress-learn-redesign`)

The owner: "redesign התקדמות and ללמוד, prettier, more comfortable and smarter, more in my app's style, heavier."
* **Overview `#/progress`:** the satin card (big %, ring of finished courses), a three-number band (topics ticked ·
  questions solved · days to the nearest exam), then one card per course (the **המשך מכאן** card that stood above them was
  removed 2026-12-01 at the owner's request): the patterned banner of קורסים
  (the app's purple, a pattern per subject) with the exam countdown, a ring overlapping it, topics and questions solved,
  and a strip with one segment per study week.
* **A course `#/progress?c=<id>`:** a cover (banner, ring, counts, exam, "ללמוד · שבוע n"), one card per week (a ring, the
  week's title, topics and questions solved; open: the topics to tick and "ללמוד את שבוע n"; the first unfinished week
  starts open), own topics, and the tools (add, עריכה, ניקוי, חומר לימוד).
* Questions solved per week come from the ids (`s<week>…`) in `user.learn`; `index.json` carries each week's count (`nq`).

## What it is (first version)

* **Circle on היום** (second, after משימה): since 2026-12-01 (owner) just the symbol, no percentage; `#/progress`. Before any course
  has topics it shows a plain icon. Mac: a row "התקדמות" in the sidebar's lower part.
* **The screen** (`viewProgress` in `public/app.js`): a coloured card (the app's satin indigo, since 2026-12-01 evening)
  with the share of everything in big type, "X נושאים מתוך Y", a bar, and a ring with how many courses are complete; then one card per course (its colour),
  ring + "X מתוך Y נושאים". A card opens to its checklist: tap a topic to tick it. An input adds a topic (Enter or
  הוספה); עריכה shows a delete button per topic and ניקוי הרשימה.
* **Filled in on its own (2026-12-01 evening, owner's request):** the first time the screen is shown, every university
  course that never had a list gets its syllabus topics (`GET /api/courses/:cid/topics?only=syllabus`, one course at a
  time, "טוען את הנושאים מהסילבוס…" meanwhile). No syllabus list: the course stays empty with the button. A list cleared
  on purpose is kept as `[]` and never filled in again.
* **Labs are left off** ("without the physics lab"): a course whose name has מעבד / lab is not on the screen and does
  not count in the totals (`pgIsLab`).
* **Where a list starts:** a course without topics offers "טעינת הנושאים מהסילבוס" (university courses) or "מ־Moodle".
  `GET /api/courses/:cid/topics` returns the syllabus's numbered "תוכן הקורס" lines (`topicsFrom` in `lib/syllabus.js`,
  numbered, "שבוע 3:" or bulleted; at least 3 lines, else the text is prose), else Moodle's section names without the
  generic ones (כללי, הודעות, General…). After that the list is the person's own.

## Data

`user.progress[courseId] = [{ id, t, done }]` (≤ 80 topics, titles ≤ 200 chars). `PUT /api/progress/:cid { topics }`
replaces one course's list (only for the person's own Moodle courses; bad ids are replaced, empty titles and duplicate
ids dropped; an empty list is kept as `[]`, meaning "cleared, don't fill in"). The client saves the whole list after each change, one save per course at
a time (`pgSave` queue), and does not re-render from the answer.

Tests: `test/syllabus.test.js` (topicsFrom on the saved syllabus page, 15 topics; the topics route; saving).
