# Browser verification — free curves (fu 364)

2026-12-21, the dev server (`localhost:5199`) in the user's Chrome, Claude driving; dev project `fu 364 check: free curve
apron` (a 30 × 5 × 3/4 board), LEFT in place.

| # | Check | Result |
|---|---|---|
| 1 | + Add curve ▾ offers `Free curve` ("A curve through offsets along the width min side"); it adds the Arch's place and span through three offsets; the row shows Kind, Through, Side, From, Start, Span, the offsets note and At/Depth rows with Remove offset and + Add offset; the bench line reads `Free curve on the width min side, from 3" to 27" from the length min end: offsets 15/16" in at 9", 1-1/4" in at 15", 15/16" in at 21"` | PASS |
| 2 | Depth 2 → 2-1/4" stored; the model follows | PASS |
| 3 | Depth 3 → 1/2" refused: `Runs past the width min side — change the offsets first.` (first seen as "reduce the Depth", wrong advice since raising it is the cure; reworded and re-checked after a reload); 1-1/4" stored | PASS |
| 4 | Top view: a fair curve through the offsets; perspective on the cut face: shaded as one surface, no facet lines, lines through the thickness only at the curve's two ends | PASS (the look owed, fu 1147) |
| 5 | Plans: the part drawn with the curve smooth; the key `A  Free curve, 24" span, offsets 15/16" at 6", 2-1/4" at 12", 1-1/4" at 18"` | PASS |
| 6 | A Roundover moved to the curved side is refused: `A profile can't follow a free curve yet — keep it off that edge.`; it stays on the width max side | PASS |
| 7 | (after the shared drop predicate, reloaded) Section → Front at 1": the plane passes through the curve; the two kept end pieces and, flipped, the cut wood read cleanly, no stray caps | PASS |

No console errors.
