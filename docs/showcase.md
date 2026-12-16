# Mac showcase video (2026-11-07)

Back to [main](main.md). `media/maagal-mac-showcase.mp4`: 61 s, 1920×1080, 60 fps, H.264, no audio; poster frame `media/maagal-mac-showcase-poster.jpg`.
`media/` is in `.vercelignore` (never deployed).

## What it shows (demo data, not the real account)
Built-in demo semester (`lib/fakeMoodle.js`), client clock frozen at Sunday 2026-11-08 10:40 (mid-lecture), in a macOS-style window on the brand gradient.
Scenes and captions: intro (icon, "מעגל" in the recorded video; the stage now says "Moodle+", so re-record to update it, "כל הסמסטר שלך, במקום אחד.") → **Today** ("היום, במבט אחד", zoom on the live hero) →
**adding your own item** ("מתכננים את היום", the "+" → "ריצה בפארק" 17:00–18:00) → **Week** ("כל השבוע על מסך אחד", hover popover, ← / T keys) →
**Homework** ("שיעורי בית בלי לחץ", inspector) → **Exams** ("מבחנים", zoom on the exam card) → **Materials** ("חומרי הלימוד") →
**Dark mode** ("בהיר או כהה") → outro ("הסמסטר שלך, מסודר.").

## How it's made (`media/showcase/`)
* `stage/index.html` (served on :4160 by `serve.mjs`): background mesh, window frame + traffic lights, an iframe with the app (:4150), a drawn cursor
  glued to window coordinates (follows zooms), glass caption pills, key hints, title cards. API: `stage.intro/move/press/zoom/caption/keyHint/dark/outro`.
* `record.mjs`: drives the scenes with Puppeteer (real mouse/keyboard into the iframe), records raw CDP screencast frames with timestamps
  and writes an ffconcat list; `encode.sh` turns that into constant 60 fps H.264 (CRF 15).
* Data: start `server.js` with **all DB/KV env vars unset**, `DATA_DIR` in a temp folder, `PORT=4150`; `seed.mjs` (demo connect, 2 exams,
  2 own items), set `autoSyncHours: 0` and `moodle.syncedAt` near the fake clock; `reset.mjs` before each take.
* Gotcha fixed on the way: `scrollIntoView` inside the iframe scrolled the stage page sideways; the stage uses `overflow: clip` and the driver
  never scrolls. `record.mjs` imports puppeteer-core from a temp tools folder: adjust the import path to re-render.
