# Browser verification — Add joinery chooses dovetails (fu 501)

Date: 2026-12-20. Dev server (localhost:5199) in the user's Chrome, Claude driving; the main tree on branch `dovetail-joinery-501`.
Paid runs: 2 of the 10 approved (≈ $0.01 and ≈ $0.02).

Projects (left on the dev profile): `fu 501 check: drawer for dovetails` (12 × 17 × 4" drawer, 1/2" stock, a 1/4" bottom
between the sides; created in the page through `storage.createProject`) and its result `… — joined`; a second
`fu 488 check: carcase — joined` (from fu 488's carcase, unchanged).

| # | Check | Result |
|---|---|---|
| 1 | Claude → Add joinery on the drawer lists its six meetings (four corners, the bottom into each side) | PASS |
| 2 | Add joinery (paid run 1): `6 joints: 2 dados, 4 dovetails`, then the planner's own lines `Dovetailed 4 corners: 3 tails, 1:8.`, `Tails on Left side, Right side.`, `Front is now 1" longer.`, `Back is now 1" longer.` | PASS |
| 3 | The joined project (read from storage): Front and Back 13" with pins at both ends, both sides 17" with tails at both ends and the bottom's groove, the bottom 12-3/8" in its grooves; `checkDesign` reports nothing; the tails and pins visible at the corners in the viewport | PASS |
| 4 | Cut list on the joined project: each side prints `Through dovetails — 3 tails, 1:8, pins 1/4" at the narrow end, 1/2" deep, …; this part has the tails` per end, with the tail-board bench drawing (`both ends`), and the bottom groove | PASS |
| 5 | fu 488's carcase (paid run 2): `8 joints: 2 dados, 6 stopped dados`; no dovetail or box joint chosen though both are offered at the top and bottom corners — the rule of thumb stays on drawers, boxes and chests | PASS (Claude's reading; the user's eye owed) |

Owed to the user: whether the model's picks read right (drawer: dovetails over box joints; carcase: dados), and a copy review
of the new prompt words (the `dovetail` joint line and the split drawer rule of thumb, D6), the dialog word `dovetail(s)`,
and the repair line `Site N: the dovetail could not be made (<reason>); choose another joint.`
