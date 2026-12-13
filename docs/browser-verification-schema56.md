# Browser verification: unequal chamfer legs (fu 892) and wedge wood (fu 1053), schema 56

2026-12-13, branch `schema56-892-1053`, dev server `localhost:5199` in the user's Chrome over the MobaXterm tunnel, Claude driving
claude-in-chrome. A new project `schema 56 check: chamfer legs, wedge wood` (left in place, per the dev-profile rule):
- a 36 × 20 × 3/4 oak Top with a stopped chamfer, Reach 1/4" and Depth 1/2", 3" in from each end on the width-max side;
- a 20 × 5 × 1 oak Apron with a 2" tenon carrying 2 wedge kerfs and walnut wedges.

The project was created with the app's own `storage.createProject` and then opened by reload.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Open the project | the Top's front edge shows a stopped chamfer with run-outs at both ends, its edge leg the deeper | PASS (zoomed screenshot) |
| 2 | Select the Top | the profile row shows `Reach` 1/4" and `Depth` 1/2"; the line reads `Chamfer 1/4" × 1/2" … (stopped)` | PASS |
| 3 | Type 1/4 into Depth, Enter | legs equal: the stored profile has no `depth`; one undo entry; undo restores 1/2"; redo drops it again | PASS |
| 4 | Cut list | the chamfer line prints `1/4" × 1/2"`; Wedges row `2 × 2" × 1/2" × 3/16", Walnut, cut to a wedge, trim flush`; Buying has a Walnut entry `Walnut 4/4 — 3/16" wedges` apart from the oak lines | PASS |
| 5 | Select the Apron | `Wedge wood` reads Walnut; `Wedge fat end` blank, placeholder `Auto` | PASS |
| 6 | Type 1/16 into Wedge fat end, Enter | refused in red under the field (the kerf is 1/16"); nothing stored | PASS (screenshot) |
| 7 | Type 1/4, Enter | `wedgeFat: 0.25` stored; the Wedges row `… × 1/4", Walnut, …` | PASS |
| 8 | Tenon wedges → None (the real select) | all five wedge keys gone; Wedge wood and Wedge fat end hidden; undo restores walnut and 1/4" | PASS |
| 9 | The Top's chamfer run → All round (`updateProfile`) | accepted; the chamfer runs all four sides, meeting at the corners, edge leg deeper | PASS (zoomed screenshot) |
| 10 | Reload | the project reopens at version 56 with `depth: 0.5`, the loop run, `wedgeMaterial: walnut`, `wedgeFat: 0.25` | PASS |
| 11 | Console | no errors or exceptions across a fresh load | PASS |
| 12 | Add `Arched apron` (30 × 5 × 3/4 oak, the Curves Arch preset on the width-min side, a 1/4" × 1/2" chamfer End to end on that side) | the run follows the arch (`isSwept` true; no `chamfer-full`), kept by `migrateDocument` before `replaceDocument` | PASS |
| 13 | Section, side axis at x = 15 (the one writer `setSection`) | the caps (`sectionCaps`, the viewport's own source) cut the legs where they belong. The Top's All round chamfer, on both sides: from y 10.75 at 1/4" in, to y 10.25 at the edge. The arched apron at mid-arch: on the arched edge (z −13.75, the 1-1/4" rise), 1/4" across the face and 1/2" down the edge | PASS, read from the cap polygons, NOT by eye: the wheel did not move this throttled tab's camera. The section is left set in the project for the user to look at |

No paid run: the Refine wire path (C8) is unit-tested both ways (`profileWorld.test.ts`); `DESIGN_SCHEMA` (`generated.ts`) is
untouched by this round, so fu 322's compile probe is not triggered.
