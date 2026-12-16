# Direction C: "תצפית" (Overview), dashboard of panels, Revolut × Flighty

Full spec: [research §5 C](../research.md#c-תצפית-overview-dashboard-of-panels-revolut--flighty) + shared specs §4a–4f. Rules: [architecture](../architecture.md).

**Concept line:** *"Your semester's flight board."* A bento grid of rich, dense panels on the Wallet wallpaper; numbers big, colour in the data, one satin hero per view.
**Why (client words):** "denser desktop panels, keep the gradients" (discovery) + round 3's Revolut cards and Flighty "smart and compact organization without feeling overwhelming".
**Target feeling:** rich · glanceable · confident.

**Levers**
- Sidebar: flush translucent (blur 20 over the wallpaper), 208px, rows 30px with glyphs in the tab skin colour, larger satin mini-card (208×96) with digit-roll countdown.
- Today: wallpaper top 320px; 12-col bento, gap 12, radius 14: satin hero "עכשיו/הבא" (6 cols × 200px, Revolut balance treatment: hours big, minutes small) + "הגשות" Flighty board (6 cols); row 2: "השבוע" mini week (dot-stacks + planned-vs-done curve) · "מבחן הבא" prep ring · "הודעות".
- Week: KPI strip (4 compact panels, 52px) + **7 day cards side by side** (RTL, radius 14), each a track with hour ticks, class blocks, dashed sessions; today's card has the satin header; Shabbat slim.
- Panels: every group a card (tile bg, hairline, radius 14, header + "הכול ‹"); colour lives in data (progress tails, coloured times, ember exam chips). Must stay desktop-dense: 32–44px rows, 13px body; no phone-size tiles.
- Motion: richest of the three: panel stagger on enter (24ms, max 6), digit rolls, hover lift (−1px + shadow, 150ms), hero cross-fade now/next.

**Signature moment:** the week curve: a Flighty-style planned-vs-done study-hours curve in "השבוע" with a dot on now; hovering a day lifts that day's card on the Week board.
**Reduced motion:** no stagger, no lift, numbers swap.
**Deliberately avoiding:** hairline-grid density, command-line feel, glass on glass, more than one satin hero per screen. Risk to watch: drifting back to "mobile tiles"; keep panels compact.
