# חברתי: the group chat (added 2026-11-12)

Back to [main](main.md). Code: `lib/chat.js` (rules), `lib/app.js` ("the group chat": routes), `lib/store.js` (`shared()` + the
log), `public/app.js` (the block "חברתי"), tests in `test/chat.test.js`.

**Status:** merged to `main` and **deployed to production on 2026-11-12** (signed-out requests to every chat route answer
401; the new tab is served). Independently reviewed (no way found to run script, leak a token or post as
someone else; its robustness findings are fixed, see the end), 150 tests. Checked in a local preview at phone and Mac width:
text, links, photo with its confirm step, reply, delete, image zoom, sign-out. **Not checked on a real device:** voice
recording and playback on an iPhone, GIFs from a phone, the on-screen keyboard, and Neon itself (its SQL is only read;
the owner's first messages on the hosted app are the real test).

## What the owner asked for

"Move the מבחנים tab to the circles on Today, turn that tab into Social: a messaging group everyone can message, reply, send
voice recordings, GIFs and photos." Asked who should be in it: "everyone in the app can message there". Told that anyone who
signs in (sign-in is open to any TAU Moodle account) can then read and post under their Moodle name and photo: "yeah it's ok".
Everything below that the owner did not say is the builder's call.

## What it is

* **One room** for everyone who is signed in (since 2026-12-01 there are also private chats, below). No admin screen.
* A message has text (up to 2000 characters) and/or one picture, GIF or voice recording, and may answer another message
  (it then carries a short quote of it).
* **Who it is from** is always the session (`ctx.uid`) and the name in that person's own Moodle data; the request cannot choose.
* **Deleting:** your own messages; the owner (`OWNER_MOODLE_UID`) any message. The media goes with it.
* **The room is kept small** (`roomOverflow` in `lib/chat.js`, run before every new message): the newest **400 messages**
  (`KEEP`), and at most **100 MB of pictures and recordings in total** (`MEDIA_BUDGET`; the oldest media messages make
  room for new ones). Everything lives in the app's own database, which is small; this is what keeps it from filling up.
* A brake of 30 messages a minute per person (per server instance: a brake, not a wall).
* No push notifications. A red dot on the tab says there is something this device has not shown yet.

## Navigation change

* **Phone tab bar** (`index.html`): מבחנים → **חברתי** (`#/social`). Tabs: היום · מערכת · שיעורי בית · חברתי · חומרים.
* **Exams** stay as their own screen (`#/study`), opened from the **מבחנים circle on Today** (second circle, where it is visible
  without scrolling; it replaced the "מבחן" add-exam circle; adding an exam is the + on the exams screen).
* **Mac sidebar:** מבחנים stays (the Mac layout has no circles row) and חברתי is added at the end (⌘8).

## Storage (`store.shared('chat')`)

A scope that belongs to everyone, next to the per-person scopes ([multi-user.md](multi-user.md)). It has files and a **log**:
entries added and removed one at a time (never load-change-save), so people writing at the same moment cannot lose each other's
messages.

| | messages | media |
|---|---|---|
| Neon | one row each, `mo:shared:chat:log:<id>` | `mo:shared:chat:file:<id>` (base64) |
| Upstash | hash `mo:shared:chat:log` | `mo:shared:chat:file:<id>` |
| local | `data/shared/chat/log.json` | `data/shared/chat/uploads/<id>` |

* **Ids sort by time:** 9 base-36 digits of milliseconds + 8 random hex digits (`newId`). Neon compares them with `collate "C"`.
* An entry is a message `{ id, uid, name, at, text, replyTo, media: { kind, type, fid, size, w, h, dur } }` or a note that one was
  removed `{ id, t: 'del', target, by, at }`. The note is how a screen that already shows a message learns to drop it. Notes
  do not count as messages and are dropped after an hour (a screen that was away longer loads the room afresh).
* Deleting a message also empties the quote of it inside replies (`replyTo: { …, gone: true }`, shown as "ההודעה נמחקה").

## API (all need a session; non-GET need `x-mo: 1`)

| Route | What |
|---|---|
| `GET /api/chat` | the newest 50 messages; `?before=<id>` the 50 before that; `?after=<id>` everything newer, plus `deleted: [ids]`. Always `cursor` (ask from here next time), `more`, `me`, `canModerate` |
| `POST /api/chat {text, replyTo?}` | a text message. 400 `badtext`, 429 `slow`, 403 `noname` (no Moodle data yet) |
| `POST /api/chat/media?reply=&w=&h=&dur=` | body = the file itself (≤ 3.5 MB); a caption of up to 500 characters in the `x-caption` header (URI-encoded, so it stays out of request logs). 400 `badmedia` / `badtext`, 413. Whether the person may post is checked before the file is read or stored |
| `DELETE /api/chat/:id` | 403 `notyours`, 404 `gone` |
| `GET /api/chat/media/:fid` | the file; answers byte ranges (iPhones fetch recordings in ranges) |
| `GET /api/chat/photo/:uid` | the Moodle photo of someone whose messages are in the room right now (anyone else: the same 404, so it does not tell who uses the app) |

`GET /api/state` carries `social.last`, the newest message id this server knows of (remembered for 15 s), for the dot.

## Safety of what people upload

Whatever is stored is later served from the app's own address, so:
* a file is recognised **by its first bytes** (`sniffMedia`), never by what the sender says: JPEG, PNG, WebP → picture; GIF → GIF;
  MP4/M4A, WebM, Ogg → recording. Anything else (SVG, HTML, PDF…) is refused. It is checked again when it is served;
* it is served with that fixed type, `nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, and only to signed-in people;
* the browser shows message text escaped; web addresses become links (`chatText`).

## The screen (`public/app.js`)

* `chat` holds what is loaded (so a global re-render repaints from memory, keeping the draft, the reply and a playing recording).
  While the screen is open and visible it asks for what is new (`chatPoll`, from 5 s before the last id seen; known
  messages are skipped): every 4 s while something is happening, every 12 s after a quiet minute, every 30 s after five,
  and **not at all after ten quiet minutes** until a touch or key (`chatPace`, `chatWake`), so a window left open does not
  keep the server and the database awake. Back after more than 5 minutes it loads the room afresh.
* **Layout (reworked 2026-11-12 after the owner's first try on an iPhone):** the chat fills exactly the visible part of the
  screen and the **messages scroll inside it** (`#chList`); the composer (`#chBar`) is its last row. On a phone `.chat` is
  `position: fixed` and sized from `visualViewport` (`chatFit()` sets `--vv-h` / `--vv-top`), because the on-screen keyboard
  covers the bottom of the page without resizing the layout: this keeps the field **right on top of the keyboard with the
  conversation in view above it**, like WhatsApp. (Before, the composer was sticky in a scrolling page and iOS pushed it to the
  middle of the screen.) While the keyboard is up the tab bar hides (`body.kb`). On the Mac the chat is a flex child of `main`.
  The list's scroll position survives redraws (`chat.top` / `chat.stick`). The page title is in the top bar on this screen.
  **After the keyboard closes (owner's iPhone, home-screen app, 2026-11-12):** the tab bar and the field stayed floating above
  an empty strip. Two tries did not fix it (scrolling the page back only when it reported being scrolled; `body { position:
  fixed }`, which the owner reported as no better and was removed). A third try placed everything from the app's remembered
  full height: the owner's screenshot then showed the tab bar **cut off**, which proved the phone really draws a shorter area
  (nothing can be painted in the strip). This is a known iPhone home-screen bug: after the first keyboard, `innerHeight`,
  `visualViewport.height` and `100dvh` stay about 60 px short, and `scrollTo` does not help
  ([write-up](https://dev.to/cederhook/fixing-the-ios-standalone-pwa-keyboard-bug-that-shrinks-your-viewport-for-good-63d),
  tested there on iOS 17/18; Apple forum threads report related iOS 26 trouble). **Fourth version, in the code now:** the
  workaround from that write-up. `main` is exactly one screen tall on this route; after the keyboard goes (`chatAfterKeyboard`),
  if the screen is still shorter than the tallest size seen (`chatFull`), `chatHeal` takes `main` (then, if needed, `body`)
  out of the layout and puts it back in the same instant, which makes the phone measure its screen again. Until it does, the
  layout uses the height the phone reports, so everything stays visible (floating above the strip) rather than cut off.
  **Not yet confirmed on the phone.** Typing `/debug` as a message shows what the device reports about its screen and what
  each heal did (`heals: app 873→932` means it worked); it is not sent.
  **2026-11-26 (owner: "the navbar doesn't fully come back down" after the keyboard):** the heal only ran when the
  screen read short, and never touched the tab bar, which is pinned to the bottom with the safe-area inset the keyboard
  changes. Now every step after the keyboard also lays out `.tabbar` afresh (whatever the screen reads), and the last
  step logs where it ended up (`bar 1086/1100`: its bottom / the screen height). Three quick taps on the title "צ׳אט" opened the same readout
  without the keyboard while this was being chased (removed 2026-11-26 once fixed). Not reproducible on a computer (no on-screen
  keyboard); confirm on the phone. **Result: not fixed.** The owner's readout (iOS 18.7): inner/visual/client 812,
  screen and full 874, scroll 0, heals 812→812: the drawing area stays 62px short (the status bar's height) and the
  display toggle does not restore it on 18.7. A lab on the phone (since removed) ruled out a viewport-meta change or
  re-insert and a 1px scroll (all 812→812), and showed nothing can be drawn in the strip (a red test bar there stayed
  invisible), so pinning the bar lower is impossible. But switching tabs restored it, and copying what a tab switch
  does worked on the phone: **`chatStretch` (preview only, 2026-11-26)**: for two frames the page's overflow is
  allowed and a 200lvh element makes it taller than the screen; iOS then measures again (812 → 874). It runs after the
  keyboard closes when the screen still reads short, then the sizes are read again; the readout logs `tall 812→874`.
  Everyone else still gets the older display toggle. Waiting for the owner to confirm, then it can go to everyone.
  The attempt that re-laid out the tab bar (earlier the same day) did not help and was removed.
  **Confirmed on the owner's phone** ("chat is fine now, a little glitchy"). Smoothing (preview): `chatSmooth` hides
  the tab bar (`body.vv-short`) from the keyboard closing until the screen is full height, and runs the stretch at once
  on the first resize instead of after 160ms; the bar then fades in at the bottom. Only within 1.7s of the keyboard
  closing, and the last step always shows it again, so it can never stay hidden.
  **Known and not fixable from a web app:** the grey bar with ⌃ ⌄ ✓ that iOS puts above the keyboard for every web page field.
* Own messages on the right, others on the left with their picture (Moodle photo over coloured initials) and name. Day
  separators; messages by the same person within 5 minutes are grouped.
* **A message's actions** (tap the bubble or its ⋯): תשובה, העתקה, and מחיקה for your own (or any, for the owner).
* **Composer:** picture button (the phone's own picker: photos and GIFs; pasting an image also works), the text field, and a
  microphone that turns into a send button once there is text. With a real keyboard Enter sends and Shift+Enter is a new line.
* **Photos** are made smaller in the browser first (longest side 1600 px, JPEG on white); **GIFs** are sent as they are (up
  to 3.4 MB). A picked or pasted picture is **shown first and sent only after "שליחה"** (the room is everyone).
* **Voice:** tap the microphone, then send or cancel; up to 2 minutes. Recorded as MP4/AAC where the browser can (plays
  everywhere), otherwise WebM. One shared player, so playback continues while the list repaints.

## Review (2026-11-12) and what was left

An independent review of the branch found no Critical problem and six Important ones, all fixed with tests: the room could
fill the database (now the 100 MB budget); a file was stored before the sender was checked; removal notes pushed real messages
out and could hide the room; polling never slowed down; the chat kept asking for news on the sign-in screen. Left as they are:
* the brake of 30 messages a minute is per server instance, so it slows a flood but does not stop a determined one;
* the list is rebuilt when something changes (pictures may flicker; a GIF restarts);
* a recording from Chrome may be Opus in WebM, which an older iPhone may not play;
* uploads over the limit are read to the end before the 413 answer.

## Private chats (2026-12-01)

The owner's request: "One General chat for everyone, and private chats with anyone you want from the app's users, with
a search like in WhatsApp."

* **The tab now opens a list** (`#/social`, `viewInbox`): **כולם** (the group room above, unchanged) first, then the
  person's private chats, newest first, with the last message, its time and a dot when there is something new. A search
  field filters the list. The pencil button opens **שיחה חדשה**: the app's users, searched by name; a tap on someone opens
  your chat with them (the same two people always get the same chat), or **קבוצה חדשה** picks several and a name.
* **Rows like WhatsApp's (owner, 2026-12-01):** every row, כולם included, shows the last message ("שם: …" in the group
  room and groups, "את/ה: …" for your own) and its time, and **how many messages came since this device last showed
  that chat** (a number, "99+" above 99; a dot when the count is not known). The group room and groups show the picture
  of whoever wrote last, with a small group mark; a chat of two shows the other person. The counts come from
  `GET /api/convos?seen={general|<id>: newest id shown here}` (the marks this device keeps): the server counts others'
  messages after each mark (`unreadIn`) and adds `general: { last, unread }`. Your own messages never count, and a chat
  you wrote in last has none. A device with no mark for the group room gets no count there (it would be its whole
  history), only the dot; a private chat with no mark counts everything from others.
* **A chat** opens at `#/social?r=<id>` (`r=general` for the group room) in the same chat screen as before (same
  composer, pictures, GIFs, voice, replies, delete). A row under the top bar has "‹ צ׳אטים" and who is in it; in a
  private chat ⋯ shows the members, הוספת אנשים, a name for the chat, and יציאה מהשיחה (the last one out deletes it
  with its messages and files). In a private chat only your own messages can be deleted (no owner override).
* **Who can see what:** only members can read, write, or learn that a conversation exists; anyone else gets the same
  404 for every route. `GET /api/people` lists everyone in the app with a name (not the demo, not yourself): this is
  what the search shows, so anyone signed in can see the names of the app's users (the owner asked for that search).
* **Storage:** each conversation is its own shared scope `shared('c<id>')` with the same log and files as the group room
  (newest 400 messages, **30 MB of media per conversation**, `CONV_MEDIA_BUDGET`). The registry `shared('convos')` holds
  one entry per conversation `{ id, members, title, by, at, last }`. Limits: 30 people per chat, 60 chats per person.
* **Routes:** `GET/POST /api/convos`, `PUT /api/convos/:id {title?, add?}`, `DELETE /api/convos/:id` (leave), and under
  `/api/convos/:id/chat` the same shape as `/api/chat`: `GET` (`?after=`, `?before=`), `POST`, `POST /media`,
  `DELETE /:mid`, `GET /media/:fid`.
* **The dot:** `/api/state` carries `social.rooms` (each private chat's newest message id when it is someone else's;
  the registry is cached 15 s per server). The device remembers what it has shown per chat (`mo-chat-seen:<id>`; the
  group room keeps `mo-chat-seen`). The list asks for news every 15 s while it is on screen.
* The page's route is `chats` on the list (it scrolls like any page) and `social` inside a chat (the fixed chat layout
  and the iPhone keyboard fixes above apply only there).

Tests: `test/convos.test.js` (people, a chat of two seen only by its members, media served only to members, groups:
name, adding people, deleting only your own, leaving).

## Library bookings in chats (2026-12-14)

A request to share library bookings arrives as a message in the chat of two (made if needed) with a **card**:
`card: { type: 'libshare', req }`, set only by the server and passed on by `chatOut`. The app draws אישור / לא עכשיו
on it from the request's current state (or "✓ משתפים חדרי לימוד", "ממתין לאישור", "הבקשה כבר לא פעילה"). The
friend's "אישרתי" reply is an ordinary message. "שליחת החדרים בצ׳אט" sends your booked rooms as a normal message.
[library-share.md](library-share.md).

## Not built (possible next steps)

* **A GIF search box.** It needs an outside service (for example Giphy) and its key. Today: pick a GIF from the phone, or paste one.
* Push notifications, read receipts, typing indicators, editing a message, reactions, blocking a person.
* The Mac app (`mac/`) may need the microphone permission added before recording works inside it.
