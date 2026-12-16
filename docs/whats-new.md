# מה חדש: the one-time popup and Settings → מה חדש

Owner, 2026-12-05: "add them as a one time small popup that lists the new features to show the users? put it also as a
section in the settings called 'What's new' … show how it looks only to me first."

## What people see
- **The popup** (a compact sheet on the phone, the inspector on Mac): "מה חדש ב־Moodle+", the round's big items (an icon,
  a title, one short line), "יאללה" and "עוד חידושים". Tapping an item opens that screen. It shows **once per person**
  when they open the app (after the personal welcome, never on top of it).
- **Settings → מה חדש** (row in the group above the feedback row, with a dot while the round is unseen): every round by month,
  the big items with a longer line, then "ועוד" (the smaller ones), and "הצגת החלון שוב".

## How it works (`public/app.js`, block "מה חדש")
- `wnRounds()` is the list, newest round first: `{ id: 'YYYY-MM-DD', when, big: [...], more: [...] }`. Each item has
  `ic`, `c` (a colour name from `AI`), `t`, `s` (popup line), `d` (page line), and `href` or `action`. Optional:
  `until` (hidden after that date, like the נתונים theme), `mac` (only in a Mac browser), `lab` (only with `S.lab`).
- Seen is kept on the server: `user.settings.seenNew` = the last round id shown (PUT /api/settings), so a second device
  does not show it again. Someone who has never synced is new to the whole app: their round is marked seen silently.
- **For everyone** since 2026-12-05 (owner: "you can show it to anyone now"): `WHATS_NEW_FOR_ALL = true`. Setting it to
  `false` (then a deploy) takes it back to the owner only.
- The theme item "עיצוב חדש" (owner's rename of "ערכת נתונים") was removed with the theme on 2026-12-10.
- A new round: add an object at the top of `wnRounds()` with a newer id; everyone who saw the last one sees the popup again.
- Styles: `.whn*` at the end of `public/style.css` (not `.wn`: the Mac week board uses `.wn` for its now line).

## Checked (2026-12-05, headless Chrome, demo account as owner)
Phone 402×874 light and dark, Mac 1440×900, and the נתונים theme: the popup opens once on opening, not again after a
reload; the Settings row and page; "הצגת החלון שוב". No page errors; 386 tests pass. Not yet seen on a real iPhone.
