# Browser verification — Loose tenon the joints again, and Remove loose tenons (fu 901)

Spec `docs/superpowers/specs/2026-12-01-sloyd-loose-tenon-again-design.md`. The user's own Chrome over the MobaXterm tunnel, dev server
`localhost:5199`, Claude driving claude-in-chrome. Projects made with the app's own planners through `storage.createProject` and opened
from the Project menu; LEFT in place (the dev profile is the user's).

Run 2026-12-01 on branch `loose-tenon-again`: **4 PASS, 1 not run in the browser (5: covered by the final review's scratch test on a
non-leaning tenoned-apron table, built and faulted, and by `looseTenons.again.test.ts`)**. Projects: `LT again door` (loose-tenoned by
the planner), `LT again plain door`. Parts selected by clicking the Parts list with Ctrl.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A loose-tenoned door frame, all four parts selected, press Loose tenon the joints again | Note `Loose-tenoned 4 joints again.`; the Plans key unchanged |PASS: `Loose-tenoned 4 joints again.`; the key still `A Loose tenon, 1 mortise 1/4" × 2", 1-1/16" deep (8×)` |
| 2 | Make the bottom rail 1" wider, select all, Again | The bottom row re-centred on the rail (Properties' stations), the Plans key still the joint line, the halves drawn |PASS: Width 3-1/2" typed; after Again the rail's rows read `centred 1-3/4" from the width min side` (were 1-1/4"); the key still `(8×)` (every mortise joined) |
| 3 | Remove loose tenons | Note `Removed 8 loose-tenon mortises from 4 joints.`; the buttons disappear; one undo restores them and the mortises |PASS: the note `Removed 8 loose-tenon mortises from 4 joints.`; both buttons gone; Undo brought them back |
| 4 | A plain (never tenoned) frame selected | Neither button shown |PASS: `LT again plain door`, all four selected: Loose tenon the joints shown, Again and Remove absent |
| 5 | A hand-placed mortise and tenon door beside the loose frame, all selected; Again, then Remove | The hand door's mortise and tenon unchanged by both |NOT RUN in the browser (see above) |
