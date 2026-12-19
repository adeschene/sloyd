# Stretch along a box-jointed corner's joint line (fu 547 residue: box joints)

Date: 2026-12-19. Status: BUILT on `stretch-boxjoints-547`, not merged. Decisions are Claude's calls under the user's "use your best
judgement" (2026-12-19: "choose a feature-sized task/follow-up … build/test/ship it").

## Problem

fu 547 shipped dovetails (merge `c366f08c`); box joints along J still refuse (`boxJointsAcross`), so a box-jointed drawer box
cannot be made taller or shorter. Unlike a dovetail, whose layout is derived from the J span at read time, a finger joint is
STORED CUTS laid out for one span (inv 61): the notches must be rewritten.

## The named remedy, measured

"Re-plan through `boxJointPlan`" is not used as the implementation: the planner mints ids from `nextId()` (`Date.now()`), so the
preview and the action would differ and two occurrences of one definition would fail the copies post-condition; it re-plans
every corner the ids make, needs `swap` recovered from the stored phase, and runs the plain-stock and feature refusals. It IS the
test oracle: the drawer planned fresh at the new height cuts exactly the notches the stretch re-lays.

## Rules

- **R1. Re-lay in the layout's ONE home.** `relaidFingerCuts(set, length, start)` (`boxJoints.ts`, inv 61) re-lays one recognised
  set over a new J length with `fingerLayout` and `notchCuts`: the finger width, depth, end and span start (`span[0]` or 0) kept;
  the odd finger stays at the end it is at and full fingers start from the other, whose finger-or-notch state is kept (no odd
  finger: from `start`, the planner's start edge, J's world max, passed by `stretchPart` as `far`). Two mates stretched together
  re-lay from the same world end with the same layout, so they stay exact complements. Ids: the set's own in segment order, an
  added notch `<last id>~<n>`: a pure function of the part (preview = action; every occurrence of one storage agrees).
- **R2. `stretchPart`.** Along J (`dim !== d`) a set whose span (`span` or the whole J) the line crosses is re-laid over
  `length + δ`; its notches leave the `stretchCut` pass and the new ones take the first one's place. A set wholly on one side follows
  its side through `stretchCut` (an uneven Front stretched in its plain wood). Refused (`boxJointsAcross`): a part jointed on both
  dims (conservative: fu 882 B-1 reads a corner cut across ends), and a shrink whose removed wood is not inside the span. Refused
  with their own sentences: fewer than five fingers (four since fu 489) (`boxJointsTooShort`), an even count on a span-read (uneven, taller) set
  (`boxJointsOdd`, the uneven clause's odd-N rule). On `dim` unchanged (a line in a zone refuses).
- **R3. Mates in lockstep, by THE pairing.** `stretchPlan`, after the copies and links post-conditions (the dovetail review's
  order), when a grown part has a finger set: every corner `fingerCorners` pairs before that holds a grown part must pair after
  with the same partner (keyed by part id and end). Else `<part>'s box joints meet <mate>, which would not stretch with it — select
  both, or move the line.` (`boxJointMateStays`) when the mate did not grow, `boxJointsAcross` otherwise. A set re-laid that no
  corner paired before (an orphan, or a misfit the pairing does not read) refuses `boxJointsAcross`: re-laying it alone could
  hide a stale joint. Not a misfit decision (inv 61's prohibition): it only checks that the joint the pairing read is still read.
- **R4. Count follows the span** (Claude's call): the finger WIDTH is the design (typed at Box joint), so the count changes with
  the height, as the planner would lay it; this differs from dovetails (R4 there kept the tail count, whose width is derived).

## Amended after review (fresh agent, 2026-12-19)

- **Ids from the stored frame (Important).** Linked sides, one mirrored along J, made `stretchPlan` throw: R1's ids were counted in
  part-local order, which a mirrored user reads reversed, so the two users wrote different cut lists to one Shape and the copies
  check hit its "lowered unexpectedly" assertion. Ids and the returned order are now counted from the STORED J min
  (`relaidFingerCuts`' `idsFrom`: `stretchPart` passes `'max'` when the world part is mirrored along `d`, inv 44's flag), and the
  new notches take the LIST place of the set's first cut. A Shape whose re-laid users still disagree refuses with `linkDiffers`
  (defensive: an asymmetric layout on a reflected user already splits the Shape and the links post-condition refuses it).
- **A selected mate that moved whole** gets `boxJointsAcross` ("move the line"), not "select both".
- **The pairing gate is for J only** (advisor): a stretch along a set's own `dim` leaves a mate behind as before (an orphan note).
- **The size limits:** `stretchPlan` reads `capFault` (a re-lay adds notches), so the preview refuses what the store's `edit()` would.
- **The orphan rule** no longer infers which sets were re-laid: any along-J set of a grown part that no corner paired before refuses,
  exactly as before this change.

## Non-goals (record-only residue)

- A pass-1-read uneven Front (UC-SD5: plain margins finger-shaped) re-lays its whole-J reading; the pairing post-condition then
  refuses it. Rare; refused, never wrong.
- No preview line for a changed finger count (the notches are drawn).

## Tests

`stretchBoxJoints.test.ts` (oracle: `boxJointedDrawer({ h })` / `unevenBoxDrawer({ h })` planned fresh, notch regions at 1e-9;
every corner still pairs; no misfits): grows and shrinks across count changes (12 → 17, 18, 13, 5, 5, 10 fingers), an odd finger
with Swap fingers, ids, too short, a mate left out, deepen/widen unchanged, an orphan, a definition placed twice (one: copies;
both: passes with agreeing ids), the uneven drawer (±2 fingers, +1 refused, a line in the Front's plain wood). `stretchPart.test.ts`:
the rail re-laid, too short, both dims, the uneven Front's three lines, an even count, a shrink out of the span. Mutations red: the
gate off, `nextId` ids, notches left in `stretchCut`, the even guard, the anchor at the odd end, the phase read at min, the band
guard, the orphan rule, the both-dims guard.
