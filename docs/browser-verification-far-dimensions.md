# Browser verification — placed dimensions off the piece (fu 624)

2026-12-22, branch `far-dims-624`, dev server `localhost:5199` in the user's Chrome (Claude driving through claude-in-chrome).
Dev project `Far dimensions check (fu 624)` (new, left in place): three parts of a wall cabinet 53-1/4" above the floor, with a height to the floor, a 16"
width out to the left, a 12" width on the cabinet and a 12" depth out to the front.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Plans | all four drawn, none named in a note (all but the 12" width were left out before) | PASS |
| 2 | The three views | in line; chains and overall dimensions by the piece | PASS |
| 3 | The widths and the depth | one row below the piece, not down at the floor | PASS (first build put them at the floor; changed) |
| 4 | No value crossed by a line | none | PASS |
| 5 | Three holes in the left side; Section on, Front at 6" | the tag by its hole, the cutting line across the plan, Section A–A as wide as the front view | PASS |

The project was left with row 5's holes. By the user's eye: look and copy review 1195. Not run: a printed page.
