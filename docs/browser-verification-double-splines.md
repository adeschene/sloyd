# Browser verification: double splines (fu 798)

2026-12-22, dev server, the user's Chrome (real GPU), Claude driving. Dev project `Double splines (798)` (left in place): a 1-1/2" mitered frame, a 3/4"
mitered box, and the frame again with its stiles linked.

1. Spline the miters shows Rows (1, 2) beside Depth; choosing 2 hides Across from inside. PASS
2. The box, Through, Rows 2, Walnut: `Splined 4 corners with 2 rows of through splines`, one undo entry; Rows then reads As now, and Spline again keeps both rows. PASS
3. The frame, Stopped, Rows 2: `Splined 4 corners, 2 rows of 1 spline each`. PASS
4. The linked frame: the same, its stiles still one Shape holding four slots. PASS
5. The box's four corners show two walnut splines each, assembled and (X-ray, exploded 50%) as halves in both parts. PASS
6. Cut list: the slot lines, a Splines row and the walnut for them; Plans: `Splined miter, 2 through slots 1/8", 3/16" deep`, `Splined miter, 2 rows of 1 slot 1-5/16" × 1/8", 1/2" deep`. PASS
7. Console: no errors. PASS
