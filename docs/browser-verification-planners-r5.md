# Browser verification — the miter planners over linked and copied parts (code review R5a, fu 875)

2026-11-23, the user's Chrome over the MobaXterm tunnel to the dev server on `localhost:5199`, branch `planners-r5`.
Claude driving claude-in-chrome. Test projects `R5 check A 2-1/2 frame`, `R5 check B 12in box splines`,
`R5 check C mirror-linked stiles`, `R5 check D coincident aprons` (all left in place; all four listed after a reload).
Setup (each project's parts, the link and mirror, the coincident copy) through the page's own store, read through its
Vite module URL taken from `performance.getEntriesByType('resource')`; the panels' own buttons for every action checked.
No console errors.

| # | Check | Result |
|---|---|---|
| 1 | D8, frame: a 2 1/2" × 3/4" mitered frame (`splineFixtures` stiles and rails), all four selected, Biscuit the miters at Size Auto | PASS: `Biscuited 4 corners, 1 #20 biscuit each`; every part's two slot rows read `its centre 1-13/16" from the long point` (Left, Right, Top, Bottom alike; the Right stile read 1-3/4" before R5); one undo entry |
| 2 | D8, case: a 12" tall box of 3/4" case miters (`boxParts(0.75, 12)`), Spline the miters with Count 4, stops Auto | PASS: `Splined 4 corners, 4 splines each`; on every side the slots start at 5/16", 3-9/16", 6-13/16", 10-1/16" (each 1-5/8" long), so the last ends 5/16" from the far end (was 1/8" at one end, 1/2" at the other) |
| 3 | M1, M2: a 2 1/2" × 23/32" frame, the stiles linked and the Right one mirrored (one Shape), all selected; Dowel, Spline, Key and Biscuit the miters in turn | PASS: each planned (one undo entry each, undo restores the exact document, the Shape kept); Dowel re-run and kept: `Dowelled 4 corners, 2 dowels each, 1/4" × 1-1/8".`, the Shape holding the stiles' 4 holes. Before R5 Dowel threw or refused a mirrored link |
| 4 | M8: a leg and an on-edge apron, Biscuit the joints (`Biscuited 1 joint.`); the apron duplicated and moved back onto the original (`Apron (1)`, carrying the slot); all selected; Biscuit again | PASS: `Apron and Apron (1) both meet the same biscuit slot in Leg — they overlap there. Move one of them, then biscuit again.` shown under the buttons; document unchanged, no undo entry, nothing thrown (before R5 the click handler threw) |
