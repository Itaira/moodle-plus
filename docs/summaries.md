# סיכומים של סטודנטים: summaries shared per course (2026-12-01)

Back to [main](main.md) · related: [UI](ui.md) "חומרי לימוד", [social](social.md).

The owner's request: "A place to upload summaries, like in TAUy: each course in קורסים could have a 'User Summaries'
section where people upload theirs. If this needs a new, large database and costs money, drop it."

**Decision:** no new service. The files live in the app's existing database (the same store as the chat's pictures),
inside a fixed budget, so it costs nothing extra: **200 MB in total** across all courses (`SUMS_BUDGET`), **20 MB per
file** (`SUM_MAX`). When the space is full, sharing says so (507) and suggests deleting an old one or a Drive link;
nothing is ever removed automatically. If it fills up for real, Vercel Blob is the next step (not set up).

## What people see

Under a course's Moodle topics (the course page), a tile "סיכומים של סטודנטים": each summary's title, who shared it
("שיתפת" for your own), kind · size · date, open (the in-app viewer), download, and delete for your own (the owner can
delete any). "שיתוף סיכום" picks a file (PDF, picture, Word, PowerPoint, Excel), asks for a title (the file name by
default), says that everyone in the course will see it with your name, and uploads it with a percentage.

## How (`lib/sums.js` rules, routes in `lib/app.js` "shared summaries")

* Who may see a course's summaries: anyone with that course in their own Moodle data (TAU's Moodle course ids are the
  same for everyone). Anyone else: 404.
* A shared log `store.shared('sums')`, one entry per file: `{ id, cid, uid, by, title, name, size, type, kind, parts,
  got, at, pending }`; the bytes in pieces `<id>p<i>` of 3 MB (`PART`), because Vercel refuses request bodies over 4.5 MB.
* Upload: `POST /api/courses/:cid/sums {name, title, size}` → `{ id, part, parts }`, then `PUT
  /api/courses/:cid/sums/:id/:i` with each piece in order (only the uploader; wrong order 409, wrong length 400). The
  first piece is checked **by its bytes** (`sniffSummary`): PDF, JPEG/PNG/WebP, or a zip named .docx/.pptx/.xlsx.
  Anything else (HTML, SVG…) is refused (415) and the upload removed. An upload not finished within an hour is removed
  the next time anyone lists summaries. Pending uploads hold their space in the budget; at most 3 at once per person.
* `GET /api/courses/:cid/sums` lists, `GET …/:id` streams the pieces (`nosniff`, `Content-Security-Policy: default-src
  'none'; sandbox`, inline only for PDF and pictures), `DELETE …/:id` (sharer or owner).

Tests: `test/sums.test.js`.
