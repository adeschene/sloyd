# Browser verification — Add joinery chooses half-blind dovetails (fu 501, half-blind round)

Date: 2026-12-20. Dev server (localhost:5199) in the user's Chrome, Claude driving; the main tree on branch `half-blind-joinery-501`.
Paid runs: 1 (run 4 of the 10 approved for fu 501, ≈ $0.02).

Project: `fu 501 check: drawer for dovetails` (`id_mxvcgzbm_6`, from the through-dovetail round) → a new
`fu 501 check: drawer for dovetails — joined` (`id_mxvet5ln_cb`; the earlier through-only result `id_mxvchu6t_bn` keeps the same name).

| # | Check | Result |
|---|---|---|
| 1 | Add joinery (paid run 4): `6 joints: 2 dados, 2 dovetails, 2 half-blind dovetails` — half-blind at the two FRONT corners, through at the back, as the rule of thumb asks; the planner's lines `Dovetailed 2 corners, half-blind: 3 tails, 1:8, 3/16" lap.`, `Tails on Left side, Right side.`, `Left side is now 3/16" shorter.` | PASS |
| 2 | The joined project (storage): Front pins at both ends with a 3/16" lap, Back pins with none; the sides 16-13/16" starting 3/16" behind the Front's outside face (so the lap covers the tails there), tails at both ends; `checkDesign` reports nothing | PASS |
| 3 | Cut list: each side prints `Half-blind dovetails — 3 tails, 1:8, … 5/16" deep` at its front end and `Through dovetails — …` at its back end, with the tail-face and pin-end-grain drawings | PASS |
| 4 | The joint does not show on the Front's outside face. Measured in the page on the joined project: the edge lines the viewport draws (`partGeometry(b).edges`, inv 16) lying inside each face, borders excluded: Front, outside face (thickness max, the face its dovetails mark `outside`, world z = 0 since the sides start at z = 3/16") **0**, inside face 18; Back (through) 18 and 18. By eye: with the Back hidden the "Front" preset looks from +Z and shows the sides' exposed tails and the Front's INSIDE; with the Front hidden it shows the Back's through pins. An orbit to the Front's outside face was ambiguous (a side's half-blind outline is in view too), so the measurement is the evidence | PASS (measured); the look itself owed to the user's eye |

Owed to the user: the look of the half-blind front; the words `half-blind-dovetail (lap in <part>)`, the joint line, the
front-corner rule of thumb, `half-blind dovetail(s)`, the repair line.
