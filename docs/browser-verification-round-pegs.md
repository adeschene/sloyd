# Browser verification — round pin pegs (fu 1108)

Dev server `localhost:5199` (branch `round-pegs-1108`, head `25f24744`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-17. A NEW project `fu 1108 check: round pegs` (+ New project, LEFT on dev), loaded with the app's own
store (`replaceDocument`, the `?t=` module URL). Parts (the pin checks' post/rung: Post 20 × 2 × 2, a 1" socket 1-1/2" deep in
its length max end; Rung 10 × 2 × 2, a 1" × 1-1/4" tenon at its min end): A, Post A oak; B, Post B plywood; both rungs oak; both
joints pinned 1/4" through `setRoundPin` (no peg wood).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Rung A's Pin block, `Peg wood` | `Same as the socketed part`, then Pine, Oak, Maple, Walnut, Cherry (no Plywood, MDF or the custom sheet) | pass |
| 2 | Pick Walnut (the real select) | Post A's socket row `pegMaterial: 'walnut'`; the select shows Walnut | pass |
| 3 | Pin → 3/8" (the real select) | both halves 0.375; the row keeps `pegMaterial: 'walnut'`; the select still Walnut | pass |
| 4 | Rung B (plywood socket, no pick) | `Plywood is a sheet, not solid wood: pick a solid wood for the pegs.`; Rung A shows no such note | pass |
| 5 | Cut list, Pegs block | `1 × 3" × 7/16" × 7/16", Walnut, drive through a 3/8" dowel plate` and `1 × 3" × 5/16" × 5/16", Plywood, … 1/4" …`; Buying lists `Walnut 4/4 — 7/16" pegs` | pass |
| 6 | Post A's Holes `Remove pin` (clicked) | the row has no pin keys and no `pegMaterial`; walnut gone from the document; Rung A keeps its half pin | pass |
| 7 | `setRoundPin` on Rung B with `cherry`, then `plywood` | cherry stored, the sheet note gone; plywood refused: `Pegs are split or ripped from solid wood: pick a solid wood or Same as the socketed part.` | pass |
| 8 | Reload | version 75, 4 parts; Post B's row keeps `pegMaterial: 'cherry'`, Post A's row unpinned | pass |
| 9 | Reload; console | no errors or exceptions | pass |

9/9 PASS.
