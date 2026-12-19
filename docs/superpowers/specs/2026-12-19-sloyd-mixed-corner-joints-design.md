# Sloyd — box joints and dovetails on one part (fu 503)

2026-12-19. Picked by Claude under the user's "pick another feature-sized follow-up and build it". Every decision below is
**Claude's call** (the user delegates decisions; memory "Delegates decisions; record them"), with the measurement behind it.

**Status:** DEPLOYED 2026-12-19, merge `e1d50de3` (`index-BeFNkVF-.js`), schema 76 unchanged. Residue: fu 1128.

## 1. What and why

A drawer whose front is dovetailed (through, half-blind or lipped) and whose back is box-jointed is ordinary shop work: the
sides carry tails at one end and fingers at the other. Today each planner refuses any part carrying the other kind
(`featureOf`: `Front has box joints — dovetails work on plain stock for now.`, and the twin), so the drawer cannot be drawn.

## 2. Measured before designing (worktree probe, both refusals lifted)

- **Works as is:** a drawer dovetailed at the front and box-jointed at the back, in either order, the sides running out at
  both ends or the front and back; re-plans of either kind; half-blind and lipped (`Ends only`) fronts; linked sides (a Shape,
  plain or mirrored at 270) in both orders; Stretch along J (taller, shorter, an odd count), along the depth and the width.
  Every case: 2 finger corners, no box-joint or dovetail misfit, no design-check violation. The cut list already claims finger
  sets first and prints the dovetail lines after them (`setupLines`); linked sides print one row with both lines.
- **Broken without new rules (each silent: no misfit, no check):**
  1. **The same end.** Box joint the corners over corners already dovetailed: both kinds stored at one end (fingers cut
     through the tails and pins). The reverse is refused only by accident (`has a cut where the dovetails go`).
  2. **Two dimensions (a three-way corner).** A front dovetailed at its length ends, then box-jointed along its top edge to a
     lid: the box planner ran the front's top face up, and both sides now pass 0.406" into it (overlap, the only signal).
     `jointedDims` reads its own kind only.
  3. **Lips along the edges on a box-jointed part.** A lipped dovetail with `All round` or `Ends and top` on a front box-jointed
     at its other end moves the front's J faces: the box corner stops pairing (1 corner → 0).
  4. **Box joints on a part with lips along its edges.** Planned as an uneven corner whose plain margins are the lips, the lip
     rabbet running past the fingers: not a joint anyone cuts.

## 3. The rules

- **R1 (per end).** A part may carry box joints and dovetails, at different ENDS of one dimension. Each planner's
  `endRefusal` refuses an end holding the other kind: `Side left has dovetails in its length max end, where the box joints
  go — remove them first.` and `… has box joints in its length min end, where the dovetails go — remove them first.` (the
  biscuit-slot sentence's form, `faceSlotsOnJointEnd`). Read before the end's old joint is removed (`removeAt` removes only
  its own kind).
- **R2 (one dimension).** The three-way rule (fu 509) counts the OTHER kind's stored dimensions too (`JointKind.crossDims`,
  new, optional): `Front would be box-jointed and dovetailed on two different edges — that isn't supported yet.` and the twin.
  Kept out of `jointedDims`, which also gates the misfit decider's restored retry (fu 982), which must stay per kind.
- **R3 (no J move on a box-jointed part).** The dovetail kind's `endRefusal`, asked for each J face a lipped corner MOVES
  (step 4b), refuses when the part has a finger set: `Front has box joints, so its lips can't run along its edges — choose Lip
  edges Ends only, or remove the box joints first.` (At step 4b every finger set is on another dimension than the J face's:
  R2 has run.)
- **R4 (no box joints beside edge lips).** The box kind's `endRefusal` refuses a part whose stored dovetail carries J lips
  (`carriesJLips`): `Front's dovetail lips run along its edges, so box joints can't go on its other end — Dovetail the
  corners again with Lip edges Ends only first.`
- **Safety net (post-condition).** Each planner, when the document holds the other kind, writes its plan and checks every
  corner of the other kind still pairs (box: the dovetail pairs `storedCorners` reads; dovetails: `fingerCorners`), else
  refuses naming the pair: `Dovetails here would part Front's box joints from Side left — that isn't supported yet.` The
  dovetail planner only (amended at build): the box planner cannot read the dovetail pairing without an import cycle; its guards are
  R1, R2, R4 and the move-out's D4.3 (§3a). No input is known to reach the net once R1–R3 and D4.3 hold; it is mutation-tested by
  switching R3 off.
- `featureOf` loses `'dovetails'` and `'box joints'` (and their `FEATURE_WORDS`): the plain-stock sentences for those two
  are gone.

## 3a. Amended after review (fresh-subagent review at `b2f737be`)

- **Finding 1 (fixed):** the fu 982 move-out (step 3b) guarded a moved part's joints through `featureOf` (D4.3), so lifting the
  other kind there let a box re-plan MOVE a thinned Back off a sound dovetail with Side left (only an overlap check line said so;
  "no stored dovetail is reached" was wrong for a part moved whole). New optional `JointKind.crossJoints` (the other kind's word
  and ends); D4.3 refuses a moved part carrying any, naming the part meeting that end (`meetsEnd`, as it stands:
  `Back would move 1/4" out to meet the ends, which would pull its dovetails away from Side left: move it yourself first.`),
  else `MOVE_OUT_COPY.carried` (conservative, as D4.3's holes).
- **Finding 2 (fixed by the same):** the dovetail net was reachable through that path; it now gets D4.3's sentence first. The
  net stays a net (R3 off still reaches it).
- **Finding 3 (fixed):** the test oracle compared part-local notch regions; it now compares world boxes (`worldBox`), with a
  sides-turned-270 case.

## 4. Unchanged

Joinery leaves a part with either kind alone (box sentence first, as before); Refine keeps it (`cornerJointed`); a cut or
hole reaching either kind's zone is refused by its own rule; the misfit deciders are per kind (PROHIBITION, inv 61: a box
misfit is never decided through `fingerCorners`); Stretch already re-lays finger sets and keeps dovetails (inv 64).

## 5. Schema

No new field, no bump. An older build loads a mixed part (both are stored as before: finger sets are cuts, dovetails their
own list) and draws it; only its planners refuse to re-plan it, by the old plain-stock sentence. Rollback is free.

## 6. Non-goals

Converting one kind into the other at a corner in one action (remove first, then plan); a dovetail and box joints on one
end; box joints beside edge lips.

## 7. Checks

TDD in `mixedCornerJoints.test.ts`: the drawer both orders (exact against each kind planned alone on the same parts), R1–R4
each way, the post-condition by mutation, linked mirrored sides, Stretch against a fresh mixed plan. The existing tests
that expected the plain-stock sentence for the other kind now expect R1's. Browser: a mixed drawer on the dev server (the
viewport and the cut list sheet).
