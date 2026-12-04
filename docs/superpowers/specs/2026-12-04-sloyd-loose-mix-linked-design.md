# Sloyd — mixing Add apron and Loose tenon the joints on one linked table (fu 940)

Date 2026-12-04. No schema change. The user picked option A ("re-use a mortise already on the leg only on a match, as Add apron
does"), then, after the measurement below, "A, depth from the existing mortise".

## Why

On a table whose legs are linked as a Shape, the two ways of loose-tenoning a rail should mix in either order. Measured on the test
table (four legs, four rails; probes 2026-12-04, not committed):

| Order | Unlinked | Turn 0 | Right pair turned | Quarter-turned |
|---|---|---|---|---|
| Loose tenon the front, then Add apron the other three | 8/8 | 8/8 | 8/8 | 8/8 |
| Add apron the front, then Loose tenon the joints on the other three | 8/8 | 2/8 shop-made, 6/8 Domino | 6/8 | 2/8 |

Add apron already re-uses an exact match on linked legs (fu 931). Loose tenon the joints does not (fu 938 ruled "no reuse"). Two causes:

1. **The union's spare mortise.** Add apron writes its leg mortise into the Shape, so every link-mate carries it. On a mate where it is
   UNPAIRED and sits on a contact, `faceBlocked` sees it and skips the joint `already joined` (every linked arrangement).
2. **Two existing mortises.** On turn-0 legs (shop-made) a side rail's new mortise meets BOTH stored width-face mortises; fu 922
   shortens against exactly one, so the joint is skipped (`would meet`).

**Measured: an exact match rarely happens for shop-made joints.** The spare mortise has the planned mortise's place and size but
not its depth. Add apron's linked search goes shallower than Auto (11/16" on the turn-0 test legs) so a leg's two mortises clear.
Dominos match (their depth is the size's).

## Goal, non-goals, anti-goals

- **Goal:** on Shape-linked legs, Add apron then Loose tenon the joints reaches 8/8, fault-free, on turn-0, right-pair-turned and
  quarter-turned tables, shop-made and 5x30. The order already working stays working.
- **Non-goals:** unlinked parts and definition copies with a stored unpaired mortise at a contact (still `already joined`, byte for
  byte); Loose tenon again (still `noUnion`, fu 941); Add apron (unchanged, but for §6: AMENDED by the final review I1, the user's
  ruling to accept: on linked shop-made tables a side apron meeting two stored leg mortises now plans at Auto instead of the linked
  search's shallower depth, so its own end mortises are deeper, 9/16" → 1-1/16" on turn-0 legs; leg mortises unchanged; pinned in
  `apronLoose.test.ts`).
- **Anti-goals:**
  - a typed field silently overridden;
  - a stored mortise moved, resized or re-minted;
  - a mortise PAIRED on another occurrence of the Shape treated as spare;
  - a re-used pairing reported as `extra` (fu 942 M3);
  - a mortise written twice.

## Approaches

- **A (picked):** re-use the spare mortise on an exact match. Shop-made joints rarely match (above).
- **A, depth from the existing mortise (picked after the measurement):** the match is exact in everything but depth. The stored
  depth is adopted when the joint's depth is Auto and the stored one is no deeper than Auto's. A typed depth must match exactly.
- **B (declined):** fit the joint to whatever mortise is there, overriding typed fields.

## Design

All of it applies only on the planner's UNION path: a side whose world part is a Shape user, and `noUnion` absent. Add apron's
standing-alone trial (`plainOf` legs) never sees a Shape, so it is unchanged.

1. **Candidates, per occurrence.** A side's candidates are `looseOldMortises(j, claimed)[side]` (its contact, blind, step-free, not
   seating a cut tenon), minus every mortise `looseTenonJoints` pairs ON THAT WORLD PART in the document before the action. The
   pairing set is keyed by world part id + mortise id, as Add apron's `paired` is. A Shape mortise paired on Front left is still a
   candidate on Back left.
2. **`faceBlocked`** (shared with the biscuit planners) is unchanged. On a side with candidates it is called on that side's part
   with the candidates removed. Any other blocker still skips the joint.
3. **The match**, decided ONCE per side, after step 6 and the face rule's fixed shift, before step 7:
   - The side's planned entries (every tenon and row) match the candidates one to one, by `sameBox` with depth set aside.
   - Depth: on Auto, the candidate's depth is at most the entry's `h0` (+EPS). Typed, it equals it exactly.
   - All entries match, or the joint does not match.
4. **A matched side** writes nothing on that part: the stored mortise is the joint's half there, its id kept. For steps 7 and 8 its
   entries carry the stored depth and are FIXED: never shortened or staggered, judged like an existing mortise (the fu 922 path).
   The other side is planned as usual. The tenon's length follows the two depths (`looseTenonOf`, unchanged).
5. **Candidates and no match:** the joint is skipped, named: `<part> already has a different mortise there`. The wording follows
   Add apron's `apronLooseDifferentMortise` sentence; a copy review is owed (record it).
6. **fu 922 for several existing mortises.**
   - A planned shop-made entry that meets k ≥ 1 existing mortises, and meets nothing else, is shortened to clear EVERY one by
     TOUCH: the least of each one's clearance.
   - Each existing mortise must be blind and untilted, head-on or square. Otherwise step 8 judges, as before.
   - k = 1 is today's rule exactly.
   - This applies everywhere, unlinked included (Claude's call: the rule is the general one, and a second existing mortise should
     not turn a clearable corner into a skip). Unlinked results that change are measured and pinned.
7. **Faults.** `mortiseFaults` is not widened (inv 71 PROHIBITION). A matched entry is judged with its stored twin taken off the
   board, because it IS that mortise.
8. **Step 10 and `extra`.** The assertion runs as today: a matched pair is a live planned joint, so it is never `extra`.

## Tests

- **The pin to flip:** "STORED aprons on the Shape (Add apron, front)…" now joins all four side joints. Keep an unlinked/`noUnion`
  pin of the old result, as fu 938 did.
- **Both orders, 8/8 and fault-free,** on the three linked arrangements × shop-made and 5x30. Compare `legSig` of order A with order
  B and report any difference; never absorb it into the expectation.
- **No change to stored mortises:** a matched leg's mortise keeps its id and numbers.
- **Typed depths:**
  - a typed depth equal to the stored one matches;
  - a typed depth differing skips, named;
  - an Auto depth shallower than the stored one skips, named.
- **The match is judged on each part:** a mortise paired on one occurrence is never re-used on another.
- **Fu 942 M3:** no `extra` for a re-used pairing.
- **fu 922 with several mortises:** two existing mortises cleared; one of them tilted or through leaves step 8 to judge. The
  unlinked outcome is pinned either way.
- **Mutations (each must fail a test):**
  - drop the per-part paired filter;
  - judge the match after step 7 instead of before;
  - drop the depth ≤ `h0` condition;
  - restore `cause.length !== 1`.

## Left to the builder

- Where `sameBox`/`mortisesAgree` move so both planners share them. `mortises.ts` is the mortise home; `looseTenonPlan` cannot
  import `aprons.ts` (cycle). Add apron is refactored to call the moved helper, byte for byte.
- How the fixed entries ride through steps 7–8 (a flag on the entry, or treating them as stored mortises on the trial board).
