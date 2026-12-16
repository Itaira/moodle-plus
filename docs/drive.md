# הדרייב המלא: the degree's shared Google Drive in the app (added 2026-11-27)

Back to [main](main.md) · related: [courses](app-polish.md#the-later-trials-lab-2026-11-26-for-everyone-since-that-evening).

The owner asked for a Google Drive button left of the search on קורסים that opens "הדרייב המלא", the electrical
engineering students' shared Drive ("הנדסת חשמל", made by a student, shared by link:
`drive.google.com/drive/folders/YOUR_DRIVE_FOLDER_ID`), keeping its grouping by year, semester and course.

## How it works (`lib/drive.js`)

* **Live, nothing copied.** Each folder is read when it is opened, from Google's public view of a link-shared folder
  (`drive.google.com/embeddedfolderview?id=…`: no API key, no sign-in), parsed (`parseFolder`: id, name, folder or
  file, modified, link) and kept an hour in memory. New material appears by itself.
* **Only inside this Drive.** A request carries the path of ids from the top (`GET /api/drive?f=a.b.c`, signed in; not `path`: vercel.json's rewrite `/api/:path*` adds its own `path` query
  parameter, "drive", which overrode it in production on 2026-11-27);
  every step must be a folder the step before lists (`driveFolder`), so the server cannot be used to read any other
  folder. The top is `DRIVE_ROOT` (`DRIVE_ROOT_ID` env to change it).
* The view does not say what a file is, so its kind comes from the extension (`fileKind`: PDF, Word, PowerPoint,
  Excel, image, video, code, zip, text). Stray control/private-use characters are removed from names.
* The Drive's layout: top → חובה / מסלול (+ a ReadMe) → שנה א… → סמסטר א/ב → the course → its folders (הרצאות,
  תרגולים, מבחנים…) and files.

## The screen (`viewDrive`, `#/drive?p=a.b.c`, `public/app.js`)

A back link (to the parent folder, or to קורסים at the top), the folder's name as the title and the path above it
(חובה › שנה א › סמסטר א); folders first, as small course cards two to a row (the purple banner with the pattern
that fits the name, `crsPattern`, a folder icon; owner 2026-11-27: "like the courses design"), opening in the app; then files (open in Google Drive, with a coloured kind icon
and the date). Going deeper slides forward, back slides back (`routeSwap` counts ids); swipe back from the right edge
goes up one folder. "פתיחה ב־Google Drive" opens the current folder there.

## Tests

`test/drive.test.js`: the folder view parsed (order, numbers, kinds, links), and the path check (a folder not listed
by its parent, a file, another Drive: all refused).
