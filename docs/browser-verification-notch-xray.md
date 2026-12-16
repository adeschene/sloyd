# Browser verification: an open notch's X-ray void (fu 1098 (e))

2026-12-16. Dev server `localhost:5199`, branch `notch-xray-1098e` (code commit `753417fe`), in the user's Chrome over the
MobaXterm tunnel, Claude driving through claude-in-chrome. No paid calls.

The test project is NEW and is LEFT in place: `fu 1098e notch xray check`. It was made in the page with the app's own modules
(`storage.createProject`, activated, then reloaded) and holds two 18 × 6 × 3/4" maple fronts lying flat:

- A: three 1-1/2" holes at length 4, 9 and 14 — a stopped open notch, a through open notch, and a closed hole in the face;
- B: an open notch at a corner (crossing two edges: `breaks-out`, kept).

X-ray was on, with each part selected in turn from the parts list.

| # | Check | Result |
|---|---|---|
| 1 | Read in the page: A's three holes have no faults and `drawsVoid` is true for each (it was false for both notches before this round). B's notch faults (`breaks-out`) and draws no void. | PASS |
| 2 | A selected, X-ray, Front view (wood in front of the notches): the stopped notch at 4" shows its ghost void like the closed hole's at 14". The through notch at 9" sits behind the move gizmo; it is covered by row 1 and the geometry tests. | PASS (Claude) |
| 3 | B selected, X-ray, Front view: the corner notch shows its real cut at the end, and no ghost | PASS (Claude) |
| 4 | The look, by the user's eye (orbit round A in X-ray) | owed |
