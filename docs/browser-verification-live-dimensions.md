# Browser verification — live dimensions (fu 258)

Dev server `localhost:5199`, the user's Chrome over the tunnel, Claude driving via claude-in-chrome. 2026-10-31.
Project: "Placed dimensions check" (left in place; the one test move was undone, X back to 23-1/4").

| # | Check | Result |
|---|---|---|
| 1 | One part (Right side, turned 90°): three lines, 3/4", 12", 30" — Properties' T, W, L | PASS |
| 2 | Three parts: 24", 30-3/4", 12" — Stretch's Overall size exactly | PASS (the sheet's assembly comparison not separately done: no assembly in this project) |
| 3 | A Gizmo X drag: the lines move with the part, live | PASS (smoothness approved by the user) |
| 4 | Iso: lines on the near lower edges. Front: depth skipped, height OUTSIDE the right side (after A2, A3). Orthographic Side and Front, the Shelf (after A4): depth/width below the part with a gap, height off the part | PASS |
| 5 | Plans sheet open: no live label above it | PASS |
| 6 | Sizes off / Tape tool / Explode 0.3: no labels (`.dim-label-live` count 0); back on: three | PASS (Save image not run: the clean frame unmounts it by the same condition as PlacedDims) |
| 7 | mm: 610 mm, 781 mm, 305 mm | PASS |
| 8 | Colour `--dim-live: #7fb2c8` | PASS (the user, by eye, 2026-10-31; drag feel too) |
