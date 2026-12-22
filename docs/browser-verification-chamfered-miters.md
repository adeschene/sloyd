# Browser verification: chamfered miters (fu 1207 (a))

2026-12-22, dev server, the user's Chrome (real GPU), Claude driving. Dev project `Chamfered miters check (1207)` (left in place).

1. A keyed box; + Add › Chamfer on the back, then its Edge moved to the mitered corner in the row: accepted, the miter and keys stay. PASS
2. 1/4" chamfers on all four corners, Key again (walnut, 1/4" kerf): four corners keyed; each key runs flush across the chamfer. PASS
3. X-ray: the chamfer's two edges and the key's outline drawn, none across the key. PASS
4. Section (Top, 1", through a key): the cap is the key's triangle less its corner. PASS
5. Plans: chamfer lines, key lines, and the legend's Miter, Chamfer and Keyed miter. PASS
6. A through spline on the chamfered box, exploded: the slot runs the whole corner. PASS
7. Console: no errors. PASS

Stopped splines, biscuits and dowels on chamfered corners were not looked at on screen; `chamferedMiters.test.ts` covers them.
