# Browser verification — code review R12, grain through the numbers (fu 883)

2026-11-24, the dev server (`localhost:5199`) in the user's Chrome over the tunnel, Claude driving; branch `grain-r12` (`3317372f`).

Project left in place (dev rule): **R12 grain across**. Two pine parts, 3/4" thick, grain across (`grain: 'width'`), made through the store:
Rail 3-1/2" × 24" and Panel 24" × 3-1/2".

| # | Check | Result |
|---|---|---|
| 1 | Cut list: the Rail's row (`3-1/2" × 24"`) carries the `1×4` tag; the Panel's row (`24" × 3-1/2"`) carries none | PASS |
| 2 | Buying agrees: the Panel glues up from 3 strips ("no pine stock is 24" wide"); the Rail is packed whole onto the board's layout | PASS |

Before the fix, the tags were the other way round (the Panel `1×4`, the Rail none): `cutlistGrainNominal.test.ts` failed 4 of 5.
