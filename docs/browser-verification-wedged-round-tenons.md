# Browser verification — wedged round tenons (fu 1099 (b))

Dev server `localhost:5199` (branch `wedged-tapers-1099b`), the user's Chrome over the tunnel, Claude driving claude-in-chrome,
2026-12-17. Project `fu 1099b wedged Windsor check` (LEFT on dev): the splayed four-legged stool, oak seat (grain along its
length), Tenon the legs with 1" tapered (6°) tenons through reamed seat sockets (`socketPlan`, made in the page). The legs share
storage in pairs (Front right with Back left).

| Check | Expected | Result |
|---|---|---|
| Front right's Top tenon row | `Tenon wedges` select (None), no wedge fields | pass |
| Tenon wedges → 1 (the real select, keyboard) | stored on Front right and its linked Back left: `wedges 1`, kerf depth 1-5/16" (3/4 of 1-3/4" to the grid), 1/16" kerf, spread `width` (the default along the seat's grain: no note); the fields `Tenon kerf depth`, `Tenon kerf width`, `Wedge spreads along` (showing `The width`), `Wedge wood`, `Wedge fat end` appear | pass |
| Cut list | `2 × 1-13/16" × 1" × 3/16", Pine, cut to a wedge, trim flush` (two wedged copies, the rect tenon's words) | pass |
| Wedge spreads along → The thickness | stored `thickness`; the note `This wedge spreads across Seat's grain and could split it — turn it to spread along the grain, or check Seat's grain.` | pass |
| Top view | the kerf opens on the two wedged tips, not on the other two (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797489537638-39.png`) | pass |

Second project `fu 1099b wedged straight tenons check` (LEFT on dev): the same stool with STRAIGHT 1" tenons (no taper), a
1-1/4" deep, 1/8" kerf on Front right (and its linked Back left), spread `width` — the straight wedged tenon now builds as bodies
(`bodyTenons`), a path only tapered tenons took before.

| Check | Expected | Result |
|---|---|---|
| Plans, plan view and exploded view | the wedged tips show the kerf's two lines, the unwedged ones a plain circle; every tenon outline drawn, no stray line (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797490374479-40.png`, `…-41.png`, `…-42.png`) | pass |
| Section, Front, at 4.83" (through the front legs' tenons) | the kerf slot opens in Front right's tenon through the seat, Front left's is solid (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797490439803-43.png`) | pass |

7/7 PASS. The look is the user's eye. Measured on this splayed fixture: the leg's section sits rotated in plan, so the default
spread (the width) runs 33.5° off the seat's grain and the other choice 123.5° off; neither puts the kerf square to the grain
(residue, fu 1099 (b)).
