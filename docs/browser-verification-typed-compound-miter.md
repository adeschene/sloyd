# Browser verification — typed compound miters (fu 470)

2026-12-22, branch `typed-compound-miter-470` (`5904f165`), dev server `localhost:5199` in the user's Chrome (Claude driving through
claude-in-chrome). Dev project `Compound miter check (fu 470)` (new, left in place): one 24" x 5-1/2" x 3/4" board.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Angles, + Add, Miter | the plain 45° row with `Tilt across the thickness` at 0.0° | PASS |
| 2 | 30 typed into the tilt | both faces sloped; the line names both slopes, the long corner and `miter 45.0°, blade tilt 22.2°`; `Long side of the tilt` appears | PASS |
| 3 | Thickness to 1-1/2" | `The cut starts 3/16" past the long corner …` and its button | PASS |
| 4 | Cut to the long corner | the note goes | PASS |
| 5 | Cut list | the line once per row, both face drawings hatched on the right sides, `Short point 17-5/8"` (24 − 5-1/2 − 0.866) | PASS |
| 6 | Plans (after the review) | both slopes drawn in the exploded view and the three views; key `Compound miter 45.0° × 30.0° (saw 45.0°, blade 22.2°)` | PASS |
| 7 | Console | no errors | PASS |

By the user's eye: copy review 1183.
