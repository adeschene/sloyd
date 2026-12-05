# Browser verification — Linked parts at a typed-2 shop-made corner (fu 951)

Spec `docs/superpowers/specs/2026-12-05-sloyd-linked-corner-stagger-design.md` (its "Browser" paragraph, and *Amendments during
execution*). The user's own Chrome over the MobaXterm tunnel, dev server `localhost:5199` serving the `linked-corner-stagger` working
tree, Claude driving claude-in-chrome. Dev server only: never production (the deployment rule). Projects are made by duplicating the
dev profile's `Linked loose table (unturned)` (four legs one Shape, turn 0), never by editing it; every project made is LEFT in place.
Tenon Shop-made, Thickness, Width and Depth Auto, Rows `2` through the panel's own select, then the panel's `Loose tenon the joints`.
Mortises read back from the store; faults by `mortiseFaults` on every stored mortise.

**Status: rows 1–5 PASS (2026-12-05, branch head `9388eccc`, dev server, the user's Chrome); rows 6–7 owed to the user by eye.** The check tables were built in the page the way the unit tests build them (`linkedTableDocument(true)` — the same four linked legs as `Linked loose table (unturned)`, whose stored joints are already made — plus `apronPlan`'s four rails at 1" thick, mortises dropped), each in a NEW project (`+ New project`, then `replaceDocument`): `fu 951 check 4in rails`, `fu 951 check 8in rails`, `fu 951 check 8in two actions`, all LEFT in place. Rows 2 set through the panel's own Loose tenons select, then its `Loose tenon the joints` button.

Expected numbers are the unit tests' pins (`looseTenons.linkedCornerStagger.test.ts`). Since fix round 5 the thickness-face
tenons sit offset DOWNWARD (`faceDir`), not up as fu 936's Dominos do.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Duplicate `Linked loose table (unturned)`; rails 4" wide; select all; Rows 2; Loose tenon the joints | 8 joints in 2 rows (master: 4), fault-free, no Shape mortise unpaired; every mortise 1-1/8" long (the set's width; Auto alone would be 2") | PASS: 8 joints, 16 pairs, 0 faults, 0 strays; every mortise `long` 1.125 |
| 2 | The same table: Front left's mortises read back | the `width`-face mortises centred; the `thickness`-face ones offset DOWN by 19/16" (`ceilGrid(1-1/8" + 1/32")`), the same on every leg | PASS: width-face mortises at station 26 (centred on the 24–28 rail); thickness-face at 24.8125 = 19/16" lower; Front left read back, every leg the same Shape |
| 3 | A second duplicate; rails 8" wide; the same action | 8 joints, every mortise 2" (full width, nothing narrowed); the `thickness`-face ones offset DOWN by 33/16" | PASS: 8 joints, 16 pairs, 0 faults, 0 strays; every `long` 2; width-face at 24, thickness-face at 21.9375 = 33/16" lower |
| 4 | Two actions: a third duplicate, 8" rails; select the legs with the FRONT and BACK rails, Loose tenon the joints; then the legs with the SIDE rails, again | 4 + 4 = 8 joints, no skips, every width 2", fault-free, no stray (master: 4 + 0) | PASS: first action 4 joints (8 pairs), second 4 more: 8 joints, 16 pairs, every `long` 2, 0 faults, 0 strays, no skip message |
| 5 | The 4" table's cut list | the narrowed tenon size listed (`× 1-1/8" ×`) | PASS: `16 × 1-5/8" × 1-1/8" × 1/4", Pine, loose tenons` |
| 6 | By eye: X-ray two corner legs of the 4" table | the thickness-face tenons sit off-centre, BELOW the width-face ones, and narrowed, the same on every leg | OWED to the user |
| 7 | By eye: X-ray two corner legs of the 8" table | the same, full width | OWED to the user |
