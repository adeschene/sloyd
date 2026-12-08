# Sloyd — a box joint that no longer fits its partner says so (fu 980)

**Status:** short design, 2026-12-08, awaiting the user's approval. fu 980 is ask-first and feature-sized; the user answered
"use your best judgement" to the follow-up menu. Every choice below is **Claude's call**, numbered at the end for checking. No
schema change. The shape is fu 514's (dovetail misfits), deployed today, applied to box joints.

## Why

A box joint's fingers are ordinary rectangular cuts (inv 61), sized at planning: each part's notches at an end are as deep as
the partner's thickness. If either part's thickness changes later, the partner's notches go stale. The cut list's setup line
and bench drawings keep printing the old depth, and almost nothing says so.

## Measured (fu 980, `boxJointedDrawer()`: 1/2" stock, 1/2" fingers; each part resized in place, min corner kept)

| Change (8 edits) | Stale sets | `fingerCorners` | Design check | Cut list |
|---|---|---|---|---|
| any part thinned to 3/8" | the TWO partners' sets at the edited part's end, 1/2" deep against 3/8" | 4 → 2 | **clean** | `1/2" deep` everywhere |
| Back or Side right (max position) thickened to 5/8" | as above, 1/2" against 5/8" (the part grows outward) | 4 → 2 | **clean** | as above |
| Front or Side left (min position) thickened to 5/8" | as above | 4 → 2 | overlap (`Side left passes 0.125in into Front along Z.`) | as above |

The edited part's own sets stay right: they were cut by partners that did not change. So 6 of 8 edits are silent, and the
two that are reported never say the sheet is wrong.

## Goals

- G1. Every reader that prints a stored finger depth says when it no longer fits, in both directions.
- G2. ONE decider for "this finger set's depth no longer matches its partner": `boxJointMisfits`, in `boxJoints.ts` (inv 61's
  ONE home).
- G3. A box-joint-free document, and one whose box joints all fit, are byte for byte as before (rows, row keys, benches,
  notes, checks, Plans).

## Non-goals

- Re-planning on resize (joinery never adopts). The user re-plans with Box joint; Again keeps the finger width.
- A design-check kind (fu 514's reasoning: it reaches Generate's repair loop and joinery's blame; one fault, one report).
- A finger set whose partner was moved off the corner or deleted (fu 979's box-joint twin; a move is already overlap).
- The Plans sheet's corner tags. The two corners at the edited part stop pairing, so their tags drop. That is a missing
  tag, not a wrong number; recorded, not changed here.

## Design

1. **`boxJointMisfits(boards)`** (world parts). The oracle is the planner's own corner pairing (`cornerPlan.ts`
   `cornerCandidate` with the box-joint kind), never `fingerCorners`, which stops pairing exactly when a depth goes stale.
   For each corner where both ends carry a stored finger set (`fingerSetAt`), each set whose `depth` differs from the
   partner's thickness by more than 1e-9 is a misfit `{ part, dim, end, partner, stored, wanted }`, `wanted` the REAL
   partner's thickness. A max-position part thinned or thickened in place may leave the pairing blind (fu 514's C1); the
   same restored-thickness retry (`pastPartner`), accepted only when restoring the part to the thickness the partner's stored
   set was cut for reproduces that depth exactly, and `touchingNeighbours` filters flush neighbours, as `dovetailMisfits`
   does. Gate: no stored finger set anywhere, `[]` without pairing. Whether the box-joint pairing needs the retry for the
   thickened max part too is measured first in the build (the table's row 2 grows outward; the pairing may still find it).
2. **Box joints section** (`BoxJoints.tsx`): under each misfit's set, one `field-note`, `role="status"`. Draft: `Cut 1/2"
   deep for Front, which is now 3/8" thick — select both parts and Box joint them again.` (`pastPartner`: fu 985's tail.)
   Memoised in the component, never a selector returning an array.
3. **Cut list** (`CutList.boxJointMisfits?`, absent, never `''`, when none): one `sheet-warning` block, on screen and in
   print, beside the dovetail one. Draft: `These box joints no longer fit their partner, so their lines and bench drawings
   below show the old depth: Side left and Side right (at Front). Box joint those corners again before cutting.` Rows, row
   keys, setup lines and benches unchanged (row identity stays exact, inv 18).
4. **Tests.** Each table row, both directions, with the overlap still exactly one violation where it is today; a fitting
   drawer's `CutList` deep-equal to today's; a re-plan clears it; a false-retry guard (two drawers far apart, flush
   neighbours); linked and mirrored-copy drawers named once per world part; an oracle test (`wanted` equals the depth a
   re-plan writes); a perf guard (minimum of 9 after warm-ups, 3 × median).
5. **Browser check (dev server).** Thin a box-jointed drawer's Front: the note in each side's Box joints section and the
   cut-list block (screen and print preview); Box joint again: both clear.

## Claude's calls, for checking

1. Notes on the readers, not a check kind (fu 514's call 1).
2. Flag both directions (the overlap message never says the sheet is wrong).
3. The oracle is the planner's pairing, plus fu 514's restored-thickness retry where the pairing is blind; never `fingerCorners`.
4. One cut-list block, no per-row mark.
5. Plans corner tags left as they are (a dropped tag, not a wrong number).
6. The copy is a draft for the usual copy review.
