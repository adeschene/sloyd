# Cut to fit: a hand-placed tenon's shoulder cut to the face it meets (fu 739)

**Shipped:** merged in `1d75fcb8` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Date: 2026-12-22. Status: BUILT on `cut-to-fit-739`. No schema change. Claude's design (the autonomous backlog run).

## 1. The gap

Add tenon and Mortise to fit work by hand into a raked leg only when the rail's end is already cut on the leg's face. That cut
(its angle, and the length that puts the shoulder on the face) is worked out by Add apron alone. With a hand-placed tenon whose
shoulder is off the face, or at another angle to it, Mortise to fit can only say that the shoulder sits on no face.

## 2. What it does

**Cut to fit**, on a stored rectangular tenon's row, offered only when its shoulder lies on no face:

- (C1) The target is the face the tenon's CENTRE LINE meets nearest the shoulder, outward or back (the shoulder may be short of the
  leg or inside it). The face must look toward the part (`n · into < 0`), be met inside the stock on kept wood (as Mortise to fit
  asks: cuts, angle cuts, curves and profiles count, holes and mortises do not), and be past the part's other end or its shoulder.
  Two at one distance: refused, naming both (or the one part, met on its corner).
- (C2) The shoulder plane becomes the face's plane; the tip is it moved the tenon's length along the part (the shoulder rule of the
  apron tenons spec §3.2). The part's new end is the tip's outermost section corner. The tenon's own numbers do not change.
- (C3) The end's miter is replaced, its id kept; a face square to the part removes it. A slope across the width only is a plain
  miter, across the thickness only a plain miter across the thickness (both edited in Angles), both together Add apron's compound form.
- (C4) A slope past 45° either way is refused (the file format's bound for a compound cut, and the mortise's own).
- (C5) Everything else on the part stays where it is in the world (`growForTenon`, whose tip option this adds); a Shape's users and a
  definition's copies follow, a mirrored one by flag flips (inv 44).
- (C6) A shoulder that moves BACK into the part never clips a feature: anything between the new shoulder and the old end is refused,
  judged on the part as it was (`rectTenonClearHits` with the tenon lengthened to the new shoulder).
- (C7) Refused as well: Mortise to fit's container and mirrored-copy checks (`legRefusal`), any fault of the tenon on the new end, a
  fault it adds to the other end's tenon, or to a miter, biscuit or key slot.
- (C8) It cuts no mortise. Mortise to fit, or Fit again for an old one, is the next click.

## 3. Where

`cutToFit.ts` is the ONE planner (pure); `mortiseFit.ts` shares `facesOnShoulder`, `worldTenonOf`, `stockFace`; the store has
`cutToFitCheck` (the row's readout) and `cutToFit` (the click: one undo entry).

## 4. Not here

A leaning or angled-in-plan rail (its shoulders could not be square: Add tenon's own refusal); a round tenon (Fit again on its
stretcher does it); an end with no tenon.
