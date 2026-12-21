# Browser verification — handholds (fu 1146 (b), narrowed)

2026-12-21, branch `handholds-1146b` at `9bb62d0b`, dev server `localhost:5199` in the user's Chrome (claude-in-chrome). Project
`fu 1146 (b) check: tote end handhold` (one part, 16" × 6" × 3/4"), LEFT in place on the dev profile.

| # | Check | Result |
|---|---|---|
| 1 | + Add curve offers `Handhold` with `A 4" × 1" slot through the thickness, centred`, after Free curve | PASS |
| 2 | Clicking it adds the row: title `Handhold`, the bench line `Handhold 4" × 1", centred 8" from the length min end and 3" in from the width min side: bore each end with a 1" bit, saw between`, the note `Round ends, 1/2" radius. …`, Through / Along / From / Side selects, Centre / Inset / Slot length / Slot width fields, no Kind select | PASS |
| 3 | Top view: the slot is open through the part (the grid shows through), round ends, centred | PASS |
| 4 | Plans: the slot drawn in the plan and the exploded view, keyed `A Handhold, 4" × 1"`; hidden lines in the end views | PASS |
| 5 | Cut list: the bench line under the part, the opening hatched on the part diagram; weight about 1.1 lb | PASS |
| 6 | Section (Front, at 3", through the slot's centre), Iso: the cap is cut through by the opening, two pieces | PASS |
| 7 | Centre 15" refused `Runs past the length max end — move it in first.` (the line still reads 8"; the field keeps the typed 15 with its error, every DimensionField's R7 behaviour); Slot length 5" stored, the line reads `Handhold 5" × 1"` | PASS |

No console errors. The look is owed to the user (fu 1151).
