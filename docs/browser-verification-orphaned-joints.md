# Browser verification — orphaned joints (fu 979), flush neighbours (fu 983), the move-out route (fu 988)

Spec: `docs/superpowers/specs/2026-12-09-sloyd-orphaned-joints-design.md`. Branch `followups-2026-12-08d` at `be34f3ee`, dev server on
`localhost:5199`, the user's Chrome over the tunnel, Claude driving, 2026-12-09. No paid runs. Setup: three projects built in the page
by the planners (`jointCalloutFixtures`' `boxJointedDrawer()` and `dovetailedDrawer({ joint: 'through' })`; for fu 983 two
through-dovetailed drawers planned by `dovetailPlan`, drawer B (Back 5/8") flush to A's right at x 13, parts suffixed `2`), saved with
`storage.createProject(…, { activate: false })` and opened from the project menu; every edit after that through the UI (Properties'
Thickness and Z fields, the parts list's Delete, Undo). Before any edit the page's modules gave no orphan and no misfit on any of
the three (`boxJointOrphans`, `dovetailOrphans`, `dovetailMisfits` all `[]`), and `cornerPlan.ts` carried `meetsEnd`. Notes read
from the DOM.

Dev projects LEFT in place: `fu 979 check: box-jointed drawer (2026-12-09)` (Back deleted: both sides orphaned),
`fu 979 check: dovetailed drawer (2026-12-09)` (Back moved to z 24: Back and both sides orphaned) and
`fu 983 check: two dovetailed drawers side by side (2026-12-09)` (A's Back 7/8": A's sides noted).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | fu 988, box: Back thinned to 3/8" in Properties; Side left selected | the past note with the second route; no orphan note | PASS: `The box joint with Back is 1/2" deep, but Back is now 3/8" thick and this end runs past it — move Back to meet this end, then select both parts and Box joint them again with 1/2" fingers. Or select Back with every part at its corners and Box joint them again with 1/2" fingers, which moves it out.` and nothing else |
| 2 | fu 988, dovetail: Back thinned 3/4" → 1/2"; Side left selected | the past note with the second route | PASS: `This dovetail is 3/4" deep, but Back is now 1/2" thick and this end runs past it — move Back to meet this end, then select both parts and Dovetail them again. Or select Back with every part at its corners and Dovetail them again, which moves it out.` |
| 3 | fu 979, box: (after Undo, Back 1/2" again) Back deleted with Properties' Delete; Side left selected | one orphan note, at the end that faced the Back | PASS: `Nothing meets the box joint at the length min end now: …Move that part back to meet it, or delete its notches below.`; `boxJointOrphans` gives `l` and `r` at length min, and `endFacing` confirms Side left's length min end faces +z, where the Back was |
| 4 | fu 979, box: Cut list | one warning naming both sides | PASS: `Box joints with nothing to meet: Side left and Side right. …delete the notches before cutting.` as the only `.sheet-warning` |
| 5 | fu 979, dovetail: (after Undo) Back's Z typed 24 (moved 7-1/4" away); Side left, then Back, selected | the orphan note on Side left's dovetail; Back's own two dovetails orphaned too | PASS: Side left one `Nothing meets this dovetail now: …or Remove the dovetail.`; Back two, one per end |
| 6 | fu 979, dovetail: Cut list | one warning naming Back and both sides, not Front | PASS: `Dovetails with nothing to meet: Back, Side left and Side right. …remove the dovetail before cutting.` |
| 7 | fu 983: two drawers side by side, nothing changed; then A's Back thickened 3/4" → 7/8"; each side selected in turn | before: no notes; after: A's Side left and Side right noted, naming Back only; B's sides none | PASS: before, Side right (flush against Side left2) had no note; after, `This dovetail is 3/4" deep, but Back is now 7/8" thick — select both parts and Dovetail them again.` on Side left and Side right (Side right's was the one dropped before fu 983), none on Side left2 or Side right2, none naming Back2 |
| 8 | Console | no errors | PASS for what was tracked: tracking began after check 7, so the earlier steps were not tracked |

Copy observation for fu 990 (no change made): on check 5's MOVED part itself (Back), the note says `the part it was cut for has been
moved away or deleted. Move that part back to meet it` — true from Back's side (its partners are elsewhere now), but the part the user
moved was Back.
