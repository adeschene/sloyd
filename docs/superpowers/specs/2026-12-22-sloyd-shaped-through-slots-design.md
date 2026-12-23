# Through splines out of a shaped edge (fu 790)

**Shipped:** merged in `4f5a427f` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Date: 2026-12-22. Status: BUILT on `through-slot-edges-790`. No schema change. Claude's design (the autonomous backlog run), after a review of the draft.

## The gap

A through spline is sawn right through the mitered corner, glued in long and trimmed. Only a rectangular cut could be run into. Measured on
3/4" stock: a frame's edge chamfered 3/8", rounded or moulded 1/2", any chamfered frame corner, and a box's top edge chamfered 1/2" or
rounded 3/8" were all refused, before the spline or after it, with "make it shorter or narrower", which a through slot cannot do.

## The rule

- (S1) A shaped edge (another angle cut, a curve, a profile) may take the slot only at the ENDS of its run. `slotCore`: the stretch of the
  part's width that nothing shaped touches, one run, at least 1/4" (fu 802's least), else refused as before.
- (S2) Exact for an angle cut (its plane is linear along the prism's long edges, and the section square to the width runs mouth to floor);
  a curve or profile is asked in slices down to 1/32", closed, so it may lose a slice and never gains one.
- (S3) The draft said "some of the mouth left", the rabbet's rule. A taper can leave the whole mouth and take the floor along the whole run:
  that is a slot broken out of the face, so the core is asked of the floor too. A cut-out across the middle leaves two runs: refused.
- (S4) Beside a rectangular cut the mouth left is measured on the core: a rabbet and a chamfer can each pass alone and leave nothing between.
- (S5) Stopped and biscuit slots are judged as before. Bands, bores, tenons, mortises and joint zones too.
- (S6) This changes inv 68's PROHIBITION ("the region waiver is for rectangular cuts only"). The sentence now names both, and nothing else.

## What is drawn

`slotSolids.ts`: the slot's wood is its prism inside the part's bodies (`insideBodies.ts`, the clip fu 804's keys use, now shared). Its
lines are the outlines of the mouth, floor and two walls there, taken in the slot face's own frame; the edges where it comes out are `exits`,
drawn in views with no hidden lines. Snaps are the ends of the mouth's long lines. The blank stays full length: it is trimmed after.

## Not here

A band over the slot's end (fu 1211). The refusal's new words: copy review fu 1212.
