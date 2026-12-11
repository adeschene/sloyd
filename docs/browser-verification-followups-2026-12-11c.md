# Browser check — follow-ups 2026-12-11c (fu 666, one per N holes)

2026-12-11, the user's Chrome over the MobaXterm tunnel, dev server `localhost:5199` on branch `followups-2026-12-11c`
(after the final-review fix wave, `7c57e41b`). A NEW dev project, `fu 666 check: one per N holes` (left in place): one 24 × 5-1/2 × 3/4
board, an 8-hole row (3/16" × 1/2" deep, width face), the Hinge preset link (`addHoleRows` with `create`) at 1 per hole.
Set-up and the row-count edit through the app's store; the holes-per-group value TYPED into the field and committed with Enter.

| # | Check | Result |
|---|---|---|
| 1 | Baseline (no `per`): Takes `Takes 8 Hinge in all`; link line `Hinge — 1 per hole × 8 holes = 8 (row: …)` | PASS |
| 2 | Type 4 in `Hinge: holes per group`, Enter: stored `{ count: 1, per: 4, row, type }`; Takes `Takes 2 Hinge in all` | PASS |
| 3 | Row edited to 6 holes: link line `Hinge — 1 per 4 holes × 6 holes = 2, rounded up (row: …)`; Takes 2 | PASS |
| 4 | Cut list: `Hinge 2 · Board: 2 (2 from holes)`; Buying `Hinge: buy 2 · no price` | PASS |
| 5 | Plans hardware table: `Hinge 2 · Board: 2 (2 from holes)` | PASS |
| 6 | Reload: the saved project is version 55 with `per: 4`; the cut list still reads 2 (read from the page) | PASS |
| 7 | Takes row layout: should read `[1] Hinge per [4] holes` | **FAIL** — `CountField` draws its own visible label above each input, so the row wraps into two stacked labelled fields (`Hinge count`, `Hinge: holes per group`) with `Hinge per` and `holes` floating to their right. Correct numbers, wrong reading order. |

Note on row 6: a post-reload `import()` of `store.ts?t=…` returned a second store (the HMR trap in memory); the result was read from
`localStorage` and from the page instead.

Outcome: 6/7 PASS; row 7 needs a layout fix (and the user's eye) before merge.

## Re-check of row 7 (layout A, the user's pick)

The user picked layout A: two labelled fields side by side, no floating words. `TakesBlock` now puts `<name> count`, a visible
`Holes per group` (accessible name `<name>: holes per group`, through a new `CountField` `ariaLabel` pass-through) and Remove in one
`field-grid field-grid-3` row (`.takes-link`, Remove aligned to the inputs' line).

| # | Check | Result |
|---|---|---|
| 7a | Same project after reload: the Takes block reads `Hinge count [1]  Holes per group [4]  [Remove]`, then `Takes 2 Hinge in all`, on one row | PASS by layout; the user's eye pending |

Screenshot: `/tmp/claude-chrome-screenshots-nRef4l/screenshot-1796995606001-1.png`.
