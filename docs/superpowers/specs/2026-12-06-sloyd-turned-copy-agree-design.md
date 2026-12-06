# Sloyd: a turned definition copy's mortises agree in any order (fu 958)

Date: 2026-12-06. Size: a small change. No schema change. Invs 68–71 (the shared step-9 link post-condition, `oneTargetPerGroup`).
The user approved the design on 2026-12-06 ("go ahead, use your best judgement"). Calls marked as Claude's are under that approval.

## Intent

fu 958: since fu 951, production refuses 272 scanned layouts that master planned. These are front/back rails made as ONE definition, placed twice with the second copy turned, at a typed-2 loose-tenon action. The refusal reads `… are linked, but their joints would give them different mortises — unlink them first.`

## Root cause (traced 2026-12-06)

Step 9's link post-condition (`oneTargetPerGroup` in `splines.ts`, shared by five planners) checks that every copy of one storage target plans the same features in stored form. It compares the copies' lists POSITION BY POSITION.

The loose-tenon planner orders each part's list by joint index first (C11). A turned copy meets its joints end-reversed, so its list comes out in the other order: the SAME mortises, listed differently. The check refuses.

- **Master** already refused at Rows 1 (1,600 `defsr1` layouts, both builds). At Rows 2 it skipped every definition joint before step 9: master's "plan" was the side rails alone.
- **fu 951's down offset** made those joints plannable, so they now reach step 9 and are refused.
- **The other four planners** (splines, miter keys, face biscuits, dowelled miters) store their lists in a sorted canonical order: `withMiterSlots`, `withMiterKeys` and `withBiscuitSlots` sort, and dowel rows go through `canonical` first. Lists equal as multisets are already equal in order there, so the bug is loose tenons' alone. Mortises are written unsorted (`withMortises`).

## Approaches (Claude's pick: A)

- **A (picked).** `oneTargetPerGroup` matches each member's stored list against the representative's as a MULTISET, in any order: in order first, then item by item through the planner's own `same` on single items, each item used once. The representative's list (its order and ids) is still what every member is written, so nothing stored can disagree. The other planners are unchanged in practice: their sorted lists take the in-order path.
- **B (rejected).** Sort the loose planner's lists into a canonical stored order. This changes the stored order of every new plan's mortises, and every pin that snapshots them, for no behavioural gain.

## Residue (not in this design)

On quarter-turned legs with a TURN-0 copy, the shared-leg corner rule skips the front copy's Front-right joint and the back copy's Back-left joint. Each copy keeps a different END: a real disagreement, not an ordering one, so the refusal is correct as it stands. Master joined part of the table there (92 Rows-2 layouts, its definition joints skipped). Production and this change refuse. Clearing it means making skips symmetric across a definition's copies, which is a change to the planner loop. It is recorded as fu 959, ask first.

## Verification

- TDD (`looseTenons.turnedCopy.test.ts`):
  - the bisect layout at Rows 1 and 2 (8 joints, nothing skipped, fault-free, no stray, one stored list);
  - linked and 180-turned legs;
  - a unit test: reversed order agrees, and a different multiset still refuses;
  - the fu 959 gap pinned.
  - Mutations: comparing as a set, and never matching out of order, each turn a test red.
- Every fu 953 scan re-run against production: 0 fewer, 0 planned → refused, no fault, no stray. `npm run build`, the full suite, and a browser check on the dev server.
