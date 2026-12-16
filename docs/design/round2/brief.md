# Design brief: round 2 (2026-11-05)

Back to [main](../../main.md) · round 1: [brief](../brief.md) · process: building-client-websites (adapted for an app).
Round-2 research (10 references, iOS 26 anatomy, Safari motion, Hebrew type, 3 directions): [research/inspiration.md](research/inspiration.md).

## Why a round 2
Round 1 shipped direction A "טבעות" (TAU rings, Miriam Libre). The client then asked for a "modern" pass, reverted it,
and asked for three fresh mobile-first designs.

## The client in their own words (verbatim)
> "i dont like the design, use /client-frontend-design skill again and offer me 3 design (mainly focused on mobile) - they need to be
> modern, slick, smooth resembling apple - clean and smooth. Make sure to use the skill and not be AI generic."

Earlier feedback that still applies:
> "it feels to crowded and the hebrew font feels a little oldschool, make it look more modern, slick and clean."
> (nav) "a modern liquid glass glossy semi-transparent floating pill with small sliding animation like on instagram"
> "make the navbar more transparent and liquid glass" · "the sliding pill slidable"

Original purpose (unchanged): timetable with time, lecturer and location; daily homework plan; study plan; summaries &
materials; news alerts, "in a comfortable way".

**Feeling words:** modern · slick · smooth · clean · Apple-like (+ uncrowded).

## Decisions (Round B, 2026-11-05)
| Question | Answer |
|---|---|
| What bothers you in the current design | **Everything listed:** too crowded · typography · colours · shapes & layout |
| Motion | **iOS-native & refined:** springs, smooth tab/page transitions, sheets sliding up, large titles that collapse on scroll |
| EE / TAU flavour | **Drop it.** Pure Apple-clean; no circuit/resistor motifs, no TAU palette or ●●● |
| Keep from current | **Only the liquid-glass tab bar** (floating, see-through, draggable sliding pill). Ring clock, course dots, TAU colours are NOT required |
| Device focus | **Mobile first** (iPhone, installed to the home screen); desktop must still work but is secondary |
| Language | Hebrew only, RTL (unchanged) |
| Theme | Light + dark with toggle (unchanged) |
| Zoom | Stays disabled (client's earlier request) |
| Stack | Same vanilla JS PWA, no build step; all data/API unchanged (my call, as in round 1) |

## Must-haves
* Answers *now / next / due* instantly; **much less on screen at once** (progressive disclosure: details on tap, in sheets).
* Class info still includes time, lecturer and location (on the class's detail, not necessarily in every row).
* Every existing feature keeps working (homework plan, exams, materials + in-app file viewer, news, settings, sign-in).
* 44pt tap targets, both themes AA, reduced-motion fallbacks.

## Avoid
* Anything from round 1's visual language: TAU cyan/blue-black palette, rings as decoration, ●●●, resistor markers, Miriam Libre / Frank Ruhl.
* Generic AI tells (anti-generic.md): gradient blobs, glassmorphism *cards* everywhere (glass is for the bars only, as in iOS 26), emoji icons, uniform card grids.
* Crowding: more than one line of secondary text per row; label soup.

## Assumptions (marked)
* *Assumption:* "resembling Apple" means iOS 26 app conventions (Liquid Glass bars, large titles, grouped lists, sheets,
  SF-style type) adapted to Hebrew, not a copy of a specific Apple app.
* *Assumption:* system font stack is acceptable (SF Hebrew on iPhone) unless a direction justifies a bundled face.
