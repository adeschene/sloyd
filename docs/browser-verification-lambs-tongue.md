# Browser verification — lamb's tongue stops (fu 1134 (a))

Date: 2026-12-20. Dev server (localhost:5199) in the user's Chrome, Claude driving claude-in-chrome; the main tree on branch
`lambs-tongue-1134` (schema 80). Results read from the page's store (the `?t=` store URL from the resource list) and the DOM.
Project left in place: `fu 1134 check: lamb's tongue` (a new project: a 28" × 1-3/4" × 1-3/4" Leg, 1/4" chamfer on its top
width-max edge stopped 4" from each end; and a 5" Short leg, 3/8" chamfer stopped 1-1/2" from each end, added for a close look).

| # | Check | Result |
|---|---|---|
| 1 | The Stops select on the stopped chamfer offers Routed, Ramp, Lamb's tongue; Routed → Lamb's tongue (the panel's own select) | PASS: `runout: 'tongue'` stored, one undo entry; the row's line reads `… from 4" to 24" (stopped, lamb's tongue)` |
| 2 | The model at the stops (the Short leg, framed and zoomed) | PASS: each stop ends in an S-curved surface running to the arris, shaded as one surface; no line at the station or between slabs; the ogee outline drawn on the top and side faces (inv 16). The look is owed to the user's eye |
| 3 | Cut list | PASS: both parts' lines read `(stopped, lamb's tongue)` |
| 4 | Plans | PASS: the key reads `A Chamfer 3/8", stopped, lamb's tongue` / `B Chamfer 1/4", stopped, lamb's tongue`; the views draw the curved tongue ends |
| 5 | Lamb's tongue on a shaped edge | Unit-pinned only (`LambsTongue.test.tsx`: the option greyed `Lamb's tongue — a lamb's tongue needs a straight edge`); not driven |
| 6 | Reload | PASS: after a full reload the project reopened from storage at version 80 with `runout: 'tongue'` kept |

A harness slip, not an app fault: the first Short leg was built in the page with `position` as an object (bypassing the loader),
which crashed the panel's draw (`cur.position is not iterable`); the error boundary kept storage unchanged, a reload reopened the
project as saved, and the part was rebuilt with a tuple. No paid runs.
