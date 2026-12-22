# Browser check: cross-pieces in Frame and panel (fu 1230 (b))

2026-12-22, the user's Chrome on the dev server (`localhost:5199`, real GPU). Dev project `Cross-piece door (1230 b)` (left in place, framed): cherry, 24" × 36", two stiles, two rails, one upright, one cross-piece left of it and two right.

1. All eight parts selected: `2 stiles, 2 rails, 1 muntin, 3 cross-pieces, 5 openings`. PASS
2. `Panels: Raised`, `Frame the panels` clicked: `Framed 5 panels: 6 tenons 1-1/2" long and 6 in the cross-pieces 13/16" long, grooves 3/8" deep, bevels 1-1/2" wide leaving 3/16" at the edge.` PASS
3. From the front: five raised panels, one in each opening, the same bevel on all. PASS
4. Exploded 30% along the joints: the stiles and rails out in the door's plane, tenons on every end; the upright, cross-pieces and panels stay together (fu 1245 (c)). PASS
5. No console errors. PASS

Checked at `776e5906`. The fix after it (a linked part's tenon must be the one planned; when "further apart" is said) changes nothing on this door and is checked by tests only.

By tests only: seven layouts (staggered, one side, between two uprights, an upright on a cross-piece, beside a middle rail, a pinwheel) each mortised, stubbed, raised and rabbeted; sideways, flat, metric; linked; an assembly placed twice; what is no frame; the refusals.
