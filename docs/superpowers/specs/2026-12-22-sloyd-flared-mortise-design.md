# Flared mortises and fox wedging (fu 750, fu 753)

**Shipped:** merged in `402b1e8b` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

2026-12-22, round 34 of the autonomous backlog run. SCHEMA 91 -> 92. Claude's calls throughout, for the copy and look review.

## 1. What is missing

Wedges spread a tenon, but every mortise is straight, so there is nowhere for it to spread to: the wedged joint holds by friction alone. At the bench the mortise is pared wider at the end the wedges are driven from
(a through mortise: its far face), so the spread tenon is a dovetail and cannot pull out. A fox-wedged joint is the same thing in a blind mortise: the bottom is wider than the mouth, and the wedges, started in
the kerfs, are driven home by the mortise's floor as the joint closes. Today `Mortise to fit` refuses any wedged tenon that does not run through.

## 2. The field

- **M1.** `Mortise.flare?: number` (> 0, inches): how much further EACH long end lies out at the mortise's far end (a through one's exit, a blind one's bottom) than at its mouth. Absent: straight. One number for both ends and both kinds.
  Along the long edge only, the way wedges spread (`RectTenon.wedges` spread along the tenon's width).
- **M2.** Never on a stepped, round-ended or Domino mortise: the loader drops the entry (the `ends` rule), the store refuses the edit (fault `flare-shape`). Tilt and twist are allowed.
- **M3. Schema 92.** Harm: the 91 loader rebuilds each mortise from the keys it knows, so an older build would silently straighten a flared mortise and save it so.

## 3. Geometry

- **M4.** `mortiseFrame` alone knows the flare: a bottom corner is the mouth's with `flare` more of ±long, then slid along the axis onto the ENTRY face's plane (`ontoFace`: with a tilt along it `long` does not lie in the face) and from there `depth` along the axis, or onto the exit's plane, as before. The mortise stays ONE convex frustum: two of its walls (the long cheeks) are where they were, the two
  end walls slope. Everything that reads the two rings (mesh, caps, lines, snaps, drawings) follows.
- **M5.** Readers that assume a prism: `prismPlanes` (each side plane takes its own generator, only when the rings differ, so a straight mortise keeps its bytes), `mortiseHull` (the two sloping edges join the separating axes), `insideMortise` (half the
  length grows with the depth). The step's prisms never flare (M2). The drawing's visibility rule (`holeDrawing.ts`): from the entry the far ring's ends are undercut, hidden; from a through one's exit the entry ring and the sloping end walls show. Every `hasStep` test that means "a plain straight mortise" asks for no flare too: a loose tenon's halves (`blindPlain`), an apron's own end mortises, the `'exit'` readers.
- **M6.** In a panel groove the DRAWN mouth, on the groove's floor, is the tenon's size and the flare runs from there; the judged one runs from the face and holds the drawn one everywhere (conservative).
- **M7.** Faults as today on the real corners: a flared exit past an edge is `off-flat` and `breaks-out`.

## 4. The joint

- **M8.** `seatSide` is unchanged at the mouth. Never at the EXIT of a flared mortise (the tenon would enter the wide end and lie loose), and `fromOtherFace` is null for one.
- **M9. Mortise to fit** takes an optional flare, offered (`Flare each end`, blank = none) only while the tenon is wedged. Through: the planned mortise carries it. Not through and flared: a FOX-WEDGED blind mortise, `L + clearance` deep, instead of the
  refusal; not through and no flare: the refusal stands, and now names the flare as the other way.
- **M10.** Fit again keeps the old mortise's flare, on the planned mortise BEFORE its faults and seat are judged (a flare can fault it, which a pin never does): aprons through `keep`, beside the kept depths; a hand-fitted one inside `mortiseRefitPlan`, unless one is typed. `aimMortise` says "wedged and not through" as data, and each caller decides once it knows the flare. While either mortise is flared the planned face is kept (`enteredFrom`): written from the other face the wide end would lie at the shoulder. A flared blind plan still passes the between check.
- **M11.** `wedgeGrainRisks` reads a flared blind mortise too (the wedges spread there as well).

## 5. The wedges

n wedges fill the spread: at the tenon's tip each kerf opens from `k` to `k + 2·flare / n` (two wedges: the outer slabs each lean out by the flare; one: it opens by both; three: a third of both each).

- **M12.** Through: a wedge must be at least that thick at the FAR FACE, `u = wedgeDepth − proud` up from its thin end (`proud` 0 for a flush or short tenon); its blank is longer, so the Auto fat end is at least `(k + 2·flare/n) · length / u`, or what it was if that is more; `u` at most half the kerf's depth (the far face hardly passed): what it was. A typed fat end stays.
- **M13.** Fox: the wedge must NOT be longer than its kerf plus the pocket under the tip, or the joint never closes. Its length is `wedgeDepth` rounded DOWN to the grid, its Auto fat end `k + 2·flare/n`, and its row says `cut to a wedge, driven by the mortise's floor`
  instead of `trim flush`. Its thickness is printed rounded DOWN to the tick (Buying's planing note too), never up; the two kinds of wedge never share a row.
- **M14.** Only a tenon SEATED in a flared mortise changes (`mortiseJointsOf`, run only when some mortise is flared); any other's wedges are byte for byte as before.

- **M15.** The stored mortise's row has the field (`Flare each end`, blank = none) through `updateMortise`, so a straight wedged joint can be flared after the fact (Mortise to fit says it is done); turning Through on or off keeps the number. Add mortise does not offer it (a new row is one edit away).

## 6. Words

`mortiseText`'s extras: through `, 1/16" longer at each end on the far face`; blind `, undercut 1/16" at each end at the bottom`. The Plans key takes them with the rest.

## 7. Drawn as cut

The tenon is drawn straight, its kerfs open, the flare as air beside it: the parts as they come off the bench, before the wedges go in. The spread is never modelled (weight ignores it too).

## 8. Not here

A flared step (a haunched wedged tenon); flared round-ended mortises; a flare along the short edge; wedges in the space beside an unkerfed tenon; Add apron's own Through and flare (fu 755's form); Generate.

## 9. Acceptance

A rail through a post with two wedges and a 1/16" flare; the same fox-wedged 1-1/4" into it; both watertight, section-capped, snapped and drawn from both sides; a leg mortise near an edge whose flare breaks out; a tilted one; mirrored; linked; Fit again after a move; the grooved stile; a 91 build refuses the file.

## Added while building

- **A tenon lying across its mortise.** A flat rail into a post has its WIDTH across the mortise's long edge (`mortiseFor`'s other pairing), so a flare at the long ends opens nothing for its wedges, which spread along the width and across the receiver's grain. Mortise to fit refuses a flare there (`MORTISE_FIT_FLARE_ACROSS`) and does not suggest one; a flare typed on such a stored mortise changes no wedge (`flareAtWidth`).
- **Fox sizes as cut** (`wedgeCut`): every size rounded DOWN, the fat end to 1/64" (or the display's finer tick) or 0.1 mm, in the row, Buying's piece and its planing note alike.
- **A hidden Flare field forgets** its number and its refusal, so Fit again keeps the mortise's own.
