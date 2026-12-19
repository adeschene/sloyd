# Browser verification: fu 547 residue, Stretch along a box-jointed corner's joint line

Date: 2026-12-19. Dev server (`localhost:5199`, branch `stretch-boxjoints-547` at `108956ea`), the user's Chrome over their tunnel,
Claude driving. Project: "fu 547 check: box-jointed drawer stretched taller" (new, imported as plain boards through the app's
Import with a test-only file-picker shim in the page; left in place).

A drawer: Front and Back 12 × 6 × 3/4 on edge, sides 17-1/2 × 6 × 1/2 on edge turned 90°, box jointed through the app's
"Box joint the corners" (finger width 1/2: "Jointed 4 corners: 12 fingers, 1/2" wide."; Front and Back each 1" longer), then
stretched through the Overall size section.

| # | Check | Result |
|---|---|---|
| 1 | All four selected, Height 8-1/4, Stretch at 3: preview `6" → 8-1/4": grows Front, Back, Side left, Side right`, Stretch enabled | PASS |
| 2 | Pressed: all four 8-1/4" tall; the fingers run the full height at every corner; Front's Cuts read 18 (9 notches per end: 17 fingers, the planner's layout at 8-1/4"); no console errors | PASS |
| 3 | Front and Back only, Height 10 (line at the default 4-1/8"): "Front's box joints meet Side left, which would not stretch with it — select both, or move the line."; Stretch disabled; Cancel | PASS |
| 4 | One Undo restores 6" and Front's 12 cuts; Redo re-applies 8-1/4" and 18; no console errors | PASS |

4/4 PASS.
