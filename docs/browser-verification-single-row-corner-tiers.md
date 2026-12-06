# Browser verification — corner tiers for single-row joints and head-on pairs (fu 949, 950)

Spec `docs/superpowers/specs/2026-12-06-sloyd-single-row-corner-tiers-design.md`. To be run in the user's own Chrome over the MobaXterm tunnel, with the dev server at `localhost:5199` serving the `single-row-corner-tiers` working tree and Claude driving claude-in-chrome.
- Dev server only, never production (the deployment rule).
- Projects made are LEFT in place. Never clear the dev profile.
- Mortises are read back from the store. Faults come from `mortiseFaults` on every stored mortise; strays are counted the tests' way (`strays`, per storage key).

**Status: NOT RUN.** Rows 1–3 are the controller's to run; the X-ray halves of rows 1 and 2 are owed to the user by eye.

Expected numbers come from the pinned tests in `src/document/looseTenons.singleRowTiers.test.ts` (fixtures `plumb(4)` and `post(0.75, 0.75, 11.25)`), not from this page.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A table on 1" legs with 3/4" × 4" centred aprons (the test's `plumb(4)`); select all, Rows Auto, Thickness Auto, Loose tenon the joints. X-ray a leg. | 8 joints (production 4), no skips, 0 faults, 0 strays. Every mortise 1-1/8" long (tier 3); leg mortises 7/8" deep, apron end mortises 1-1/16". In each leg the side apron's tenon sits 1-3/16" above the front/back one: by eye in X-ray, the two tenons at different heights. | not run |
| 2 | A 3/4" divider with 3/4" × 11-1/4" shelves on both sides at one height (the test's `post(0.75, 0.75, 11.25)`); select all, Rows Auto, Loose tenon the joints. X-ray the divider. | 2 joints (production 1), no skips, 0 faults, 0 strays. Every mortise 1-3/4" long; 5/8" deep in the divider, 1-1/16" in the shelves; the later shelf's tenons shifted 1-13/16" along the run: by eye in X-ray, the two shelves' tenons offset, not facing each other. | not run |
| 3 | The cut list after row 1 (and row 2). | The Loose tenons block lists the narrowed width: 1-1/8" for row 1's table (1-3/4" for row 2's divider), not the unnarrowed Auto width. | not run |
