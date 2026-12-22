# Browser check: mitered frames in Frame and panel (fu 1226 (d))

2026-12-22, the user's Chrome on the dev server (`localhost:5199`, real GPU). Dev projects `Picture frame (1226 d)` and `Two mitered frames (1226 d)` (left in place, framed): walnut, 16" × 20", parts 2" and 3" wide.

1. Four mitered parts selected: `Mitered frame, 1 opening`, with neither `Joints` nor `Tenon length`; `Panel held in: Rabbets` gives Glass and mitered stops. PASS
2. `Frame the panel` clicked: `Framed 1 panel: rabbets 3/8" deep, 4 stops.`; the glass seen through, the four stops named in the parts list. PASS
3. `Key the miters` after it: `Keyed 4 corners, 1 key each`. PASS
4. Exploded 25% along the joints: each side out in the frame's plane, the glass and its stops together. PASS
5. Two frames in one project: the first framed in grooves, its note shown; the second selected: its own form and no note; framed in rabbets, its own note. PASS
6. `Biscuit the miters` on the 3" frame after its grooves; sectioned from the front at 3/8": a biscuit across each corner, clear of the panel. PASS
7. No console errors. PASS

Buttons in 3, 5 and 6 were clicked by script. By tests only: a raised panel, splines, dowels, each joint cut first, turned, lying flat, square, metric, linked sides, an assembly placed twice, a carcass and the other things that are no frame, the refusals.
