# Round (turned) stock (fu 477)

**Shipped:** merged in `cd32d2f2` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

2026-12-22. The autonomous backlog run's fourth round; every ruling is Claude's call, recorded for review.

## The need

A rung is square stock with round tenons. Staked work turns the rung round. Follow-up 477 supposed a new kind of part (a body, a
cut-list line, drawings).

## Measured first

Four end-to-end roundovers of radius 1/2" on a 1" × 1" part already build: no fault, ONE convex body, the volume the hand sum of
its chords (10.870 in³ on 14", the true cylinder 10.996). With tenons at both ends, a sloped shoulder included, still no fault. As a
rung between splayed legs or on a diagonal: seated, re-fitted and clean in the checks, square shoulders or cut to the legs. What is
wrong is only what is said and drawn: four bench lines, four profile rows, four lines drawn along the turning where two arcs meet
without a crease, a shoulder gap measured at corners the rung does not have, and no way to ask for it.

A round LEG is another matter: a socket bored into it "would run into the roundover" and is refused, as today. Not this round.

## Rulings

- **R1. No new kind of part.** Round stock is ordinary features, as a box joint is ordinary cuts: `roundStock(board)` (new file
  `roundStock.ts`, its ONE home) says the diameter when width = thickness (1e-9) and the part has, on its four long edges and nowhere
  else along the length, four End to end roundovers with no fillet and radius half the width (1e-9), none faulted; else null. No schema
  change. Other features (cuts, holes, tenons) do not stop it.
- **R2. Turn it round.** The Profiles section offers `Turn it round` on a part whose width and thickness are equal: ONE edit that
  replaces the long edges' own profiles by the four. Withheld where they would add a fault to a profile, a hole or a mortise
  (`roundRefusal`; a corner joint's refusal is the store's, on the click). One store action, `setRound`. On a round part the four rows are one: `Round, 1" diameter` with a Diameter field and `Square it again` (removes the
  four). Diameter writes width, thickness and the four radii in ONE edit, the part kept on its centre line in the world, leaning and swung parts too, and EVERY linked copy on its own (the section
  is shared, a position is not), the legs following as for any section edit; a seated rung is
  re-fitted in the same edit (found in review: its shoulder cleared the legs at the old section only), and a refused fit writes nothing; it
  refuses what would add a fault to a tenon. A long-edge chamfer the turning takes away (square to octagon to round) goes with it. Typing Width or Thickness alone leaves roundovers that no longer make a round, shown as rows again.
- **R3. One bench line:** `Turn it round, 1" diameter, end to end`, in `curveLineEntries`, so the cut list, the part diagram and the
  Plans key say the same.
- **R3a.** The four are recognised on the geometry VIEW (`roundOf`: straight profiles are its curves there), so a stored part and a
  diagram's view read alike, and claimed before the four edges of a face; the Plans key says `Round, 1" diameter`.
- **R4. No line along the turning** (inv 16): where two arcs' tangent joins fall on one line, the two chord faces there are a smooth
  pair. Only such coincident joins change; every other part's edges are byte for byte the same. A bullnose (two
  half-thickness roundovers on one edge) loses its midline too, rightly. Measured: Plans keeps a turned part's long outline without them
  (the silhouettes draw it; it was drawn twice before).
- **R5. Add stretcher takes `Rung`: `Square` (default, today's) or `Round`.** The planner measures the shoulder on the section the rung
  has: a round one's exits are exact where its circle lies on the leg's face (the axis's own, ± radius × the face's slope); past the
  leg's edge a polygon ROUND the circle is clipped by the leg, so nothing is missed. Fit again reads it off the rung. A square rung's numbers are byte for byte as before. The
  readout says `shoulder gap up to` as it does now: turning alone does not close the gap of a rung that leans one way (the circle
  reaches as far as the square's side); `Cut to the legs` does, and works on both.
- **R6. Buying and weight** are unchanged: a turned part is cut from its square blank; its weight is its built volume.

## Not in this round

Sockets in a round leg or rail (the bore's mouth on a cylinder); tapered, turned-to-a-pattern or cigar rungs; dowel rod as stock to
buy; octagonal stock; Generate and Refine asking for it by name (Refine carries the four profiles).

## Checks

Recogniser table (each condition broken alone); bench line and Plans key; edges (no line along the length, both ends' circles kept);
gap on the circle by hand on a diagonal and on the compound stool, never larger than the square's; square plans byte for byte;
store actions: one entry, undo, refusals; panel; browser.
