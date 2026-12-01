# Browser verification — Loose tenon the joints again, and Remove loose tenons (fu 901)

Spec `docs/superpowers/specs/2026-12-01-sloyd-loose-tenon-again-design.md`. The user's own Chrome over the MobaXterm tunnel, dev server
`localhost:5199`, Claude driving claude-in-chrome. Projects made with the app's own planners through `storage.createProject` and opened
from the Project menu; LEFT in place (the dev profile is the user's).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A loose-tenoned door frame, all four parts selected, press Loose tenon the joints again | Note `Loose-tenoned 4 joints again.`; the Plans key unchanged | |
| 2 | Make the bottom rail 1" wider, select all, Again | The bottom row re-centred on the rail (Properties' stations), the Plans key still the joint line, the halves drawn | |
| 3 | Remove loose tenons | Note `Removed 8 loose-tenon mortises from 4 joints.`; the buttons disappear; one undo restores them and the mortises | |
| 4 | A plain (never tenoned) frame selected | Neither button shown | |
| 5 | A hand-placed mortise and tenon door beside the loose frame, all selected; Again, then Remove | The hand door's mortise and tenon unchanged by both | |
