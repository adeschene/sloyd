# Browser verification — Stop it (fu 894)

Dev server `localhost:5199`, the user's Chrome (claude-in-chrome), 2026-12-13, branch `stop-chamfer-894`. Project
"fu 894 check: make an Angles chamfer stopped" (new, left in place): one 30 × 12 × 1 oak Top, an Angles chamfer on the width max ·
thickness max edge, 1/4" into the width × 1/2" into the thickness.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Select the Top | the Angles Chamfer row shows `Make it stopped`, enabled, titled `Replace with a stopped chamfer under Profiles, 3" in from each end` | PASS (zoomed screenshot) |
| 2 | Click it (the real button) | Angles empty; one profile `{ kind: chamfer, face: max, size: 1/4, depth: 1/2 }`, stopped 3" to 27"; ONE undo entry; Profiles row Reach `1/4"`, Depth `1/2"`; its line names the same edge the Angles line did (`width face (max side) and the thickness face (max side), along the length`) | PASS |
| 3 | The viewport | the chamfer runs along the front edge, stopping short of both ends with its run-outs | PASS (zoomed screenshot; the wheel does not move this tab's camera, as in the schema 56 check) |
| 4 | Undo (the toolbar button) | the Angles row is back with its button; the full-length chamfer draws | PASS |
| 5 | Reload | the project reopens; no console errors or exceptions | PASS |

The withheld state (disabled, with `Can't make it stopped: overlaps another profile on this edge.`) is pinned by
`AngleCuts.test.tsx`, not re-run here.
