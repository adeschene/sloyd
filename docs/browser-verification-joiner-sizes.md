# Browser verification — Auto and the shop's small biscuits (fu 860)

2026-12-22, branch `joiner-sizes-860`, dev server `localhost:5199` in the user's Chrome (Claude driving through claude-in-chrome; real clicks).
Dev project `Small biscuits check (fu 860)` (new, left in place): a 1-1/2" rail's end on a stile's edge.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Both selected, Size Auto, nothing ticked, Biscuit the joints | skipped, the hint names FF | PASS |
| 2 | Tick FF | the old note goes; no undo step; `sloyd.joiner.v1` holds FF | PASS |
| 3 | Biscuit the joints | one FF slot in each part | PASS |
| 4 | Reload; remove the biscuits and cut them again | FF still ticked; `Biscuited 1 joint with FF biscuits.`; no console errors | PASS |
