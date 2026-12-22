# Browser verification — aprons at an angle in plan (fu 679)

2026-12-22, branch `diagonal-aprons-679` (`fca34143`, then `1e101819`), dev server `localhost:5199` in the user's Chrome (Claude driving
through claude-in-chrome). Dev project `Diagonal aprons check (fu 679)` (new, left in place): two three-legged pieces on 2" legs.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Each pair of legs, Dowels, Add apron at the defaults | three aprons, the two sides at an angle, meeting the legs | PASS |
| 2 | Side apron's readout | between its two legs, 2 dowels at each end | PASS |
| 3 | Back leg 1/2" to one side | both side aprons read `No longer fits`, Fit offered | PASS |
| 4 | Fit the apron again on each | seated, angles now 29.0° and 31.0° | PASS |
| 5 | A second piece in the same project, Mortise and tenon, each pair | the second side apron REFUSED at its own default length; fixed in `1e101819` (3/4" beside a 1-1/4"), then added | PASS after the fix |
| 6 | Cut list | mortises `chopped 29.0° off square`; the end read `Compound miter … 0.0° across the width`, now a plain `Miter` | PASS after the fix |
| 7 | Plans | exploded view, triangles in plan, keys `Miter 31.0°`, `Miter 29.0°` | PASS |

By the user's eye: copy and look review 1180.
