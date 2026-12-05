# Browser verification — Linked parts at a typed-2 shop-made corner (fu 951)

Spec `docs/superpowers/specs/2026-12-05-sloyd-linked-corner-stagger-design.md` (its "Browser" paragraph, and *Amendments during
execution*). The user's own Chrome over the MobaXterm tunnel, dev server `localhost:5199` serving the `linked-corner-stagger` working
tree, Claude driving claude-in-chrome. Dev server only: never production (the deployment rule). Projects are made by duplicating the
dev profile's `Linked loose table (unturned)` (four legs one Shape, turn 0), never by editing it; every project made is LEFT in place.
Tenon Shop-made, Thickness, Width and Depth Auto, Rows `2` through the panel's own select, then the panel's `Loose tenon the joints`.
Mortises read back from the store; faults by `mortiseFaults` on every stored mortise.

**Status: NOT RUN.** It waits for the user's yes (the merge, the browser check and the deploy each need their own).

Expected numbers are the unit tests' pins (`looseTenons.linkedCornerStagger.test.ts`). Since fix round 5 the thickness-face
tenons sit offset DOWNWARD (`faceDir`), not up as fu 936's Dominos do.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Duplicate `Linked loose table (unturned)`; rails 4" wide; select all; Rows 2; Loose tenon the joints | 8 joints in 2 rows (master: 4), fault-free, no Shape mortise unpaired; every mortise 1-1/8" long (the set's width; Auto alone would be 2") | not run |
| 2 | The same table: Front left's mortises read back | the `width`-face mortises centred; the `thickness`-face ones offset DOWN by 19/16" (`ceilGrid(1-1/8" + 1/32")`), the same on every leg | not run |
| 3 | A second duplicate; rails 8" wide; the same action | 8 joints, every mortise 2" (full width, nothing narrowed); the `thickness`-face ones offset DOWN by 33/16" | not run |
| 4 | Two actions: a third duplicate, 8" rails; select the legs with the FRONT and BACK rails, Loose tenon the joints; then the legs with the SIDE rails, again | 4 + 4 = 8 joints, no skips, every width 2", fault-free, no stray (master: 4 + 0) | not run |
| 5 | The 4" table's cut list | the narrowed tenon size listed (`× 1-1/8" ×`) | not run |
| 6 | By eye: X-ray two corner legs of the 4" table | the thickness-face tenons sit off-centre, BELOW the width-face ones, and narrowed, the same on every leg | OWED to the user |
| 7 | By eye: X-ray two corner legs of the 8" table | the same, full width | OWED to the user |
