# Browser verification: aprons (fu 480)

2026-11-02, branch `aprons` at `b5a3da24`. The dev server ran on `localhost:5199` and the check was done in the user's own Chrome over
the MobaXterm tunnel, driven through claude-in-chrome. Setup steps and state reads went through the app's own module instances
(`/src/store/store.ts?t=…`, as loaded by the page). The apron actions themselves were clicked in the panel. No paid call was made.

The test project is "Aprons check". It is the splayed-legs chunk 1 stool file (schema 22), created in the dev profile and left there
with its four aprons (the user's 2026-10-17 ruling).

Setup: all four legs Lean `Set` → square to the sides (`setLean(ids, { square: true })`), then Level the ends on Front right and
Front left. The result is compound end miters (`across` on both ends) and legs 17-1/8", the same as the stretchers check.

| # | Check | Result |
|---|---|---|
| 1 | Front right and Front left selected. The `Apron` section shows `Top 16"`, `Width 3"`, `Thickness 3/4"`, `Dowels 2`, `Dowel diameter 3/8"`, `Depth in leg 5/16"` (ruling C1) and `Depth in apron 1"`. Pressing `Add apron` adds `Apron`, selected: on-edge, 9-3/4" long (stored exact, 9.7470893…), top at 16" flush under the seat, both ends compound (`11.9° across the width, 0.8° across the thickness`), 4 rows. The holes read `Hole 3/8" dia × 1" deep from the end cut …`. The readout reads `Between Front left and Front right, top at 16" · 2 dowels 3/8" × 1-5/16" at each end`, and the link notes read `Back left got these holes too, through its link.` and `Back right …` | PASS (verbatim) |
| 2 | Back left and Back right, `Add apron` at the defaults adds `Apron (1)`. The leg rows are reused (each Shape still has 2 rows) and no link note appears | PASS |
| 3 | Both side aprons at the defaults (`Apron (2)`, `Apron (3)`, compound `7.8° across the width, 0.8° across the thickness`). Each leg Shape has 4 rows, `dowelJoints` finds 8 joints and `checkDesign` returns no violations. In the cut list, the aprons' lines show the two compound miters, `Short point 8-7/16"` and four `Hole 3/8" dia × 1" deep from the end cut …` lines. The legs show `Hole 3/8" dia × 5/16" deep … bored 11.9° off square on a 4.0° sightline …` and `… 7.9° off square on a 6.0° sightline …` lines. The readout appears on each apron | PASS |
| 4 | X-ray close-up of the left apron: the dowel bores show on the end cut's face, opposite the leg's tilted bores. Section through the side aprons renders. The Plans sheet draws the exploded view (7 balloons) and the plan and side views with the aprons and their bores | PASS. By eye: each apron end sits flush on its leg face (the user, 2026-11-02). Plans: the side views' `B`/`C` callout bubbles crowd around each corner (for the Plans refining session, fu 654) |
| 5 | All four legs' rake 8 → 10 together (one leg alone makes the linked stool lopsided, and its aprons refuse not square, as with stretchers ruling T3a), then Level the ends on Front right and Front left. The front apron reads `No longer fits Front left and Front right — Fit the apron again.` Clicking `Fit the apron again` re-fits `Apron` and `Apron (1)` in ONE undo entry (4 joints, both seated, the side aprons still stale). Undo restores the pre-fit document exactly (JSON equal); redo restores the fitted one exactly. `Fit the apron again` on `Apron (2)` re-fits both sides: 8 joints, all four seated, check clean | PASS |
| 6 | Refusals, both shown as `role="alert"` with no apron added. Front right + Back left: `These legs aren't square to each other at that height — an apron must run straight along the front, back or sides.` Front pair with Top 20": `Front right doesn't reach that height.` | PASS (verbatim) |
| 7 | `npm run build` exits 0 (the usual chunk-size warning only). The console shows 0 errors over the session and after a reload | PASS |

**Not verified in the browser:** a metric project (covered by unit tests: Top 406 mm, Depth in leg 9 mm, the readout in mm); linked
aprons (unit and store tests); a printed Plans sheet; real-hardware rendering beyond the user's own GPU (fu 26a).
