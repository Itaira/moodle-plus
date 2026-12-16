# Personal welcome popup (added 2026-11-24)

Back to [main](main.md) · related: [UI](ui.md), [multi-user](multi-user.md).

A friend of the owner (חבר) asked for a greeting each time he opens the app. It is generic: anyone whose state has
`user.welcome = { messages: [string, …] }` gets it; everyone else sees nothing.

* **When:** on opening the app (the first `refresh` of a page load), and on coming back to it after at least
  10 minutes in the background (`visibilitychange`, `WELCOME_AWAY_MS`), since an installed iPhone app is often resumed,
  not reloaded. Not while another sheet or dialog is open.
* **Which message:** the next one each time, cycling. The position is kept on the device (`localStorage['mo-welcome']`),
  so each device cycles on its own.
* **How it looks:** the ordinary detail sheet (`openSheet` + `sheetFrame`, indigo skin, 👋): a bottom sheet on the phone,
  the inspector on Mac. One button, "יאללה", closes it. The messages are escaped (plain text).
* **Code:** `welcome()` in `public/app.js`. No server change: `publicState` already sends `s.user` whole, and `hydrate`
  keeps unknown keys.

## Setting or changing the messages

There is no screen for it. Write the field straight into that person's state in the production database (Neon,
`mo:user:<uid>:state`), with `store.forUser(uid).update(s => { s.user.welcome = { messages } })` and `DATABASE_URL` from
`.env.local`. Remove the field to turn it off. Changes show on the person's next opening, with no deploy needed.

Set by hand for one friend so far.

## Also done for him on 2026-11-24

His timetable was empty. At his request (through the owner) the owner's 13 weekly classes were copied into his
`user.timetable` (a copy: later changes on either side do not carry over). He is not enrolled on Moodle in
פיזיקה קוואנטית ומצב מוצק, so its 2 classes show in the neutral colour.
