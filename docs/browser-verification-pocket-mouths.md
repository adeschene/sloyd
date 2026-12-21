# Browser verification — profiles round a pocket's mouth (fu 1156 (a))

2026-12-21, branch `pocket-mouth-profiles` at `3b6d31aa`, dev server `localhost:5199` in the user's Chrome (Claude
driving). Dev project `fu 1156 (a) check: rounded pocket` (new, LEFT in place): one 24" × 5-1/2" × 3/4" pine board.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | + Add curve ▸ Pocket (4" × 1-13/16", 1/4" deep, Top) | a pocket | PASS |
| 2 | + Add profile menu | `Round the pocket` / `Roundover 1/8" radius, Top` (1/4" would reach a 1/4" floor) | PASS |
| 3 | Add it | row `Roundover 1/8" round the pocket on the thickness face (max side)`; no console errors | PASS |
| 4 | Radius 1/4" | refused: `Reaches the floor, leaving no wall below it — make it shallower first.` | PASS |
| 5 | Pocket Depth 3/8", then Radius 1/4" | accepted; row reads 1/4" | PASS |
| 6 | Look, and Section | the mouth rounded, the floor intact (a pocket, not a hole) | PASS (the user's eye owed) |
| 7 | Profile Face ▸ Bottom | refused: `Runs round an opening that is not open on this face — …`; Face stays Top | PASS |
| 8 | Reload | the row and the pocket come back; no console errors | PASS |
| 9 | Plans | key `A Roundover 1/4", round the pocket`, `B Pocket, 4" × 1-13/16", 3/8" deep` | PASS |
| 10 | Cut list | both bench lines; the part diagram draws the inner line | PASS |
| 11 | Pocket Depth 1/4" under the 1/4" roundover | refused: `The roundover would reach the floor — reduce the roundover first.` | PASS |

11/11 PASS. Console: no errors at any step.
