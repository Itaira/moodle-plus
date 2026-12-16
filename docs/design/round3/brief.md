# Design brief: round 3 (2026-11-05)

Back to [main](../../main.md) · previous: [round 2 brief](../round2/brief.md) (three Apple-native variations: rejected as "to simple").
Research: [visual specs from Revolut, Structured, Linear, Flighty + 3 combination directions](research.md).

## The client in their own words (verbatim)
> "I still dont like it, its to simple, give me design options from various existing movile app designs and ill select and explain exactly what i want"

After a menu of 12 real apps:
> "1 for the dark glossy gradients cards (but also add light mode with glossy gradient cards) and smooth animations,
> 6 for the timeline with combinations of linear subtle gradients, light glows and precise typography for a pro tool feel.
> Also i like flighty for the data and information smart and compact organization without feeling overwhelming"

## What that means (the recipe)
| Ingredient | From | Must show up as |
|---|---|---|
| **Glossy gradient cards**, dark **and** light mode | **Revolut** | Hero/summary cards with rich gradients, specular gloss, depth; a light-mode equivalent that is still glossy (not flat white) |
| **Smooth animations** | Revolut | Fluid card transitions, number animations, spring-y interactions |
| **Timeline** | **Structured** | The day as a vertical timeline with an icon bubble per item, duration-aware |
| **Subtle linear gradients, light glows, precise typography: "pro tool feel"** | **Linear** | Hairline borders with gradient light, soft glows on the active item, crisp tight type, tabular numerals |
| **Smart, compact data without overwhelm** | **Flighty** | Dense-but-calm information hierarchy: the key number big, details small and aligned, live status, smart summaries |
| **Liquid-glass floating tab pill** | kept from earlier rounds (*assumption: still wanted*) | translucent, floating, draggable indicator |

**Feeling words:** premium · glossy · smooth · pro · smart · compact-but-calm.
**Not:** plain/flat Apple-native lists (round 2 "to simple"), round 1's TAU look, crowded label soup.

## Unchanged decisions
Mobile first (iPhone), Hebrew RTL, light + dark (both must be glossy), iOS-native-quality motion (springs), zoom disabled (client request),
same data/API, vanilla JS PWA, all features keep working.

## Decision (2026-11-05)
Client tried the three round-3 variations on their iPhone and picked **A "ארנק" (Wallet)**, verbatim:
> "I like A but a few changes: make the navbar blurred liquid glass and flat (not popping out), make the cards a little less glossy
> and not metally and make the colors a little softer and blend more naturally"

Applied in the full build (phase 7): flat blurred-glass tab bar (no shadow/bevel/pop), satin cards (no hard specular, no metal
sheen; the "relight" swipe becomes a soft colour blend), softer analogous gradients that melt into the page. Variations B and C
stay in `variants/r3-b`, `variants/r3-c` for reference.

## Shipped (2026-11-05)
Client approved on iPhone ("deploy"). Promoted `variants/r3-a/public` → `public/` (previous UI backed up in the session scratchpad),
fixed a ≤359px Settings overflow (study-hours times wrap). Checks before deploy: axe on 7 screens × light/dark × 390/1440 (only
the client-requested `meta-viewport`), no overflow at 320/390/1440, consoles clean, 31/31 unit tests; builder's 85-state screenshot
pass and 190 gradient-text contrast samples ≥4.5:1. Live files verified identical to the tested build. Not tested on a physical iPhone
by us (the client tried the LAN preview).
