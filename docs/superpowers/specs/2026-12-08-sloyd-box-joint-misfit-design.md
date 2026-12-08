# Sloyd — a box joint that no longer fits its partner says so (fu 980)

**Status:** short design, 2026-12-08, APPROVED by the user 2026-12-08 ("Approved, go ahead with fu 980"); built on branch
`fu-980-box-joint-misfit` (see *Amended (build)* at the end). fu 980 is ask-first and feature-sized; the user answered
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

## Amended (build), 2026-12-08: Claude's calls, for checking

B1. **The note sits above the part's Cuts list, not "under each set in the Box joints section".** That section exists only for a
    multi-selection; for one part a finger set IS cuts (each notch its own row), so there is no per-set row to sit under. The note
    is `BoxJointMisfitNotes`, rendered right after `BoxJointOverlapNotes` (the same place the kept-overlap notes already use), and
    it names its end: `The box joint at the length max end is 1/2" deep, but Front is now 3/8" thick — select both parts and Box
    joint them again.` (fu 985's dovetail form, the user's picks there.)
B2. **"A corner" means the same joint, with the depth set aside.** Box joints have no tails/pins roles, so "both ends carry a set"
    would pair any two fingered parts that touch. The decider requires the pairing's own reading choice and `confirms`
    (`cornerReadings(…, false)`: the same layout, world span and opposite phase), with only the two depth clauses dropped;
    `fingerCorners` keeps them, byte for byte. Mutation: dropping the phase clause turns a test red.
B3. **The retry accepts on that same depth-blind test, plus design item 1's check** (the kept part's set at the found end was cut
    for exactly the restored thickness). A full-depth acceptance was tried first and missed a corner where BOTH parts were resized
    (Back thinned and Side left thickened: both sets stale, neither reported); the test for it is red under that mutation. The
    cut-for check is pinned by a moved-and-thinned Back (a moved partner, the non-goal, stays silent rather than being found
    through another end's depth).
B4. **`pastPartner` is per side**: only the set whose partner was restored. Its partner's own set at that corner, when also
    stale, is not past (the note would otherwise tell the user to move the wrong part).
B5. **The cut-list warning follows fu 985's dovetail form, and says "diagram notes", not "bench drawings"**: box joints print
    their depth in the setup line and the diagram's finger note and have no bench drawing. `Box joints out of date: Side left and
    Side right (at Front). Their lines and diagram notes below show the old depth — box joint those corners again before
    cutting.`; a past group: `(at Back — move Back to meet their ends first)`. The dovetail and box-joint warnings share ONE
    grouping (`misfitGroups`) and ONE joiner (`joinNames`, moved unchanged to `cornerText.ts`).
B6. **The overlap test pins today's TWO overlaps** (one per side) when the Front is thickened, not "exactly one": fu 980's entry
    quoted the first as its example.
B7. **Cost:** about 10 ms on 20 fitting box-jointed drawers (80 parts; `fingerCorners` on them about 5.5 ms), 12 ms with the
    retry on every drawer; perf guard 37 ms (3 × median). The panel computes it only for a part that has a finger set.

Copy (B1, B5) is a draft for the usual copy review.

**Copy review (fu 987, 2026-12-08, the user's picks):** B1's note names its end by its PARTNER and gives the finger width to type
(`The box joint with Front is 1/2" deep, but Front is now 3/8" thick — select both parts and Box joint them again with 1/2"
fingers.`), because Box joint's Finger width defaults from the thinnest selected part; B5's warning kept as drafted.
