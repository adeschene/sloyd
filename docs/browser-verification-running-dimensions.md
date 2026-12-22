# Browser verification — running lines for placed dimensions (fu 623)

2026-12-22, branch `baseline-rows-623`, dev server `localhost:5199` in the user's Chrome (Claude driving through claude-in-chrome).
Dev project `Running dims check (fu 623)` (new, left in place): a 72" side, eight shelves, eight heights from the floor.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Plans, Front | all eight heights drawn (six before, two named in a note) | PASS (three rows; 14-3/4" to 58-3/4" on one line) |
| 2 | The running line | a circle at the floor, each value just under its own tick, no label crossed | PASS |
| 3 | Notes | the running-line note; no `no room` note | PASS |
| 4 | Seven depths down from the top, seven widths from the left end | one line each, the circle at the top and at the left, hollow and clear of the first value | PASS |

The project was left with the dimensions of row 4. Rows 1–3 were seen with a slightly smaller circle, drawn under the extension lines; row 4 is the final form.

By the user's eye: look and copy review 1190. Not run: a printed page.
