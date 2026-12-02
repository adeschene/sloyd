# Sloyd — Domino corners on LINKED legs: a fixed face rule (fu 936)

Date 2026-12-02. **No schema change** (rollback free). Follows the Domino corner stagger (fu 932 M3,
`2026-12-02-sloyd-domino-corner-stagger-design.md`). Approach 1 ("a fixed face rule") picked by the user 2026-12-02.

## Why

Linked legs (a Shape, fu 931) share ONE mortise list: whatever Add apron cuts into a face of one leg is unioned into the Shape and
cut into that face of every leg. A Domino table on linked legs fails today, measured with 5x30 on the fixtures:
- legs at turn 0 (`linkedTableDocument(true)`): front and back aprons go on; the first SIDE apron refuses at the corner (the stagger
  is not tried on a shared part, fu 932 M3's ruling);
- quarter-turned legs (`quarterTurnedLinkedTableDocument`, each leg's two inside faces the same two local faces): the FIRST apron
  refuses (`apronLooseLinkedMeet`): its two ends land on two ADJACENT faces of the Shape, so its own Dominos meet in every leg.

"The later apron moves" cannot work through a shared list (it moves face P at one corner and Q at another; the union then holds a
centred P and a centred Q, which cross). The rule has to be per FACE of the shared part. Success: a Domino table on linked legs, in
either arrangement, builds through Add apron in any order.

## Goals, non-goals, anti-goals

- Goal: on a part whose storage is shared, a planned Domino entering one fixed pair of its faces is always offset along its run by
  the clearing step; Dominos entering the other faces stay centred. Order-independent; nothing stored ever moves.
- Non-goal (builder check Q1, Claude's call): Loose tenon the joints over linked legs. It refuses the WHOLE action at step 9 today
  (`oneTargetPerGroup` / `looseLinkedDisagree`) for shop-made and Dominos alike, on both fixtures: each leg's list differs (turn 0) or
  is ordered by joint (quarter-turned). Making it pass needs a union or an order-free compare in step 9, shared with every planner in
  `splines.ts`; recorded as a follow-up (ask first). Add apron is the path that plans linked legs (its own union), so it is the scope.
- Non-goal (builder check Q2, Claude's call): any shared part other than Add apron's linked legs. The face rule applies ONLY to the
  parts Add apron names (`offsetFaces`); a linked case side or a definition placed twice through Loose tenon the joints is untouched
  (no needless offsets on broad faces, no direction question in a shared part's frame).
- Non-goal: unlinked parts (fu 932 M3's "later moves" rule, unchanged byte for byte); shop-made loose tenons (unchanged); choosing the
  offset faces in the UI; head-on Dominos into opposite offset faces of a linked post (both move the same way and still meet: skipped
  as today, recorded).
- Anti-goal: an offset that depends on add order, or that a later Add has to undo; any change to an already stored mortise.

## Approaches

1. **A fixed face rule (chosen).** Every shared face is consistent, so any order works and the quarter-turned first apron works. Cost:
   a linked leg that only ever takes one apron on an offset face carries an off-centre Domino it did not need.
2. Offset only when needed: order-dependent through the union; the quarter-turned table still fails on its first apron.
3. Move the earlier apron's Dominos when needed: rewrites made joints (both halves, every link-mate); against "nothing stored moves".

## What

**The offset faces.** On a part in the planner's new option `offsetFaces` (world ids; Add apron passes its Shape-user legs, the ones it
plans standing alone, `plainOf`), a planned Domino entry whose mortise enters a **`thickness`** face
(`face === 'thickness'`, either side) is OFFSET; one entering a `width` or `length` face is not. The faces are the part's own (local),
so every link-mate agrees. (On an upright leg the width and thickness faces are its four sides: two adjacent sides are always one of
each, so a corner always pairs a centred Domino with an offset one.) Claude's call: thickness rather than width, arbitrary but fixed.

**The offset.** For a joint `L` with an offset entry, before step 7: `s = ceilGrid(W + TOUCH)` along the run (W the Domino's width
along the run, the table's), in the direction fu 932 M3's tie rule gives (up the world when the run has a vertical component, else
toward side A's run start in its stored frame), as `shift.set(L, s)`: the same `shift` map, the same `x = x0 + s·dir` on both sides, so
the pair coincides. `s` clears a centred Domino of the same size at the same height on the adjacent face by TOUCH. When `s` takes a
station outside the usable run (`runBounds`), the joint is SKIPPED with a new sentence (draft, copy review owed):
`<part> shares its mortises with other parts, so its Dominos on this side are set off-centre to clear the next side's, and the joint
isn't long enough for that (try a shorter size)`.
In Add apron every joint is a new, unshared apron and one leg, so a joint's two sides never disagree (builder check Q3: moot in scope). Every skip re-runs from these face offsets (they
are re-set, not cleared, by `skipTaken`, since they do not depend on other joints).

**Then, as today.** Step 7, step 8 and the assertion judge the offset joint. A shared part is still never staggered by the corner
rule (fu 932 M3): an offset Domino that still meets something there (another apron at another height, a stored centred Domino from an
older build on an offset face) is skipped in `dominoLinkedMeet` words.

**Add apron** (`aprons.ts` `loosePlan`): passes its Shape-user legs as both `noStagger` (unchanged) and `offsetFaces` (new). A
face-offset joint that still meets something on the shared leg is skipped in `dominoLinkedMeet` words (the `linked` test comes before
the "already shifted" early return in `dominoSkip`). The union, exact reuse and the fault check are unchanged: an offset
mortise is reused exactly by the next apron that needs the same one. A Domino is never searched shallower (unchanged).

## Worked (the builder pins these)

- Turn-0 linked table, 1-1/2" legs, 3" × 3/4" aprons, 5x30 (W 19 mm): front and back aprons enter the legs' WIDTH faces (centred,
  y 26.5); the sides enter THICKNESS faces, offset up ceilGrid(0.748 + 1/32) = 13/16" (y 27.3125). Any order: 8 joints, the same
  mortises.
- Quarter-turned linked table: each apron has one end centred (width face) and one offset (thickness face); 8 joints in any order.
- Unlinked legs: unchanged (fu 932 M3 tests stay green untouched).

## Tests and checks

Unit: both fixtures, all 24 add orders give 8 joints and the same leg mortises; Loose tenon the joints over linked legs refuses as
today (unchanged); a linked leg with one apron only on a thickness face: offset; no room (2" aprons) → the new
sentence; a definition placed twice still refuses as today (Add apron's copy rule); shop-made on linked legs byte for byte. Mutate:
offset on width instead of thickness (order test fails), drop the offset on side B (assertion throws), drop the run bound.
Browser (dev, the user's Chrome): a quarter-turned linked Domino table, four Adds. By eye owed.

Docs: inv 71's stagger clause gains the face rule (full and condensed); fu 936 closes; a copy-review fu for the new sentence; the
record-only head-on case.

## Amended (final review, Claude's call under "use your best judgement")

- I1: an offset that does not fit the usable run no longer SKIPS the joint (the `dominoLinkedNoRoom` sentence is gone): the Domino stays
  CENTRED, as before the rule, and step 7 refuses only what really meets. On two linked legs a narrow side apron builds again.

## Left to the builder

Where the offset is set (a per-joint pass after step 6, before the corner loop); the rename's reach; the new text function's name.
