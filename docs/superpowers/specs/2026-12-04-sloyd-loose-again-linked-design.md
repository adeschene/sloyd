# Loose tenon again over linked parts (fu 941) — design

**Status:** approved 2026-12-04 (the user picked approach A, "keep and name", then "use your best judgement"; every
other call below is Claude's, marked).

## Intent

`Loose tenon again` refuses on every table whose linked legs were joined by `Loose tenon the joints` (fu 938): it passes
`noUnion`, so the planner plans each leg standing alone and step 9 refuses (`looseLinkedDisagree`). The user wants Again to
re-plan those joints as the first pass planned them.

## What was measured (a throwaway spike, 2026-12-04)

- Dropping `noUnion` alone re-plans all 8 joints on the three linked test tables (turn 0, right pair turned 180, quarter-turned),
  shop-made and Domino, every leg alike, fault-free.
- fu 941's stated worry does not occur: `stripPerGroup` strips a Shape's mortise ids from every user, so a union copy of a
  re-planned joint's mortise (a "spare" on a mate's face) goes with it.
- **The real hazard:** one STORED mortise can serve two joints through the shared storage (rail 0 into Front left and rail 1 into
  Back left at the same leg-local place are one id). Again over the legs and rail 0 only, Width 1" and Thickness 1/4" typed, on the
  quarter-turned table: 8 recognised joints became 6, silently. The same happens when the fixed point keeps a joint whose mortise a
  re-planned joint shares.

## Approaches (the user picked A)

- **A. Keep and name (picked).** A joint whose re-plan would CHANGE a mortise it shares, through the storage, with a joint Again
  is not re-planning (or with a cut tenon) is KEPT as it was, its reason naming the other joint; the rest re-plans.
- B. Refuse the whole action with the same advice. Stricter; also blocks harmless cases (Auto rebuilds the identical mortise).

## Design

1. **Again plans the union.** `looseAgainPlan` stops passing `noUnion`; Shape users are one target, as in `Loose tenon the joints`.
   *Claude's call:* `noUnion` is removed from `LooseOpts` (Again was its only caller; a dead switch over a refusal path is a latent
   trap). Tests that exercised it are rewritten to pin the union's outcome where they pin something the union tests do not, else
   deleted.
2. **The shared-mortise rule (A).** *Claude's call: judged on the OUTCOME, by exact twins,* so the harmless case (Auto
   rebuilding the identical mortise) still re-plans, and a change the recogniser cannot see (a picked material, a depth, a Domino
   mark, the ends) still counts. Before planning, PROTECTED = every half of a recognised loose pair (`looseTenonJoints`, the whole
   document) whose joint is not in J (an unselected part's, or a kept joint's), and every mortise a cut tenon claims
   (`claimedMortises`), each as (world part, mortise). After each planning pass that skips nothing, apply the plan to the trial: a
   protected mortise is BROKEN when its world part no longer holds an exact twin of it (`agreeMortises` with ids blanked, the
   planner's `twins`). For each broken one, every joint in J having an old mortise with the same STORAGE GROUP (a Shape, or every
   placement of one stored part: `stripPerGroup`'s grouping) and mortise id is moved to the kept set; re-plan. The fixed point ends
   when a pass skips nothing and breaks nothing. A kept joint keeps every old mortise (none of its ids is dropped). A broken mortise
   no J joint shares an id with is a bug: throw. A kept joint's pair is protected like any other, so the closure (a re-planned joint
   sharing a kept joint's mortise) follows from the same check.
   *Claude's call:* a lone, UNPAIRED old half on an unselected contact sharing an id with a re-planned joint's mortise does not keep
   it: it is the same stored mortise, no joint uses it there, and the re-planned union rewrites it.
3. **Its reason** (a new sentence in `looseTenonText.ts`, before `LOOSE_AGAIN_KEPT`; drafts, copy review fu 945):
   - another joint: `its mortise in Back left also serves Rail 1 – Back left through the shared part; select that joint too, or
     make the part unique`;
   - a cut tenon: `its mortise in Back left also holds Rail 1's tenon through the shared part`;
   - when the other joint is itself kept, the first form without the advice: `…also serves Rail 1 – Back left, which is kept`.
   The kept joint is named in the finder's order with the planner's skips (today's `named()`).
4. **Again's `extra`.** Measured: on a partial Again the planner reports, as `extra`, joints that ALREADY existed (their shared
   mortise was stripped and rewritten as its exact twin). *Claude's call:* Again's plan keeps only extra joints whose part pair was
   not a recognised loose joint before; `looseAgainNote` gains the `extra` argument and the store passes it (closes fu 942's
   record-only "`looseAgainPlan` carries an unread `extra`"). Measured, no fixture produces a genuinely new one; the clause is
   pinned by a unit test of the filter.
5. **Unchanged:** C8 (one old mortise in two SELECTED joints on one world part refuses), C9 (a written part sharing storage with an
   unselected part refuses), Remove loose tenons (selecting a leg already removes every loose joint on it), unlinked Again byte
   for byte.

## Measured (spike 2, union on, before the rule; three arrangements × shop-made/Domino)

Full Again on rails tables, Add apron tables (all four aprons) and the fu 940 mix: 8 re-planned, legs alike, fault-free, nothing
broken. Partial (legs + one rail or apron) on Auto: 2 re-planned, nothing broken (exact twins) everywhere. Broken only on the
quarter-turned table: typed Width/Thickness shop-made (2 halves; 8 joints became 6) and a picked material, shop-made and Domino
(2 halves; still 8 recognised: the silent case).

## Tests (the builder's; mutate each)

- The three arrangements × shop-made/Domino: Again over everything re-plans 8, every leg alike, fault-free; the old
  "unchanged: Again refuses" snapshots flip.
- The hazard: legs + rail 0, quarter-turned, typed Width/Thickness and (separately) a picked material: the joint(s) sharing a
  broken mortise kept and named, every protected mortise still twinned after; on Auto the same selection re-plans with nothing kept.
- Add apron tables and the fu 940 mix: full and partial Again as measured; the old "unchanged … behaves as today" snapshots flip to
  8 re-planned.
- Closure: a planner skip (kept) whose mortise a J joint shares keeps that joint too when the re-plan would break it.
- A cut tenon seated in a union twin keeps the loose joint sharing it.
- Definition placed twice, both copies selected: the same rule by storage key.
- Mutations: drop the outcome check; drop the cut-tenon clause; key by world part instead of group.

## Docs

inv 71 (full and condensed: "Again keeps today's refusal (`noUnion`)" becomes the union plus the shared-mortise keep);
`docs/module-map.md` (`looseAgain.ts`), fu 941 status, fu 942's extra note, CLAUDE.md Status on deploy.

## Non-goals

Remove loose tenons over linked parts (works); Again stripping orphans (mortises no joint and no contact uses stay, as unlinked);
fu 942 I2 (typed double rows).

## Amended (build), Claude's calls under "use your best judgement"

- **B-1. The strip covers every user of a touched Shape.** Measured: Again stripped and wrote only the parts at its joints'
  contacts, so a Shape user outside them kept the old list and `writeBackParts` regrouped the users: the link SPLIT, silently
  (turn 0, legs + Rail 0, typed: 1 Shape became 2). Spike 2's "nothing broken on turn 0" was an artefact of that split.
- **B-2. The closure.** A joint whose old mortise IS a kept joint's stored mortise (same storage group and id) is kept too, before
  planning (`looseAgainSharesKept`): dropping it changes the kept joint whatever the re-plan builds (the mixed-ends and mixed-material
  linked rails: the bottom joint keeps with the top).
- **B-3. The link post-condition** (`linkSplit` on the ORIGINAL document, `looseLinkSplit`) is kept as a guard; unreachable with B-1
  (mutation-checked: with B-1 off it refuses instead of splitting).
- **B-4. Measured outcome on the symmetric test tables:** a typed partial Again over legs + ONE rail keeps both its joints (every
  leg mortise serves a twin joint); over legs + both twin rails (0 and 1) it re-plans 4 on turn 0 and 180-turned, keeps 4 on the
  quarter-turned table (whose mortises serve the side rails too). On Auto nothing is kept on the quarter-turned table or in a full
  selection; **corrected by the final review (I1):** on turn-0 and 180-turned tables a partial Auto Again over legs + one rail KEEPS
  both joints, shop-made: re-planned alone, the rail's leg mortise is shortened only against the stored side mortises (fu 922) and
  comes out deeper (0.6875") than the shared one the first pass shortened evenly (0.5625"), so it is not an exact twin. Safe (a keep,
  named, and the advice works: legs + both twin rails re-plans 4); pinned by a test.
- **B-5.** The definition-placed-twice test is not written: Loose tenon the joints refuses that table first, and C9 refuses a partial
  Again over copies; `storageGroupOf` covers copies by construction.
