# Sloyd — profiles round a pocket's mouth (fu 1156 (a), 1152 (d)'s roundover half) — design

**Shipped:** merged in `163fc75f` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Date: 2026-12-21. Claude's pick under the user's "Choose another feature-sized follow-up and build it"; every ruling
below is Claude's call (the user delegates; each says why and what pins it).

## Intent

fu 1150 (b) let a profile run round a handhold's or cut-out's mouth when the opening is cut right through. A recess or a
pocket (the same forms routed to a depth from one face) refused it (`no-opening`). A roundover or chamfer round a
pocket's mouth is ordinary bench work (a recessed lid, a tray, a pull): a bearing-guided bit runs round the pocket wall.
Goal: the same run `{ around }` round a recess's or pocket's mouth on the face it is open on. Non-goals: a rounded
floor (a core-box bit, 1152 (d)'s other half), a profile round the floor, stopped runs round an opening (1156 (b)).

## Approaches

1. **Sweep the opening's chords as today, and give the floor back** (picked): the run's path is the opening's chords; the
   opening's own region becomes wood under the run (one more `restPieces` piece, convex-split when needed), and the
   curves loop then carves the pocket through `recessView` exactly as on a plain pocket. One builder, no new body kind.
2. A new "recess-aware" sweep that clips each band at the floor: more code, and the depth rule (M2) makes the clip empty.
3. Carving the pocket first and sweeping round the hole's rim: the swept intersection runs before the curves loop
   (inv 48's order), so this would reorder `boardBodies` for every part. Rejected.

## Rulings (Claude's calls)

- **M1. Open on its own face only.** `openingCurve(board, id, face)` takes the profile's face: a through opening is open
  on both faces, a recess or pocket only on `recess.face`; on the other face the run is KEPT and faulted `no-opening`
  (as a recessed opening was before). Why: the other face is solid wood there. Pinned by the wrong-face tests and the
  panel's `face` mutation.
- **M2. The run must stop above the floor: strictly `depth < recess.depth`** (`reachDepth(p)[1]`, the depth down the
  wall, not the reach across the face). Equal or deeper faults `past-floor` (kept, builds nothing, as every fault). Why:
  at equal depth the bearing has no wall to ride and the profile's last edge lies on the floor; a 1/64" wall passes.
  Pinned by the strict and depth-axis mutations (an asymmetric chamfer: 1/2" across, 1/8" down passes a 3/8" pocket;
  1/8" across, 7/16" down faults).
- **M3. The floor is built, not cut**: the opening's region joins `restPieces` (wood right through), then the curves loop
  subtracts the pocket (`recessView`). The oracle: the wood the run removes round a pocket equals what it removes round
  the same through opening, and the part stays watertight (`unmatchedEdges` 0), both faces, cut-out and handhold forms.
- **M4. No schema bump.** Master's loader keeps a run `{ around }` naming a pocket (a known run key, a curve that exists)
  and faults it `no-opening`, keeping the pocket; verified by a probe on master. So a rollback costs nothing but the
  rounding: the profile reads as faulted, the pocket stays.
- **M5. The Add item** `Round the pocket` / `Round the recess` presets the profile on the recess's face (`Top` or
  `Bottom`), a 1/4" roundover, else 1/8" where 1/4" would reach the floor, else no item. Why: the most common bit sizes;
  a 1/4" pocket takes only the 1/8".
- **M6. The words** `pocket` (a cut-out's form recessed) and `recess` (a handhold's form recessed), from
  `openingWord`, in the Add item, the bench line and the Plans key.
- The refusals: the Curves row refuses making the pocket shallower under the run (`The roundover would reach the floor —
  reduce the roundover first.`) or moving it to the other face (`no-opening`'s); the profile row refuses a size or Face
  that would fault (`Reaches the floor, leaving no wall below it — make it shallower first.`; `Runs round an opening
  that is not open on this face — pick a handhold, cut-out or pocket open on this face first.`). The fault text moved from
  "no longer cut right through" to "not open on this face" (1157's string).

## Residue

fu 1158 (record-only); copy and look review fu 1159.
