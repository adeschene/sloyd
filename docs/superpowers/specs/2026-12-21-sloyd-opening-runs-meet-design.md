# Sloyd — profiles round openings that meet (fu 1156 (c), (d); 1158 (e) in part)

**Shipped:** merged in `541f9f15` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

2026-12-21. Claude's pick under "Choose another feature-sized follow-up and build it"; every ruling below is Claude's call
(the user delegates them: memory "Delegates decisions; record them").

## Measured first (master `8b29bae8`)

On a 16" × 6" × 3/4" panel with a 4" × 2" cut-out (radius 1/2"), every run `{ around }` on the max face:

- **(c)** A 1/4" roundover and a 3/8" chamfer round the SAME opening on the same face: no fault on either; both build (the
  part loses the union of the two). Two identical roundovers: no fault, the second invisible. On an outer edge the same pair
  is `overlap`, both faulted (a2's rule, P12).
- **(d)** A second cut-out 1/8" past the first's end and a 1/4" roundover round the first: no fault; the roundover's band
  builds into the second opening's air (the wall between loses its top). Round the outer outline the same band is
  `runs-off` (O6: a front touching the outline leaves no wall); round another opening nothing judges it.

Both are silent: the model and the bench lines show a part the router would not make as drawn.

## Rulings

- **R1. Two runs round one opening on one face overlap** (`overlap`, each naming the other, as on an outer edge: both build
  nothing and both bench lines say so). Opposite faces never overlap here (their depths are judged by `runs-off` and
  `past-floor` as before). Runs round two DIFFERENT openings are not compared with each other (residue).
- **R2. A run's band may not reach another opening open on its face**: a new profile fault `meets-opening`. The band is
  the run's offset front at the BUILT reach (`bandReach(keptSection)`, the front O6 already judges against the outline). It
  meets an opening when any point of that opening's outline lies inside or on the front, any point of the front lies in or
  on the opening, or a front edge crosses one of its edges: touching is meeting (no wall), as O6. The openings judged are
  every other through-thickness curve lying wholly inside the face (an inner loop: a handhold, a cut-out) and every recess
  open on the run's face; an outer curve is already in the outline O6 judges against. A recess on the far face is not
  (residue).
- **R3. Words.** The fault: `its band runs into another opening`; the row note `Its band runs into another opening.`; the
  Add refusal `Runs into another opening — reduce the size first.`; a curve edit that brings an opening (or its own) into
  the band: `The roundover would run into another opening — reduce the roundover first.` R1 keeps `overlap`'s words.
- **R4. Every authoring path refuses what it would add** through the existing homes: `profileAddRefusal` (so the Add menu
  withholds a preset that would overlap or meet), `profileRefusal` over every stored profile (Curves' edits, a second
  opening moved toward the first), `curveEditRefusal`. Nothing new is stored.
- **R5. No schema change.** A file holding either case loads as before and is now faulted on load (as an a1 file's stacked
  profiles were, P12): the profile builds nothing and its bench line names why. Rollback is free.
- **R6. An opening preset beside a profiled opening slides.** Found in the browser check: on a part whose centred opening
  carries a run, the Add curve menu's Cut-out, Pocket, Handhold and Recess (all centred by default) would land in that
  opening and be withheld, a menu that silently loses four items. When a profile is the ONLY thing stopping the centred
  default (no hole, curve, band or mortise fault), the preset tries a quarter of its `along` length from the min end, then
  the max end, and is offered at the first that fits (every check, profiles included); its detail names where (`6" from the
  length min end`) instead of `centred`. A preset stopped by anything else is withheld as before (cut-outs spec C6).

## Residue (record-only)

Bands of runs round two different openings that overlap each other; a run's band meeting an outer edge PROFILE's band; a
recess on the far face reached by a deep profile; a minimum wall (fu 1150 (a), 1156 (e)) rather than zero.
