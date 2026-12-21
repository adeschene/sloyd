# Browser verification — diagonal stretchers (fu 475)

2026-12-21, branch `diagonal-stretchers-475` (`d50c39b8`), dev server `localhost:5199` in the user's Chrome (Claude driving through
claude-in-chrome). Dev project `fu 475 check: diagonal stretchers` (new, left in place): a 48" × 24" table, 1-3/4" legs, a top.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Legs A and D, Add stretcher | a rung at 25.7°, both ends seated, the note says the angle | PASS |
| 2 | Legs B and C, Add stretcher | the other diagonal, 1-1/2" higher, clear of the first | PASS |
| 3 | Project checks | none | PASS |
| 4 | Top: Angle in plan → 60 | Turn 90°, angle −30.0° | PASS |
| 5 | 99 typed; then undo | refused in words; undo gives back a square part with no `swing` key | PASS |
| 6 | Stretcher to Upright | refused: set the angle to 0 first | PASS |
| 7 | Leg D moved in 1/2", Fit the stretcher again | stale, then seated at the new angle; checks clean; undo restores | PASS |
| 8 | Top view, Section (Top) through the lower rung, Plans | rungs run leg to leg, cut faces filled, the X drawn and noted | PASS |
| 9 | Reload; then Group and turn the assembly 90° | angles kept, rungs still seated | PASS |
| 10 | Console | no errors | PASS |

10/10. By the user's eye: the shoulder gap where a diagonal meets its leg (review 1172).
