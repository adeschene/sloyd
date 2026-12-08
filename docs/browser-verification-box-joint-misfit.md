# Browser check — a box joint that no longer fits its partner says so (fu 980)

Dev server (`localhost:5199`, branch `fu-980-box-joint-misfit`), the user's Chrome over the tunnel, 2026-12-08. No paid runs.
Setup: a drawer (1/2" stock, 12 × 16 inside, 4" high, `boxJointedDrawer()`'s build) box jointed in the page by the planner
(`boxJointPlan`, 1/2" fingers), saved with `storage.createProject(…, { activate: false })` and opened from the project menu. Every
edit after that through the UI (Properties' Thickness field, the parts list, Box joint the corners). Note texts read from the DOM
(`role="status"`, `.sheet-warning`); thicknesses and depths read from the store (the page's own `store.ts?t=…` module).

Dev project LEFT in place: `fu 980 check: box-jointed drawer (2026-12-08)` (ends with the Back thinned to 3/8" and stale).

| # | Step | Expect | Result |
|---|---|---|---|
| 1 | The fitting drawer, Side left selected | no note | PASS: none |
| 2 | Front's Thickness typed `3/8` in Properties; select Front, Side left, Side right, Back in turn | a note on each side, naming the end facing the Front; none on Front or Back | PASS: both sides `The box joint at the length max end is 1/2" deep, but Front is now 3/8" thick — select both parts and Box joint them again.`, shown under the Cuts heading above the cut rows; Front and Back none |
| 3 | Cut list | one warning; rows unchanged | PASS: `Box joints out of date: Side left and Side right (at Front). Their lines and diagram notes below show the old depth — box joint those corners again before cutting.`; the setup lines still print `1/2" deep` (stored, inv 18). Print: `.sheet-warning` is in the sheet header, whose print rules hide only `.cutlist-actions` and restyle the warning (no background, black border); a real print is owed (by eye, as fu 985's) |
| 4 | Select all four, Finger width `1/2`, Box joint the corners | both readers clear | PASS: the sides' Front-end sets re-cut 3/8" deep, `boxJointMisfits` `[]`, no note on Side left, no cut-list warning; `Jointed 4 corners: 8 fingers, 1/2" wide.` |
| 5 | Back's Thickness typed `3/8` (min corner kept, z = 16.5: the sides' ends now past it) | the past-partner words on both readers | PASS: Side left `The box joint at the length min end is 1/2" deep, but Back is now 3/8" thick and this end runs past it — move Back to meet this end, then select both parts and Box joint them again.`; cut list `… Side left and Side right (at Back — move Back to meet their ends first). …` |
| 6 | Console | no errors | PASS: none (tracked from after the first load) |

Owed to the user by eye: a real print of the cut-list warning (with fu 985's), and the copy review of both drafts.
