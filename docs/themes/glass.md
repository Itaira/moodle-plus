# סגול זכוכית (glass): the purple theme under liquid glass

Owner, 2026-12-06: "add another theme which would be the same as the purple one but add a heavy semi transparent
background blurring liquid glass design to it like Apple (make sure it doesn't pop out and looks kinda flat). only for
me now", then "make a purple-blue gradient blurry mix… with the semi transparent liquid glass".

**Who sees it:** everyone, **permanently** (owner 2026-12-09: "make the glass a permanent theme, call it סגול זכוכית and put
it under סגול"). Settings → מראה lists it second, right under סגול, with no limited-time tag (the `glass` row in `PALETTES`
has no end date). History: owner-only on 2026-12-06, the same day for everyone as a limited-time theme until 12.12 (then
named זכוכית).
**Where the look lives:** `public/themes.css`, part B, scoped by `html[data-palette="glass"]`; `index.html` applies it
before first paint like the other palettes. Works in light and dark (it doesn't fix the mode).

## The look
Owner, same day, after the first still: "background should be whiter, the theme and color should come from the cards
themselves". So:
* **Wallpaper:** near-white (`#F7F7FC`; dark: `#0E0E16`) with four very faint purple and blue blobs (`--gl-wall`,
  12–16%). On 2026-12-10 all five glasses were made whiter (`#FAFAFD`, 8–11%, deployed); the owner then asked to "return
  the purple glass to how it was before", so סגול זכוכית is back to these values and only the other colours keep the whiter ones, on a fixed `html::before` with `filter: blur(28px)`. The purple theme's top wash (`.wall > i`) is hidden and
  `body` is transparent.
* **The purple cards** (`.gloss`: the deck, the sheet's header; and the stat cards) carry the colour: purple-to-blue
  tinted glass (`--gl-card`, 135°, about 80% → 74% opaque; dark 70% → 64%), blurred.
* **Every other surface** (tiles, settings groups, sheet lists, circles, search, banners, Mac panels and sidebar) is
  pale lavender-to-blue glass (`--gl-bg`), `backdrop-filter: blur(32px) saturate(165%)`, a 1px lavender rim and a
  faint 1px light line along the top. No drop shadows, no bevel, no glare (`--tile-ring`, `--card-shadow` are off), so
  it stays flat.
* The gradients live only in `--gl-bg` / `--gl-card`, used by this theme's own rules. `--tile-bg`, `--qa-bg` and
  `--card-deep` stay plain translucent colours because other rules mix them (`color-mix`, rings, text colour), which a
  gradient would break.
* **Sheets and pop-ups:** heavier glass (`blur(44px)`), the page behind dimmed less.
* **Lists:** cards that repeat many times (`.card`, course cards, quiz cards) are translucent with the rim but no
  blur of their own, so long lists still scroll smoothly on an iPhone.
* Reduce Transparency (iOS/macOS setting) turns it into solid cards.
* **Dark mode panels are neutral** (owner 2026-12-09: "on dark mode change the non main cards (panels) to be non-purple and
  either grey or white liquid glass… you can decide"). Chosen: grey glass, i.e. white at 5–8.5% over the blur
  (`--gl-bg`, `--tile-bg`, `--qa-bg`), a white 10% rim and 9% top line, less saturation in the blur (115–120%, so the
  purple wallpaper doesn't tint through), and neutral sheets (`rgb(24 24 28 / .8)`). Solid white glass would glare in dark
  mode and fight the text. The purple-blue stays in the main cards (`.gloss`, `.stat`, course banners) and the faint
  wallpaper. Light mode is unchanged. Checked locally (demo, Today + Settings, dark).
* **Course banners** (קורסים, התקדמות, ללמוד: `.crs`, `.crs-hero`, `.pg-crs`, `.pg-cover`, `.lrn-cover`): owner 2026-12-09,
  "make the courses and progress cards fit the current chosen theme, they stay solid color". Their `.crs-ban` is now the
  same tinted glass as the purple cards (`--gl-card`) under each course's line-art pattern, instead of solid `--crs-pu`;
  the progress/study covers drop their coloured drop shadow for the rim. Shared with פרדס, where the course cards take
  the green skin's `--gl-card` like its Today cards. Checked locally (demo, iPhone width, light + dark, both themes).

## Status
2026-12-06: built; two stills shown (light + dark, Today, iPhone width): the first had a strong purple-blue wallpaper; the owner asked for a whiter background with the colour in the cards, which is the current version. Deployed by the owner 2026-12-06.

# The other colours under glass (part D)

Owner, 2026-12-10: "add another theme for each color - like the new purple glass theme, add each color's glass version,
exactly the same as the purple glass in varying color themes". So every colour theme has a glass twin, listed right under
it in Settings → מראה, permanent, for everyone: **כתום זכוכית** (`orange-glass`), **כחול ים זכוכית** (`sea-glass`),
**ירוק יער זכוכית** (`forest-glass`), **אפרסק זכוכית** (`peach-glass`).

* **How it is wired:** the saved key is `<colour>-glass`. `applyPalette` (and `index.html` before the first paint) splits
  it: `data-palette="<colour>"`, so the accent, chips and every other rule of that colour theme apply unchanged, plus
  `data-glass`, which part B's shared glass rules now also match (`:is([data-palette="glass"], [data-glass])`). No glass rule is copied.
* **Colours:** part D of `public/themes.css` restates סגול זכוכית's variables once (light, dark, Reduce Transparency) in terms
  of a few RGB triplets each colour sets: `--gh1` → `--gh2` the cards' two hues (purple → blue on סגול זכוכית), `--gp1`/
  `--gp2` their pale tints for the panels, `--gk` the hairline ink, `--gwl`/`--gwd` the light/dark wallpaper base,
  `--gd1`/`--gd2` the cards in dark. Each glass shifts its hue the way purple → blue does: orange → red-orange, sea blue →
  teal, forest green → teal green, peach → rose. The orange card hue is a little deeper than כתום Moodle's so white text
  stays readable through the glass. Dark mode panels are the same neutral grey glass.
* **Wallpaper (light):** 8–11% haze on a near-white base (owner 2026-12-10, "a little more white"). כחול/ירוק/כתום as in
  `--gwl`; **אפרסק זכוכית** whiter still (owner, same day: "make the peach glass background whiter"): base `254 253 252`
  and half the haze (4–6%), set in its own rule; its dark mode keeps the shared wallpaper. Deployed by the owner 2026-12-10.
* **Swatches:** a two-hue gradient with the white ring, like סגול זכוכית's (`GLASS_SW` in `app.js`).
* 2026-12-10: built; checked locally (demo, Today, phone width, all five glasses side by side, light + dark); tests pass. Deployed by the owner 2026-12-10 (live files verified).

# פרדס (grove): removed 2026-12-10

A green-and-tangerine glass (2026-12-06, owner: "another theme like glass with green-orange colors"), for everyone as a
limited-time theme until 12.12. The owner removed it early on 2026-12-10 ("remove the time limited themes"; deployed the same day), with
נתונים: its `PALETTES` row, `index.html`'s first-paint key and `public/themes.css` part C are gone, and part B's shared
selectors no longer name it. Whoever still had it is back on סגול (`applyPalette`).
