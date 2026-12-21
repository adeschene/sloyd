# Browser verification — dimensioned openings on the part diagram (fu 1154 (e), 1150 (f), 1152 (e))

2026-12-21, branch `opening-dims-1154e` (`603f50d3`, then the fix below, `32124c10`), dev server `localhost:5199` in the user's
Chrome (Claude driving through claude-in-chrome; read from the page). Dev project `fu 1154 (a) check: square corners` (from the
last round, unchanged; nothing edited): a 16" × 6" × 3/4" panel with a square cut-out centred 4" and a square pocket centred
12", 1/4" deep in the max face.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Cut list, the part's diagrams | thickness min view: the cut-out's row `2"  4"  10"` and column `2"  2"  2"`; the bench line unchanged | PASS |
| 2 | The max view | the cut-out's row and column as above; the pocket's row `10"  4"  2"` and its column; every existing leader (overall 16", 6") where it was | PASS |
| 3 | The pocket's depth | **FAILED first**: built as the row's trailing label, it sat beside the far-edge run and read `2"  1/4" deep` (as "2 1/4"). Fixed (spec D3 amended): the depth stays in the bench line under the figure | PASS after the fix |
| 4 | Console | no errors | PASS |

3/4 first time; 4/4 after the fix. The vUp flip, the max ends, handholds and every through/along pair are pinned in
`openingDims.test.ts` and `PartDiagram.openings.test.tsx` (the drawn outline's box as the oracle). The look is the user's (fu 1165).
