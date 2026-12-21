# Browser verification — profile bands that meet (fu 1166 (a), (b))

2026-12-21, branch `opening-bands-1166` (`0a25f622`), dev server `localhost:5199` in the user's Chrome (Claude driving through
claude-in-chrome; read from the page). Dev project `fu 1166 check: bands that meet` (new, left in place): a 16" × 6" × 3/4"
panel with two 4" × 2" cut-outs 3/8" apart, a 1/4" roundover round the first on the top face.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | + Add profile, the item for the second cut-out | offered at 1/8" (1/4" would run into the first's band) | PASS |
| 2 | Added; its Radius → 1/4" | refused: `Runs into another profile — reduce the size first.`; stays 1/8" | PASS |
| 3 | Second cut-out's Centre → 9-1/2" (1/2" between), then Radius → 1/4" | both accepted: the bands touch | PASS |
| 4 | Centre → 9-7/16" | refused: `The roundover would run into another profile — reduce the roundover first.` | PASS |
| 5 | First cut-out's Inset → 4-1/2" (1/2" to the edge), + Add profile ▸ Roundover 1/4" on the top edge | both accepted | PASS |
| 6 | Inset → 4-9/16" | refused, the same words | PASS |
| 7 | Console | no errors | PASS |

7/7. Opposite faces, pockets, stopped edge runs, notches and corner-to-corner gaps are pinned in `openingBandsMeet.test.ts`.
