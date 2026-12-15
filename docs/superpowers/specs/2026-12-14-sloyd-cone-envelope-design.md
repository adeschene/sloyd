# Sloyd — a closer envelope for a hole's point (fu 1080)

**Date:** 2026-12-14. **Follow-up:** 1080 (fu 334's residue). **Status:** approved ("Design approved with 4 slices, build it yourself") and shipped: merge `7a7078f4`, DEPLOYED 2026-12-14.

## 1. The problem, measured

Every fault rule but `too-deep` judges a hole's point (a twist bit's cone, a brad point's spur) as a CYLINDER of the
point's base radius down to the tip (`holeEnvelope`). That is conservative, and it refuses a real case. A ¼" twist-point
hole, ⅜" deep in ¾" stock, next to a back-face dado whose edge passes 0.1" from the hole's axis and comes up to 0.35"
from the back: the real cone is 0.083" across its radius at that height, so it clears the dado. But the cylinder is
0.125", so the hole is refused as `off-flat`. The same hole flat-bottomed passes, and so does the dado moved to 0.13"
(measured 2026-12-14).

## 2. The remedy (Claude's call; the follow-up's named one is a hypothesis)

The follow-up names exact cone tests. Those would mean a frustum test in seven rules across five modules: `meets-hole`,
`breaks-out`, `into-curve`, `off-flat`, and the mortise, miter-slot and key hulls. Instead, **`holeEnvelope` gives a
point as a STACK of `N = 4` cylinders**. Slice k covers the cone's axial range [k, k+1]·reach/4, at the cone's radius at
the slice's WIDER end, so the stack still contains the cone (still conservative). The overreach drops from the base
radius to a quarter of it at most (1/32" on a ¼" twist bit; 1/128" on its brad spur). Every rule reads cylinders today,
so none changes. The point piece's `role` stays on each slice.

- **The measured case passes.** The slice holding height 0.35" is 0.094" in radius, which clears 0.1".
- **The stack is not drawn.** The mesh, X-ray, section, Plans and diagram read `holePieces`, not the envelope, so
  nothing on screen or paper changes. `too-deep` keeps reading the tip.
- **N = 4:** a smaller step changes little in practice and costs every rule more pieces. Each extra cylinder costs
  every pair test of a pointed hole, and shelf-pin rows run to 48 holes. Say if you would rather have 8.

## 3. Not in scope

A countersink's head is judged the same way, as its mouth cylinder (counterbores spec §6.3). It could use the same stack,
but that changes a shipped rule nobody has reported, so it stays as is and is recorded as a note on 1080. No schema change and no new
words.

## 4. Tests and checks

- `holeEnvelope`:
  - a twist and a brad point each give 4 slices with the right ranges and radii;
  - the slices contain the cone (sampled);
  - a flat, headed or countersunk hole's envelope is unchanged (the same array);
  - frozen holes are memoised.
- Each rule, near and far, with the twist case from §1 and a brad case:
  - `off-flat` (the measured dado);
  - `meets-hole` (a bore crossing below the point);
  - `breaks-out` and a mortise beside the point.
- A perf guard on a 48-hole pointed row stays inside its budget.
- Browser, on the dev server: set the measured case's Bottom to Pointed (accepted; today it is refused), and see the look
  unchanged.
