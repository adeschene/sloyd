# Browser verification: through splines out of a shaped edge (fu 790)

2026-12-22, dev server, the user's Chrome (real GPU), Claude driving. Dev project `Through splines in shaped edges (790)` (left in place): a
12" frame of 3/4" stock, 3/16" walnut through splines, then the outside edge rounded over 1/2" and the inside edge chamfered 0.4".

1. The round and the chamfer go on over the splines; four corners stay joined. PASS
2. Solid view: each spline flush with the rounded outside corner and with the chamfer inside. PASS
3. X-ray, the top rail selected: the slot's outline follows the round and the chamfer; no line along a facet, none in air. PASS
4. Section (Front, 3/8", through the splines): each spline's cap ends at the round and at the chamfer. PASS
5. Plans: the slots' ends show in the exploded view and the views; the legend names the through slot, the roundover and the chamfer. PASS
6. Console: no errors. PASS
