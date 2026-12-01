# Sloyd — Head-on loose-tenon mortises: shorten both instead of skipping (fu 907)

Date 2026-12-01. **No schema change.** A small change to Loose tenon the joints' corner rule (step 7, `looseTenonPlan.ts` `corners()`;
inv 71; loose tenons spec LT-R8, Ruling 10). Approved by the user 2026-12-01 as sketched in chat.

## Why

Two loose-tenon joints into OPPOSITE faces of one post at one place (shelves either side of a 2" post, rails either side of a
1 3/4" middle leg) plan mortises that run straight at each other. Today the corner rule shortens only square (perpendicular) pairs; any
other pair that meets skips the LATER joint (`looseWouldMeet`). The shop answer is to shorten both tenons so they stop just short of each
other in the middle. It only arises on posts under about 2 1/8" (two 1" tenons plus clearance).

## What

- **Head-on** = two planned mortises on one part, of different joints, that meet each other and nothing else alone (today's corner
  test), whose axes are exactly opposed (`dot(axis_p, axis_q) ≤ −1 + 1e-9`) and whose mouths face each other (`D = dot(centre_q −
  centre_p, axis_p) > 0`, the distance between the two entry faces along the shared axis).
- **The split (Claude's call: even).** The half-depths must satisfy `(h_p + c) + (h_q + c) ≤ D − TOUCH`. Both mortises are in the
  same part along the same axis, so their unshortened `h0` are always equal (a typed Depth, or Auto's `min(1", extent − wall − c)` of
  that one extent): each becomes `floorGrid((D − 2c − TOUCH) / 2)`. (An uneven split, "the shorter keeps all it can", was considered
  and dropped at the plan: equal `h0` make it unreachable.) Each goes into the same `short` map
  the square rule uses (the least wins when a mortise is in several pairs), and the pair joins `pairs`, so today's checks run: under
  `3/8"` (9 mm) or still meeting skips the LATER joint, `looseWouldMeet`.
- **Dominos are never shortened (C12, unchanged).** A head-on pair with a Domino on either side returns what the square rule returns
  for a Domino that cannot clear: the later joint skipped, `dominoWouldMeet` / `looseMeetsDomino`.
- **Unchanged:** any other non-square pair (oblique, or parallel in the same direction) still skips the later joint; doubled rows keep
  one depth per side (C9, fu 902); Again re-plans through the same planner; everything after step 7.

Worked: 2" post, two 3/4" shelves: `h0` 1" each, `A = 2 − 1/8 − TOUCH`, both `floorGrid(15/16 − ε) = 7/8`, stored depth 15/16" each,
1/8" of post between them. 1 3/4" leg: both 3/4", depth 13/16", 1/8" between. 3/4" middle side, two shelves: `h0` 9/16" each, both
`floorGrid(5/16 − ε) = 1/4"` < 3/8": the later joint is skipped, as today.

## Approaches

1. **Even split (chosen).** Symmetric, shortens as little as possible (the `h0` are equal), closed form.
2. Shorten only the later joint to clear the earlier's full depth: lopsided (one 1" tenon and one stub), and skips where an even split
   fits.
3. Proportional to the original depths: no better in practice, harder to explain.

## Tests and checks

- The existing test `would meet (not square, though shortening would clear it): … 2" post` FLIPS: both joints planned, the post's two
  mortises 15/16" deep; recognised, fault-free. (Its name and comment change with it.)
- The 3/4" middle-side test is unchanged (the even split falls under 3/8").
- New: a 1 3/4" leg with rails into opposite faces (13/16"); a Domino on one side skips the later joint as today; doubled rows head-on
  keep one depth per side.
- Mutate: remove the head-on branch, or drop the `TOUCH` from the split: a test fails.
- Inv 71's text (`docs/invariants.md` full, `CLAUDE.md` condensed if it names the rule) gains the head-on clause.
- Browser: a 2" post with shelves either side, Loose tenon the joints: both planned, the note `Loose-tenoned 2 joints.`
