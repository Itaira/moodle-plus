# Sharing library bookings with friends (added 2026-12-14)

Back to [main](main.md) · related: [library](library.md), [social (chats)](social.md), [push](app-polish.md).

**Status:** mutual version built 2026-12-14 on `feat/whats-new`, uncommitted, **deployed by the owner 2026-12-14** (live: new code served, the approve route answers 401 signed out, the old one-way route is gone; the first, one-way
version was deployed earlier the same day). 7 tests in `test/libshare.test.js` (405 in all). Checked in headless Chrome
with two fake TAU students on a local server: ask → card with אישור / לא עכשיו in the chat of two and a row on the
library tab → approve from the chat → both see each other with the clash marked → stop from the friend sheet → old
cards read "הבקשה כבר לא פעילה".

## How it got here

1. First version (deployed 2026-12-14): one-way shares (permanent or one-time) plus a separate "ask to see".
2. Owner, same day: "make it actually one sharing request that, when the friend approves via an approve button on
   messages / chat, shows each other's bookings and rooms. Not a separate share-with and share-request." Asked whether
   that is smarter: yes. Avoiding double bookings needs both sides to see each other; both say yes; one action instead
   of two concepts and two modes. The one-time mode went with it (a mutual share stays until either stops).
3. Before that, the people search was fixed for the iPhone keyboard and the actions became one section (see the end).

## What it is

* **One section on חדרי לימוד, "שיתוף עם חברים"** (after the upcoming bookings): requests waiting for you (אישור /
  לא עכשיו), each friend you share with (a group: avatar, name, "משתפים זה עם זה · N הזמנות", then a row per booking),
  your requests still waiting (ביטול), and two actions: **בקש שיתוף מחבר** and **שליחת החדרים בצ׳אט**.
* **Asking** ("בקש שיתוף מחבר"): pick one person (search by name). The sheet shows what they will see of yours. The
  friend gets:
  * a notice in **הודעות** with **אישור** / **לא עכשיו**;
  * a message from you in your chat of two (made if needed) carrying a **card** with the same two buttons;
  * a push notification if they turned on library notifications (not 23:00–07:00).
* **Approving** (from הודעות, the chat card, or the library tab) makes the pair: from then on each sees the other's
  coming bookings. The friend's reply "אישרתי…" appears in the chat, the asker gets a push and a notice "X אישר/ה את
  שיתוף החדרים" in הודעות. The chat card then reads "✓ משתפים חדרי לימוד · לספרייה"; a card whose request was
  declined, withdrawn or expired reads "הבקשה כבר לא פעילה"; the asker's own card reads "ממתין לאישור".
* **Asking someone who already asked you** is a yes from both: you share at once.
* **What a friend sees** of a booking: day, hours, and the room (booked) or the rooms it is waiting for (up to 3).
  Never the library reference, the rules, the account, or any way to change anything (`shareItems` in
  `lib/libshare.js`). Only live bookings that have not ended, up to 14.
* **Clashes:** a friend's booking at the same hours as one of yours is marked **גם את/ה** (warn colour); your own
  booking rows, the hero card and its sheet say **גם <first name>**. That is the point: no double bookings.
* **A friend's sheet** (tap the friend or a booking): their bookings with any clash spelled out, **הודעה ל<name>**
  (opens your chat), **הפסקת השיתוף** (stops it for both).
* **Limits:** asking the same person again within 12 hours is refused (429 `asked`); a request expires after 14 days;
  at most 30 open requests; asking someone you already share with is 409 `already`. "לא עכשיו" sends no notice back.
* **Send to chat** ("שליחת החדרים בצ׳אט"): an editable plain-text message of your booked rooms (or the planned ones,
  marked "עוד לא הוזמן", if none is booked yet), sent as you to **כולם** ("כל מי שבאפליקציה יראה") or one of your
  chats, through the normal chat routes. Times read "18:00 עד 21:00": in plain Hebrew text a dash between two times
  shows them in reverse (and the chat texts carry no "←" paths, which scramble too).
* The demo has none of this.

## Why it is built this way

* **Nobody's own data is written by someone else.** Requests and pairs are entries in shared logs; notices in הודעות
  are made from them (`publicState().libShares`). A friend's bookings are read from their own state when asked
  (remembered 30 s per person; a person's own booking changes clear it at once on the same server).
* **The chat card is data, not text:** the message carries `card: { type: 'libshare', req }`, set only by the server.
  The app draws the buttons and reads the request's current state, so an old card never offers a stale approve.
* **First-version shares are converted on read:** a one-way share becomes a request from the one who shared (they
  said yes; the friend has not), so nothing becomes mutual without the friend.

## Storage and API

| Log | Entry |
|---|---|
| `shared('libreqs')` | `{ id, from, fromName, to, toName, at }` |
| `shared('libshares')` | `{ id, a, aName, b, bName, by (who asked), at }` |

| Route | What |
|---|---|
| `POST /api/library/requests {to}` | ask (or share at once if they asked you). 400 `badto`, 403 `demo` / `noname`, 409 `already`, 429 `asked` |
| `POST /api/library/requests/:id/approve` | only the friend asked; 404 `noreq` otherwise or when it is gone |
| `DELETE /api/library/requests/:id` | withdraw (asker) or "לא עכשיו" (friend); anyone else 404 |
| `DELETE /api/library/shares/:id` | either of the two stops it, for both; anyone else 404 |

`GET /api/state` (and every answer built by `publicState`) carries `libShares: { friends, asks, asked }`, or `null` when
this server has not read the logs yet (the app keeps what it had). `friends[]` = `{ id, uid, name, at, askedByMe,
items }`. The library screen asks for a fresh state when it opens. Chat messages carry `card` (`chatOut`).

Code: `lib/libshare.js`, `lib/app.js` ("sharing library bookings with friends"; `dmSend`, `sharePair`), `lib/chat.js`
(`chatOut` passes `card`), `lib/push.js` (`pushNote`), `public/app.js` ("sharing bookings with friends", after the
library actions; `lshCardHtml` in the chat), `public/style.css` (`.lsh-*`, `.ch-card`).

## The people search on the iPhone (2026-12-14)

Owner: "search by name doesn't work, can't find users and friends" (on mobile). With the keyboard up the sheet shrinks
to the space left, and the names were below the preview, out of sight; and every letter redrew the whole sheet, which
scrolled it back to the top (and can drop the iPhone keyboard). Now the names come right under the search, typing and
picking change only the list and the button (`lshListUpdate`), and tapping or focusing the search scrolls it to the
top of the sheet (`lshSearchUp`). Checked in headless Chrome at 390×430 (a phone with the keyboard up). Deployed by
the owner 2026-12-14.

## Not built

* Friends' bookings are not drawn on Today or in the week view.
* No notice when a friend's new booking clashes with yours (the mark shows on the library tab).
