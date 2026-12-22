# Browser verification — shoulders cut to the legs (fu 478)

2026-12-22, branch `fitted-shoulders-478` (`f696fb7c`), dev server `localhost:5199` in the user's Chrome (Claude driving through
claude-in-chrome). Dev project `Fitted shoulders check (fu 478)` (new, left in place): two 1-3/4" square legs, 30" × 16" apart.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Select both legs | the section offers Shoulders, `Square` chosen | PASS |
| 2 | `Cut to the legs`, Add stretcher | tenons 0.9917" (7/8 ÷ cos 28.1°), slope 0.5333 (16/30); readout `shoulders cut to the legs`; checks clean | PASS |
| 3 | Shoulders to `Square` on the rung | 1-3/16" tenons, no slope; undo gives the cut rung back exactly | PASS |
| 4 | Leg D moved 4" | the rung meets it no more: no stretcher; each tenon offers `Square the shoulder` | PASS |
| 5 | Leg D to 0.3" off; Fit the stretcher again | stale, then cut to the new angle (0.52333 = 15.7/30); no overlap | PASS |
| 6 | Top view with X-ray | both shoulders lie flat on the legs' faces | PASS |
| 7 | Cut list | the angle and longer edge in words; the thickness view draws both sloped shoulders | PASS |

7/7. By the user's eye: review 1174.
