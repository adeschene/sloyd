# Browser verification — glue seams (fu 562)

2026-12-14, dev server (`localhost:5199`, branch `glue-seams-562`) in the user's own Chrome over the MobaXterm tunnel,
Claude driving. Test project left in place on dev: **"fu 562 check: glue seams"** (one part, Top).

| Step | Result |
|---|---|
| Top 40 × 22 × 3/4, grain along length, glue-up 4 strips | stored `glueUp: { strips: 4 }` |
| Viewport, unselected, seams at half the edges' opacity (spec §6) | **invisible** against the grain |
| Viewport, unselected, seams at the edges' own opacity | visible, faint (as faint as the outer edges) |
| Viewport, selected | three seams clear, the length of the top |
| **The user's ruling:** "keep them as strong as the edges" | `SEAM_OPACITY = 1` (commit `28c7a886`) |
| Plans: exploded view and plan | three thin, lighter seams; none in the edge-on views; `path.plan-seam` per view |
| Through hole 1" on the middle seam (20", 11") | Plans: the middle seam breaks at the hole's rim |
| Iron-on veneer, all four edges | seams move to the core's equal divisions; four bands stored |
| Section cut, Front, at 11" (on the middle seam) | the kept half's seam drawn and clipped like the edges |
| Console (reload, Plans open) | no errors |

Not exercised here: explode (a one-part project moves nothing), print preview (the Plans SVG is the print source; no
print CSS rule touches `.plan-seam`), a curved edge (covered by `glueSeams.test.ts`' miter and the reviewer's arch/bow probes).
