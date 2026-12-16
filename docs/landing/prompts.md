# Landing page: every image and video prompt (2026-12-15)

**Update 2026-12-16:** the hero and the city now use real Copernicus Sentinel-2 imagery ([plan.md](plan.md) §17), so A1–A8
and B1–B8 are no longer needed. Still useful: **the night edit of the real hero** (attach
`media/landing-footage/real/hero-day.png` and `tall-day.png` to the night-edit prompt below) and the sign-in background
(C1–C4, or better: a real photo from a high floor on campus, blurred).

Back to [plan](plan.md). The owner generates these in Gemini (images) and Veo (video) and drops the files in
`media/landing-footage/` (never deployed). I compress them for the web (AVIF/WebP posters, H.264/WebM video) and wire them in.

**Order:** make the **day images first** (A1, B1, C1, D1). Each day image is then (1) the poster, (2) the source of its night
twin (the night-edit prompt), and (3) Veo's start frame, so day/night and image/video all match exactly.

**Settings:** highest resolution offered; no text; export PNG (images) / MP4 (video). Veo clips 8 s.
Name files exactly as below (e.g. `A1-hero-day-16x9.png`).

## Style block (paste at the end of every image and video prompt)

> Photorealistic, like real aerial cinematography or a real photograph, natural light, true-to-life colours, soft contrast,
> subtle film grain. Cool palette: Mediterranean blues, pale whites and soft greys; a faint lavender tint only in the
> atmospheric haze. No text, no letters, no signs, no logos, no watermarks, no people's faces, no lens flares, no HDR look,
> no oversaturation, no tilt-shift miniature effect, no fantasy elements.

## Night-edit prompt (Gemini image edit; attach the day image)

> Turn this exact image into the same scene at night. Keep the framing, camera angle, coastline, streets and every shape
> identical; change only the light. Deep navy-black sky and sea (#0B0C14), the city lit by thousands of small lights in
> cool white with a faint lavender tint (no orange or yellow sodium glow), a thin blue-to-violet glow of atmosphere at the
> horizon, quiet and calm. + style block

---

## A. Hero: the coast from orbit (landing, first screen)

Text sits on the **right** (Hebrew), so the sea is on the left and the land's right side stays calm.

**A1 · image, day, 16:9** `A1-hero-day-16x9.png`
> Orbital view looking straight down at the eastern Mediterranean coastline in clear daylight. The shoreline runs from top
> to bottom slightly left of centre, gently curving; deep clear blue sea fills the left third, a pale sandy beach line, then
> land on the right: a large coastal city as a soft pale grey cluster near the shore, fading into light green-grey fields
> further inland. A few thin wisps of white cloud over the sea. The top edge of the frame fades into a bright, very light
> grey-white haze. The right half and the lower right are calm and uncluttered. + style block

**A2 · image, day, 9:16** `A2-hero-day-9x16.png`
> Same as A1, vertical: the coastline runs top to bottom through the left third, sea on the left, land on the right; the
> lower half is calm, pale land and haze with no strong detail (space for text). + style block

**A3, A4 · night** `A3-hero-night-16x9.png`, `A4-hero-night-9x16.png` (written out 2026-12-16).
Recommended, Gemini edit with A1 / A2 attached:
> Turn this exact image into the same orbital view at night. Keep the framing, camera angle, the curve of the coastline,
> the clouds and every shape exactly where they are; change only the light. The sea becomes deep navy-black (#0B0C14),
> almost without detail. Along the shore, the large coastal city glows as a dense cluster of thousands of tiny lights in cool
> white with a faint lavender tint, thinning into scattered points and thin lit roads further inland; no orange or yellow
> sodium glow. The haze at the top edge becomes a thin band of atmosphere glowing deep blue fading to soft violet. The clouds
> are barely visible, faintly lit from the city below. Quiet, calm, premium. Photorealistic, like a real photograph taken from
> the International Space Station at night, subtle film grain, no text, no labels, no logos, no lens flares, no stars in front
> of the planet.
A4 adds: "Keep the lower half dark and calm, with only a few faint lights, so text can sit there."

Fallback, text only (if the edit moves the coastline):
> Orbital view at night looking straight down at the eastern Mediterranean coastline. The shoreline runs from top to bottom
> slightly left of centre, gently curving. The sea on the left is deep navy-black (#0B0C14) with almost no detail. On the
> right, a large coastal city right on the shore glows as a dense cluster of thousands of tiny lights in cool white with a
> faint lavender tint, thinning into scattered points and thin lit roads further inland, then darkness. Along the top edge, a
> thin band of atmosphere glows deep blue fading to soft violet. A few faint wisps of cloud over the sea, barely lit. The right
> half and the lower right are dark and calm, with few lights. Photorealistic, like a real photograph from the International
> Space Station at night, subtle film grain, true-to-life, no orange or yellow sodium glow, no text, no labels, no logos, no
> lens flares, no stars in front of the planet, no HDR look.
A4 (9:16): the same, vertical: coastline through the left third, the glow along the top edge, the lower half dark and calm.

**A5 · video, day, 16:9** `A5-hero-day-16x9.mp4`: Veo, **start frame A1** (and **end frame A1** where Veo offers
first + last frame, e.g. Flow's Frames to Video). Revised 2026-12-16: the first version ("seamless loop… last frame matches
the first") made Veo cut mid-clip and the ends did not match, so the word "loop" is gone; **looping is done in post**
(ffmpeg: trim to the clean part, cross-fade the end into the start; 4 clean seconds are enough).
> A single continuous shot, one take, with no cuts, no transitions and no scene changes. The camera stays above this exact
> view the whole time, drifting forward only very slightly. Thin clouds over the sea move slowly from left to right and the
> light on the water shimmers faintly. The coastline, the city and the framing stay the same from the first second to the
> last. Nothing new appears. Slow, calm, steady, like a real satellite camera. Photorealistic, natural light, true-to-life
> colours, subtle film grain, no text, no logos, no lens flares.

Negative prompt (if offered): `cut, transition, scene change, jump, zoom, camera shake, rotation, morphing, warping, text, logo`

**A6 (9:16, start/end A2), A7 (night 16:9, start/end A3), A8 (night 9:16, start/end A4)**: the same prompt; for night add:
> The city lights twinkle very slightly; the atmosphere glow at the top breathes softly.

## B. The dive (scroll story): coast → city → rooftops

Two **short** shots, not one long one: Veo distorts across big changes of scale. The page joins them with its own wipes.

**B1 · image, day, 16:9** `B1-city-day-16x9.png` (also the backdrop behind the week ring, and the phone's still)
> Aerial photograph looking straight down at a dense Mediterranean coastal city in soft morning light, from about 1,500
> metres. Pale stone and white rooftops, a grid of streets at a slight diagonal, a few green parks and tree-lined avenues,
> the edge of the sea just visible in the far left corner. Even, gentle light, no strong shadows; the middle-left of the
> frame is a calm, evenly textured area of rooftops (a diagram will be drawn on top). + style block

**B2 · image, day, 9:16** `B2-city-day-9x16.png`: B1 vertical, calm centre.
**B3, B4 · night**: the night-edit prompt on B1 and B2.

**B5 · video, day, 16:9** `B5-dive-coast-to-city-day.mp4`: Veo, **start frame A1**:
> One smooth continuous descent, no cuts: starting from this orbital view, the camera slowly moves down toward the large
> coastal city by the shore until the city fills the frame, seen straight down from about 1,500 metres. Steady, drone-like,
> no rotation, no warping. + style block

**B6 · video, day, 16:9** `B6-dive-city-to-rooftops-day.mp4`: Veo, **start frame B1**:
> One smooth continuous descent, no cuts: from this view straight down over the city, the camera slowly lowers toward the
> rooftops until a few pale rooftops, a quiet street and treetops fill the frame, soft morning light. Steady, no rotation,
> no warping, buildings keep their shapes. + style block

**B7, B8 · night versions** of B5 and B6: same prompts, start frames A3 and B3. Phones get **no dive video** (B2/B4 stills
instead), so only 16:9.

## C. Sign-in background: the end of the dive (rooftops, soft focus)

Replaces the campus shot: same world as the landing, nothing for students to spot as "not our campus".

**C1 · image, day, 16:9** `C1-signin-day-16x9.png`
> View from a high window over quiet Mediterranean city rooftops in early morning, the camera focused on nothing in
> particular so the whole scene is softly out of focus (shallow depth of field, gentle bokeh): pale rooftops and treetops
> in the lower third, a very light, almost white sky filling the upper two thirds with a faint lavender tint near the horizon.
> Calm, airy, lots of empty space. + style block

**C2 · image, day, 9:16** `C2-signin-day-9x16.png`: C1 vertical: rooftops only in the bottom fifth, the rest soft sky.
**C3, C4 · night**: the night-edit prompt on C1 and C2 (lit windows become soft bokeh points).

**C5 · video (optional), day, 16:9** `C5-signin-day-16x9.mp4`: Veo, start (and end) frame C1; looped in post like A5:
> A single continuous shot, one take, no cuts or transitions. The camera does not move. Almost nothing changes: the soft light
> breathes very slightly and a few out-of-focus leaves sway at the bottom edge. The framing stays the same from the first
> second to the last. + style block

## D. Not needed from Gemini

* **The week ring, the chapter demos, the device frames:** drawn in code with real app screens (demo data).
* **WhatsApp / social preview image (1200×630):** composed in code from A1 + the headline, once A1 exists.
* **TAU campus footage:** dropped (C replaces it).

## Checklist

| # | Kind | Day | Night | Ratio |
|---|---|---|---|---|
| A | Hero coast | A1 image, A5 video | A3 image, A7 video | 16:9 |
| A | Hero coast (phone) | A2 image, A6 video | A4 image, A8 video | 9:16 |
| B | City backdrop / phone dive | B1, B2 images | B3, B4 images | 16:9, 9:16 |
| B | Dive videos (Mac only) | B5, B6 | B7, B8 | 16:9 |
| C | Sign-in | C1, C2 images (C5 video, optional) | C3, C4 images | 16:9, 9:16 |

Minimum to start building: **A1, A2, B1, C1, C2** (day). Everything else can follow.
