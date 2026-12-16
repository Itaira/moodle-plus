# ללמוד: studying each course's topics (2026-12-01)

> **Public copy:** the course content files (`public/learn/<course>.json`) are not included. A friend made them and shared them for the app only, so `index.json` here lists no courses.

Back to [main](main.md) · related: [progress](progress.md).

The owner's request: "Here's a project of my friend, with התקדמות and subjects listed per course. Use the subjects for
each course instead of the existing ones, and inside each course add 'study the subject' from what my friend built, in
my app's design. She approved this feature merge." Source: her "סוגרים מעגל" sites, a hub
(https://claude.ai/artifact/<artifact-id>) and one site per course: quantum, circuits, probability, complex
functions, harmonic analysis.

## What people see

* **התקדמות:** for those five courses the topics are hers, grouped by week ("שבוע 3 · …", ticked x/y), each week with
  a **ללמוד** button. Replaced once per course (`settings.pgLearn`); a later import adds new topics and keeps ticks.
  Other courses keep the syllabus topics ([progress.md](progress.md)); labs stay off.
* **The study screen** `#/learn?c=<course>&w=<week>`: a satin header (course · week, title, tutorial, a bar of solved
  questions), week pills, the week's topics to tick, then each lesson block: stages (explanation, worked examples
  step by step, traps, "למה זה עובד", "איך זה במבחן", "הבנתי ✓" which closes it and opens the next), questions, the
  block's checklist; then past-exam questions, homework questions and the week's summary.
* **Questions:** multiple choice (the reason under a wrong pick), numbers and expressions (`1/sqrt(11)`, `2π/3`,
  `e^(iπ/4)`, `3+4j`), angles in degrees (any turn), polar answers (magnitude ∠ angle), complex answers; hints one at a
  time, the solution on request. Checked by `public/learn-check.js` with her rules (tolerances, 2% on phasors, half a
  percent in probability where she says 2%), parsed by its own reader, never evaluated as code.
* **From a course page** (קורסים → the course): "ללמוד את החומר" opens the first week with a topic not yet ticked.
* **Credit** (the owner, 2026-12-01): in every study header, a chip with an orange dot, "נבנה על ידי חברה - סוגרים
  מעגל", linking to her hub (`.lrn-by`). It replaced a quieter line at the bottom of the page.

Not brought over: her Claude chat, the PDF workbooks and formula sheets, the timer, the jokes, the "fast track", her
animated widgets (a few interactive demos) and the math keyboard.

## Redesign (2026-12-01, branch `feat/progress-learn-redesign`)

* **Cover:** the course's patterned banner as the whole card, "שבוע **3** מתוך 6" big, the title, the bar of solved
  questions, the credit chip.
* **Week stepper:** a circle per week whose ring fills with the questions solved; the current one filled.
* **The week's topics** as chips to tick; the lede and "במבחן:" in one soft card.
* **מה יש בשבוע הזה:** the blocks (and exam/homework questions) with solved counts; a tap scrolls there.
* Blocks get a numbered badge, stages a number circle (✓ when understood); questions are heavier cards with a coloured
  edge, options with א/ב/ג/ד badges.
* **לשאלה הבאה** (floating, on `<body>` so the page's entrance animation does not carry it): the next unsolved question
  below what is on screen, opened, in view, its field focused; says how many are left.
* Previous / next week cards at the end. Back goes to the course's page in התקדמות.

## Data

* `public/learn/<id>.json`: `{ id, name, match, url, sets: [{ id, title, tutorial, topics, weight, lede, big, summary,
  examQs, hwQs, blocks: [{ eyebrow, title, intro, kind (learn|exam|hw), idea, check, stages: [{ id, title, mins, html,
  ex: [{title, prompt, steps}], traps, deep, exam, tut, qs, groups }], qs: [question] }] }] }`. A question:
  `{ id, type: mc|num|self, prompt, opts: [{t, ok, why}], ans, tol, atol, deg, polar, cx, unit, hints, sol, exam, label }`.
  `public/learn/index.json`: the courses, their weeks and topics, and how a Moodle course is recognised (`learnOf`):
  1. linked by hand: התקדמות → the course → עריכה → "חומר לימוד" (`settings.learnMap`, or "ללא");
  2. its TAU course number, the start of Moodle's short name (`codes`: quantum 0512-2830, circuits 0512-2832, harmonic
     0509-2843);
  3. a word in its name, any spelling (`match`, a regular expression: `קוו?א?נט|מצב מוצק|quantum`, `מעגלים`, `הסתברות`,
     `מרוכבות`, `הרמוני`).
  Added 2026-12-01 after the owner's quantum course got no ללמוד: matching was by the exact word "קוונט" only, and its
  name in Moodle evidently differs. (Reading the production data to see the name was not allowed; the number and the
  hand link cover it either way.)
* Math is LaTeX `\( \)` / `\[ \]`, drawn by **KaTeX** (self-hosted in `public/vendor/katex`, MIT, loaded on the first
  study screen; all 19,066 formulas render). Her pages used MathJax from a CDN.
* What is the person's: `user.learn = { "<course>:<question id>": 1, "<course>:L<stage id>": 1 }` (`PUT /api/learn
  { keys, on }`, at most 50 keys a call, 6000 in all). Topics carry their week (`w`) in `user.progress`.

## Importing again (when she updates her sites)

1. Save each course page (the Artifact tool's read saves the raw HTML).
2. `node scripts/learn-import.mjs quantum=<file> circuits=<file> prob=<file> complex=<file> harmonic=<file>`
3. `npm test` (the content test checks every question's own answer and that nothing unsafe is in the files).

The pages are someone else's code. `scripts/learn-extract.mjs` takes only the `SETS` literal, refuses it unless it is
plain data (no functions, no names but `Math` and `String.raw`), and evaluates it in an empty sandbox.
`scripts/learn-import.mjs` rebuilds every HTML string from allow-lists: no scripts, event handlers, links, buttons,
widgets or outside images (only data: PNG/JPEG); styles only for drawing and layout without `url()`; a diagram's own
`<style>` is kept scoped to that diagram (`#<id> …`). SVG shapes are written `<rect …/>` (a bare `<rect>` inside SVG
swallows what follows: found when a dice grid came out empty).

Tests: `test/learn.test.js`.
