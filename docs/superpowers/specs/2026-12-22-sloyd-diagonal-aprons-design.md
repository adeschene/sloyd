# Sloyd — aprons between legs that are not square to each other (fu 679)

**Shipped:** merged in `c131e629` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

2026-12-22, the autonomous backlog run. Every ruling is Claude's call (the user delegates them). BUILT.

## Today

Add stretcher joins two upright legs at any angle in plan (fu 475): the rung is a level part with a `swing`. Add apron still
refuses every such pair (`APRON_NOT_SQUARE`), so a three-legged table can have no aprons on two of its three sides, and a leg
nudged out of line leaves its apron unfittable.

## Goals and non-goals

- (G1) Add apron joins two upright legs at any angle in plan its ends can reach, dowelled or tenoned: each end cut to its leg's
  face, the part an `on-edge` one with a `swing`. (G2) Such an apron is found again (readout, stale note) and fitted again.
- Non-goals (residue): a LOOSE-tenoned one (the loose planner refuses an angled part) and a THROUGH one (its mortise would tilt:
  `apronThroughLeaning`'s rule); a square table's X at 45 degrees (the leg would need turning in plan).
- Anti-goal: a square apron is byte for byte as before, in plan, finder and Fit.

## Rulings

- **A1. The run.** `rungLine` first, refusals and all; only its not-square answer goes to `diagonalLine` (exported from
  `stretchers.ts`, the ONE diagonal line). The frame carries `u` (unit, the apron's min end toward its max) only on a diagonal,
  and every `p[k]` / `p[c]` in `aprons.ts` goes through one small coordinate pair, `runAt` and `crossAt`, with `runPoint` as
  the inverse: on a square run they read and write the array entry, on a diagonal the dot product with `u` and with `v`, the
  horizontal normal pointing along the positive cross axis (`c`, the other axis than the nearer one). No second frame function.
- **A2. The part.** `on-edge`, turn 0 or 90 by the nearer axis, `swing` the exact ratio (`headingOf`, exported), `position` the
  pre-swing min corner of a box whose CENTRE is the apron's (the swing's pivot). Tenons grow the length, so the centre moves by
  half their difference along `u`.
- **A3. The ends.** The frame's fitted planes, unchanged: a 30 degree end is an `across` slope of 0.577. On a diagonal only the CENTRE LINE must meet
  the leg's entry face (else `apronAtCorner`); a corner may overhang the leg's edge, which cuts nothing since the end plane is the face's.
  Amended after measuring: requiring all four corners refused a 3/4" apron at 30 degrees on any leg under about 2".
- **A4. The joints.** Bores and mortises run along `u`; the bore core and `mortiseFor` store the tilt. An apron's own bores are
  square to it: a slope under 1e-9 left by the swing's arithmetic is dropped (`endRows` reads "no tilt" by the key).
- **A5. Outside and set-back.** `outsideSign`, `setBackAt`, `linkedOutsideClash` measure along `v`.
- **A6. Defaults.** Depth and tenon length assume a neighbour apron square to this one. On a piece whose container holds exactly
  THREE upright parts, the neighbour is the real one: the frame between that leg and the third (`apronFrame`, skipped where it
  refuses). Any other piece: as before on a square run; on a diagonal, no neighbour is assumed. On a diagonal the joints already in the
  leg count too (found in the browser: two pieces in one document have six uprights, and the second apron's own default refused).
- **A7. Found and fitted again.** `apronOf` takes an `on-edge` part that does not lean (`tilts`), swung or not; `cutAsFramed`
  composes the swing; Fit writes `swing` with the length and position, and clears it when the legs are square again. The run's
  nearer axis must still be the apron's own (`apronTurned`). A reversed apron's twin (`halfTurnInPlace`) keeps its swing: the
  half turn is about the same vertical through the same centre.
- **A8. Words.** `apronAtCorner`, a Plans/readout note as the stretcher's angle note, a loose refusal that names the angle.
- **A9.** No schema change: every field exists since 86.

## Measured

A 3/4" apron at 30 degrees: the outer corner lands 0.063" past a 1-3/4" leg's edge, 0.116" past a 1-1/2" one's, 0.010" past a 2" one's, inside a
2-1/2" one's. Mortises (1/4" x 2-1/4") and 3/8" dowels are fault-free at 20, 26.6, 30 and 35 degrees on 1-1/2" to 2-1/2" legs, but for a dowel at
35 degrees on 1-1/2".

## Found on the way

Turned 90, a length runs toward -Z, so the frame's `min` end is at the world max; `tenonPlan` moved the corner back by the min end's tenon
whichever way the run went. Equal tenons hid it; a through apron between legs of unequal depth was misplaced and Fit threw. Fixed.
