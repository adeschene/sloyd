# Browser verification — a picked plug wood (fu 1084)

Branch `plug-wood-1084` (schema 67), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel, Claude
driving claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; never clear the dev profile; overlays closed only by
their own scoped close button. Run 2026-12-15 on `e777d0ae` + records: ALL 6 PASS.

## Setup

A new project `fu 1084 plug wood check`; `+ Add board` (24 × 5 1/2 × 3/4), Material Maple; Holes > Add > `Counterbored screw`
(the preset is plugged).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | The Holes row | `Plug wood` shown under `Plugged`, value `Same as the part`; options `Same as the part` then the solid woods only (no plywood, no MDF) | PASS. Options: Same as the part, Pine, Oak, Maple, Walnut, Cherry |
| 2 | Pick Walnut | the autosave holds `plugMaterial: "walnut"` on the row, version 67; the bench line unchanged (`…, plugged …`) | PASS. Row `plug: true`, `plugMaterial: "walnut"`, version 67, part material `maple`; bench line `… 3/8" counterbore × 3/8" deep, plugged …` |
| 3 | Cut list | the Plugs row names Walnut; Buying says nothing about plugs | PASS. `1 × 3/8" dia × 1/2" long, Walnut, cut with a 3/8" plug cutter; glue in with the grain matched, trim flush`; Buying lists only Maple |
| 4 | Reload | the select still reads Walnut | PASS |
| 5 | Untick Plugged, tick again; undo twice | unticking hides the select and clears the wood; re-ticking starts at `Same as the part`; undo restores Walnut | PASS |
| 6 | Part material Plywood (Walnut still picked) | the select keeps Walnut; the Plugs row says Walnut (a sheet part's plugs from a solid wood) | PASS |

Test project `fu 1084 plug wood check` left in place on dev (its part is now Plywood). Owed: merge and deploy on the user's word.
