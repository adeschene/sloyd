# Browser verification: Dominos as bought hardware (fu 899)

Branch `dominos`, schema 45. Run against the DEV server in the user's own Chrome (`localhost:5199`, claude-in-chrome). Work on a
DUPLICATE of a dev project; never clear the profile. Record PASS or FAIL per check.

1. A two-rail stool, `Loose tenon the joints` with the Tenon select at `Domino 5 × 30`: Hardware shows `Dominos 5 × 30` with `Domino joints: N`,
   and the cut list has no Loose tenons block. Result: PASS (2026-12-01; project `Domino check door`, a copy of `LT again plain door`'s four parts in a NEW project): `Loose-tenoned 4 joints.`; Hardware `Dominos 5 × 30  4  Domino joints: 4`, Buying `Dominos 5 × 30: 4, buy 1 pack of 100 · no price`; no Loose tenons block. Stored: 8 mortises `5x30`, 5.00 × 19.00 mm, depth 16.588 mm (15 + 1/16"); one type `{ packSize: 100, pricePerPack: null, domino: '5x30' }`. Note for fu 915: the cut list's mortise lines print the Domino's section in fractions (`3/16" × 3/4" × 5/8" deep`), an approximation of a metric item.
2. The mortise row in Properties reads `for a Domino 5 × 30 into …`, with no fields (Remove only). Result: PASS: Left stile's rows read `for a Domino 5 × 30 into Bottom rail` / `… into Top rail`, no inputs, only `Remove`.
3. The Plans key names the Domino (`Domino 5 × 30, <n> mortises, <depth> deep`). Result: PASS: Plans key `A Domino 5 × 30, 1 mortise, 5/8" deep (8×)`; Hardware table on the sheet `Dominos 5 × 30  4  Domino joints: 4`.
4. Undo removes the mortises and the hardware type in one step. Result: PASS: one Undo → 0 hardware types, 0 mortises on all four parts, `past` 0; Redo restored them.
5. Switch the units to metric: the Dominos are still counted. Result: PASS: `mm` → units `metric-mm`; cut list still has no Loose tenons block; Hardware `Dominos 5 × 30: 4`; mortise lines `5 mm × 19 mm × 17 mm deep`.
6. A leg with two rails at one height, planned at `8 × 50`: the later joint is skipped with the sentence naming the meeting and `pick a shorter size`. Result: PASS (project `Domino check corner`: `Stretch check — apron table`'s legs and aprons, top dropped, every cut cleared in the copy; Left back leg + Back apron + Left apron, `Domino 8 × 50`): `Loose-tenoned 1 joint. Skipped Left apron – Left back leg: its Dominos would meet the Back apron – Left back leg joint's inside Left back leg — pick a shorter size.`; the planned joint kept full depth 26.59 mm (25 + 1/16"), never shortened; type `Dominos 8 × 50` made.


Both test projects are LEFT in the dev profile (the user's ruling): `Domino check door` (metric, Dominos planned) and `Domino check corner` (one 8 × 50 joint, one skipped). Checks driven by Claude through claude-in-chrome in the user's Chrome; values read from the page and the app's own store.
