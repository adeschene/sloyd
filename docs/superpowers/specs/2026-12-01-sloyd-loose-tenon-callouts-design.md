# Sloyd — loose tenons named on Plans and drawn as wood (fu 904 + 909)

Date 2026-12-01. No schema change. Follows the loose tenons round (fu 674, inv 71, spec
`2026-11-30-sloyd-loose-tenons-design.md`) and copies two shipped patterns: slot joint callouts
(`2026-11-13-sloyd-slot-joint-callouts-design.md`, `slotJointKeys.ts`) and keys and through splines drawn as wood
(`keyHalves`, `throughSplineHalves`, BoardMesh's `splineHalves` prop).

## 1. Intent

A loose tenon is two blind mortises facing across a contact (inv 71). Nothing about the tenon is stored, so today every
reader except the cut list, Buying and weight sees two unrelated mortises:

- **Plans (fu 904).** The key prints each mortise as `Mortise 1/4" × 1" × 5/8" deep in …, centred …`, one line per mortise.
  A woodworker reading the sheet can't tell that these are halves of a loose tenon. Splined, keyed and biscuited miters and
  biscuit joints already print their joint (`Splined miter, 3 slots …`).
- **Viewport (fu 909).** The joint is drawn as two empty mortises. A section cut, X-ray or exploded view shows holes where the
  tenon sits. Keys and through splines are drawn as wood in their joint.

The user left the how to Claude ("use your best judgement", 2026-12-01). Every choice below is Claude's call, made against the
patterns the two earlier rounds set.

## 2. Goals, non-goals, anti-goals

**Goals**
- G1. On Plans, a JOINED loose-tenon mortise keys as its joint, one line per joint per part, in the slot callouts' grammar.
- G2. In the viewport, each joined mortise draws the tenon's engaged wood (its half) inside its part, in the tenon's
  material colour (part A's, inv 71). Explode, hide, X-ray fade and the section plane follow, because the half lives in the
  part's group as keys do.
- G3. A loose-free document, and every unjoined or faulted mortise, is byte for byte as before: the key line, its tags, and the
  viewport (no object, material or memo churn).

**Non-goals**
- A tenon floating WHOLE between parts in exploded view (it would need an object owned by no part; a key splits the same way).
- Section CAP fill for the tenon, on screen or on Plans (the spline and key equivalent is fu 796/805, still open). The section
  plane clips the half's mesh as it clips a key's, so a section shows the mortise as a VOID, as the through splines round
  ruled for splines (C12: a section shows a void; DoubleSide was tried and reversed). The tenon shows in X-ray and exploded view.
- Plans DRAWINGS (lines): unchanged. The mortise lines stay; only the key's words change.
- Round-ended shapes (fu 898), hardware counting (fu 899), callouts on the cut list.
- Memoising `looseTenonJoints` across all its readers (fu 910 beyond the viewport).

**Anti-goals** (failure even if it works)
- A second recogniser or any proximity test. Both readers take pairs ONLY from `looseTenonJoints` (inv 71's prohibition).
- A cut-tenon-seated mortise (`mortiseJoints`) taking loose-tenon words. The recogniser already excludes them; nothing here
  may re-include one.
- A faulted mortise taking joint words (the recogniser already drops faulted candidates; the key re-checks, as slots do, §4.4).

## 3. Approaches

**Plans.**
- (A, chosen) Widen `slotJointKeys.ts`: a new kind `'loose-tenon'` and family `'mortise'`, fed from `looseTenonJoints` through the
  same per-copy → stored-group mapping (`copyJoints`, `groupJoints`, `planSlotJoints`). One lookup, one cache, one prop already
  plumbed through `PlansSheet` → `PlanTrio` → `partFeatures`. The "every world copy in the same joint" rule and the mirrored-copy
  set comparison come for free.
- (B) A separate `planLooseJoints` lookup and a new prop. It repeats the mapping logic and the cache for no gain.

**Viewport.**
- (A, chosen) `looseTenonHalves(flat)` in `looseTenons.ts`, `keyHalves`' shape (`Map<flat id, { pieces, material }[]>`), merged into
  Viewport's existing `splineHalves` map. BoardMesh needs no change.
- (B) One whole tenon per joint as a scene object of its own. Explode moves parts, not joints, so the object would either stay in
  one part's mortise or float with neither. It also needs its own pick, hide and X-ray rules.

## 4. Plans key (fu 904)

4.1 **Lookup.** `SlotJointKind` gains `'loose-tenon'`, `SlotFamily` gains `'mortise'` (mortise ids are their own per-board scope,
inv 33). `copyJoints` adds, for each `looseTenonJoints(flat)` entry, side `a` with the pairs' `ma` ids and side `b` with their
`mb` ids, grouped by PLACE = `${face}:${from}` (the mortise's face axis and side, as face biscuit slots group; one row on one face at
one contact is one joint). It runs only when
`hasLooseCandidates(flat)` (the G5 gate), so a loose-free document does no work. `groupJoints` adds every stored mortise id under
`'mortise'`. Nothing else in the module changes.

4.2 **Key.** In `partFeatures` the mortise loop goes through the same `walk`/`settle` machinery as slots. An unjoined mortise
keeps its line exactly (`mortiseText`, kind `'mortise'`, its tag and true axis unchanged). A joined one keys its joint: one
feature per joint and per distinct line text, placed where the first member's line stood, with every member's existing tag and the
first member's true axis.

4.3 **Words (draft, to a copy review).** `looseTenonKeyText(mortises, units)` in `looseTenonText.ts`:
`Loose tenon, <n> mortise(s) <W> × <T>, <depth> deep`, where `W` and `T` are the larger and smaller section sizes and `depth` is
THIS part's mortise depth (the number the person at the bench cuts on this part). This is the grammar of
`Splined miter, 3 slots 2" × 1/8", 1/2" deep`, which also describes the part's slots, not the spline. The tenon's own size stays
on the cut list. Members whose text differs (a hand-mixed row) split into separate features, as slots do.

4.4 **Faults.** A mortise with a `mortiseFaults` fault never takes joint words, whatever the lookup says (slots' §4.4 rule).

4.5 **Order.** Mortise features keep their place in the key. The joint feature replaces its first member's line, so no other
feature moves.

## 5. Drawn as wood (fu 909)

5.1 **Halves.** `looseTenonHalves(flat)`: empty unless `hasLooseCandidates(flat)`. For each joint and each pair, a half for each
side: the mortise's `MortiseShape` (`mortiseShapes(b)`, found by id) cut at `h = depth − c` (`c = mortiseClearance(flat.units)`),
i.e. the piece (`convexPiece` over its planes, as `keyHalves`) bounded by the four mouth corners and the four points `mouth[i] + (bottom[i] − mouth[i]) · h / depth`. This is the
tenon's engaged wood (the same `h` `looseFills` weighs). Both halves take `looseTenonOf(...).material` (part A's, inv 71). A
missing or degenerate shape yields no piece for that half, never a throw.

5.2 **Viewport.** The `splineHalves` memo merges `looseTenonHalves(flat)` as it merges `keyHalves`. BoardMesh draws it already:
hull in the part's group (`pointToLocalXYZ` first), its own colour, faded with X-ray, clipped by the section plane, offset with
explode, hidden with the part.

5.3 **Cost (Claude's call, builder check 2).** `hasLooseCandidates` is a weak gate: every apron-tenoned or hand-placed M&T table
with blind legs passes it, so without care each edit (and each drag frame, the memo keys on the document) would run
`mortiseJoints` and `mortiseFaults` for projects with no loose tenon at all. This round MEASURES it on a tenoned-apron table and a
loose-tenoned carcase (drag-frame cost of the memo), and adds a perf guard in the house style (`keysPerf.test.ts`: a minimum of
9, lowered only, inv 50). If the measurement shows a cost, the recogniser is cached per flat document (a `WeakMap`, as
`slotJointKeys.ts`), which serves the Plans lookup too; the measurement and the decision are recorded on fu 910.

5.4 **Picking.** As keys: the half is part of the part's meshes. A click on it selects the part.

## 6. Invariants and docs

- Inv 71 gains one sentence (full text in `docs/invariants.md`, condensed in `CLAUDE.md`): the Plans key and the viewport read
  pairs only from `looseTenonJoints`; the key's joint words come from `slotJointKeys.ts`, the halves from `looseTenonHalves`.
- `docs/module-map.md`: `slotJointKeys.ts` (now slots, kerfs and loose mortises) and `looseTenons.ts` (halves).
- No `docs/versioning.md` change.

## 7. Tests

- `slotJointKeys.test.ts`: a loose pair keys as one joint on both parts; a mortise seated by a cut tenon is not loose; a Shape whose
  users are joined in one copy but not another returns undefined; a mirrored instance compares as a set; a loose-free document's
  map equals today's (mutation: drop the gate and the identity test must still pass; drop the `'mortise'` family and the joined
  test must fail).
- `featureKeys.test.ts`: joined row of 2 → one feature `Loose tenon, 2 mortises 1" × 1/4", 5/8" deep`, both tags; faulted member
  keeps its own line; a loose-free part's features deep-equal the pre-change output (pinned literal); metric text.
- Perf guard per §5.3.
- `looseTenons.test.ts`: halves' hull extents equal `T × W × (depth − c)` from the mouth inward, on a square, a turned (90°) and a
  mirrored part; material is part A's on both halves; empty map without candidates.
- `PlansSheet.test.tsx`: a loose-tenoned frame's key shows the joint line.
- Browser (the user's Chrome, dev server): a loose-tenoned door frame: Plans key shows the joint line; in the viewport the
  tenon shows in X-ray and exploded view (each half in its own part) and a section shows the mortise as a void (§2); both halves
  are coloured as part A's wood, part A being the LOWER world index (`looseTenonJoints`' `a < b`), so the fixture states which
  part that is rather than assuming "the rail"; a two-material pair shows part A's wood on both halves. By eye: the look of the halves (owed to the user).

## 8. Builder check (2026-12-01), settled as Claude's calls

1. Section shows a void, not wood: the through splines ruling (C12) stands; the browser check reworded (§2, §7).
2. Cost: measured this round, with a perf guard; cached only if it shows (§5.3).
3. Colour expectation from world order (part A), not from "the rail" (§7).
4. Grouping key `face:from`, not `face` (§4.1).
5. A half is built through `convexPiece(planes)` (the `ConvexPiece` needs planes, verts and volume), as `keyHalves` does.

## 9. Left to the builder

Helper placement inside `looseTenons.ts`; whether `walk` is generalised or a small mortise variant is written (either keeps the
slot path byte for byte); test fixture choice (reuse the loose-tenons round's door-frame fixture).
