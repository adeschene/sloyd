# Browser verification — cut-outs and pockets (fu 1150 (c), narrowed)

2026-12-21, branch `cutouts-1150c` (main tree detached at `6569e075`), dev server `localhost:5199` in the user's Chrome
(claude-in-chrome). Project `fu 1150 (c) check: cut-out panel` (one part, 16" × 6" × 3/4"), LEFT in place on the dev profile;
it is saved at schema 83, so a schema-82 dev build refuses it.

| # | Check | Result |
|---|---|---|
| 1 | + Add curve offers `Cut-out` / `A 4" × 2" opening through the thickness, 1/4" corners, centred` and `Pocket` / `A 4" × 2" pocket, 1/4" deep in the thickness max face, centred` after Recess | PASS |
| 2 | The row: title `Cut-out`, the bench line `Cut-out 4" × 2", 1/4" corners, centred 8" … : bore each corner with a 1/2" bit, saw between`, the note `Corners 1/4" radius. …`, fields Through/Along/From/Side/Centre/Inset/Opening length/Opening width/Corner radius/Ends/Cut | PASS |
| 3 | Iso: the opening right through, four rounded corners | PASS |
| 4 | Corner radius 1/2" stored (the line says `1/2" corners … a 1" bit`); 1" refused `The corners meet — make the Corner radius less than half the Opening width first.` | PASS |
| 5 | Ends → Round: a `Handhold 4" × 2"` (`bore each end with a 2" bit`); → Rounded corners: a Cut-out again, 1/4" corners (the rule: a quarter of the shorter side, at most 1/4"; the earlier 1/2" is not remembered) | PASS |
| 6 | Cut → Recess: title `Pocket`, `Pocket 4" × 2", 1/4" deep in the thickness max face, 1/4" corners, … : rout with a straight bit no wider than 1/2"`; Iso shows the walls and a flat floor | PASS |
| 7 | Plans: the plan view draws it, the key `A Pocket, 4" × 2", 1/4" deep`, the end views a hidden floor line | PASS |
| 8 | Cut list: the bench line; the part diagram draws it in `Thickness face — max side` only, hatched | PASS |
| 9 | Section (Front), Iso: the pocket cut open, its floor and the wood under it | PASS |

No console errors. The look and the words are owed to the user (fu 1155).
