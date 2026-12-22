# Sloyd — aprons between legs that are not square to each other (fu 679)

2026-12-22, the autonomous backlog run. Every ruling is Claude's call (the user delegates them). DRAFT.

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
- **A3. The ends.** The frame's fitted planes, unchanged: a 30 degree end is an `across` slope of 0.577. A corner that leaves the
  leg's entry face refuses, on a diagonal in words about the corner.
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

## Measured (to fill in at step 0)
