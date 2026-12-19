# Browser verification: fu 547, Stretch along a dovetailed corner's joint line

Date: 2026-12-19. Dev server (`localhost:5199`, branch `stretch-dovetails-547`), the user's Chrome over their tunnel, Claude driving.
Project: "fu 547 check: dovetailed drawer stretched taller" (new; left in place).

A drawer: Front and Back 12 × 6 × 3/4 on edge, sides 17-1/2 × 6 × 1/2 on edge turned 90°, dovetailed through the app's
"Dovetail the corners" (4 tails, 1:8, through), then stretched through the Stretch section.

| # | Check | Result |
|---|---|---|
| 1 | All four selected, Height 8, Stretch at 3: preview `6" → 8": grows Front, Back, Side left, Side right`, Stretch enabled | PASS |
| 2 | Pressed: all four 8" tall, every dovetail entry unchanged (4 tails, 1:8, pin 1/4", depths 1/2 and 3/4); the side view shows four tails per end spread over the full 8" | PASS |
| 3 | Front alone, Height 10 at 3: "Front's dovetails meet Side left, which would not stretch with it — select both, or move the line."; Stretch disabled; Cancel | PASS |
| 4 | One Undo restores all four to 6" with their dovetails; Redo re-applies 8"; no console errors | PASS |

4/4 PASS.
