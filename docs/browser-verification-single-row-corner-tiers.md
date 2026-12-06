# Browser verification — corner tiers for single-row joints and head-on pairs (fu 949, 950)

Spec `docs/superpowers/specs/2026-12-06-sloyd-single-row-corner-tiers-design.md`. To be run in the user's own Chrome over the MobaXterm tunnel, with the dev server at `localhost:5199` serving the `single-row-corner-tiers` working tree and Claude driving claude-in-chrome.
- Dev server only, never production (the deployment rule).
- Projects made are LEFT in place. Never clear the dev profile.
- Mortises are read back from the store. Faults come from `mortiseFaults` on every stored mortise; strays are counted the tests' way (`strays`, per storage key).

**Run 2026-12-06 on `e81e1068`: rows 1–3 PASS; the X-ray halves of rows 1 and 2 are owed to the user by eye.** Each project made with the app's own `+ New project` (0 parts before), the fixture set through the app's store (`replaceDocument` after `migrateDocument`, the modules at the URL the app loaded them from), `selectAll`, Tenon Shop-made, Rows/Thickness/Width/Depth Auto, then the panel's `Loose tenon the joints`. No console errors. Projects LEFT in place: `Single-row tiers 1in legs (fu 949)`, `Head-on tiers 3/4 divider (fu 950)`.

Expected numbers come from the pinned tests in `src/document/looseTenons.singleRowTiers.test.ts` (fixtures `plumb(4)` and `post(0.75, 0.75, 11.25)`), not from this page.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A table on 1" legs with 3/4" × 4" centred aprons (the test's `plumb(4)`); select all, Rows Auto, Thickness Auto, Loose tenon the joints. X-ray a leg. | 8 joints (production 4), no skips, 0 faults, 0 strays. Every mortise 1-1/8" long (tier 3); leg mortises 7/8" deep, apron end mortises 1-1/16". In each leg the side apron's tenon sits 1-3/16" above the front/back one: by eye in X-ray, the two tenons at different heights. | PASS: "Loose-tenoned 8 joints."; 8 recognised, 16 mortises (0 strays), 0 faults; Front left leg: `width` face at station 26, `thickness` face at 27-3/16 (1-3/16" up), both 1-1/8" × 1/4" × 7/8" deep; every apron mortise 1-1/8" × 1-1/16" deep. X-ray capture shows the leg's two mortises at two heights — by eye OWED |
| 2 | A 3/4" divider with 3/4" × 11-1/4" shelves on both sides at one height (the test's `post(0.75, 0.75, 11.25)`); select all, Rows Auto, Loose tenon the joints. X-ray the divider. | 2 joints (production 1), no skips, 0 faults, 0 strays. Every mortise 1-3/4" long; 5/8" deep in the divider, 1-1/16" in the shelves; the later shelf's tenons shifted 1-13/16" along the run: by eye in X-ray, the two shelves' tenons offset, not facing each other. | PASS: "Loose-tenoned 2 joints."; 2 recognised, 8 mortises (0 strays), 0 faults; all 1-3/4" long; Post `min` stations 8-5/16, 2-15/16 and `max` 10-1/8, 4-3/4 (1-13/16" apart), 5/8" deep; shelves 1-1/16". X-ray capture shows the two faces' mortises offset — by eye OWED |
| 3 | The cut list after row 1 (and row 2). | The Loose tenons block lists the narrowed width: 1-1/8" for row 1's table (1-3/4" for row 2's divider), not the unnarrowed Auto width. | PASS: row 1 `8 × 1-13/16" × 1-1/8" × 1/4", Pine, loose tenons`; row 2 `4 × 1-9/16" × 1-3/4" × 1/4", Pine, loose tenons` |
