# Browser verification: Cut to fit on an end with no tenon (fu 1209 (b))

2026-12-22, dev server, the user's Chrome (real GPU), Claude driving. Dev project `Cut an end to fit (1209 b)` (left in place): two legs raked
8.5°, a square 22" rail short of both, a top, and a brace leaning 35° between the rail and the top.

1. The Angles `+ Add` menu names each end that meets a part, first in the list. First try: the line ran past the panel and hid the length; shortened, and it wraps now. PASS after the fix
2. Rail, min then max end: each meets its raked leg along the whole edge, 2-1/2" longer each time, 8.5° miters. PASS
3. Brace, min then max end: seated flat on the rail (11/16" longer) and under the top (1/16" shorter); the other end does not move. PASS
4. Four clicks, four undo entries; nothing is offered at a fitted end. PASS
5. The Lean section said the brace's "ends were levelled for a different lean": wrong for an end cut to another part. Fixed (`miteredEndsOnFaces`); see row 6.
6. Reloaded: the brace has no stale-level note. PASS
7. Console: no errors. PASS
8. Second project, `Cut an end to a splayed leg (1209 b)` (left in place): legs leaning 0.2 both ways, turned to the lean (so turned 45° about their
   length). A 12" rail cut at both ends seats flat on each leg's face: a 45° miter across the thickness, 3-7/16" longer each time. Two undos and two
   redos give 12" and 18-15/16" back. PASS
9. A rail whose centre line passes behind the legs is offered nothing (as designed). PASS. Console: no errors.
