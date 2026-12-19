# Browser verification: fu 1122 (a), a socket window zipped column by column

Date: 2026-12-19. Dev server (`localhost:5199`, branch `window-zip-1122a`), the user's Chrome over their tunnel, Claude driving.
Project: "fu 1122 (a) check: wide pin windows zipped" (new; left in place).

One 6 x 6 x 1-1/2 seat: a 1" through socket tilted 0.4 along its length (21.8° off square), a 7/8" pin across the length 3/4" in
(r/R 0.9 at the steepest tilt: the sweep's worst earcut case, 0.023" into the pin's bore; zipped, 0.0010").

| # | Check | Result |
|---|---|---|
| 1 | The socket's two windows attach (`windows` 2, the pin's `crossing` set) and the seat draws: top view, then a Front section at 3" through the socket in Iso, the pin's bore through the socket wall on both sides | PASS |
| 2 | No console errors or exceptions while the section is shown | PASS |

2/2 PASS. The improvement itself (0.023" to 0.0010") is below a pixel at any zoom the view offers; it is measured by
`pinCrossingMesh.test.ts`' sweep, not by eye.
