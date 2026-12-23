# Keys together with a spline or biscuits on one miter (fu 802)

**Shipped:** merged in `c9f7e283` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Built in the autonomous backlog run (the user, 2026-12-21). Every choice here is Claude's call, recorded for review.

## 1. What was in the way
Key, Spline and Biscuit the miters each refused an end holding another's feature. The stored forms, the fault deciders, the
recognisers and every reader (cut list, weight, sections, Plans, Again, Remove) already take both. Lifting the refusals alone would
fail: on a 3/4" frame the Auto key (one, centred, 3/4" deep) meets the centred spline, which starts about 1/2" from the corner, and
on a box the Auto key is deeper than the centred slot.

## 2. The rule
A kerf's bottom is square to the miter face, so over the face it stands on exactly [0, depth] from the corner's edge and its own
width along the edge, at every depth into the wood. Two intervals decide; no box in the part's axes. One home: `keySlots.ts`.

- **K1. Key a splined or biscuited miter:** Auto depth stops 1/8" (3 mm) short of the nearest slot in line with a kerf. In line: nearer
  than the wall, 1/16" (2 mm), across.
- **K2. Spline or biscuit a keyed miter:** on a frame corner a spline's Auto stop at the long point is the key's depth plus 1/8" (3 mm).
  Biscuits are centred in their run, so theirs is raised only when the biscuits, laid out without the keys, do not already clear them. On a
  case corner the kerfs run across the slot and no stop helps: refused when they meet.
- **K3. One gap both ways**, so spline (or biscuit), key, and either Again leaves everything where it was.
- **K4. Auto refuses a token:** less than 1/4" (6 mm) of key depth beside a slot, or of spline past a key. A typed depth or stop may.
- **K5. Refusals name the other feature** and what to change, and only when the corner would take the slots without it. A typed value that runs into it says the same.
- **K6. No schema change.** Both features on one end were always storable.

## 3. By hand
| Corner | Order | Auto gives |
|---|---|---|
| 3/4" box, 45° | spline (or through), then key | slot's near side 0.468", key 5/16" deep |
| 1/2" box | spline, then key | 1/8" left: refused (typed 1/8" is cut) |
| 1-1/2" × 3/4" frame | key, then spline | key 3/4", stop 7/8" |
| the same, through spline | then key | one key in line: refused; two clear it at 3/4" |
| 3/4" box | key (3/4"), then spline | refused; at 1/4" keys it plans |

## 4. Not built (fu 1205)
Keys with dowels; a spline with biscuits; laying a box's slots between deep keys on Auto (a count that happens to clear them plans).

## 5. Tests
`keySlots.test.ts`; `miterPlanners.links.test.ts` runs both orders over every linked pinwheel. Mutants all red but one: dropping
`slot.limit < other`, which matters only where the stock itself already leaves under 1/4".
