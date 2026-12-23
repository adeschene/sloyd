# Raised panels in Frame and panel (fu 1240)

**Shipped:** merged in `0b93aad1` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

A frame-and-panel door with a raised panel is the classic one, and today it takes arithmetic by hand: Frame and panel (fu 1223, §5 "Raised panel does it after") makes the panel as thin as its grooves are wide, so it must be made thicker, moved back into line and beveled, and the `Raised panel`
preset leaves a 1/4" edge that is too thick where the panel enters a 1/4" groove (the bevel goes on rising inside it): the check then finds the panel running into all four parts. Every decision is Claude's (the autonomous backlog run). No schema change: a raised panel is a part with four ordinary chamfers.

## 1. The bevel's fit

- **RP1. The panel fills its groove at the groove's MOUTH.** The bevel is one flat slope to the panel's edge, so the part of it in the groove is a wedge: thinnest at the edge, and exactly the groove's width where the panel comes out. With groove width `g`, panel thickness `P`, bevel width `B` (from the panel's edge, as the
  preset and the Chamfer row measure it) and `reach` the panel's depth in the groove (groove depth less the room), the slope is `(P - g) / (B - reach)` and the edge is left `P - slope × B` thick. The back is flat against the groove's back wall.
- **RP2. One bevel for the whole frame**, worked out once, so the saw is set once and the panels' chamfers match exactly in the cut list.
- A flat tongue (a cove or panel-raising bit's) is not made: two planes that meet in a hollow are not one part's half-spaces (fu 896's kind).

## 2. The fields, with grooves only

- **RP3. `Panels`**: `Flat` (as before, the default) or `Raised`. Raised, `Panel thickness` becomes `Groove width` (what that number is), and:
  - `Panel thickness`: Auto brings the panel's front flush with the thinnest part's face, down to the grid (1/2" in a 3/4" frame with 1/4" grooves). A thicker one stands proud. No thicker than the groove is wide refuses.
  - `Bevel width`: Auto is 1-1/2" / 38 mm, or a quarter of the narrowest panel, but never so steep that the edge falls under the lesser of 1/8" / 3 mm and half the groove; a typed one that steep refuses and says the least. Less than 1/2" / 12 mm of flat panel left between two bevels refuses.
  - `Raise the other face`: the raised face is the one toward the front, the right or the top, unless this is ticked.
- **RP4.** Glass is never raised: refused. Rabbets do not offer it. Either kind of joint does.
- **RP5.** Said: `Framed 1 panel: 4 tenons 1-1/2" long, grooves 3/8" deep, bevels 1-1/2" wide leaving 3/16" at the edge.` The edge is the saw fence's number.

## 3. Pulled apart along the joints

- **RP6. `housings.ts` reads a beveled panel's flat wood.** It told what blocks what by the boxes of `worldSolids`, and a beveled panel's box runs through the groove's front wall, so the pair was no housing: the panel went out through the front and the rails stayed. When the boxes say two parts are in the same place and either is
  `realBodied`, the pair is read again on `contactSolids` (the flat wood, never more than there is). It only ever adds a housing where there was none, and never one between bodies that collide (`bodiesCollide`: a fault, not a joint). Measured over every document the tests check: the only pairs it adds are raised panels in their grooves and a block standing up under an arched apron, which does lift off. A panel raised by hand gains by it too.

## Not here

Both faces raised (each cheek then touches along a line alone, and the check says `Panel` is held by nothing: measured); a flat tongue, a fillet at the field's edge; an arched top; the `Raised panel` preset fitted to a groove; Generate and Refine.

## Acceptance

A door; a four-panel door with openings of different widths (one bevel); thick legs; a narrow opening whose Auto is the least bevel; proud; the other face; lying flat, both ways up; metric; turned half round; an assembly placed twice; stubs. For each: the panel as thick as the groove at its mouth, read from its body; the findings and the
directions apart the flat-paneled frame's; the flat frames made to the byte as before.
