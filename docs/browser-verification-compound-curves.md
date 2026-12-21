# Browser verification — compound curves (fu 366)

2026-12-21, the dev server (`localhost:5199`, the main tree on branch `compound-curves-366`) in the user's Chrome, Claude
driving; dev project `fu 366 check: cabriole leg` (a new project; one 28 × 2-3/4 × 2-3/4 part with front and back Free curves
on the width sides, loaded through the store), LEFT in place.

| # | Check | Result |
|---|---|---|
| 1 | Each Free curve row shows `Trace on the thickness min side` / `Trace on the thickness max side` | PASS |
| 2 | Trace (front): the twin is added on the thickness min side, through the width; the model shows both faces shaped; the row reads `Traced on the thickness min side too.` and its button is gone | PASS |
| 3 | Trace (back): the fourth curve is added; the leg reads as one compound shape in the viewport | PASS (the look owed, fu 1149) |
| 4 | Cut list: two lines, `Free curve on the width min side, … ; traced on the thickness min side too (a compound curve: saw one face, tape the offcuts back on, saw the other)` and `Free curve on the width max side, … ; traced on the thickness max side too`; both face diagrams list them | PASS |
| 5 | Plans: the exploded view and both face views draw the leg cleanly; keys A and B (each traced pair shares a key) | PASS |

| 6 | (after the close-out fix `330eec27`, reloaded) A duplicate, `fu 366 check: mirrored cabriole leg` (the copy's curves mirrored along the width through the store): every row reads `Traced on <edge> too.` with the twin's own side (`thickness min`, `thickness max`, `width max`, `width min`), no `Trace on` button; the cut list's two lines collapse, `Free curve on the width max side, … ; traced on the thickness min side too (a compound curve: …)` and `Free curve on the width min side, … ; traced on the thickness max side too` | PASS |
| 7 | `fu 364 check: free curve apron` (30 × 5 × 3/4, opened read-only): its Free curve row shows no `Trace on` button (the twin would cut through the 3/4" thickness: withheld) | PASS |

No console errors.
