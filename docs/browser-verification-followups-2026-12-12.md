# Browser verification — fu 667, keyed Plans balloons for hardware (branch `followups-2026-12-12`)

2026-12-12, at `104cb293`, dev server `localhost:5199` in the user's own Chrome (MobaXterm tunnel), Claude driving
claude-in-chrome. New dev project `fu 667 check: hardware balloons` (left in place), made with `+ New project`, then filled
through the page's own store module (`store.ts?t=…`, `replaceDocument` and `setDocumentName`): Left side and Right side
(upright, each a 6-hole row linked to Shelf pin), Top, Door (Euro hinge 2), an assembly `Drawer` (Front, Bottom; the
definition holds Pull 1) placed twice, and Glue on the project.

| # | Check | Result |
|---|---|---|
| 1 | The Plans table: columns `Key, Hardware, Count, Used by`; rows `H1 Euro hinge 2 Door: 2`, `H2 Shelf pin 12 …`, `H3 Pull 2 Drawer: 1 × 2`, and `Glue` with an EMPTY key (project only) | PASS |
| 2 | The exploded view: key balloons H1 (1 leader, to the Door), H2 (2 leaders, one per side), H3 (2 leaders, one per drawer copy); all 5 part balloons still drawn | PASS |
| 3 | The look (saved screenshot): a rounded square reads apart from the round part balloons; H2's leader to the Right side crosses the drawing (spec §3's first-placement side, residue fu 1037 (c)) | for the user's eye |
| 4 | Explode slider to 0 and back to 0.6: the same keys and leaders, no notes | PASS |
| 5 | No console errors | PASS |
