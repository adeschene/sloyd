# Sloyd — Domino corners: stagger the later joint (fu 932 M3)

Date 2026-12-02. **No schema change** (rollback free). Follows the apron loose tenon round (fu 674) and fu 922/923
(`2026-12-02-sloyd-head-on-existing-domino-design.md`). Approach and the "later only" choice picked by the user 2026-12-02.

## Why

A four-apron Domino table cannot be built. At a corner leg the two aprons' Dominos sit at the same height (each joint centres its
stations on its own run) and meet inside the leg. The corner rule never shortens a Domino (C12), so the later joint is skipped: Add
apron refuses the second apron at every corner leg, in the generic `would meet` words (a planned Domino against an EXISTING mortise
falls past the existing-mortise rule, which skips Dominos, to step 8's fault), and Loose tenon the joints on all four at once joins 4
of 8. Success: the user builds a Domino-jointed four-leg table on UNLINKED legs, one apron at a time or all at once, and every joint
is made.

Measured on a 1-3/4" leg, 3/4" aprons flush to its faces, 5x30: the two mortises cross 7 mm in from each face. Shallower leg
mortises or trimmed Dominos cannot clear that; moving one Domino along the leg does. That is the shop answer (offset the Dominos).

## Goals, non-goals, anti-goals

- Goal: where a Domino would make the corner rule skip the later joint, the later joint's mortises are moved ALONG THE RUN (the
  stagger) far enough to miss, and the joint is made. Only when no stagger fits is it skipped, in Domino words that say so.
- Non-goal: shop-made-only corners (they shorten, as today, unchanged byte for byte); the earlier joint or an existing mortise is
  never moved or changed; Dominos are never shortened (C12 stands); no change to `dominoOf`, `looseTenonJoints`, drawing, weight,
  cut list, Plans or hardware counts.
- Non-goal (the user's ruling 2026-12-02, builder check Q1): LINKED legs (a Shape, fu 931, or a definition's copies). Their mortises
  are one shared set per leg face, so every corner would have to stagger the SAME face, and "later only" cannot give that round a
  four-corner loop (front, right, back, left: one corner staggers Q, three stagger P; the Shape then carries both an unshifted P and
  an unshifted Q). The stagger is NOT tried on a part whose storage another part shares; such a corner skips as today, and its
  Domino skip sentence gains the tail `— unlink <Leg> to stagger them` (draft). Recorded as a new follow-up (ask first).
- Anti-goal: a stagger that lands off the usable run (into a stop, an edge, a cut) or that the decider then faults; a shift found by
  searching over `mortiseFaults` (inv 71: the numbers are closed form; the decider only confirms).

## Approaches

1. **Stagger the later joint along its run (chosen, the user's pick).** Works flush or set back, single or doubled, one Domino per
   end or several; recognition and every reader unchanged.
2. Uneven depths (Domino deeper into the apron, shallower into the leg): cannot clear a flush apron (7 mm), and changes `dominoOf`'s
   `each depth ≥ l/2`, read everywhere.
3. Trim the Domino: the same 7 mm wall, and a trimmed Domino is no longer a bought size.

Within 1, **only the later joint moves** (the user's pick): an existing mortise stays fixed (fu 922's rule), and a joint added later
gets the same layout as one planned together.

## What (in `looseTenonPlan.ts`, step 7 `corners()`)

**When.** A stagger is tried for joint `L` (the later, by the corner rule's existing ordering) ONLY when `L` is a DOMINO joint
(Claude's call, builder check Q2: a shop-made later joint keeps today's paths — shortened against an earlier or existing Domino where
fu 922 and the square rule allow, else skipped in `looseMeetsDomino` words — so the rule settled by fu 922/923 is not reopened), the
shared part's storage is its own (not linked, not a copy), and exactly where today:
- (a) the square or head-on branch returns a Domino skip (`part` set: `dominoWouldMeet` or `looseMeetsDomino`), with `L` its `later`;
- (b) NEW: a planned DOMINO entry of `L` meets an EXISTING mortise on its part (today `continue`d by the existing-mortise pass and
  skipped at step 8 by the fault). The existing mortise must be blind and untilted, as fu 922 requires; else as today.
Shop-made-only corners, the existing-mortise pass for shop-made entries, oblique or parallel meets: unchanged.

**The shift (closed form).** Along `L`'s run on the shared part (the run axis `A.along` of `L`, in world terms the direction its
stations advance), one shift `s` for EVERY entry of `L` (both sides, every station `k`, every row), so its mouths still coincide:
- The blockers: every OTHER mortise on the shared part — planned live entries of other joints at their current depth, and existing
  ones — whose section across the run (the 2D box perpendicular to the run axis, mouth to bottom, grown by `TOUCH`) overlaps the
  section of some entry of `L` on that part. Each blocker forbids the run interval `[a − TOUCH − W/2, b + TOUCH + W/2]` for every
  entry centre of `L` (`[a, b]` the blocker's extent along the run). A blocker that is tilted, or whose box is not aligned with the
  run axis, makes the stagger unavailable (skip as today).
- Allowed: every shifted entry's `[x − W/2, x + W/2]` inside `L`'s usable run on its side `A` (`stops` kept), and every centre outside
  every forbidden interval.
- `s` is a multiple of the grid (`1/r.per`), the least `|s|` allowed; a tie goes toward the world's +Y when the run has a vertical
  component (up the leg), else toward `L`'s side A run start in its stored frame. None allowed: the stagger fails.
- The shift moves `x` on both sides through the same world distance as step 6 (`from` + `s`; a side with `dir = −1` reads it
  reversed), so pairing (mouth corners within `TOUCH`) is exact.

**Then.** Record `shift[L]` and restart the pass (`corners()` re-runs: the shifted joint is judged again against everything, so a
third joint it now meets is caught). Each joint is staggered at most once per settle; a staggered joint that the rule would skip
again is skipped. Every `skipTaken` resets ALL shifts with the depths (the rule already re-runs from unshortened depths after any
skip; it now also re-runs from unshifted stations). Step 8 (`mortiseFaults` on both parts, features by their own deciders) and the
step 10 assertion confirm as today; a stagger never bypasses them.

**When the stagger fails.** The later joint is skipped in Domino words that say why (draft, copy review owed):
`its Dominos would meet the <earlier> joint's mortises inside <Leg>, and there isn't room along the joint to set them past (try a shorter size)`.
*Amended (planning, Claude's call):* the shorter-size hint is KEPT — a shorter Domino can still clear by depth (the 8x40/8x50 fixture);
"mortises", since the earlier joint may be shop-made. (b)'s failure names the existing mortise's joint when it is a recognised
pair, else `a mortise already in <Leg>`. ~~`dominoWouldMeet`'s `(try a shorter size)` is dropped from the stagger-failed case~~
(superseded by the amendment above).

## Readers this touches

- **Add apron, Loose tenon joint** (`aprons.ts` `loosePlan` → `looseTenonPlan`): the second apron at a corner leg now succeeds with
  its Dominos staggered; the readout (`Domino 5 × 30 at each end`) unchanged. Both ends of one apron may stagger differently
  (each corner leg judges its own); that is accepted.
- **Fit** keeps the apron's mortises EXACTLY and moves leg mortises in place from them, so a stagger is kept: pin with a test.
- **Loose tenon again** re-plans the selected joints against the others' fixed mortises; a re-planned joint may now be staggered.
- **Loose tenon the joints** on all four aprons: 8 of 8.
- Head-on pairs (fu 907/923): (a) covers the two-Domino and the failed one-Domino head-on cases too.

## Worked (imperial; the builder confirms these against the planner's actual stops and pins them)

- 1-3/4" leg, 3/4" × 3-1/2" aprons flush, 5x30 (W 0.748"), stops 1/4" (usable 3"): the earlier Domino spans 1.376–2.124" up the run;
  the later shifts `ceilGrid(0.748 + 1/32) = 13/16"`, up: spans 2.189–2.937", inside 3.25". Both joints made.
- The same with 2" aprons (usable 1-1/2"): no shift up to 13/16" fits either way: skipped in the new words.
- Doubled rows (fu 902) on thick aprons: the block of both rows shifts together.
- Two Dominos per end (Count 2) on a 5-1/2" apron: the block shifts by the least grid step clearing both earlier Dominos (often
  interleaving); the builder pins the number.

## Tests and checks

Unit: the worked cases; linked legs (a Shape) refuse the second Domino apron at a corner with the unlink tail, nothing written;
a shop-made later apron against an earlier Domino unchanged; planned together AND one apron at a time (Add apron, then Add apron) give the SAME world mortises; all four
aprons at once 8/8; a shop-made-only corner byte for byte unchanged (existing tests stay green untouched); a narrow apron skips in
the new words; a tilted existing mortise skips as today; a staggered joint meeting a third joint is skipped; Fit after a leg move
keeps the stagger; mirrored apron side pairs (assertion). Mutate: drop the restart; drop the shift on side B (the assertion must
throw); drop the usable-run bound; swap the tie direction (the pinned numbers fail).

Browser (dev, the user's Chrome): build a four-apron 5x30 table one apron at a time (each Add succeeds; Dominos visibly offset at
each corner; X-ray); then the same with Loose tenon the joints on all four (8 joints). By eye owed to the user.

Docs: inv 71's corner rule gains the stagger clause (full in `docs/invariants.md`, condensed in CLAUDE.md); fu 932 M3 closes; a new
fu for the copy review of the new sentence.

## Amended (final review, Claude's calls under the user's "use your best judgement")

- I1 fixed: the blockers are every PIECE `meets` judges (a usable step too, `mortisePieceCorners`); pinned.
- M2: the no-stagger gate is the part where the Dominos MEET; a linked or copied APRON may be staggered (step 9 keeps its group
  agreeing or refuses; measured benign). Kept.
- M3: "the same layout" holds for the same ORDER; added one at a time in another order, the apron added later is the one moved.
- M5 fixed: the horizontal tie reads A's STORED frame (`flip`).
- M4, M6 and the tie's missing pin: record-only (fu 937).

## Left to the builder

Where in `corners()` the shift is computed and stored (a map beside `short`); the exact section-overlap test; helper names; the
worked numbers.
