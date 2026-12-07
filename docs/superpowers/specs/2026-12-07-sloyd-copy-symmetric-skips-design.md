# Sloyd: a skip on one definition copy skips every copy (fu 959)

Date: 2026-12-07. Size: a small change to the loose-tenon planner's step 7–8 loop. No schema change. Inv 71 (the planner).
The user picked fu 959 on 2026-12-07. The design calls are Claude's, measured before adoption (CLAUDE.md: a remedy a follow-up
names is a hypothesis).

## Intent

fu 959: on quarter-turned linked legs, the front/back (or side) rails can be ONE definition placed twice at TURN 0. The legs'
corner rule then skips the front copy's Front-right joint and the back copy's Back-left joint. Each copy keeps a different END. Both
copies share one stored board, so step 9 (`oneTargetPerGroup`) refuses the whole action: `… are linked, but their joints would give
them different mortises — unlink them first.` Master refused at Rows 1 and, at Rows 2, joined less.

## Traced (2026-12-07, the 4" × 1 front/back layout, T 1/4")

- The four legs are one Shape, quarter-turned. On the union, the front copy's Front-left joint and Rail 2's Front-left joint are
  planned. The front copy's Front-right joint and the back copy's Back-left joint each meet one of them and are skipped.
- Copy 0 keeps its stored −x end, copy 1 its stored +x end: a REAL disagreement (fu 958 fixed only the order one).
- Master (`50a368e5`): Rows 1 refused; Rows 2 joined 2 (Rail 2 – Front left, Rail 3 – Back right).

## Design (Claude's pick: B, the lazy twin skip)

**Twins.** Two taken joints are twins when they land on the same stored contact of one stored part that several world copies
share. The contact is compared in the STORED frame: its rectangle (`r` along u, `q` along v) is written as a depthless mortise
through `worldMortise0` and `storedMortiseForm`, flags exact and numbers within 1e-6, so a mirrored copy's reflected coordinates
read as the stored ones. (As first built the key used the world face coordinates; the final review found a mirrored carcase
losing 2 joints the parent planned: C1 below.) Twins form classes (union-find, rooted at the least joint). A Shape's users are excluded: step 9 groups them by Shape and the
union writes every user one list, so a partly-live class there is not refused today and must not start skipping joints.

**The skip.** The step 7–8 loop runs exactly as before. When it settles (no corner, no fault), the planner looks for the first live
joint, in joint order, that has a skipped twin. If it finds one, it skips that joint, in the copies' words (`looseCopySkip`, naming
the skipped twin), and the loop goes on. Through `skipTaken`, the skip re-admits what the twin alone blamed (fu 953) and clears the
shifts and widths, as any skip does. When no class is partly live, step 9 runs as before.

**Termination.** A twin skip blames nothing, so it adds no re-admission of its own. It drops joint `k` and re-admits only joints
`k` blamed, each later than `k`. fu 953's argument holds unchanged: the live set, read with lower joints more significant, only
decreases.

**Byte for byte, per pass.** A pass whose classes are whole when the loop settles never reaches the new step, so it is unchanged,
skip order and words included. That covers every copy-free plan and every definition plan that step 9 accepts today. Across
passes (final review M1): an alternative pass (fu 953's re-admission, fu 942 I2's `blameSetter`) that step 9 refused before may now
plan, and `looseTenonPlan` keeps it only when it joins MORE. So an action changes only by joining more.

## Approaches

- **A (rejected, measured): an eager class skip.** Every skip in `skipTaken` also skips the joint's live twins, and a class is
  re-admitted whole. It also clears this layout (4 joints), but it re-orders and re-words the skips of plans that work today. Five
  pins failed: fu 951's byte-for-byte definition-table snapshots (three) and two Q6 rows. It also needs a class-level gate on
  fu 953's re-admission to keep the loop finite.
- **B (picked): the lazy twin skip above.** On the same layout: 4 joints at Rows 1 and at Rows 2 (the side rails at both ends), fault-free,
  no stray. The suite's only changes are the two pins of this very gap.
- **C (not tried): re-plan the copies' joints jointly**, choosing which END every copy keeps. Larger, for the same layouts.

## Words (copy reviewed, fu 965)

`looseCopySkip(joint)`, the draft: `skipped with <joint>: the copies of a part share their mortises` (it stuttered after the note's
`Skipped A:`). The user's pick (2026-12-07): `the matching joint on another copy, <joint>, was skipped, and a part's copies share their mortises (make this copy unique to join it)`.

## Verification

- `looseTenons.turnedCopy.test.ts`: the known-gap pin becomes a positive pin. Rows 1 and 2 give 4 joints (master: refused, 2).
  Every definition joint is skipped, one of them in the copies' words. The result is fault-free with no stray, and the definition's
  board stores no mortise.
- `looseTenons.linkedCornerStagger.test.ts` Q6: the side rails as one definition on quarter-turned legs at turn 0, which refused,
  now plan 2 joints (4" rails) or 4 (8"), with the twin skips last.
- Mutations: with the settle step disabled, both pins go red. The Shape exclusion SURVIVES: no fixture or scanned layout separates
  it (recorded).
- Scans (the 954 probe; `docs/superpowers/plans/959-scan/`) against production `ba550313` and master `50a368e5`:
  - against production, four, fb, sides, again, sidesr1, part and mixed are EQUAL (43,904 layouts);
  - `defs` 204 and `defsr1` 288 refused → planned (fu 959's counts exactly), the rest equal;
  - `defs` at Rows Auto 344, with Dominos 5×30 176, refused → planned; `defs` then Again 204 refused → planned, and 7
    quarter-turned rows whose Again refused now get a 0-joint Again plan (the document unchanged, the skips named);
  - against master: 0 fewer, 0 planned → refused anywhere (the 92 layouts fu 959 counted below master now join at least as many);
  - 0 faults, 0 strays, 0 throws.
- `npm run build`, the full suite, and a browser check through the store's action (the case is latent, as fu 958's is).

## Final review (2026-12-07)

- **C1 (fixed):** the twin key read the WORLD face coordinates, so a mirrored copy's contacts were reflected. The reviewer's fixture
  was a carcase placed mirrored and plain, with a bore faulting both Right–Top joints. Left–Top and Right–Top merged into one
  class, and the plan fell from the parent's 6 to 4. Now keyed in the stored frame, it plans 6 and the classes pair correctly
  (logged). Pinned, together with a mirrored POSITIVE case: the back copy mirrored and turned 180 on quarter-turned legs refused on
  the parent and now plans 4 with one copy skip. Both pins fail under the old key.
- **M1 (wording, fixed above):** the byte-for-byte claim holds per pass.
- **M2 (recorded, fu 966 (c)):** a twin skip records no blamer.
- **M3 (fixed):** `toFixed(6)` could split one contact at a rounding tie. Matching is now within a tolerance.
- **M4 (recorded, fu 966 (b)):** copies turned so that `along` differs on a square contact miss their twin, which falls back to
  today's refusal.
