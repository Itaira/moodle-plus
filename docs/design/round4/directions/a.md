# Direction A: "זכוכית" (Glass), Calendar-native

Full spec: [research §5 A](../research.md#a-זכוכית-glass-calendar-native) + shared specs §4a–4f. Rules: [architecture](../architecture.md).

**Concept line:** *"A Mac calendar that happens to be gorgeous."* Tahoe glass floating over the tab's gradient wallpaper; few boxes, lots of canvas.
**Why (client words):** "feels the same with gradient modern and smart design just not with a mobile feel": the phone's satin deck
and wallpaper survive intact, but the chrome becomes native macOS glass (sidebar, toolbar capsules, popovers).
**Target feeling:** airy · native · luminous.

**Levers**
- Sidebar: floating glass pane (inset 8px, radius 18, `--sb-inset` variable → 0 for edge-to-edge), solid `--acc` selection with white label; satin mini-card. Rail at 900–1099.
- Toolbar: grouped glass capsules (36px) per research §5A.
- Today: wallpaper of the current/next item's skin; row of **three satin cards** (now/next class 1.4fr · next deadline · next exam), then day timeline (60%) + deadlines/news rows (40%) separated by whitespace, not panels.
- Week: borderless canvas grid (hairlines only), exam = satin block, free time green-washed with hover offer, glass hover popover, glass inspector from the left edge.
- Panels: almost none; whitespace + 11–12px headers group content.
- Type: system Hebrew; numerals tabular, countdowns 20–40/650.
- Motion: soft spatial (popover scale-from-block 140ms, inspector glide 240ms expo, wallpaper cross-fade 400ms, pill 220ms).

**Signature moment:** the wallpaper follows attention: hovering/selecting an item cross-fades the window wallpaper to its skin, refracted through the floating sidebar.
**Reduced motion:** wallpaper switches instantly; popovers/inspector fade only.
**Deliberately avoiding:** boxes inside boxes, dense tables, visible keyboard-first chrome, glass on top of glass.
