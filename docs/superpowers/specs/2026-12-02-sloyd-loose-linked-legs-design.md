# Sloyd — Loose tenon the joints over LINKED legs (fu 938)

Date 2026-12-02. **No schema change** (rollback free). Follows Add apron on linked legs (fu 931, spec
`2026-12-02-sloyd-apron-loose-linked-legs-design.md`) and the Domino face rule (fu 936, spec
`2026-12-02-sloyd-domino-linked-faces-design.md`). Approach 1 ("Add apron's union, in the planner") picked by the user 2026-12-02.

## Why

Add apron builds a loose-tenoned table on linked legs (a Shape): it plans each leg standing alone, then writes the UNION of what every
leg needs into the Shape, reusing an exact match. Loose tenon the joints, run on the same table with hand-placed rails, refuses the whole
action at step 9 (`oneTargetPerGroup`, `looseLinkedDisagree`, "unlink them first"), because step 9 demands every link-mate plan the
SAME list, in the same order. Measured 2026-12-02, four plain 3" × 3/4" rails on the 1-1/2" table, all selected:

| Legs | Shop-made | Domino 5x30 | Add apron ×4 (both) |
|---|---|---|---|
| turn 0, linked (`linkedTableDocument(true)`) | refuses (step 9) | refuses (step 9) | 8 joints, 4 mortises a leg |
| right pair turned 180 (`turnedLinkedTableDocument`) | refuses (step 9) | 4 of 8 skipped (`dominoLinkedMeet`) | 8 joints, 3 a leg |
| quarter-turned (`quarterTurnedLinkedTableDocument`) | refuses (step 9; the sets agree, only the ORDER differs) | refuses (step 9) | 8 joints, 2 a leg |

Success: Loose tenon the joints on linked legs joins everything it joins on the same legs UNLINKED, in all three arrangements, shop-made
and Dominos; each Shape carries one list every user agrees with, fault-free on every user, and the result does not depend on which
link-mate is planned first. (Not "equal to four Add aprons": Add apron's shop-made depths depend on the order the aprons are added, the
first at full depth and later ones shortened against it (fu 922), measured 11/16" then 9/16" on turn-0 legs. Dominos, fixed depth, do
equal four Add aprons.)

## Goals, non-goals, anti-goals

- Goal: on parts linked as a SHAPE, Loose tenon the joints writes the union of every link-mate's planned mortises into the Shape, an
  exact match collapsed to one, and joins everything Add apron would join.
- Goal: Dominos on Shape users follow the face rule (fu 936) exactly as Add apron's do, so both commands agree in any order.
- Non-goal: a part whose storage is shared by PLACEMENT (a definition placed twice): still refuses as today (Add apron's copy rule, fu
  931 remainder, ask first). Spline, dowel, key and biscuit planners: unchanged (`oneTargetPerGroup` itself is untouched).
- Non-goal: choosing which faces offset; any UI change. Unlinked parts and a document with no Shape user in the selection: byte for byte
  as before (every existing planner test green untouched).
- Anti-goal: a stored mortise moved or rewritten; a result that depends on which link-mate was planned first; a union that writes a
  faulted mortise onto ANY Shape user (selected or not).

## Approaches

1. **Add apron's union, in the planner (chosen).** Shape users are planned standing alone; the union is written to the Shape and judged
   on every user; both commands share the rule.
2. Order-free compare plus the face rule only: quarter-turned legs work, turn 0 and 180-turned still refuse. Rejected: half the
   arrangements stay refused.
3. The union inside `oneTargetPerGroup` for every planner. Rejected: widens four other features nobody asked about.

## What

**Who is a Shape user.** A world part in the plan whose `shape` is set and whose storage no other part shares by placement. The union is
per Shape: every world user of that Shape (planned or not) receives it, since they share one list.

**Planning.** A Shape user is planned standing alone, as Add apron does (`plainOf`'s view: its own stored mortises, the link-mates'
not yet written ones invisible to it), with `noStagger` and `offsetFaces` on it automatically (fu 932 M3, fu 936: a Domino into a
`thickness` face offset by `ceilGrid(W + TOUCH)`, else centred).

**The union, judged by the planner's own rules (Claude's call after measuring; replaces Add apron's shallower search here).** Before
step 7, every Shape user sees every link-mate's planned entries as entries on itself, in the Shape's stored (local) frame
(`storedMortiseForm`), an exact duplicate (flags, numbers to 1e-9, Domino, material, ends) counted once. Steps 7 and 8 then judge each
user's whole union as they judge one part's planned entries today: two meeting square are shortened (fu 674), head-on shortened evenly
(fu 907), a Domino never shortened and the later joint skipped (`dominoLinkedMeet`), a fault skips its joint (`looseFaultReason`).
Measured why: all four rails at once on turn-0 legs give a fault-free union at 9/16" (the corner rule already shortened them); TWO
parallel rails give 1-1/16" from opposite faces of the 1-1/2" leg, which meet head-on once unioned, exactly the head-on rule's case.
A shortening is decided once per stored mortise, so every user agrees. Step 9 for a Shape group then writes the union once (order-free:
the agreement test compares as multisets); ids one per distinct mortise. Every WORLD user of the Shape, planned or not, is judged in
step 8 (an unselected link-mate's own cut where a union mortise lands skips that joint). A skip re-runs the plan (today's loop); face
offsets are re-set, not cleared (fu 936).

**Step 10.** The recogniser assertion runs on the written document as today: every live joint's pairs recognised. A union mortise on
a user with no rail there pairs nothing (an empty mortise on an outside face, as Add apron leaves today on turn-0 legs).

**Existing mortises (Claude's call: no reuse in this round).** A Shape's stored mortises are fixed, as on any part (fu 922), and
judged as today: an unpaired stored mortise at a contact (for example an empty union mortise Add apron left on a turn-0 outside face)
skips that joint as today (`faceBlocked`). Reuse would rarely match anyway (Add apron's first apron is deeper than the planner's).
Recorded as a follow-up (ask first). Mixing the two commands on one linked table is therefore not a goal.

**Loose tenon again (Claude's call: unchanged).** Again strips old mortises by contact only, so a union mortise on a face with no rail
would survive its re-plan. Again passes a new option that turns the union off, so it behaves exactly as today on linked legs (step 9
refuses, or `sharedOutsideSelection` first). Recorded as a follow-up (ask first).

## Worked (the builder pins these)

- Each of the three arrangements × {shop-made, 5x30}: Loose tenon the joints on four plain rails, all selected: 8 joints, no skips,
  every leg the same local list (4, 3, 2 mortises a leg), fault-free on every leg; shop-made all 9/16" deep (as measured unioned).
- 5x30, each arrangement: the legs' world mortises equal (1e-9, ids aside) four Add aprons'.
- Order-free: the result is the same with the selection's ids in reverse and shuffled.
- Turn-0, TWO parallel rails (front and back) shop-made: 4 joints; each leg carries both opposite-face mortises, shortened by the
  head-on rule, fault-free.
- Quarter-turned 5x30: every leg width-face centred (y 26.5), thickness-face up 13/16" (y 27.3125).

## Tests and checks

Unit (`looseTenons.linked.test.ts`, new): the worked cases; a link-mate NOT selected receives the union and is judged (a cut on it
where a union mortise lands skips that joint, nothing faulted written); a definition placed twice still refuses (`looseLinkedDisagree`
or today's sentence); unlinked and shop-made-only documents byte for byte (existing tests untouched). Mutate: drop the order-free
compare (quarter-turned fails), drop the face rule on Shape users (Domino rows fail), judge only planned users (the unselected-mate test
fails), drop the mates' entries before step 7 (the two-parallel-rails test faults or the assertion throws). Again on linked legs
behaves as today (its refusal, unchanged). Browser (dev, the user's Chrome): a linked table with four hand-placed rails,
Loose tenon the joints, 8 joints; by eye owed.

Docs: inv 71 (full and condensed) gains the linked clause; fu 938 closes; module map if a helper is added.

## Left to the builder

Where the union sits in `planOnce` (a pass beside step 8, so a fault is a per-joint skip and not a whole-action refusal); whether Add
apron's union code is shared with it or kept separate (Add apron's behaviour must not change: its tests green untouched); per-joint
how a mate's entry is carried into a user's step 7/8 (and back to its own joint when shortened or skipped).

## Amended (build, Claude's call under "use your best judgement")

- Every geometric field of a linked part is shared (inv 45; only id, name, position, rotation and `mirrored` are a user's own), so the
  union is judged ONCE on a representative user, which holds for every user. The test "an unselected link-mate's own cut skips the
  joint" was impossible (a cut is shared): replaced by "an unselected link-mate receives the union".
- Writing the union to ONE user split the link (`linkSplit`): it is written to EVERY world user, raised into its own flags.
- Measured limit (fu 940): after Add apron on turn-0 linked legs, a side rail's mortise meets BOTH stored width-face mortises, so fu 922's
  one-mortise shortening does not apply and the joint is skipped, named.

## Amended (final review, Claude's call under "use your best judgement")

- I1 (FIXED): with Rows Auto, a linked table of thick rails joined 4 of 8 (unlinked: 8): the corner that tripped was shortened by a
  THIRD, still-doubled joint on the union, and C10 retried the wrong one. Every Auto-doubled joint on a Shape target the later joint
  touches is now retried single (pinned).
- I2 (narrowed): with Rows TYPED 2, a linked table joins fewer than unlinked (2 vs 4 on the reviewer's rails): four faces of double rows
  per leg in one union. The success claim holds for single rows and Auto; typed double rows are recorded (fu 942).
- M5 (spec amended, not the code): a Shape user inside a definition placed twice is unioned too (every output sound, measured by the
  reviewer); "storage shared by placement still refuses" holds for UNLINKED copies only.
- M3/M4 (recorded, fu 942): an unselected mate's union mortises can complete a joint with an unselected rail's stored mortises (the plan
  reports fewer joints than it makes), and unselected mates get empty mortises silently where master refused with a reason.
