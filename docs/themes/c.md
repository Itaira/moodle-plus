# Theme C · עקבות ("traces", palette key `trace`) — removed

**2026-12-05: built whole, deployed for the owner, then removed at the owner's request ("remove the עקבות theme and
keep the נתונים"). The brief stays as a record.**

- **Style name:** warm glass timeline. **Target feeling:** calm, warm, cinematic.
- **Why:** owner, 2026-12-05: inspiration from traced.life ("Time leaves traces"). A student's day is a trace through time:
  classes, deadlines, rooms.
- **Hero (Today card):** frosted glass over a blurred sunset field; the course name in a light Hebrew serif; across the
  card, a **timeline track of the day** (dashes, longer where you have class) with a glowing pill at the next item; the
  label as an outlined pill.
- **Motion level 2–3.** Libraries: none. Plan:
  1. The warm field behind the app drifts very slowly (three blurred colour spots, 40s loop, transform only).
  2. The track's "now" pill breathes (opacity .7→1, 3s) and the dashes slide 8px when the card is swiped in.
  3. Long texts (news, announcements) brighten line by line as they scroll in (CSS scroll-driven where supported).
- **Reduced motion:** a still field, a still pill, plain text.
- **Concept line:** "Your day seen through warm glass: a single line of time with a light where you are."
- **Levers:** motion: slow (600–1200ms) · density: airy · shape: 22px glass cards, pill labels · colour: dark warm field
  (amber `#C98A3E`, rust `#8E3B24`, slate `#3C4A57`) under white glass · type: Noto Serif Hebrew 300/400 for titles and big
  numbers, the system face for body, IBM Plex Mono for times · rhythm: even · imagery: the blurred field · voice: unchanged.
- **Palette:** field base `#1E1B19` · glass `rgb(255 255 255 / .10)` + 1px `rgb(255 255 255 / .16)` · ink `#F7F2EA` (13:1 on
  the field) · ink-2 `#CFC6B8` (8.9:1) · accent amber `#F0B46A` (9.6:1) · pill glow `#FFE2B0`.
- **Signature moment:** the day as a track with a light on the next thing.
- **Borrowed:** Traced's blurred video field (as colour, no video), glass nav and floating card, light serif, outlined
  mono pills, the timeline track, line-by-line reading.
- **Avoiding:** film grain and smudge (Wrapped was rejected for it), dark-fantasy ornament (דמדומים was rejected), neon.
- **Mac:** the sidebar is a tall glass panel over the same field; the active row is an outlined pill.

## Owner's changes after the stills (2026-12-05)
"change the theme colors to be dark-purple-green with the same design and keep my original hebrew-english fonts. i
dont like the new ones": the field is now deep purple `#5B32A0` / `#3A1F66` and green `#17704F` / `#0F4A3A` on `#15121C`;
the light on the track and the active marks are mint `#C8F7DF` (accent `#8FE3B8`, 11:1 on the field); ink `#F1EEF7`.
No web font: titles and numbers use the app's own face at a light weight.
