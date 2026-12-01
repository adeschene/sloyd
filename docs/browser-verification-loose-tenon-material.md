# Browser verification — a picked loose-tenon material (fu 900)

Spec `docs/superpowers/specs/2026-12-01-sloyd-loose-tenon-material-design.md` §8. The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `loose-tenon-material` working tree), Claude driving claude-in-chrome. Project `LT material door`
(New project, then a door frame of walnut stiles and oak rails put in through the app's own store module; parts selected through the
store); LEFT in place (the dev profile is the user's).

Run 2026-12-01 on branch `loose-tenon-material`: **8 PASS; the halves' colour by eye PASSED by the user 2026-12-01** ("colour looks right",
in the normal view; X-ray fades them too far to judge). Check 5's row wording was changed afterward by the copy review (fu 921):
it now reads `for a loose tenon into Left stile, in Maple`. Re-checked 2026-12-01 after the reword (`1fdfc6d0`): Bottom rail
alone in Properties reads `for a loose tenon into Left stile, in Cherry` and `for a loose tenon into Right stile, in Cherry`: PASS.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | All four parts selected; `Tenon material` Maple; Loose tenon the joints | Note `Loose-tenoned 4 joints.`; every mortise stores `maple` | PASS: the note; all 8 mortises `maple` |
| 2 | Cut list | The Loose tenons row reads Maple | PASS: `4 × 2" × 2" × 1/4", Maple, loose tenons` |
| 3 | Buying (the cut list's materials) | Maple bought for the tenons | PASS: `Maple — 1/4" loose tenons: buy 0.04 bd ft …` |
| 4 | Weight against the same door with the pick stripped | Moves by 4 × 0.5 in³ × (44 − 38) lb/ft³ / 1728 = 0.01389 lb (part A is the walnut stile, world order: unpicked, the rails filled walnut; picked, the stiles fill maple, the rails swap 44 for 44) | PASS: 3.72222 vs 3.70833, Δ 0.0138889 lb |
| 5 | Bottom rail alone in Properties | Each paired row names the pick | PASS: `for a Maple loose tenon into Left stile`, `… into Right stile` |
| 6 | Drawn halves | Maple | data PASS (`looseTenonHalves`: 8 halves, all `maple`); X-ray view too faded to judge the colour; **by eye PASSED** (the user, 2026-12-01) |
| 7 | Loose tenon again with `Same as the part` | Keeps maple | PASS: `Loose-tenoned 4 joints again.`, all 8 `maple` |
| 8 | Loose tenon again with Cherry | Replaces it | PASS: all 8 `cherry` |
| 9 | Reload (autosave round trip) | Version 47, cherry kept | PASS |
