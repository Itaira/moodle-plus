# Direction B: "דיוק" (Precision), pro-tool, Linear-dense

Full spec: [research §5 B](../research.md#b-דיוק-precision-pro-tool-linear-dense) + shared specs §4a–4f. Rules: [architecture](../architecture.md).

**Concept line:** *"Linear for your semester."* One inset pane on a darker frame, keyboard-first, everything visible at once; gradients become light (edge glows, gradient borders) instead of fills.
**Why (client words):** "smart" and "not with a mobile feel"; round 3's "pro tool feel" (Linear) that the client asked for, taken to the desktop.
**Target feeling:** precise · fast · in control.

**Levers**
- Sidebar: flush, no glass, on the frame colour; Linear rows (28px, radius 8; selected = 5% ink + `--acc-ink` label + 2px `--acc` bar at the inline-start edge); collapsible "קורסים" section with colour dots + open-task counts; hairline mini-card with a course-colour edge glow.
- Content: one inset pane (8px from frame, radius 10, hairline + Linear ring); the pane header (44px) is the toolbar: breadcrumbs, view switch, filter chips.
- Today: 72px **satin "now strip"** (the only satin), then three equal hairline-separated columns of 32px rows: היום (rows with 3px duration bar) · הגשות (Flighty countdown in colour) · מבחנים (prep progress tail). No scrolling at 1280×800.
- Week: tight grid (hour 40px, radius 4 blocks, 12px type) + **docked inspector 32%** (empty state = week stats); keyboard selection ring moves with arrows.
- Panels: hairline sections, gradient border only on the focused section.
- Motion: flat and fast, 100–180ms ease-out-quint; hover in 0ms / out 150ms; only the sidebar bar springs.

**Signature moment:** ⌘K palette with Hebrew fuzzy search: type "פנוי" → this week's free slots; ↩ shows the most urgent task for that slot and highlights the slot in the grid. (No new API: it only reads the plan; planning a session must use existing endpoints or stay a highlight.)
**Reduced motion:** palette and inspector appear without movement.
**Deliberately avoiding:** big hero cards, wallpaper washes, decorative blur, anything over 200ms, the phone's playfulness. Risk to watch: feeling cold next to the Wallet phone; keep the satin strip and glows warm.
