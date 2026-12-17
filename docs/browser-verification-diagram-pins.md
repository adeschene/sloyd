# Browser verification — drawbore pin bores on the part diagram (fu 1105)

Dev server `localhost:5199` (branch `diagram-pins-1105`, head `1cbb9fac`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-17. A NEW project `fu 1105 check: diagram pins` (+ New project, LEFT on dev), loaded with the app's
own store (`replaceDocument`, the `?t=` module URL) with three parts built by `createBoard`: `Leg pinned` (20 × 1-1/2 × 1-1/2, a
2 × 1/4 × 1 mortise in the width-min face at 10", pinned 1/4" at 1/2" from the thickness-min side); `Leg corner pair` (that
mortise pinned as a PAIR 3/4" apart from the thickness-max side, plus a second mortise in the thickness-min face at 5" pinned
from the width-max side); `Apron pinned` (10 × 3 × 3/4, a 2 × 1/4 × 1 tenon at its max end pinned 1/4" at 1/2"). Counts read
from the cut list's SVGs (ellipses; `.cutlist-diagram-hole-side` lines).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Leg pinned | `Thickness face — min side` OPENED by the pin with its circle (1); `Width face — min side` (the mortise's) the pin's depth box (2 lines) | pass |
| 2 | Leg corner pair | four views: thickness max (pair's entry, 2 circles) and min (its exit, 2 circles; the second mortise's mouth view), width max (second pin's entry, 1 circle) and min (its exit, 1); each width view the pair's two boxes (4 lines), each thickness view the second pin's box (2 lines) | pass |
| 3 | Apron pinned | `Thickness face — min side` the pin circle (1); `Length face — max side` (the tenon's end view) its box (2 lines) | pass |
| 4 | Console | no errors | pass |

Screenshot `/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797515074892-60.jpg`. 4/4 PASS. The look is the user's eye.
