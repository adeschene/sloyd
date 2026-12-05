# Browser verification — Typed double shop-made rows at corner legs (fu 947)

Spec `docs/superpowers/specs/2026-12-04-sloyd-shop-made-corner-stagger-design.md`. The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `shop-corner-stagger` working tree, `de5a5604`), Claude driving claude-in-chrome. Each project made
with the app's own `+ New project` (empty before: 0 parts); the UNLINKED four-leg table of `looseTenons.cornerStagger.test.ts`' `railTable`
(1-1/2" legs, four plain 1-1/2"-thick rails where Add apron would put them, no mortises) set through the app's store (`replaceDocument` after
`migrateDocument`, the store module at the URL the app loaded it from), the selection by `selectAll`; Tenon Shop-made, Thickness, Width and
Depth Auto, Rows `2` through the panel's own select, then the panel's `Loose tenon the joints` button. Mortises read back from the store;
faults by `mortiseFaults` on every stored mortise. Projects LEFT in place: `Shop corner stagger 8in (fu 947)`, `Shop corner stagger 4in (fu 947)`.

Run 2026-12-05: **3 PASS; rows 4–5 by eye owed to the user**. No console errors (tracked from after the page loaded).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | 8" rails, all selected, Rows 2, Loose tenon the joints | 8 joints in 2 rows (master: 4), fault-free, the later (side) joint staggered at full width (tier 1) | PASS: "Loose-tenoned 8 joints in 2 rows."; Front left: `width` face mortises at station 24, `thickness` face at 26-1/16 (2-1/16" up), all 2" × 3/8" × 1-1/16" deep at insets 7/16 and 1-1/16; 8 joints recognised; 0 faults |
| 2 | 4" rails, the same | 8 joints, both joints at the corner narrowed (tier 3) and the later staggered | PASS: "Loose-tenoned 8 joints in 2 rows."; Front left: both faces' mortises 1-1/8" long (Auto would be 2"), the side pair at station 27-3/16 vs 26 (1-3/16" up), as the test pins; 0 faults |
| 3 | 4" table's cut list | the narrowed tenon size listed | PASS: `16 × 2" × 1-1/8" × 3/8", Pine, loose tenons`; side rails' mortises `3/8" × 1-1/8" × 1-1/16" deep … centred 3-3/16" from the width min side`, front/back rails' `centred 2"` |
| 4 | By eye: Front left in X-ray on the 8" table, two pairs of mortises at two heights | — | OWED to the user (a zoomed capture showed the two pairs offset) |
| 5 | By eye: the 4" table's corner in X-ray | — | OWED to the user |
