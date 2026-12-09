# Browser verification — follow-ups branch `followups-2026-12-09h` (fu 525, 534, 535)

**Status: RUN 2026-12-09, 5/5 PASS (rows 1–4 on `followups-2026-12-09h`, row 5 on `followups-2026-12-09h-540`); MERGED `89b5456a` and DEPLOYED 2026-12-09 (`index-B8FOuLqD.js`, schema 50).** Run on the dev server (`localhost:5199`, branch `followups-2026-12-09h`) in the user's own Chrome over
the MobaXterm tunnel, Claude driving claude-in-chrome. No paid run. Two new projects, made with `storage.createProject(…, { activate: false })`
and opened by `setActiveProject` and a reload: `fu 534/535 check: align targets (2026-12-09)` (Short 4", Long 12", Mid 6", all 4 × 1 flat;
a guide point at (20, 2, 3), an axis line along X at Y 5, Z 10, an oblique line) and `fu 525 check: oak beam on pine base (2026-12-09)`.
Both LEFT in place. Positions read back from the stored project after each click. Row 5 (fu 540) ran on branch `followups-2026-12-09h-540`
(schema 50) in a third new project, `fu 540 check: views keep selection (2026-12-09, schema 50)`, the ONLY project written at 50 during
the check; LEFT in place.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (535) | Select Short, Long, Mid; `Equal centres` → `Along X`. | X centres 2, 13, 33: pitch 15.5, Long's centre to 17.5, its x to 11.5; Short and Mid unmoved. | PASS. `Long [11.5, 6, 6]`; Short `[0, 3, 0]`, Mid `[30, 1, 12]`. The row shows under Space evenly. |
| 2 (534 floor, point) | `Align to` → `Floor`; `Bottom`. Then the point; `Front`. | Floor: X and Z rows disabled, the note `every selected part moves`; every y to 0. Point: every front to Z 3, so z −1 (width 4). The select lists `Selected first`, `Floor`, `A value`, `Point at 20", 2", 3"`, `Line along X at Y 5", Z 10"`; never the oblique line. | PASS, each as expected (the select's options exactly that list). |
| 3 (534 line, value) | The line; `Top`. Then `A value`, type `-2 1/2`, Tab; `Left`. | Line: the X row disabled; every top to Y 5, so y 4. Value: every x to −2.5. | PASS. `[-2.5, 4, -1]` for all three. |
| 4 (525) | In the page: `checkDesign` (the dev server's module) on the stored `fu 525` project, and on the same piece in pine throughout. | Pine base 10 × 1 × 10, oak beam 21 × 1 × 10 from x 0: by density the centre is at 9.2209, `0.779in inside`: tips. All pine (one density, by volume): 8.7258, stands. | PASS. Mixed: `The piece would tip toward +X: its centre of mass is 0.779in inside the edge …`; all pine: no tip. The check has no free UI surface (Generate, Refine and joinery only); no paid run was spent (fu 997 (c)). |
| 5 (540) | Select Right, then Left; X-ray on; Save view. Select Middle only, X-ray off; Go to View 1. | Stored at version 50, the view `selection: [c, a]` (Right, Left), `xray: true`. Going to it: Left and Right selected, X-ray on (Middle faded), the Align note `to Right (selected first)`. | PASS, each as expected. |
