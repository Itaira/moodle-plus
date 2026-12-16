# Landing page + sign-in redesign: task, research, draft plan (2026-12-15, paused)

Back to [main](../main.md). **Status: research done ([research.md](research.md)); plan shown to the owner 2026-12-15, waiting for their answers to §5; nothing built.**
The owner left mid-session ("save the task and plan, im going away"). Next session: finish the short research list below,
then present this plan (section 4) and the open questions (section 5) **before** writing any code. The owner asked for this order.

## 1. The request (owner's words, 2026-12-15)

> I want to make a landing page with heavy and professional design. study this website and use its key design features:
> https://www.awwwards.com/sites/darkmoon-ai-pentest-platform and add storytelling scrolling with animated explanations of
> the features. make it feel professional, slick, smooth and impressive. Keep apps theme color. https://dark-moon.org/
> can use a moving photo background or something i can generate manually from gemini, can send me prompt. also rework the
> siging page (for mac and mobile) with the same professional design.
> Plan and research design it carefully and tell me your idea and design plan before starting to work.
> Must avoid all AI slop templates and design slops.

Process: the `building-client-websites` skill, adapted (the owner is the client; the repo already exists). Its
anti-generic list (`~/.claude/skills/building-client-websites/references/anti-generic.md`) applies.

## 2. What exists now

* **Theme colour** (`public/style.css`, logo `public/logo.svg`): logo gradient `#4C6FF0 → #6A5AE0 → #9A5BD8`; muted stops
  `--c0 #23276A, --c1 #3D45A8, --c2 #5A55C4, --c3 #8B63CF`; accent `--acc #5A55C4` (dark `#8682E0`); dark page `#15171B`,
  tiles `#1C1F24`. Mortarboard ink `#35307A`, light violet `#8C7BF0`. Old name "מעגל" (circle), and the logo is a round "m".
* **Sign-in** (`showLogin()` in `public/app.js`, [ui.md](../ui.md) "Sign-in screen"): a centred column with a blue header card
  ("Moodle+ / הסמסטר שלך, מסודר."), "התחברות עם TAU" button, paste field `moodlemobile://token=…`, "התחברות", then the
  annotated-screenshot guide (`#signinGuide`, `signinSteps()`: 4 steps on a computer, 5 on a phone with the compass step,
  autoplay every 4.6 s with slow zoom, reduced-motion respected), the "Moodle app opened by mistake" note, demo button
  (local only), footer line. Behaviour that must survive the redesign: all of the above plus `SIGNIN_ERR` messages,
  the owner-uid modal, `window.open(..., '_blank')` (not `x-safari-https`, owner reverted that).
  Looks: works, but flat: a stack of grey cards, no atmosphere.
* No landing page exists. Signed-out `/` shows the sign-in.
* Stack: plain HTML/CSS/JS in `public/`, no build step, vendored libs in `public/vendor/`.

## 3. Research so far

### Darkmoon: https://dark-moon.org/ (deep look, Chrome, desktop 1512 wide)
Awwwards Honorable Mention, 28 Oct 2026 (Next.js, WebGL, Three.js). Awwwards' own summary: "a shader-built moon you
glide over on scroll, a live 3D attack-path map in a flat black dashboard, liquid-glass cards, a spatial menu". Palette
`#000000` + `#DCEAF4`.
Feeling: cinematic, precise, quiet-confident.
* **Hero:** full-bleed black space, a huge planet whose rim glows thin electric blue, cutting diagonally across the screen.
  Headline bottom-left, uppercase wide grotesk, 2 lines; a small "+" bullet sub-paragraph; two tiny mono links bottom-right
  ("STAR DARKMOON ↗", "LIVE DEMO ↗"); white pill CTA in the nav.
* **Signature (pinned, scroll-scrubbed, ~4000 px):** a VR headset rises over the planet's rim, turns to face you, an icon
  row lights on its visor ("3D orbital attack-surface map, VR-ready"), the camera pushes into the two lenses, and you land
  **inside the live product UI** (sidebar + 3D node map over the planet), with a guided "Step 4/4" tour card.
* **Persistent backdrop:** the planet horizon stays fixed behind every later section and **re-angles per chapter**
  (rim rotates, crops change), so the long page feels like one continuous flight.
* **Chapter system:** monospace index tag + label pill (`S.04` / `AI AGENTS`) set *inline* before an oversized sentence
  headline ("50 specialists. One orchestrator. Zero manual pivoting."), then a short paragraph at a narrow measure.
* **Animated explanations:** orbit diagrams (tools as round nodes circling the logo), small *live-data* glass cards
  (real-looking rows, mono values, status "sealed ✓"), video cards carousel, FAQ rows with a tiny mono category under each.
* **Type:** Poppins/Google Sans + **Google Sans Code** for all micro labels. Huge centred statement ("Three ways to run
  Darkmoon.") with the final period in the accent blue.
* **Detected tech:** no global gsap/Lenis (bundled in Next chunks), 3 `<canvas>` (WebGL), page ~22,000 px tall.
* **Steal (principles, not pixels):** one continuous world behind the whole scroll; a pinned "fly into the product" moment;
  chapter index tags; live-data mini UI instead of screenshots; restrained palette (black + one cold accent); mono micro-copy.
* **Avoid copying:** the moon/planet, the headset, their copy and layout. Poppins as display (on the slop list anyway).

### Linear: https://linear.app/ (quick look)
Near-black, product UI shown big right under the hero; a flow diagram (Intake → Plan → Build → Review) drawn with thin
lines and arrows. Steal: thin-line diagrams that explain a flow.

### Raycast: https://www.raycast.com/ (quick look)
Hero of diagonal glowing light streaks (brand red) on black; scroll brings the real launcher window up, with a dock of
feature icons under it switching the window's content ("Remember Everything"). Steal: one product window that *changes
content per feature* as you scroll, instead of many screenshots.

### Done 2026-12-15: Mercury, Notion Calendar (Apple's MacBook Pro page and Arc no longer useful); see [research.md](research.md)
Original list:
mercury.com (serene expressive scroll), an apple.com product page (pinned device storytelling), Notion Calendar / Cron,
Arc (arc.net), Structured (structured.app, already in `docs/design/round3/research.md`). Then write
`docs/landing/research.md` with the motion inventory (skill's research protocol, shortened: the owner gave one main reference).

## 4. Draft design idea (to present, not approved)

**Concept line:** *"The semester as one ring of light."* Darkmoon glides over a moon. Moodle+ glides along **a ring**:
the app's old name was מעגל, its logo is a round "m", and Today has a progress ring. One huge luminous arc in the logo's
blue→purple across a deep night (`#0B0C14`-ish, not pure black, tinted toward `--c0`). It is the persistent backdrop that
re-angles per chapter, like Darkmoon's horizon, but it is ours.

**Signature moment (pinned, scroll-scrubbed):** the ring tightens into the **week ring**: seven day-ticks around it, and the
person's classes light up as nodes (Sun 10:00 אינפי …). The camera then pushes *through* the ring's centre into the real
app's Today screen, inside a Mac window that settles into place. This is our version of "fly through the lenses into the product".

**Story chapters** (each: mono tag `פרק 01 · היום` + oversized one-sentence headline + short paragraph + one live mini-UI
built in HTML/CSS with demo data, never invented numbers). Only real features:
1. **היום**: the live "now" card ticking, progress ring filling.
2. **מערכת**: classes drop into the week grid from Moodle; a one-off change (cancelled / moved) flips a card.
3. **שיעורי בית ומבחנים**: deadlines slide toward "now"; the planner drops study sessions into free slots.
4. **חדרי לימוד**: a clock hand sweeps to :00, the room locks in (on-the-hour booking), a friend's booking appears beside it (sharing).
5. **חומרים, הקלטות, זום**: a course's files fan out of a folder, then fold into one zip; Zoom link chips.
6. **חברתי**: chat bubbles, shared summaries.
7. **Claude**: a Claude chat asks "מה להגיש השבוע?" and the answer cites Moodle+; then "add a class" writes into the week ring (the new connector tools).
8. **Mac + iPhone**: the two devices side by side, same data.
Close: a big centred statement (Darkmoon's "Three ways…" moment) with the final mark in the accent, and the sign-in CTA.

**Motion:** level 3 Expressive with one level-4 moment. Lenis smooth scroll + GSAP ScrollTrigger (vendored in
`public/vendor/`, no CDN). The ring: SVG + CSS for the shape; a light WebGL/shader glow only if it stays fast (OGL-size, or
none). Background: optional Gemini/Veo loop video (poster first, lazy, muted, `playsinline`), off with reduced motion.
Tempo: calm-cinematic (700–1200 ms, `power2.inOut`), matching the app's existing spring tokens.

**Type (candidates, to test in Hebrew):** IBM Plex Sans Hebrew (display + body) with IBM Plex Mono for the chapter tags
and micro labels. This mirrors Darkmoon's Sans + Sans Code pairing and avoids Heebo/Assistant/Rubik. Alternative display:
a heavier/wider Hebrew from a commercial foundry (Fontef / AlefAlef), to recommend. Latin "Moodle+" in the same family.

**Palette:** night `#0B0C14`, deep `#23276A`, ring gradient `#4C6FF0 → #6A5AE0 → #9A5BD8`, ice text `#E6E8F5` (Darkmoon's
`#DCEAF4` idea, tinted to our violet), muted `#9EA3BF`. Contrast checked at build time.

**Sign-in redesign (same world):**
* Mac / wide: the ring arc on the dark backdrop; on one side the sign-in panel (TAU button as the white pill, paste field,
  "התחברות"); on the other the guide's annotated screenshots inside a glass device, with numbered steps as chapter-style
  rows (mono numbers). Same steps, same autoplay/zoom logic.
* Phone: full-screen night, the ring's arc cresting at the top like Darkmoon's horizon, the brand, then the TAU pill
  large in thumb reach; the paste field under it; the guide as swipeable step cards (5 steps incl. the compass one).
* Keeps every behaviour listed in section 2. Light mode: decide (proposal: the landing is always dark; sign-in follows the theme, dark by default).

**Avoiding slop:** no pill-with-dot above the headline, no gradient word, no 3 icon cards, no template section order, no
glow blobs/glassmorphism grid (liquid glass only on the live mini-UI cards, as in the app), no "Unlock/Seamless/All-in-one"
copy, no invented numbers/testimonials. Copy in Hebrew, in the app's voice ("הסמסטר שלך, מסודר.").

## 5. Open questions for the owner (ask next session, with the plan)
1. Where it lives: signed-out `/` shows the landing (with "כניסה" → sign-in), and the installed iPhone app / Mac app open
   straight to sign-in? Or a separate `/welcome`?
2. Language: Hebrew only, or Hebrew + English toggle?
3. Motion depth: Expressive (GSAP + SVG, fast everywhere) vs Immersive (a real WebGL ring/shader, heavier on phones)?
4. One build, or 3 quick variations to pick from first (the skill's default)?
5. The video background: use it (owner generates in Gemini) or a code-drawn ring only?

## 6. Gemini (Veo) prompts, draft, to send with the plan

Hero loop (16:9, also make a 9:16 for phones):
> Seamless 8-second loop, cinematic, extremely dark night sky with fine film grain. A single enormous thin ring of light
> arcs across the frame from lower left to upper right, only part of it visible, like the edge of a halo seen up close. The
> ring glows electric blue (#4C6FF0) at one end, blending through indigo (#6A5AE0) to soft violet (#9A5BD8) at the other,
> with a faint atmospheric bloom. Very slow drift: the ring rotates a few degrees, tiny specks of light travel along it like
> distant satellites. Deep navy-black background (#0B0C14), subtle star dust, no planets, no text, no logos, no people, no
> lens flares. Calm, precise, premium, like an Apple keynote opening shot. Static camera, no cuts, loop start = loop end.

Sign-in background (9:16 and 16:9):
> Same world, quieter: the ring's arc rises from the bottom edge like a horizon at dawn, blue-to-violet glow, slow breathing
> light, nearly still. Dark navy-black, fine grain, empty space in the upper two thirds for interface. No text, no objects,
> seamless 8-second loop.

## 7. Next steps
1. Finish the research list (section 3), write `docs/landing/research.md`.
2. Present section 4 + section 5 questions + section 6 prompts to the owner. **Wait for approval.**
3. Then: direction brief, architecture/copy (`docs/landing/architecture.md`), build in `public/` (landing + sign-in),
   reduced-motion and mobile checks, Lighthouse/axe, docs and memory.

## 8. Owner feedback (2026-12-15): "you dont think the ring would be to ai and generic?"

Agreed: a glowing blue→purple ring as a background/video is a common AI-render look (halo/portal/eclipse) and near the
slop list (violet gradients, glow blobs). Darkmoon's moon works because it is a physical, textured object. Proposed instead
(waiting for the owner's pick):
* **"From orbit to your desk"**: hero = the Israeli coastline at night from orbit (city lights trace the shore, blue-violet
  atmosphere grade); the scroll story zooms through scales: orbit = semester → city = week (the **week ring kept only as a
  data diagram**: real classes, thin lines, mono labels) → campus = today → a lit window / laptop = now → the app's Today.
* Owner is generating the video in Veo. New prompts given in chat: (1) hero loop, orbital coastline at night; (2) "the dive",
  one continuous 8 s descent orbit → city → campus → window → laptop, to be scrubbed by scroll; (3) sign-in, campus lawn at
  night. Grade: navy-black shadows #0B0C14, atmosphere #4C6FF0 → #9A5BD8, city lights cool white (no orange).
* The earlier ring prompts in §6 are superseded if the owner picks this.

## 9. Owner (2026-12-15): light mode is the default, dark mode as an option

"can you also turn the design to light mode? the main app is light. also add dark mode tho but the main default one is light".
Proposed (waiting for the owner's yes):
* **Same world by day and by night.** Light = the daytime coast (high-key, airy, edges fade into the app's page `#F4F5F7`);
  dark = the night version of the same shots (city lights on). The theme toggle cross-fades the two videos.
* Light tokens = the app's own: page `#F4F5F7`, panels `#FFFFFF`, ink `#15171C`, ink-2 `#5A606C`; brand indigo
  `#3D45A8` / `#5A55C4` and the logo gradient only in the week-ring diagram, chapter tags, demo cursor, the accent full stop,
  a faint lavender horizon in the video. Primary button: ink pill (inverted in dark). Text over video only on calm areas, with
  a soft page-colour fade behind it.
* Which theme shows: light on first visit; dark if the person chose dark in the app (saved theme); sun/moon toggle in the bar.
  Sign-in follows the app's theme setting.
* Veo: day versions first (prompts given in chat: hero loop, the dive, sign-in, all daytime/high-key); night versions made from
  the day clip's first frame edited to night in Gemini and used as Veo's start frame, so framing matches.
* Next: owner confirms → a still of the hero and the dive moment in both modes → then build.

## 10. Self-review as UX/UI (2026-12-15, owner asked: smooth? professional? missing? too much? AI-looking?)

Verdict: good bones, but too much, three AI risks, and trust was missing. Revised proposal (waiting for the owner's yes):
* **Missing: trust.** The page asks students to paste a Moodle login link. Add: "how sign-in works" (password never reaches
  Moodle+, a thin-line diagram TAU → key → Moodle+), "not an official TAU product" + who built it, a short FAQ (what we see,
  delete my data, cost), and a **"לראות דמו"** button (the app's demo mode) next to "כניסה עם TAU".
* **Too much → cut** to ~7 phone screens: hero, one dive, **one pinned device with 4 chapters** (היום+מערכת; שיעורי בית+מבחנים;
  חדרי לימוד; חומרים·הקלטות·זום) and a progress-line list beside it, a "וגם" strip (חברתי, Claude, Mac app; no icon cards),
  trust, FAQ, closing. One motion system: all demos inside the same frame, one cursor, one easing.
* **AI risks:** (1) a generated TAU campus (students know it) → owner films the real campus; (2) one continuous Veo dive
  orbit→desk (Veo morphs across big scale changes) → split into short shots joined by UI wipes; (3) lavender tint everywhere
  ("AI purple") → natural video grade, brand colour sharp and rare. Option: real satellite imagery (NASA ISS / ESA Sentinel,
  check each image's licence) with a code-driven push, matched day/night.
* **Seamless:** the dive ends on the device and the sign-in starts from the same frame (cross-document View Transitions).
  Phones: no scroll-scrubbed video (choppy on iOS, heavy) → short autoplay; svh/lvh units for pinned sections; native touch
  scroll; Save-Data / reduced motion → stills. Only the active theme's video loads. Demos in the app's own font and tokens;
  the display face for headlines only. Headline: the app's tagline "הסמסטר שלך, מסודר.".
* Next: owner confirms → stills (hero, dive, sign-in; light + dark) → build.

## 11. Final version presented for approval (2026-12-15)

Supersedes §4 and §6 where they differ (ring background dropped; light default). Summary given to the owner:
* Idea "from orbit to your desk"; light default (app tokens), dark = night version of the same footage, sun/moon toggle,
  app's saved theme respected; brand blue→purple sharp and rare; display face for headlines only, app font elsewhere.
* Page (~7 phone screens): hero "הסמסטר שלך, מסודר." + כניסה עם TAU + לראות דמו → the dive (coast → city, week ring as a
  diagram, into the device) → one pinned device with 4 chapters and a progress-line list → "וגם" strip (חברתי, Claude, Mac)
  → how sign-in works (TAU → key → Moodle+, not official TAU, who built it) → FAQ → closing line → sign-in.
* Sign-in continues from the landing's last frame (cross-document View Transitions); Mac split layout, phone full-screen
  with swipeable guide cards; all current behaviour kept.
* Phones: dive plays once (no scroll-scrubbed video); one video per theme loaded; reduced motion / Save-Data → stills.
* Footage: Veo hero loop day+night, Veo dive in 2 short shots, owner films the real TAU campus.
* Next: owner approves → stills (hero, dive, sign-in; light + dark) → build; placeholders until the videos arrive.

## 12. Stills (2026-12-15): approved plan → stills made, waiting for the owner's verdict

Owner approved §11 and asked for stills. Made as real HTML, so they become the build:
* `media/landing-stills/stills.html` (`?scene=hero|dive|signin&theme=light|dark&device=mac|phone`), rendered by
  `render.mjs` (Playwright borrowed from ~/claude-projects/sravivlaw, not a dependency here) to `media/landing-stills/out/`
  (9 PNGs: hero, dive, sign-in on Mac in light+dark; hero light, sign-in light+dark on the phone). `media/` is never deployed.
* Device screens are real app screenshots in demo mode (`capture-app.mjs`, local run, demo student נועם ישראלי).
* Footage areas are drawn stand-ins, captioned "PLACEHOLDER"; the Veo clips / the owner's campus footage replace them.
* Type: IBM Plex Sans Hebrew (display) + IBM Plex Mono (numbers only: times, dates, coordinates); app font in the demos.
* Review fixes made on the way: cartoon campus → defocused; busy city → quiet; bidi of times/dates in the ring; step badge
  side; English micro-labels → Hebrew; coordinates over the sea legible.
* Known before build: the guide's `start` / `paste` pictures show the OLD sign-in screen; reshoot them after the new
  sign-in is built.

## 13. Owner (2026-12-15): no drawn shapes; they generate the photos

"dont use geometric shapes for the city on the signin, ill generate a better photo prompt from gemini so give me all your
prompts". Done: the stills' city and campus stand-ins are plain colour now. **Change:** the sign-in background is no longer a
campus but the end of the dive (city rooftops, soft focus, C1–C4), so no generated "fake TAU". All prompts, file names and
the order are in [prompts.md](prompts.md); files go to `media/landing-footage/`. Minimum to start building: A1, A2, B1, C1, C2.

## 14. First real assets (2026-12-16)

Received from the owner (Gemini/Veo, in `media/landing-footage/`): **A1–A4** (hero day/night, 16:9 + 9:16, 2688×1512 /
1512×2688, framings match exactly) and **A5** (Veo, 720p, 10 s, with an audio track). A5 had a fast zoom in its first
1.5 s (the "cut" the owner saw) and then a calm drift; made `web/hero-day-loop.mp4` from 2–10 s with the last 1.5 s
cross-faded into the start: 6.5 s, 3.9 MB, no audio, seam checked (SSIM 0.97 last vs first frame) + its poster.
The hero stills now use A1–A4; the text fade behind the headline was made stronger (dark mode: the headline sat on the
brightest part of the city). **Still missing:** A6–A8 (videos), B1–B8, C1–C5; next most useful: B1, C1, C2. Ask the owner
for a 1080p export of the videos if Veo offers it (720p is soft on a large screen; the stills stay sharp).

## 15. Rule (owner, 2026-12-16): no drawn scenery

"no awkward low quality geometric renderings?" Agreed rule for the build: every picture of a place (coast, city, rooftops)
is the owner's real photo/video; when one is missing the page shows a plain soft colour, never a drawn landscape. Code draws
only crisp interface: the week-ring diagram (lines, dots, text), device frames around real app screenshots, the chapter
demos from the app's real components, line icons. The old drawn-coast code was removed from the stills.

## 16. Hero built (2026-12-16): `/welcome/`, uncommitted, not deployed

* **Where:** `public/welcome/` (`index.html`, `welcome.css`, `welcome.js`, `media/`). A separate address, so `/` (the app
  and its sign-in) is unchanged. Pointing signed-out visitors here is a later step, once the page is complete.
* **Media:** A1–A4 as WebP (16:9 at 1600/2688, 9:16 at 900/1512, 135–550 KB) and the A5 loop (`hero-day-loop.mp4`, 6.5 s,
  3.9 MB). Only the active theme's picture is fetched (srcsets wait in `data-srcset`); the day loop plays only on wide
  screens, light theme, motion allowed, no Save-Data, and fades in over the still once it plays. Dark and phones: the still
  with a very slow drift. Verified in Chrome (`media/landing-stills/check-welcome.mjs`): Mac light loads the day picture +
  the video (206), dark / phone load only their own picture, the toggle fetches the night picture on press, no console errors.
* **Motion (no libraries yet):** entrance (lines rise from their own mask, then lede, buttons, bar; waits ≤ 900 ms for the
  font), scroll (picture sinks and grows a little, words lift and fade, the bar turns frosted), theme cross-fade 1.1 s.
  `prefers-reduced-motion`: no entrance, drift or scroll effects.
* **Theme:** light by default; dark if `localStorage['mo-theme'] === 'dark'` (the app's key); the toggle saves the same key,
  so the app follows. `theme-color` follows.
* **server.js (local only; Vercel already does these):** a folder's `index.html`, `/welcome` → `/welcome/` redirect, byte
  ranges (Safari needs them for video), `.mp4`/`.jpg` types. **sw.js:** `/welcome/` is never cached by the app's worker.
* **Open:** fonts load from Google Fonts for now (self-hosting needs the owner's OK to download the font files);
  "לראות דמו" and the nav links point at the next section until those exist (a hosted demo is a separate decision: the demo
  only runs locally today); the A5 video is 720p (ask for 1080p). 424 tests pass.

## 17. Real satellite imagery instead of AI footage (2026-12-16)

Owner: "cant you take just live satellite view ... instead of generating ai video?" Google Maps/Earth imagery cannot be
reused as a site background (terms; Earth Studio requires its credits), and no "live" view exists at this detail. Chosen:
**Copernicus Sentinel-2 L2A, 18.02.2026** (S2B tile 36SXA, cloud 0.01 %), read from Microsoft Planetary Computer's public
archive (window reads of B04/B03/B02/B08 at 10 m, 4457×3621 px, ~96 MB), graded in `media/landing-footage/real/grade_full.py`:
* land: light, slightly cool, soft highlight roll-off; sea: found per row as everything west of the first near-infrared-bright
  land (a water index failed on sediment plumes and a detector seam), coloured deep Mediterranean blue → turquoise along the
  real shore, the real plumes kept only as 4 % shading;
* crops: hero 16:9 (4400×2475), phone 9:16 (2000×3556), city 16:9 (1600×900, TAU at 33 % / 46.7 %); an interim dark grade
  (no lights) until the owner's night edit of the real day image;
* credit shown with the hero's coordinates: "Contains modified Copernicus Sentinel data 2026 · 18.02" (Copernicus licence).
The Gemini A1–A4 and the Veo A5 loop are no longer used (kept in `media/landing-footage/`, never deployed); the hero video
was removed: the motion is the slow drift on the real, sharper still.

## 18. The dive built (2026-12-16)

`/welcome/#next`: a 380 vh section with a sticky stage, driven from the scroll by `welcome.js` (no libraries). The real city
is laid out so **the week ring is centred on the real Tel Aviv University campus**; the map zooms in (×1.3), a page-colour
wash rises, the copy (פרק 01 · השבוע שלך, "כל השבוע, במבט אחד.") enters, the ring draws from the top right-to-left, day
ticks and the demo week's six classes pop in (the moved class shows 10:00 → 12:00), today's arc and "עכשיו 20:00", then the
real app (Today, demo data; Mac window or phone) rises over it. Phone: copy on top, ring below with 1.7× larger words, the
phone screen rises. Reduced motion: one still composition, not pinned. Only the active theme's pictures load, when the
dive is within a screen of view. Checked in Chrome at 5 scroll points (Mac light/dark, phone): no errors
(`media/landing-stills/check-dive.mjs`). Next: the pinned device with the 4 chapters.

## 19. Fonts hosted, the 4 chapters, a softer hand-off, and sections 06–09 (2026-12-16)

* **Fonts:** IBM Plex Sans Hebrew 400/500/600 and IBM Plex Mono 400/500, Hebrew + Latin subsets only, downloaded once
  from Google Fonts (owner's OK) into `public/welcome/fonts/` (8 files, 80 KB, OFL) with `fonts.css`; the headline weight is
  preloaded. Checked: the page makes no requests outside its own host; weights render at different widths (real weights).
* **The 4 chapters** share the dive's pinned stage (`.dive` is now 870 vh: 2.8 screens of dive, 4.9 of chapters), so the app
  that rises at the end of the dive glides aside and plays them: היום והשבוע (today → week), הגשות ומבחנים (planner →
  exams), חדרי לימוד (library), חומרים, הקלטות וזום (course page, twice). Each shot is a real screenshot (demo data,
  `media/landing-stills/capture-screens.mjs` → `public/welcome/media/app/`, 24 WebP, 1.1 MB; a visitor loads their own 6)
  with a camera zoom on the part that matters, a cursor and a click pulse (Mac); phones play the same screens in a phone
  frame with one chapter's text and four progress bars. The phone's week uses the מערכת tab (the week grid is for wide
  screens). A class clash was found and fixed: the chapter line's class `bar` was the nav bar's (now `ch-line`).
* **Hand-off from the hero (owner: "the bottom white blur ... turns too sharply"):** the hero no longer fades to page
  colour (which, with the next section fading from page colour, made a white band). The dive now slides 45 vh under the
  hero, the hero's picture fades to transparent through an eased mask, and the city fades up only once the page moves
  (no double exposure at rest). The dive's wash starts nearly clear.
* **06 וגם** (three editorial rows: חברתי, Claude, Mac app), **07 איך מתחברים** (a thin-line diagram את/ה → TAU Moodle →
  Moodle+ that draws itself, three steps, two facts; hidden diagram on phones), **08 שאלות** (5 answers from how the app works
  today), **closing** ("השבוע הבא כבר מסודר." with the accent full stop) and a **footer** (not official TAU, the Copernicus
  credit, links). Each block rises in once; reduced motion shows them still. Nav: מה יש בפנים · איך מתחברים · שאלות.
* **Found on the way (not fixed):** in the app, a signed-out visitor who changes the `#/…` part of the address gets the
  "משהו לא הסתדר … reading 'connection'" error page instead of the sign-in.
* **Open:** a "who built it" line (owner's words), a hosted demo for "לראות דמו", the night edit of the real hero, the
  sign-in redesign (next), pointing signed-out `/` here. 424 tests pass; all Chrome checks clean.

## 20. The sign-in redesigned (2026-12-16; uncommitted, not deployed)

`showLogin()` in `public/app.js` + the "sign-in, 2026-12-16" block in `public/style.css` (`.si2`, `.si-*`):
* the real city (the landing's `city-*.webp`, day/night by theme) softly out of focus behind everything (CSS background, so
  only the active theme's picture loads); a top row with the logo (→ `/welcome/`) and "מה זה Moodle+?";
* one panel: "כניסה" (IBM Plex Sans Hebrew, `fonts.css` now linked from the app's `index.html`), one line on the password,
  the TAU button as the main pill, "העתקת את הקישור? מדביקים כאן" with the field and "התחברות" side by side (stacked under
  381 px), the error line, the local-only demo button, and a trust line with "איך זה עובד" → `/welcome/#trust`;
* the guide beside the panel (wide) or under it (phone): same steps and logic (`signinSteps`, `guideGo`, autoplay,
  reduced motion), numbered 01–05, only the active step's detail shown, the phone picture in a glass frame.
* **Unchanged:** every id, form name and action (`launchLink`, `data-form="signin"`, `#signinToken`, `#signinErr`,
  `guideStep`, `guideToggle`, `demo`), the error messages, `window.open` for TAU. Checked in Chrome (Mac light/dark, phone
  light/dark, 320 px): a wrong link shows the app's own message and the button comes back; the guide plays.
* **Guide pictures re-shot** on the new sign-in: `public/guide/start.webp` and `paste.webp` (390 px phone, scaled to
  592×1226, the demo button removed, red ellipse like the originals); their zoom points updated (`50% 37%`, `24% 53%`).
  The other three (`compass`, `press`, `copy`) are the owner's own phone screenshots and stay.
* **Two pre-existing bugs fixed on the way:** the Mac sidebar, set `hidden` on the sign-in, still showed (mac.css gave it
  `display: flex`), covering ~200 px of the page's start edge (also under the old sign-in): `#sb[hidden] { display: none }`.
  And the new layout first overflowed narrow phones: the column now never exceeds the screen.
* Waiting: the owner's campus photo (would replace the blurred city), deploying.

## 21. Hand-off simplified (owner, 2026-12-16): "maybe dont turn it clear without the fade and just scroll and keep the fade"

The §19 version (dive sliding under a transparent hero, city opacity following the scroll) felt unstable: the picture
thinned out, showed white, and came back. Now it is plain scrolling: the hero ends in a long eased fade into the page colour
(no mask, no overlap; phone keeps its solid text area), and the dive starts with its own soft top fade that clears once,
early in the dive (`.dive-top`, `1 - seg(p, 0, 0.14)`); no scroll-linked opacity on the pictures. Checked as a strip of
frames every 0.2 screen, light + dark (`media/landing-stills/check-handoff.mjs`): one direction, no flicker.

## 22. One world, one camera, smoothed scroll (2026-12-16)

Owner: the scroll to the second section "still feels awkward ... think of a professional way ... smooth, blending and
seamless". Cause: two different pictures (the wide coast, the closer city) and a hand-off between them, however faded.
Now (`welcome.js` §camera, `.world` in `welcome.css`):
* **One world:** a single fixed layer behind the hero and the dive holds the real hero image (day/night). The dive has no
  picture of its own; the sections after the chapters (solid page colour, z-index 2) slide over it with a 45 vh soft edge.
* **One camera move:** from the top of the page to 42 % into the dive, the camera zooms evenly (log scale) 1 → 2.6× (Mac) /
  3× (phone) while Tel Aviv University glides on a straight line to where the ring is drawn; the picture is clamped to
  always cover the screen. Campus position in the images: wide (0.5056, 0.4198), tall (0.5204, 0.4258). A page-colour wash
  over the world rises for the ring and the chapters. Reduced motion: no zoom, the ring at the campus where it is.
* **Sharp at depth:** the first paint uses the 1600/2688 (900/1512 tall) image; after load the full 4400 (2000 tall) one is
  decoded and swapped in (`upgradeWorld`, skipped with Save-Data). Day 4400 is 1.3 MB.
* **Smoothed scroll for the effects only:** every effect reads `sy`, which glides toward `scrollY` (≈16 % per 60 Hz frame,
  time-based), so a mouse wheel's jumps become one motion; the page itself scrolls natively (no scroll-jacking).
* Also this round (owner): the hero headline is now "הסמסטר שלך / בצורה נוחה יותר" (title tag too), and 06's heading
  "עוד בפנים:". The longer line was clipped by the entrance mask: the copy box widened, the step indent 1.1em (none on
  phones), phone size clamp(36px, 12.6vw, 56px); measured to fit at 1440/1280/1024/390/320 (`check-head.mjs`).
Checked: hand-off strip every 0.2 screen (light, dark), ring/chapters/rest at Mac light/dark and phone, no errors.
