# Browser verification — swept ramps (fu 1134 (b))

Dev server `localhost:5199`, the user's Chrome over the tunnel, Claude driving (claude-in-chrome), 2026-12-21, branch
`swept-ramps-1134b`. Two dev projects created from the page and LEFT in place: `fu 1134 (b) check: corner top` (30 × 10 × 3/4,
a 3/8" chamfer on the top face from the length-max end at 4" round the corner to the width-max side at 10") and
`fu 1134 (b) check: arched apron` (sweepFixtures' arched apron, a 3/8" chamfer on the arched side from 1" to 29"). Both were
stored Routed; the Stops select was changed through the panel.

| # | Check | Result |
|---|---|---|
| 1 | Corner top, Stops → Ramp: the row's line ends `(stopped, ramped)`, no fault; the stop on the width-max side shows a flat ramp to the arris | PASS |
| 2 | Corner top, Stops → Lamb's tongue: the line ends `(stopped, lamb's tongue)`; both stops (on two different sides) show the curved tongue (Iso) | PASS |
| 3 | Arched apron, Stops → Ramp: line `… from 1" to 29" (stopped, ramped)`, no fault; both ends taper outside the arch (Iso) | PASS |
| 4 | Arched apron, Start typed 5 (a stop on the arch): refused with `A ramp stop needs a straight edge — use Routed stops where a stop falls on a curve.`; on blur the field shows the stored 1" | PASS |

Owed to the user's eye: the look of the ramps and tongues on both projects (the corner top is left on Lamb's tongue, the apron
on Ramp). The words go to the copy review fu 1145.

Gates at `321853fa` (after the close-out's S6 fix, which touches only fallen-back runs, none in these projects): full suite (worktree)
853 files / 22520 + 3 todo, all passing; `npm run build` clean (`index-BrcBxUZd.js`).
