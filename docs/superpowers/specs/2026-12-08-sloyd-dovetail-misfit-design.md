# Sloyd — a dovetail that no longer fits its partner says so (fu 514)

**Status:** short design, 2026-12-08. The remedy fu 514 escalated ("which remedy") went to the user, who answered "use your
best judgement". Every choice below is **Claude's call**, numbered at the end for checking. No schema change.

## Why

A dovetail's `depth` is stored when the corner is planned: the tails reach the pins part's thickness (less the lap), and the
pins reach the tails part's thickness. If either part's thickness changes later, the stored depth goes stale. The cut list's
setup line and bench drawings still print the old depth, and today **nothing says so**. Sloyd's purpose is bench numbers,
and a wrong one wastes lumber.

## Measured (probe on the planner's own dovetailed drawer, 2026-12-08)

Every case resizes one part with `updateBoard`, the Properties path.

| Change | Stored depths | Design check | Cut list |
|---|---|---|---|
| Through, Front (pins) 3/4" → 1/2" | Sides' tails stay 3/4" (should be 1/2") | **clean** | Sides print `3/4" deep` + bench at 3/4" |
| Through, Side left (tails) 1/2" → 3/8" | Front's pins stay 1/2" (should be 3/8") | **clean** | Front prints `1/2" deep` |
| Half-blind, Front 3/4" → 5/8" (lap 1/4") | tails stay 1/2" (should be 3/8"), **cutting through the lap** | **clean** | Sides print `1/2" deep` |
| Lipped, Front 3/4" → 5/8" | as half-blind | **clean** | as half-blind |
| Through, Front 3/4" → 1" | tails 3/4" (should be 1") | overlap reported | stale, unflagged |
| Through, Side 1/2" → 3/4" | pins 1/2" | overlap reported | stale, unflagged |
| Through, Front moved ±1/4" along the run | unchanged (correct) | overlap reported | correct |

So the gap is wider than fu 514 says. Thinning **either** part is silent in every joint style, and on a half-blind front the
tails would show through the face. Thickening is reported as overlap, but the shop sheet is still unflagged. A move changes no
depth and is already reported.

**The depth oracle exists.** Re-running `dovetailPlan` on the corner with the stored options returns the right new depths
(through 1/2"; half-blind and lipped 3/8"), about 1 ms a corner. `cornerCandidate` without the dovetail kind does **not** find
a lipped corner (it ignores stored lips), so the pairing must be the planner's own, with the kind.

## Goals

- G1. Every reader that prints a stored dovetail depth says when it no longer fits, in both directions (too deep, too shallow).
- G2. ONE decider for "this dovetail's depth no longer matches its partner".
- G3. A document whose dovetails all fit, and a dovetail-free document, are byte for byte as before: the same rows, row keys,
  benches, notes and checks.

## Non-goals

- Re-planning automatically when a partner is resized. Joinery never adopts, and change only what is asked (G3 of the
  dovetails spec). The user re-plans with Dovetail, which already keeps the count, pin width and tail side (SD18).
- A design-check kind. See Approaches.
- An orphaned dovetail whose partner the pairing no longer finds (moved away or deleted). A move is already reported as
  overlap. Recorded as a follow-up.
- Box joints. Their fingers are ordinary cuts; if they have the same staleness, that is a separate follow-up to measure first.

## Approaches

- **A. A new design-check kind ("gap" / "misfit").** This is SD20's literal remedy. `checkDesign` feeds Generate's repair
  loop and joinery's blame and introduced-problem sets (`run.ts`, six call sites), and problems compare by `kind` + parts
  (inv 41). A new kind reaches every one of those. An overshoot would also be reported twice (overlap and misfit),
  against inv 39's "one fault, one report". A gap-only kind would leave the thickened case unflagged on the shop sheet.
  Rejected.
- **B. Notes on the readers that print the stale number (CHOSEN).** These are the Dovetails section and the cut list
  (screen and print). This follows the existing stale-note pattern (apron Fit, cam-and-bolt). It touches no check, no
  Generate path and no row key.
- **C. Re-plan on resize.** Rejected (non-goal 1).

## Design

1. **`dovetailMisfits(doc)`**, in `dovetails.ts` (the ONE dovetail decider home, inv 62). For each corner the planner's
   own pairing finds between two world parts that both carry a stored, built dovetail at the meeting ends, with opposite
   roles: the depth each end would get if that corner were planned today. That is read from the planner's corner code (the
   same `EndOp` depth `dovetailPlan` writes), never re-derived. Each end whose stored `depth` differs from it by more than
   1e-9 (a computed difference, inv 22) is a misfit `{ part, dovetail, partner, stored, wanted }`. Gate: a document with no
   stored dovetail returns `[]` without pairing anything. Faulted dovetails are skipped (they already have a fault note
   and build nothing).
2. **Dovetails section** (`DovetailsPart`): under each misfit's row, one `field-note`, `role="status"`. Draft:
   `Cut 3/4" deep for Front, which is now 1/2" thick — select both parts and Dovetail them again.` Half-blind and lipped
   say what the tails should reach: `… Front now takes 3/8" (its lap 1/4") …`. Memoised in the component, never in a
   selector (inv 55's rule on fresh arrays).
3. **Cut list** (`buildCutList` → `CutList.dovetailMisfits?`, absent, never `[]`, when none): one warning block above the
   groups, on screen and in print. Draft: `These dovetails no longer fit their partner, so their lines and bench drawings
   below show the old depth: Side left and Side right (at Front). Dovetail those corners again before cutting.` Rows, row
   keys (`dovetailSignature`), setup lines and benches are **unchanged**. A per-row flag would make a row's identity depend
   on its partner's state and split rows (inv 18, 62).
4. **Tests.** Every row of the table above is pinned in each style. Rows 5–6 (thickened) get the note **and** still exactly
   one overlap violation. A fitting drawer has no note, no block and an identical `CutList` (deep equal). A re-plan clears
   the note. The lipped case pins the kind-aware pairing (a mutation to kindless `cornerCandidate` must go red). A linked
   and a mirrored-copy drawer are named once per world part. Perf: the decider on the dovetailed drawer, a minimum of 9,
   under a bound set from a measured median ×3 (inv 50's rule).
5. **Browser check (dev server).** Thin a dovetailed drawer's front. See the note in Side left's Dovetails section and the
   block on the cut list (screen and print preview). Dovetail again; both clear.

## Claude's calls, for checking (most important first)

1. **Notes, not a design-check kind** (Approach B). The half-blind cut-through stays silent in the check and is flagged only
   on the sheet and in the section. Cost if wrong: a check-panel user who never opens the cut list misses it. The design
   check could later take a kind once Generate's paths are audited.
2. **Flag both directions**, though thickening already shows as overlap. The overlap message does not say the depth on the
   sheet is wrong.
3. **The oracle is the planner's own corner code**, never a new pairing. Lipped corners need the kind.
4. **One block on the cut list, not a per-row mark**: row identity stays exact.
5. **No "Dovetail again" button on the note.** Re-planning needs both parts selected, which the multi-selection section
   already does. A button would need its own planner entry (fu-sized).
6. **Moved or orphaned dovetails are out of scope** (recorded as a follow-up).
7. The copy above is a draft for the usual copy review.

## Amended (build), 2026-12-08: Claude's calls, for the user's approval

- **MB1. `wanted` is re-derived from the planner's inset, not read from an `EndOp`.** The pins end gets its partner's thickness. The
  tails end gets that less the stored PINS lap, which is the `L` `planCorners` subtracts (cornerPlan.ts:643) on a keep re-plan. An
  oracle test pins `wanted` to what `dovetailPlan` writes in all three styles, so a drift goes red. *Cost if wrong:* a future change
  to `inset` drifts until that test fails.
- **MB2. A restored-thickness retry (`pastPartner`). This departs from Design 1's "the planner's own pairing".** The final review
  found that thinning a MAX-position part was never reported. Properties keeps the min corner, so thinning the Back pulls its far
  face in, the sides' ends now run past it, and `cornerCandidate` finds no corner. In a drawer that is the Back and Side right in
  every style. When the ordinary pairing finds nothing, one retry pairs a twin of one part restored, min corner kept, to the
  thickness the other's stored dovetail was cut for. It is accepted only when both ends carry a stored tails/pins pair and the
  restored thickness reproduces the stored depth exactly. `wanted` always comes from the REAL partner. The note's tail becomes
  `— this end now runs past <partner>: bring them back together, then select both parts and Dovetail them again.` A re-plan
  cannot find that corner either; that is the planner's own blind spot, fu 982, not fixed here. *Cost if wrong:* a note on a case
  the user would rather have fixed in the planner. The re-review probed for false positives: none at any non-overlapping
  placement, and 60 fitting drawers × 1,920 resizes agree with the first form.
- **MB3. Flush neighbours are filtered.** The decider applies the planner's `touchingNeighbours` (now exported) to both pairing
  paths. Without it, two drawers set flush named each other's parts falsely. A `CornerEnd` answer drops every corner holding that
  end.
- **MB4. Known exceptions to G1, recorded:** a max-side part thinned inside a MIRRORED instance gets no note (a false negative,
  never a wrong note; fu 982). Flush half-blind or lipped neighbours with different Back thicknesses can still draw a false note
  (fu 983).
- **MB5. The cut-list warning always says "Dovetail those corners again"**, which is the wrong first step in the `pastPartner`
  case. Left to the copy review (fu 985).
