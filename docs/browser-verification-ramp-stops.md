# Browser verification — ramp stops (fu 893)

Date: 2026-12-20. Dev server (localhost:5199) in the user's Chrome, Claude driving claude-in-chrome; the main tree on branch
`ramp-stop-893` (schema 78). Results read from the page's store (the `?t=` store URL from the resource list) and the DOM. Project
left in place: `fu 893 check: ramp stops` (a new project: a 28" × 1-3/4" × 1-3/4" Leg with a 1/4" chamfer on its top width-max
edge, stopped 4" from each end).

| # | Check | Result |
|---|---|---|
| 1 | The Stops select on the stopped chamfer, Routed → Ramp (the panel's own select) | PASS: `runout: 'ramp'` stored, one undo entry; the row's line reads `… from 4" to 24" (stopped, ramped)` |
| 2 | The model at the stops | PASS: each stop ends in a flat triangular facet running to the arris, its lines drawn (inv 16). The look is owed to the user's eye |
| 3 | Cut list | PASS: the part's line reads `(stopped, ramped)` |
| 4 | Plans | PASS for the drawings (the pointed ramp ends in the views and the exploded view). FAILED on the first build for the words: the key read `Not shown in these views: Chamfer 1/4", stopped.` — fixed (`featureKeys.ts`, spec D8 amended, pinned); re-run PASS: `Not shown in these views: Chamfer 1/4", stopped, ramped.` |
| 6 | Reload (an HMR full reload during the fix) | PASS: the project reopened from storage at version 78 with `runout: 'ramp'` kept (the save and load round trip) |
| 5 | Ramp on a shaped edge | Unit-pinned only (`RampStops.test.tsx`: the option greyed `Ramp — a ramp stop needs a straight edge`); not driven in the browser |

No paid runs.
