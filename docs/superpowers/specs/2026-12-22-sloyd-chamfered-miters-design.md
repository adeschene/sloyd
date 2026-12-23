# Chamfered miters: a mitered corner eased through Angles (fu 1207 (a))

**Shipped:** merged in `82128342` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Date: 2026-12-22. Status: BUILT on `chamfered-miters-1207`. No schema change. Claude's design (the autonomous backlog run).

## The gap

A whole-length chamfer belongs to Angles, so that is where a woodworker chamfers a box's corner. There it is a second cut on the part's
end, and every miter joint asked `endCutOf` for the end's ONE cut: Key, Spline, Biscuit and Dowel the miters skipped the corner, and a
chamfer added under a joint was refused ("without its end miter").

## The rule

- (M1) `endMiterOf` (`angleCuts.ts`): the end's one miter when every other cut there is a CHAMFER. Read by `slotMiter` (every slot and
  kerf), the corner search (`endPlane`) and a bore entering the miter (`stockChecks`). A second miter, or any other cut, leaves none.
- (M2) `endCutOf` is unchanged, and is still the rule for a tenon: there the whole end is the tip.
- (M3) The chamfer's own plane is judged where every angle cut's already was: a slot or a bore it reaches is refused, no rule widened.
- (M4) A key's kerf runs to the corner, so it is always reached. fu 804's rule applies: an angle cut may take anything above the kerf's
  BOTTOM. Exact here: a plane keeps the bottom when it keeps its four corners. What is left of the key comes from `keySolids.ts`, as
  for a profile.

## Not here

A THROUGH spline running out at a chamfered frame corner: fu 790.
