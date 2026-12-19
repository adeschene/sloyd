# Browser verification: fu 546, Stretch re-lays a hole row at its pitch

Date: 2026-12-19. Dev server (`localhost:5199`, branch `stretch-rows-546`), the user's Chrome over their tunnel, Claude driving.
Project: "fu 546 check: stretch re-lays pin rows" (new; left in place).

One bookcase side, 36 × 12 × 3/4, upright, turned 90°, with two full-height shelf-pin rows (1/4" × 3/8" deep, from 3", 16 at
a 2" pitch), stretched through the Properties Stretch section (Height (Y), Stretch at, Stretch).

| # | Check | Result |
|---|---|---|
| 1 | Height 40, Stretch at 17 (through the bore at 17): "Side's hole row crosses the stretch line — move the line."; Stretch disabled | PASS |
| 2 | Height 39, Stretch at 18 (between bores, 3" is not whole pitches): "Side's hole row crosses the stretch line — stretch by a whole number of its 2" pitch, or move the line."; Stretch disabled | PASS |
| 3 | Height 40, Stretch at 18: Stretch enabled, no message; pressed: length 40, both rows station 3, 18 holes, pitch 2; Holes reads "Row of 18" | PASS |
| 4 | One Undo restores 36 and 16 holes per row; Redo re-applies 40 and 18 | PASS |

| 5 | After the review fixes (preview names re-laid rows): Height 42 at 18 on the now-40" side previews `40" → 42": grows Side · Side's hole row 18 → 19 holes ×2`; Cancel; no console errors | PASS |

5/5 PASS.
