# Cut to fit: an end with no tenon (fu 1209 (b))

**Shipped:** merged in `66e2feb0` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Date: 2026-12-22. Status: BUILT on `cut-to-fit-butt-1209`. No schema change. Claude's design (the autonomous backlog run).

## 1. The gap

Cut to fit (fu 739) cuts a TENONED end to the face its centre line meets. A plain butt against a raked leg, or a diagonal brace
against a post, still needs its angle and its length worked out by hand.

## 2. What it does

**Cut the min end to fit** and **Cut the max end to fit**, in the Angles section's `+ Add` menu, each only when that end's centre line
meets another part's stock face. The item's second line says which face, how the end is cut and what it does to the length; a refusal
is that line instead, and the item cannot be pressed. In the menu, not a standing line: most ends point at something across the
room. Judged only while the menu is open.

- (E1) The target, the plane, the miter written, and links and copies: as fu 739's C1, C3, C5, the end taken as a tenon of no length over
  the whole section (geometry only; it is never stored or judged).
- (E2) Nothing is offered for an end with a joint of its own (a tenon, dovetail, fingers, miter slots, keys), with more than one cut, already
  on a face, housed in another part (its wood is just past the end and it is not the target), seated in a mortise or a bore of the target's
  (no wood just behind its face on the centre line), or on a miter joint (the mate's face behind the joint is cut away).
- (E3) One rule for a longer end and a shorter one: from the deeper of the old and new end planes to the old end, 1/32" further in, only
  what RUNS OUT through the end may stand: a groove or rabbet, a taper, a bevel, a long edge's chamfer, profile or band. Anything else
  is refused and named: a notch would become a dado, a curve leave a nub, a bore be buried.
- (E4) The two ends are compared at all four corners, and the other end's tenon, dovetail, fingers, slots and keys are judged on the new part.
- (E5) A plain miter may be as steep as the part is long; past 45° is refused only as the second slope of a compound one (the file format).
- (E6) A LEANING part, or one at an angle in plan, is taken: a butt has no shoulders to be square, and a brace is the case that wants it. A
  lean turns about the box, so the far end would move as the part grows: each user's `position` is put back by the difference (`growForTenon`'s
  `bare`). Checked to 1e-9 on leaning, swung, linked and mirrored parts, in a turned
  assembly too. A lean TURNED both ways (the default Set), on the part or the target, is fine: sockets refuse it (`legRefusal`), a butt needs only
  the face's plane (`containerRefusal` alone).

## 3. Not here

The target is found by the end's CENTRE line only: a wide shelf whose centre passes between two legs is offered nothing. A tenoned end on a
leaning part (1209 (a)) and a face made by an angle cut (1209 (c)) stay open.
