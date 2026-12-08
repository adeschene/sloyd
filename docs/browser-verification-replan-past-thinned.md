# Browser verification — re-plan a corner past a thinned part (fu 982 (a))

Spec: `docs/superpowers/specs/2026-12-08-sloyd-replan-past-thinned-design.md`. Branch `followups-2026-12-08c`, dev server on
`localhost:5199`, the user's Chrome over the tunnel, Claude driving, 2026-12-08. No paid runs. Setup: two fitting drawers built in
the page by the planners (`jointCalloutFixtures`' `boxJointedDrawer()` and `dovetailedDrawer({ joint: 'through' })`), saved with
`storage.createProject(…, { activate: false })` and opened from the project menu; every edit after that through the UI (Properties'
Thickness field, the parts list with Ctrl-click, the Box joints and Dovetails sections). Notes read from the DOM; positions, depths and
undo entries from the page's own `store.ts?t=…` module. The page's `cornerPlan.ts` was confirmed to carry `moveOutPlan` and `engages`.

Dev projects LEFT in place: `fu 982 check: box-jointed drawer (2026-12-08)` (ends undone: Back 3/8" at z 16.5, stale, notes showing)
and `fu 982 check: dovetailed drawer (2026-12-08)` (ends re-planned: Side right 3/8", moved out, fitting).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A box-jointed drawer; Back thinned to 3/8" in Properties; Back, Side left and Side right selected; Box joint | the note `Moved Back 1/8" out to meet the ends of Side left and Side right.`; Back's outside face on the sides' ends; no misfit note on either side; no cut-list warning | PASS: Finger width re-typed `1/2` (the selection change reset it to the 3/8" default, fu 987's point); `Jointed 2 corners: 8 fingers, 1/2" wide.` then `Moved Back 1/8" out to meet the ends of Side left and Side right.`; Back at z 16.625 (outside face 17, the sides' ends), the sides' Back-end sets 3/8" deep, 1/2" wide; `boxJointMisfits` `[]`; overall size 13 × 4 × 17 as before; no `.sheet-warning` in the Cut list; one undo entry |
| 2 | A dovetailed drawer; Side right thinned to 3/8"; Side right, Front and Back selected; Dovetail | `Moved Side right 1/8" out to meet the ends of Back and Front.`; no misfit notes | PASS: `Dovetailed 2 corners: 3 tails, 1:8.`, `Tails on Side right.`, `Moved Side right 1/8" out to meet the ends of Back and Front.`; Side right at x 12.625 (outside face 13, the box's width as before); `dovetailMisfits` `[]`; one undo entry |
| 3 | Check 1's drawer before the re-plan; Back and Side left only; Box joint | `Side right's end runs past Back too: select Side right as well, so Back can move out to meet every end.`; nothing changed | PASS: the sentence shown under the button; the document the SAME object, no undo entry pushed |
| 4 | After check 1, one Undo | Back back where Properties left it, the old fingers and the misfit notes back | PASS: the document deep-equal to the one before Box joint; Back at z 16.5, 3/8"; both sides `pastPartner` again |
| 5 | Console | no errors | PASS: none (tracked from after check 2; the earlier steps were not tracked) |
