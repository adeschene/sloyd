# Browser verification — profiles round openings that meet (fu 1156 (c), (d))

2026-12-21, branch `opening-runs-1156cd` (`7a12d5a9`, then the fixes below, `b7b0e61a` and the CSS commit after), dev server
`localhost:5199` in the user's Chrome (Claude driving through claude-in-chrome; read from the page). Dev project
`fu 1156 (c)(d) check: runs that meet` (a duplicate of `fu 1150 (b) check: rounded cut-out`, left in place): a 24" × 5-1/2" ×
3/4" board with a 4" × 1-13/16" cut-out centred 12", a 1/4" roundover round it on the bottom face.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | + Add profile ▸ Round the cut-out | offered on the Top face (the bottom is taken); added | PASS |
| 2 | The new run's Face → Bottom | refused: `Overlaps another profile on this edge — move it first.`; the run stays on Top | PASS |
| 3 | + Add curve | **FAILED first**: Handhold, Recess, Cut-out and Pocket were all missing (centred, each landed in the profiled opening and was withheld, silently). Fixed (spec R6): each slides to a quarter of the length; its detail says `6" from the length min end` | PASS after the fix |
| 4 | The menu's details | **FAILED first**: the longer details ran past the panel's edge. Fixed: the Add curve menu's details wrap (17rem) | PASS after the fix |
| 5 | Cut-out (slid) added at 6"; its Centre → 9-3/4", 9-1/2", 7-3/4" | each refused: `The roundover would run into another opening — reduce the roundover first.` (7-3/4": the openings 1/4" apart, the band touching) | PASS |
| 6 | Centre → 7-1/2" | accepted (1/2" between the openings, 1/4" of wood past the band); the board shows both openings | PASS |
| 7 | Console | no errors | PASS |

5/7 first time; 7/7 after the two fixes. A met run building nothing, a pocket on the far face, mirrored ends and the
touching boundary are pinned in `openingRunsMeet.test.ts`; the slide in `openingPresetsSlide.test.tsx`. The look is the user's (fu 1167).
