# Browser verification — the sheet-good plug note (fu 1097)

Branch `plug-sheet-note-1097` (no schema change), the dev server (`localhost:5199`) in the user's Chrome, Claude driving
claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; never clear the dev profile; overlays closed only by
their own scoped close button. Run 2026-12-15 on `1825cfdb`: ALL 5 PASS. Screenshots of this window came back black, so the run was read from
the DOM. The note's placement (full width, below the select, as fu 1072's peg note) was not checked by eye.

## Setup

A new project `fu 1097 plug sheet note check`; `+ Add board`, Material Plywood; Holes > Add > `Counterbored screw` (the preset
is plugged).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | The Holes row, Plug wood unpicked | under `Plug wood`, `Plywood is a sheet, not solid wood: pick a solid wood for the plugs.`, role `status` | PASS. The note follows the Plug wood field, role `status`; the select reads `Same as the part`, options the solid woods only |
| 2 | Pick Walnut | the note goes | PASS |
| 3 | Back to `Same as the part`; Cut list | the note returns; the Plugs row unchanged (the note writes nothing) | PASS. `1 × 3/8" dia × 1/2" long, Plywood, cut with a 3/8" plug cutter; …`; closed by `Close cut list` |
| 4 | Part material Maple | no note; Plug wood still shown | PASS |
| 5 | Part material MDF; reload; select the part | the note names MDF | PASS. `MDF is a sheet, not solid wood: pick a solid wood for the plugs.`, role `status` |

Test project `fu 1097 plug sheet note check` left in place on dev (its part is now MDF). Merged `2f14ade9` and DEPLOYED 2026-12-15 (`index-tt9FaAYj.js`). Owed: nothing.
