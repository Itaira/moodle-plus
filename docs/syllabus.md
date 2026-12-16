# (i) on a course: syllabus and what is good to know (2026-12-01)

The owner's request: a grey (i) to the left of each course's name on קורסים that opens a pop-up with the course's
syllabus and the essentials. Also on the course page's header.

## What it shows

The app's own sheet (bottom sheet on the phone, inspector on Mac), indigo, "על הקורס":

* **Header:** the course, its number (0512-2832), the semester, weekly hours (ש״ס).
* **מבחנים:** the official dates from the catalogue, each against the person's own exams: "ברשימה שלך ✓", "אצלך
  ב־09:00" in red when their own entry has another time on that day, or "הוספה למבחנים" (adds it with the title
  "<course> · מועד א׳"; prep 10 hours for מועד א׳, 0 for later ones).
* **סגל:** the syllabus's lecturer(s) with e-mail (mailto) and office hours, then the catalogue's other staff with what
  they teach (מרצה / תרגול / מעבדה).
* **מתי ואיפה:** the lecture's sessions (day, hours, building, room).
* **על מה הקורס:** the course content and goals (cut to 6 lines, "להמשך הקריאה" opens the rest).
* **מטלות וציון**, **דרישות קדם**, the faculty/unit.
* Buttons: the detailed syllabus (the university's PDF, when there is one), the syllabus page on the university's site,
  the course in Moodle.

A course without a syllabus on the university site (e.g. ODE for EE, 0509-1745) says so and still shows the catalogue's
exams and staff. When the university's sites do not answer, the sheet says so; the failure is retried after 5 minutes.

## Where it comes from (`lib/syllabus.js`)

* **Which course:** Moodle's short name at TAU is the course number and the group: `0509284399` = 0509-2843, group 99
  (every group). `tauCode()`; non-university courses (trainings like 5900411001, the demo's courses) get no (i).
  `courseList` sends `tau: true|false` per course.
* **Semester:** from the course's start date: August–February is the "a" of the academic year (October 2026 → Arazim
  `2027a`, syllabus `year=2026`, תשפ"ז), March–July the "b".
* **Arazim** (`arazim-project.com/data/courses-<sem>.json`, the same source as the schedule builder): name, faculty,
  official exams (moed, date, hour, Israel time), groups with lecturers and lesson types. Cached 12 hours per semester.
* **The syllabus page** (`www.ims.tau.ac.il/tal/syllabus/Syllabus_L.aspx?lang=HE&course=<number+group>&year=<y>`),
  parsed by `parseSyllabus()`: unit, lecturers (+ e-mail and office hours from their contact rows), sessions, content,
  the detailed-syllabus link, assignments, prerequisites. The group is the person's own when Moodle names one, else the
  lecture's (Arazim); when that group has no syllabus the lecture group's is tried. Cached 12 hours per page.
* **API:** `GET /api/courses/:cid/info` (the person's own Moodle courses only; 404 otherwise or for a non-university
  course).

Tests: `test/syllabus.test.js` (the parser on a saved page, `test/fixtures/syllabus/harmonic.html`, with the lecturer's
e-mail replaced; numbers, semesters, exam times; the group fallback, caching and the sites being down, with a fake
fetch; the route).

## Noticed on the way

* Arazim's own `currentSemester` still says `2026a` (last year), and `lib/catalog.js` (the schedule builder) trusts it,
  so the builder searches 2026a/2026b. This feature picks the semester from the course's dates instead. Not fixed here.
