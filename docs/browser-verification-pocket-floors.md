# Browser verification — rounded pocket floors (fu 1158 (a))

2026-12-21, branch `pocket-floors` (`bb1e87a2`, then `0c544853` after the fix below), dev server `localhost:5199` in the
user's Chrome (Claude driving). Dev project `fu 1158 (a) check: round-floored pocket` (new, LEFT in place): one 24" × 5-1/2"
× 3/4" board.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | + Add curve ▸ Pocket; Depth 1/2"; Floor radius 1/4" | stored; bench line `…, 1/2" deep in the thickness max face, 1/4" round floor, 1/4" corners, …: rout with a bowl-and-tray bit with a 1/4" corner radius` | PASS |
| 2 | Look | the walls turn into the floor on a round; only the mouth is outlined | PASS (the user's eye owed) |
| 3 | Section (Front) through it | straight walls, the round, a flat floor | PASS |
| 4 | + Add curve ▸ Recess (4" × 1"), Depth 1/2", Floor radius 3/4" | refused: `The round floor would be deeper than the recess or tighter than its ends — reduce the Floor radius first.`; nothing stored | PASS |
| 5 | Floor radius 1/2" (= width / 2 = depth: a finger pull) | stored; `…, 1/2" round floor, …: rout with a 1" core-box bit between stops` | PASS |
| 6 | Section (Side) at the finger pull | a half round right across | PASS |
| 7 | Reload | both floors come back; no console errors | PASS |
| 8 | Plans | **FAILED first**: the app's error page (`profileSilhouettes` read a null profile). Fixed (below); then the views draw and the key reads `Pocket, 4" × 1-13/16", 1/2" deep, 1/4" round floor` and `Recess, 4" × 1", 1/2" deep, 1/2" round floor` | PASS after the fix |
| 9 | Cut list | both bench lines; no console errors | PASS |
| 10 | A third recess, the refusal of step 4 again | refused on its own row; the rows above keep their values | PASS |

After the browser check (the advisor's close-out): Depth, Corner radius, Slot width and Ends each refuse an edit that would make the floor too big, storing nothing (`pocketFloorRow.test.tsx`, red with the refusal removed).

10/10 PASS after one fix. Console: no errors but step 8's first try.

**The fix (step 8).** `covePair` suppresses the cove's seams, and `bodyEdges` pushes every suppressed stretch to the part's
smooth joins, whose one reader `profileSilhouettes` assumes each is a profile's: on a floored part with no profile it found
none and threw, taking Plans down (the error page said, rightly, that nothing was changed). `smoothJoins` now leaves out a
face tagged `cove`, where it already left out a round tenon's facets. Pinned red-first in `pocketFloors.test.ts` (every
view, plain and with hidden lines, with and without a mouth profile; `profileSilhouettes` over a floored part is empty).
The diagram smoke test passed throughout: the cut-list diagram does not read silhouettes, so only Plans could show it.

**Seen once, not reproduced.** At step 4 the first (low-resolution) screenshot seemed to show the POCKET row's Floor radius as
3/4" while the recess row held the refused draft; the stored value stayed 1/4" (its bench line said so) and the zoomed view
taken right after showed 1/4". Step 10 repeated the sequence on a third curve and every row read right, but the row above was
then the finger pull, not the pocket, so the conditions were not identical. Recorded here; not filed as a defect.
