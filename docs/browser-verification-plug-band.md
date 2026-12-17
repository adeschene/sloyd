# Browser measurement — a plug in an edge-banded face (fu 1100 (d))

Dev server `localhost:5199` (production code, `ff14f3b5` + docs), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-17. Project `fu 1100d plug in a banded face (front)` (LEFT on dev; an earlier copy without
`(front)` has the bands on the back edge): two 18 × 4 × 3/4" maple shelves, each banded on its front long edge (width max),
each edge drilled 3/16" × 1" with a 3/8" × 3/8" plugged counterbore centred in the 3/4" thickness.
Shelf A: a 1/4" SOLID walnut band, two plugs, plug wood unpicked (the part's maple). Shelf B: the iron-on veneer TAPE band,
one plug, then plug wood set to walnut for the check.

| Check | Result |
|---|---|
| Front view, Shelf A | each plug a maple disc in the walnut band (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797473573380-36.png`) |
| Shelf B, maple plug on the tape | not visible: maple on the maple-drawn tape (the same as a plug in the part's own wood on a bare face) |
| Shelf B, walnut plug | a walnut disc on the tape (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797473591598-37.png`) |
| The band's glue lines (`bandGlueLines`, Shelf A) | the two face lines only: none round or across the plug |
| A section through a plug (`sectionCaps`, side at 6") | the plug's `plugPieces` / `plugLines`, no band line across it |
| Holes panel | no fault on either banded edge |

Conclusion: the plug is drawn in its OWN wood through either kind of band, as the cut list's Plugs block lists it. That is
the physical result (the counterbore is drilled through the band, and the plug's end shows its own wood), so fu 1100 (d)'s
"draws wood, not the band" is correct as drawn. Closed by measurement, no code change.
