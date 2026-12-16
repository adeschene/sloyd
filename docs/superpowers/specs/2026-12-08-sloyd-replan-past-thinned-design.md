# Re-plan a corner past a thinned part (fu 982 (a)) — design

**Status:** Approved in outline by the user 2026-12-08 ("Move the part out", over "Trim the ends" and "Keep refusing"); details
below are Claude's calls, recorded with their reasons.

## The problem (measured 2026-12-08)

Properties keeps a part's STORED min corner when its thickness changes. Thinning a part on the min side of its corners (Side left,
Front) keeps its outside face, so the corners' ends still lie in its slab and Dovetail / Box joint re-plans them. Thinning a part on
the MAX side (Back, Side right; or any part a turned copy puts there) pulls its outside face in: the partners' ends now run past it,
`reach` finds no end in its slab, and:

- selecting Back with one or both sides: **"These parts don't meet at a corner."** (both kinds);
- selecting all four: the Front's two corners are re-cut, the plan notes **"Back isn't at a corner with another selected part."**,
  and Back's corners keep the old depth (the misfit note stays).

The misfit notes (fu 514, fu 980) tell the user to "move Back to meet this end" by hand first.

## The decision

The planner MOVES the thinned part out along its thickness axis, so its outside face meets the ends again, then plans as today.
The box keeps its outside size (a drawer opening or slides), which is what thinning a min-side part already does, and what the notes
already tell the user to do.

## Design

**D1. Recognition: never by proximity.** A corner is recognised past a part only through the misfit deciders' own restored-thickness
retry (`restoredCorner`, `restoredFingerCorner`, both twins of `restoredTwins`), exposed to `planCorners` as a new optional
`JointKind.restored(a, b)` hook returning the corner with the restored TWIN in place of the thinned part, and which end is the twin.
It is asked only for a pair `cornerCandidate` rejects AND where one of the two parts stores a joint of this kind (`jointedDims`
non-empty), so a joint-free pair never calls it (the misfit decider's lesson: an unguarded retry cost 170 ms). A back deliberately
set in from the sides' ends carries no joint cut for a thicker back and is never moved.
**What changes:** only selections where a restored corner exists. Selecting all four parts of a drawer whose Back was thinned now
plans FOUR corners where it planned two (the point of this round). Every selection with no restored corner plans byte for byte as
before.

**D2. The move.** For a restored corner, the other end `e` (the one that runs past) has `e.far` = the twin's outside face. The thinned
part `P` is shifted along `e.k` by `e.far − (P's face on e.side)`: exactly onto the ends (inv 25: computed, never rounded). Every
selected corner of `P` gives its shift; they must agree to `EPS` (else refuse, D4). The moved `P` replaces `P` in the selection,
`cornerCandidate` is re-run on it (it must now pass; else the corner is not made and the old `noCorner`/`cornerIgnored` copy stands),
and the rest of `planCorners` runs unchanged on the moved part. The new world position is written by the planner's existing
`writeCorners` (`writeBackParts`, keepWorld; inv 46): in a Definition every copy moves; a Shape's users keep their own positions
(position is OWN).

**D3. The closure.** Every world part whose end runs past `P` (its pair with `P` fails `cornerCandidate` and passes `kind.restored`)
must be selected. Otherwise moving `P` would leave that corner wrong: refuse, naming it.

**D4. Refusals, all before any mutation (invs 61, 62: every refusal before `edit()`), in this order, each naming `P`:**
1. the shifts of `P`'s corners disagree (an end nudged after thinning): `P`'s corners don't agree on where it should be;
2. the closure (D3): a part whose end runs past `P` is not selected;
3. `P` carries a joint feature that pairs with another part. *Amended 2026-12-09 (fu 989, the user's pick; the original rule refused
   any hole row, mortise, tenon, slot, kerf or face slot, pairing or not):* first the kind's plain-stock rule on `P` (a part it
   refuses anyway is never told to move itself); then (a) a HOLE between ANY world occurrence of `P`'s storage and another world
   part, either way round: a bore of the occurrence whose world box comes within `TOUCH` of the part, or a bore of the part reaching
   the occurrence (a pilot drilled into `P`'s edge from below) (`holeAgainst`; CONSERVATIVE: it may pair with something no
   recogniser reads, a cam's bolt or a screw pilot; *amended 2026-12-16, fu 1098: an open notch's box stops at the part along its
   open edge, `notchClipped`, so its air reaches nothing*), judged before the move; (b) a face BISCUIT joint (`biscuitJoints`) with an occurrence of `P`'s storage that the WRITTEN
   plan no longer recognises (`lostJoint`, beside D4.4). Words: `<P> would move <d> out to meet the ends, which would pull its <holes |
   biscuit slots> away from <X>: move it yourself first.` Every other joint feature never reaches this step: a moved part is a corner
   part, so the kind's plain-stock rule refuses a tenon, mortise, miter slot or key kerf on it; a pairing bore's mouth lies on its
   partner, so (a) refuses it. A hole or slot that pairs with nothing (a pull's bore, a slide's screw holes) moves with `P`.
4. a CONTACT the move would change: judged for EVERY world occurrence of `P`'s storage (`storageKey`; in a Definition every copy
   moves, D2), each moved by the same shift in its own world frame, against every other world part `X` (its own corner partners
   included: their ends run through its slab, OVERLAPPING before and after, so they never refuse; Amended in build, M11). On world extents (`partBounds`, so a leaning `X` reads its real extent, inv 57), the relation is
   one of three states: APART (some axis's gap more than `TOUCH`), OVERLAPPING (every axis more than `TOUCH` deep) or TOUCHING (the
   rest). Allowed: the same state before and after, or APART → TOUCHING (the move only returns `P` into wood it occupied when the
   joint was cut). Every other transition refuses: a lost touch (a divider butting Back's inside), a lost engagement (a bottom in a
   groove in Back, shifted past the groove: OVERLAPPING → APART, or OVERLAPPING → TOUCHING), a new overlap.
D4.4 is judged on the WRITTEN plan (`writeCorners`), so it comes after every refusal of the planner's own steps, just before the
link post-condition (Amended in build: the occurrences' after-places exist only there).
The words are a new `CornerCopy.moveOut` family (one function per reason), in `cornerText.ts`, shared by both kinds' copy.

**D5. A note says what moved.** A plan that moved a part adds, after the kind's first note: `Moved Back 1/8" out to meet the ends of
Side left and Side right.` (document units; the string is built in `boxJointText.ts` / `dovetailText.ts`, which already take the
`→ units` edge, never in `cornerText.ts`; names through `nameOf`).

**D6. The misfit notes and cut-list warnings are NOT changed (open question for the user).** Today's fu 987 past form ("move Back to
meet this end, then select both parts and Box joint them again …") stays true in every case, including every D4 refusal; a wording
that says the planner moves Back would be false exactly when it refuses. The user picked that copy (fu 987); whether to mention the
new behaviour is theirs to decide.

## Non-goals

- A part reached through a MIRRORED instance: still refused at step 2 (unchanged).
- Trimming the ends instead (the declined option).
- A thickened part (the ends now short of its far face): today's planner already re-plans it (the end is in the slab).
- The misfit decider: unchanged (D1 reuses its retry; it stays THE decider, invs 61 and 62).

## Tests (TDD; each mutated)

1. Both kinds, Back and Side right thinned: selecting the part and its corner partners plans, moves `P` by exactly the overrun,
   the corners' depth is the new thickness, the misfit decider then returns `[]`, outside extents unchanged, ONE undo entry.
2. All four selected: four corners planned (today two), the note D5.
3. Closure: Back + Side left only → refusal D4.2 naming Side right; nothing mutated.
4. A set-in back with no joint cut for it → today's `noCorner`, unchanged (proximity never moves anything).
5. Disagreeing shifts (one side nudged 1/16") → D4.1.
6. A divider butting Back's inside face → D4.4; a bottom under the walls, a bottom in a groove in Back deeper than the shift → plans;
   a groove shallower than the shift (the bottom would come out of it) → D4.4.
7. Holes on Back → D4.3 *(amended, fu 989)*: a pull's hole on the outside face moves with Back; a hole in its bottom edge refuses
   naming the Bottom under it, and moves with no Bottom; Back face-biscuited to the Bottom refuses; a mortise meets the plain-stock rule.
8. A Definition placed twice (one copy turned 180), Back thinned: plans, both copies' Backs move. A second copy whose Back touches an
   extra part (a cabinet divider butting it) the first copy lacks → D4.4.
9. A half-blind dovetail drawer whose pins part is thinned by more than its lap: moves, lap restored.
10. Byte for byte: every existing planner test unchanged; a joint-free selection never calls `kind.restored`; a select-all over a
   large project stays inside a perf guard.
11. Rules at ship time: invs 61 and 62 gain "a part is MOVED by a corner planner only through `kind.restored`, never by proximity",
    full in `docs/invariants.md`, condensed in CLAUDE.md.

## Amended (build), 2026-12-08

- **A1. ENGAGEMENT (review, measured).** A drawer set flush beside or behind the thinned one puts an end on the part's OLD outside
  face, and the restored retry pairs it: every flush-neighbour layout (both kinds, Back or Side right, side by side or back to back,
  8 cases) refused as a closure naming the neighbour. A "held flush elsewhere" rule (fu 891's) dropped real partners too (both ends
  are flush twice there). The rule built: a restored move counts only when the end's part ENGAGES the thinned part, its slab
  overlapping the thinned part's run by more than `TOUCH` (`engages`, inside `moveFor`, the ONE test the pair loop and the closure
  share). Pinned by 8 tests; the closure's normal-corner clause keeps `engages` as a conservative guard no fixture reaches.
- **A2. D4.4 partners.** Judged against every other part, its own corner partners included (they overlap it before and after;
  excluding them changed no outcome, mutation M11).
- **A3. The gate.** `jointedDims` is asked once per board (it recognises; per pair it cost 110 ms on an 80-part select-all). Test 10
  became two perf guards (fitting ≤ 90 ms, every Back thinned ≤ 150 ms) rather than a call spy.
- **A4. Tests 8–9 as built.** A mirrored copy (Side right thinned across the mirror axis) and a half-blind Back thinned past its lap
  (moved, lap restored; within the lap nothing moves). One undo entry and the refusal's no-entry are store tests.
- **A5. Callers.** Only the Box joint and Dovetail panels and their store actions call the planners; Refine, Repair and joinery
  never do, so no automatic path moves a part.

