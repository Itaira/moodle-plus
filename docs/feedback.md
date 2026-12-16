# משוב: feedback to the person who runs the app (added 2026-11-16)

Back to [main](main.md) · related: [multi-user](multi-user.md), [the group chat](social.md), [UI](ui.md).

Code: `lib/app.js` ("feedback to the person who runs the app": three routes), `public/app.js` (`fbNews`, `fbLoad`, the
`feedback` and `fbDelete` actions), tests in `test/feedback.test.js`.

## What the owner asked for

"Add a feedback button (on the circles row, next to the sync circle on the left side when you slide) so friends can send me
feedback and ideas for improvement." Everything else below is the builder's call.

## What it is

* **A seventh circle on Today, "משוב"**, after סנכרון (so it is the last one, at the left end when the row is swiped). The
  same entry is a row in Settings ("משוב ורעיונות"), which is how it is reached on the Mac (no circles row there).
* **For a friend** it opens a small form: one text field (up to 2000 characters) and **שליחה**. The note under the field says
  the feedback is sent with their name, only to the person who runs the app. After sending: "תודה! המשוב נשלח."
* **For the owner** (`OWNER_MOODLE_UID`) the same circle opens **הודעות** filtered to **משוב**. Every note is an alert like any
  other: it shows on Today's alert card, counts in the bell's number, has a preview in the list, opens in a sheet with the
  whole text, and can be deleted there (**מחיקת המשוב**, after a confirmation). The circle carries a red dot while there is
  feedback not yet opened.
* Feedback is **not anonymous**: the name is the sender's Moodle name, taken from their own data on the server. The request
  cannot choose it (the same rule as in the chat).

## Storage and API

A shared log like the chat's, `store.shared('feedback')` (Neon rows `mo:shared:feedback:log:<id>`; locally
`data/shared/feedback/log.json`). An entry is `{ id, uid, name, at, text }`; ids sort by time (`newId` from `lib/chat.js`).
The newest **300** are kept.

| Route | Who | What |
|---|---|---|
| `POST /api/feedback { text }` | anyone signed in | adds a note. 400 `badtext` (empty, not text, over 2000 characters), 429 `slow` |
| `GET /api/feedback` | the owner | `{ items: [{ id, name, at, text }] }`, newest first. Anyone else: 403 `notowner` |
| `DELETE /api/feedback/:id` | the owner | removes one. 404 `gone` |

* `publicState().isOwner` tells the browser whether this is the owner. The feedback itself is **never** part of the state:
  the owner's app fetches it separately after the state arrives (`fbLoad`), so nobody else's browser ever receives it and
  ordinary requests do not pay for it.
* With no `OWNER_MOODLE_UID` on the server, notes are still stored but nobody can read them through the app.
* The user id of the sender is stored (to know who wrote, if ever needed) but is not sent to the browser.
* A brake of **5 notes in ten minutes** per person (per server instance: a brake, not a wall), and the `x-mo` header rule
  that every non-GET request already has, so another site cannot post in someone's name.
* "Read" is the owner's ordinary alert read-mark (`user.newsRead['fb-<id>']`), so it follows them across devices.

## Verified (2026-11-16)

* `test/feedback.test.js`, 6 tests: the name comes from the session, only the owner reads and deletes, signed-out and
  header-less requests are refused, the state never carries feedback, bad text is refused, newest first, the brake.
* In a local preview at phone width and at Mac width: the circle's place, the form, sending, the owner's alert on Today and in
  הודעות, the sheet, deleting. **Not yet tried on the hosted app** (the first real note from a friend is the test of Neon).

## Not built

* No push notification or e-mail to the owner: a new note is seen the next time the owner opens the app.
* No reply to the sender from inside the app, and the sender has no list of what they sent.
