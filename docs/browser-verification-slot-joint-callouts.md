# Browser verification: slot joint callouts (fu 778, 807, 837, 853, 865)

Dev server in the user's Chrome (`localhost:5199`, claude-in-chrome). Test projects are LEFT in place on dev; never clear the profile.
Branch `slot-joint-callouts`, no schema change. **Status: 8/9 PASS (2026-11-13, claude-in-chrome in the user's Chrome); check 9 (print) and the by-eye item owed to the user.**
Setup: each check's document was built in the page by the panels' own planners (`splinePlan`, `keyPlan`, `biscuitPlan`, `buttBiscuitPlan`; the split-frame fixtures `stile`/`rail` from `splineFixtures.ts`), loaded into a NEW project (`+ New project`, then the app's store `replaceDocument`), and Plans opened from the toolbar. Projects `SJC check 1–6` (all six joints side by side) and `SJC check 1` … `SJC check 8` are left on the dev profile.
Each check shows the right joint line, one letter per corner, the marks on the slots, and nothing new under `Not shown in these views`.

- [x] 1. A splined picture frame: `Splined miter, …`, one letter per corner, marks on the slots.
  PASS — `B Splined miter, 2 slots 11/16" × 1/8", 3/8" deep (8×)`; B leaders run to the dashed slots at the miters. `Not lettered (no room): B` at one corner, where the miter's A marks crowd it: planKeys' existing per-feature note (one mark per feature; before this round the frame had 16 spline features, now 8).
- [x] 2. A through-splined box: the joint line says through; one letter per corner.
  PASS — `A Splined miter, through slot 1/8", 3/8" deep (8×)`; A marks on the through slots in plan, front and side.
- [x] 3. A keyed frame: `Keyed miter, …`, marks on the kerfs.
  PASS — `A Keyed miter, 3 keys 1/8", 3/4" deep (8×)`; A marks on the kerfs (front, side).
- [x] 4. A biscuited frame: `Biscuited miter, N #size biscuits`, and no `Biscuit slot` line.
  PASS — `B Biscuited miter, 1 #20 biscuit (8×)` (a 3" frame takes one #20), no `Biscuit slot` line; B leaders at each lens's outer end on the miter.
- [x] 5. A doubled-biscuit glue-up (thick stock, two rows): the line says so (`2 rows of N`).
  PASS — `B Biscuited miter, 2 rows of 1 #20 biscuit (8×)` on a 1 1/2" frame; both rows drawn in front and side. Copy note for the user: `2 rows of 1 #20 biscuit` reads stiffly at one per row.
- [x] 6. A face frame with butt biscuits: `Biscuit joint, …` for the face slots.
  PASS — `A Biscuit joint, 1 #0 biscuit (2×)`; both A marks at the rail end on the stile edge, on the dashed lens.
- [x] 7. An assembly with two copies: the joint line sits under the assembly's own heading, once.
  PASS — the piece section keys nothing; `Frame × 2` lists `A Miter 45.0° (8×) | B Biscuited miter, 1 #20 biscuit (8×)` once.
- [x] 8. A project with a lone unjoined slot (partner's slots deleted): it still reads `Biscuit slot #size`.
  PASS — top rail's slots deleted: `B Biscuit slot #20 (2×)` for the two stile slots left unpaired, `C Biscuited miter, 1 #20 biscuit (4×)` for the two corners still joined.
- [ ] 9. Print preview of one of them: the key list prints with the joint lines.
  OWED — Print opens Chrome's native dialog, which would cut the extension off; the user prints `SJC check 8 one corner unjoined` (or any) and checks the key list prints with the joint lines.
- [ ] By eye (the user): whether the marks of a 3-biscuit corner crowd the view (they did before this round too; the round does not change mark placement).
