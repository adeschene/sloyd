# Browser verification — Add joinery chooses box joints (fu 488)

Date: 2026-12-20. Dev server (localhost:5199) in the user's Chrome, Claude driving; the main tree on branch `box-joinery-488`.
Paid runs: 3 of the 10 approved (Add joinery ≈ $0.01 and ≈ $0.02; a joined Refine ≈ $0.04).

Projects (left on the dev profile): `fu 488 check: drawer for box joints` (12 × 17 × 4" drawer, 1/2" stock, a 1/4" bottom
between the sides) and its result `… — joined`; `fu 488 check: carcase` (3/4" case: sides, top, bottom, shelf, a 1/4"
back) and its result `… — joined`. Both created in the page through `storage.createProject`.

| # | Check | Result |
|---|---|---|
| 1 | Claude → Add joinery on the drawer lists its six meetings (four corners, the bottom into each side) | PASS |
| 2 | Add joinery (paid run 1): `6 joints: 2 dados, 4 box joints`, then the planner's own lines `Jointed 4 corners: 8 fingers, 1/2" wide.`, `Front is now 1" longer.`, `Back is now 1" longer.` | PASS |
| 3 | The joined project (read from storage): Front and Back 13" with 2 finger sets each, both sides 17" with 2 finger sets and the bottom's dado, the bottom 12-1/2" (in its dados); `checkDesign` reports nothing; fingers visible at the corners in the viewport | PASS |
| 4 | Cut list on the joined project: each part prints one `Box joint — 8 fingers 1/2" wide, 1/2" deep, …` line per set with its face diagrams (the finger-set claim, inv 61), the sides' bottom groove beside them | PASS |
| 5 | The carcase (paid run 2): `8 joints: 2 dados, 6 stopped dados`; no box joint chosen, though the trial offered it at the top and bottom corners (and at the back's ends) — the rule of thumb stays on drawers and boxes | PASS (Claude's reading; the user's eye owed) |
| 6 | Claude → Refine on the joined drawer (paid run 3): "Add a 1/2in thick divider running front to back …" → `Kept exactly as is: Front (box joints), Back (box joints), Left side (box joints), Right side (box joints)`, 0 new issues, the Divider added; but `Joints were not re-applied. Joinery would have changed Left side, which Refine keeps as it is for its box joints, so the design comes back unjoined.` (the bottom back at its plain 12"). Not this round's code (every drawer part is `jointed`: the trial offers nothing); inv 61's (c) guard on a box-jointed part that also takes a joinery pocket | KEPT: PASS; UNJOINED: recorded as fu 1130 (ask first) |

Owed to the user: whether the model's picks read right (drawer: box joints; carcase: dados), and a copy review of the new
prompt words (the `box-joint` joint line and rule of thumb, D6), the dialog word `box joint(s)`, and the repair line
`Site N: the box joint could not be made (<reason>); choose another joint.`
