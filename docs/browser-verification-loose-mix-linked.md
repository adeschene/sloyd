# Browser verification — Add apron then Loose tenon the joints on linked legs (fu 940)

Design `docs/superpowers/specs/2026-12-04-sloyd-loose-mix-linked-design.md`. The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `loose-mix-linked` working tree), Claude driving claude-in-chrome. Projects made with the app's
own `+ New project` and LEFT in place: `Mix linked (fu 940, turn 0, shop-made)` (left in row 1's state) and `Mix linked (fu 940, turn 0, 5x30)`.
The legs (four 28" × 1-1/2" × 1-1/2" uprights, turn 0) linked through the store (`linkByRole`, `replaceDocument`); the front apron through
the Apron section's own Add apron (Loose tenon joint, 28" top, 3" × 3/4"); the three plain rails placed where Add apron would put
them (`apronPlan` on bare legs, mortises dropped) through the store; the rails and four legs selected in the Parts list; Loose tenon
the joints through the panel's own button.

Run 2026-12-04 on branch `loose-mix-linked`: **3 PASS**.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Four legs linked as one Shape (turn 0), Add apron the front (Loose tenon joint, shop-made); three plain rails placed where Add apron would put them; select the rails and the four legs; Loose tenon the joints | `Loose-tenoned 6 joints.`, no skip lines; 8 loose tenons on Plans; no Problems | |
| 2 | Row 1 with Domino 5x30 on both actions | as row 1 | PASS: `Loose-tenoned 6 joints.`; 8 recognised, all 5x30, no faults; Plans: `Domino 5 × 30, 1 mortise (8×)`, `Domino joints: 8` |
| 3 | Row 1, then the Depth typed 1/16" deeper than the spare's | the back rail's two joints skipped: `Back left already has a different mortise there` (and right) | PASS (row 1's project, its Loose tenon undone, Depth 11/16"): `Loose-tenoned 4 joints. Skipped Back rail – Back left: Back left already has a different mortise there. Skipped Back rail – Back right: Back right already has a different mortise there.` Then undone and re-run at Auto (6 joints) |
