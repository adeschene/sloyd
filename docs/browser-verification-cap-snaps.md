# Browser verification — snap points on section caps (fu 349, with fu 350 and fu 1047)

2026-12-12, the user's Chrome on the dev server (`localhost:5199`, branch `cap-snaps`), Claude driving. Points were read from the store
(`tapeHover`, `tapeAnchor`, `grabbed`) through the page's OWN store module URL, after real pointer hovers and clicks.

Setup: a new project "fu 349 check: cap snaps": Rail 20 × 6 × 1-1/2 at the origin with a mortise on its width face (length 16 … 18,
thickness 3/8 … 5/8, 1" deep), Shelf 20 × 6 × 1-1/2 at z 10 with three 1/4" × 1/2" bores from its top face.

| # | Check | Result |
|---|---|---|
| 1 | Section Side at 17, Orthographic, Side view, Tape: hovering the notch's floor corner offers `corner` (17, 0.375, 1), a cap-only point. | PASS |
| 2 | Tape from it to the mouth corner (17, 0.375, 0): the readout reads `1"`, the mortise's depth. | PASS |
| 3 | Section position typed `17-1/2`: the held cap anchor and the hover are dropped (`null`). | PASS |
| 4 | Section Top at 1-1/4, Top view: hovering a bore offers its centre ON the cut, `face-center` (2, 1.25, 11.5), marker drawn. | PASS |
| 5 | fu 350: the Rail's top corner (0, 1.5, 0), on the removed side, is never offered; the cut corner (0, 1.25, 0) is picked instead. Flipped, the bore's mouth centre (2, 1.5, 11.5), now kept, is picked. | PASS (after fu 1047) |
| 6 | Move: Shelf selected, grabbed by its cut corner (0, 1.25, 10), dropped on the Rail's cut corner (0, 1.25, 6): Shelf at z 6 exactly. | PASS |
| 7 | No console errors (during the check and on reload). | PASS |

Found here: fu 1047 (in a straight-down Top view the stacked bottom corner won over the cut corner, the exact depth tie-break never
firing); fixed on the branch and checks 5 re-run.
Left in place (dev profile rule): the project "fu 349 check: cap snaps" (the Shelf moved to z 6).
Not seen in the browser: a lattice anchor surviving a section change (store tests `store.capSnaps.test.ts`).
