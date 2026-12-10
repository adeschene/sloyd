# Sloyd — dowels in Hardware and on Plans (fu 677, fu 678)

2026-12-10, branch `followups-2026-12-10c`. The user's ruling for fu 677: **mark by diameter**. fu 678 was taken at the user's
pick (with 677). Everything else here is Claude's call, recorded for review.

## 1. What and why

The apron readout and Dowel the miters name dowels, but Hardware and Buying do not count them (fu 677), and the Plans sheet keys
each dowel bore as a plain hole (fu 678). Biscuits (inv 55, schema 42) and Dominos (schema 45) already solve the same problem with
a MARKED hardware type and a derived count. Dowels follow that pattern.

## 2. The count (fu 677)

- **Count unit: the dowel PAIR, never the joint.** `dowelJoints` (inv 66, THE recogniser) calls two or more pairs between two parts
  a joint (one dowel is a pivot for the checks). An apron with one dowel per end has dowel pairs but no joint, so counting joints
  would silently undercount it (inv 63's spirit). `dowelPairings` (new, `dowelJoints.ts`) returns every pairing with one or more
  pairs, by the same walk; `dowelJoints` is it filtered to two or more, so the checks are byte for byte as before. Every pair's two
  rows are single-hole (`dowelRow`), so one pair is one dowel.
- **`HardwareType.dowel?: number`**: a DIAMETER in inches, on a project's DOWEL type. One marked type per diameter (the first keeps
  it, as biscuits). A pair counts toward the marked type whose diameter equals its rows' to `EPS` (1e-9, `isDowelPair`'s own
  diameter tolerance; a metric 8 mm typed anywhere is the same `8 / 25.4`).
- **A derived `Dowel joints` line** (`DOWEL_JOINTS_HOLDER`), after the type's stored-holder lines, exactly as `Biscuit joints` and
  `Domino joints`: one dowel per pair, every copy and hidden part counted (`flatDocument`), never stored. Buying reads it as it
  reads the other derived lines.
- **Created by the planners that make dowel pairs**, never by the user: Add apron (dowels) and Dowel the miters add a marked type
  `<d> dowels` (pack 100, no price) when none of that diameter exists, in the SAME edit (one undo entry), as Biscuit the miters and
  Loose tenon (Domino) do. Fit the apron again adds none. Hand-bored pairs count once such a type exists.
- **In use** (the delete refusal's gate, R17's rule for biscuits): a marked dowel type is in use while any stored single, blind,
  headless hole row of its diameter exists.
- **Double count**: a user can still type a dowel type on a holder or link it to a row by hand; the derived line counts the pairs
  anyway. This is the biscuit and Domino precedent (they accept the same), recorded rather than refused.
- **PROHIBITION (inv 55, new clause): never store a dowel count; it is computed only in `hardware.ts`, from `dowelPairings`, and a
  dowel type's diameter is declared on the type, never recognised from a part's shape.**

## 3. Schema 52 (the harm, argued for this field)

Schema 51's `validateHardwareTypes` builds each type afresh and DROPS an unknown `dowel` key. A project saved at 52, opened and
saved by an older build, keeps its dowel type as an ordinary unmarked type: back on 52 the `Dowel joints` line is gone and Buying
silently buys no dowels. A silent undercount after a round trip is the harm; the bump makes the older build REFUSE the file
instead. The step v51→v52 changes nothing (absent fields default). **Rollback past this build refuses every project saved at 52:
export first.** fu 677 is the round's LAST commit, so the rest of the round can ship without it.

## 4. The Plans callout (fu 678)

- The Plans key's slot-joint lookup (`slotJointKeys.ts`, a READER of the recognisers) gains kind `dowel`, family `hole` (hole ids
  are their own per-part scope, inv 33): every pairing from `dowelPairings` (the same pairing rule as the count, so Hardware and
  Plans agree on what is a dowel), each part's rows grouped by `face:from`.
- `partFeatures`: a hole row the lookup joins keys its JOINT, one feature per joint and per distinct line, its tags each member's
  EXISTING `hole` tag (no new tag kind: `drawView`'s segments are untouched, `drawingIdentity` stays green). Words:
  `Dowel joint, <n> holes <hole words>` where `<hole words>` is the row's own key text less its leading `Hole ` (so a bore entering
  through an end cut still reads `… deep from the end cut`). A faulted row never takes joint words. Unjoined rows: today's keys
  exactly; a dowel-free sheet is byte for byte as before.

## 5. Copy (drafts, copy review fu 1008)

`Dowel joints` (the derived line's holder), `<d> dowels` (a new type's name), the Materials dialog's note on a marked dowel type
(as biscuits'), `Dowel joint, 2 holes 3/8" dia × 1" deep from the end cut` (a key line).
