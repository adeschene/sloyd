# Browser verification: a notch through an edge band (fu 1098 (b))

2026-12-16. Dev server `localhost:5199`, branch `banded-notch-1098b` (code commits `61b9873f` and the wall-orientation fix after
it), in the user's Chrome over the MobaXterm tunnel, Claude driving through claude-in-chrome. No paid calls.

The test project is NEW and is LEFT in place: `fu 1098b banded notch check`. It was made in the page with the app's own
modules (`storage.createProject`, activated, then reloaded). It holds four 18 × 6 × 3/4" birch-ply fronts lying flat, each
banded on its width-max side:

- A: a 1/4" maple solid band and a stopped 1-1/2" open finger pull, 3/8" deep;
- B: the same band, with the pull bored through;
- C: the same band, with a 2" × 1/2" mid-run rect notch;
- E: the built-in tape band and the stopped pull.

Parts were hidden and shown only through their own eye buttons. Plans was closed by its own `Close plans` button.

| # | Check | Result |
|---|---|---|
| 1 | Read in the page: `holeFaults` gives none for A, B and E (`open` kept, version 70), and `bandFaults` gives none for any part | PASS |
| 2 | Read in the page, `bandGlueLines`: A's top line stops at 8.25/9.75 and runs over the floor (thickness 3/8) and down the two walls, while its bottom line is whole. B's lines stop on both faces, with two full-depth walls. C stops at 8/10, with two walls. E draws none. | PASS |
| 3 | Viewport, Top view, B and C one at a time: the glue line 1/4" in from the edge stops at the notch on both sides and never crosses the gap. Before this round, C's line ran across the gap. | PASS (Claude) |
| 4 | Plans, plan view: the maple-banded parts' glue lines stop at each notch; the tape part draws none | PASS (Claude) |
| 5 | The look, by the user's eye: band texture on the notch walls, the line at the notch (orbit to the width-max side) | PASS (the user: "Looks right; merge and deploy") |

Found during the check and fixed before the record: one wall line ran DOWN its wall. Two coordinates along the run differed by
a float rounding error, and that comparison won over the thickness. Walls are now oriented by thickness alone, pinned
(`bandGlueLines.test.ts`, the mutation red).
