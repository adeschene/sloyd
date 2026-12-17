# Browser verification — a wedge kerf clipped at a steep miter (fu 1099 (i)'s deferred Minor)

Dev server `localhost:5199` (branch `kerf-clip-1099i`, head `5ad38bf8`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-17. A NEW project `fu 1099i Minor check: kerf past a steep miter` (+ New project, LEFT on dev), loaded
with the app's own store (`replaceDocument`, the `?t=` module URL): three 20 × 2 × 2 legs, each a 1" round tenon 3" long at the
max end with one 1/8" wedge kerf, and a 45° end miter (points (0, 0) → (2, 2)). Values read from the page's own `buildDiagrams`
(the served module) and the cut list's SVGs.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | `Leg steep 1/4 kerf` (miter across the width, kerf facing the thickness view) | thickness view bottom line 18.75: width 0.5 → 1.25 (was → 1.5); the one edge 18.75 → 19.5 at 0.5; end view walls 1.25 → 0.5039 at thickness 15/16 and 17/16 (were from 1.4961) | pass |
| 2 | `Leg steep thin kerf` (miter across the thickness, 1/32" kerf) | end view: one wall (thickness 15/16, full chord); the 17/16 wall, all air at the bottom, dropped | pass |
| 3 | `Leg steep turned 30` (30° turn) | bottom line 0.5391 → 1.25, end view walls stop at width 1.25 | pass |
| 4 | Cut list renders; console | each side view two kerf polylines; no errors | pass |

Screenshot `/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797516563437-61.jpg`. 4/4 PASS. The look is the user's eye.
