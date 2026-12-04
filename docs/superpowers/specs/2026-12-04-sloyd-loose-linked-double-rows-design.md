# Sloyd — Typed double rows on LINKED legs: which joint a corner skips (fu 942 I2)

Date 2026-12-04. **No schema change** (rollback free). Follows Loose tenon the joints over linked legs (fu 938, spec
`2026-12-02-sloyd-loose-linked-legs-design.md`, whose final review recorded I2). The user picked fu 942 I2, then "best of both"
among three approaches (below). Status: approved (the approach), built, MERGED `e0b24e46` and DEPLOYED 2026-12-04 (`index-BoIboB9H.js`).

## Why

With Rows TYPED 2 and shop-made tenons, four thick rails on the 1-1/2" linked table joined fewer joints linked than unlinked. Measured
2026-12-04 on master, 8" × 1-1/2" rails (the same on 3" × 1-1/2", 8" × 1-1/4", 4" × 1"):

| Rows 2, shop-made, all four rails | joints |
|---|---|
| unlinked | 4 of 8 (each side rail skipped: two doubled square corners cannot share a 1-1/2" leg, and shop-made rows are never offset) |
| linked, turn 0 | **2** of 8 |
| linked, right pair turned 180 | 4 |
| linked, quarter-turned | 4 |
| Dominos (typed 2 or Auto), any arrangement | 8 |
| shop-made Auto, any arrangement | 8 (Auto falls back to one row) |

The cause (step 7, `corners()`): `short` is the LEAST depth over every pair an entry is in (and C9 gives a doubled side one depth), but
the final check blames the FIRST failing pair it reaches. On a Shape's union a turn-0 leg carries the front rails' rows on both
`width` faces (head-on, fine alone: 11/16") and the side rails' rows on both `thickness` faces; a square corner with a side rail pushes
a front-rail row under `hMin`, and the head-on front pair, reached first, is blamed: the later FRONT joint is skipped, then more.

## Approaches (measured)

1. **Pre-skip what the unlinked plan skips, then union.** Rejected by measurement: on quarter-turned legs the survivors (front and back
   rails) land on ADJACENT local faces, so the union conflicts: 4 → 2.
2. **Blame the pair that SET the depth** (`setBy`, through C9's side-least). On a 1280-case matrix (4 arrangements × 2 widths × 5
   thickness sets × 4 rail subsets × 4 row mixes, including per-joint `rowsFor` × typed and Auto T): unlinked unchanged; 100 rows up
   (turn 0: 2 → 4, 1 → 2; quarter-turned 3 → 4); **4 rows down** (quarter-turned, rails 0, 2, 3, front single and sides doubled: 3 → 2,
   reachable only through Again's per-joint rows).
3. **Best of both (chosen by the user).** Rule 2 is run only when a Shape user is selected and the first plan skipped anything; the
   plan joining MORE is kept, a tie keeping the first. Same matrix: unlinked unchanged, 100 up, 0 down, and no equal-count row differs.

## What

- `corners()` records `setBy` (the pair that last LOWERED each entry's depth; deleted when the fu 922 stored pass sets it) and
  `leastAt` (per doubled side, the row whose own depth is the side's least). `blamed(x)` is the side-least row's setter when C9 lowered
  `x`, else `x`'s own. With `blameSetter`, a pair failing on depth returns the blamed pair's later and earlier joints (no setter: the
  pair itself, as before); a pair failing because it still MEETS is blamed as before.
- `looseTenonPlan` = `planRetried(…, false)`; then, only if that skipped anything and a selected part is a Shape user,
  `planRetried(…, true)`; the second is kept only when it joins strictly more. Again inherits it (it calls `looseTenonPlan`).
- Skip reasons are unchanged in wording (fu 942 M6's cross-user naming, record-only, still applies).

## Non-goals

- The unlinked 4 of 8 (typed double rows at a corner leg): a geometric limit without offsetting shop-made rows; recorded, fu 947.
- An optimal (maximum) joint set: neither greedy rule is one; best of two is the bound this round offers.

## Tests (`looseTenons.linked.test.ts`, "fu 942 I2")

All four rails, each arrangement and unlinked: 4 joints, all doubled, fault-free, one list per Shape. Turn 0: exactly the four side
joints skipped. Subsets, exact per arrangement (turn 0 now 2, 4, 2, 2 on rails 0,2 / 0,1,2 / 0,2,3 / 0,3), fault-free. The quarter-
turned mixed-row case keeps 3. Mutations: always the first plan (the three turn-0 tests fail); always the second (the mixed-row test
fails); the C9 link in `blamed` dropped, a tie going to the second, and the Shape gate dropped SURVIVE (no measured case tells them
apart: each guards a promise by construction, recorded in fu 942).
