# Paid check — the batch planner may propose curves (fu 886 G9), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome: 2/2 PASS.** On `master`; DEPLOYED 2026-11-30 as `db134200` (`index-qtJ69ezn.js`). Gates: `npm run build` exit 0; `npm test` 503
files, 16367 passed, 2 todo (one timing guard failed under load and passed alone).

Dev server (`vite --port 5199 --strictPort`) serving `master`, in the user's own Chrome, Claude driving through claude-in-chrome, the
user's own key and model settings. Paid: 2 batches of 2 (2 planner calls + 4 designs, about $0.30; the 10-run ruling, 2026-10-22).
Generation never adopts a project (inv 36): the four results are new projects in the dev profile, left in place. Production untouched.
The dialog shows a concept's title only (not its brief), so each design's stored curves are the evidence, read from
`sloyd.project.<id>` (read-only).

| # | Request (Generate, 2 generations, Detail Simple) | Concepts planned | Designs | Result |
|---|---|---|---|---|
| 1 | `A 36in-wide hall table with an arched front apron and rounded top corners`, Style Any | `Tapered four-leg frame`, `Slab-end trestle` | `Shaker Hall Table — A`: Front apron 1 curve, Top 2; `Slab-End Trestle Hall Table — B`: Front apron 1, Top 4 | **PASS**: both carry the arch and the rounded top. |
| 2 | `A 36in-wide bookcase with four shelves`, Style Shaker | `Plinth-based case`, `Square-leg open frame` | `Shaker Bookcase on Plinth — A`, `Shaker Open Bookcase — B`: no curve, no profile | **PASS**: no curves where none were asked for. |

No console errors.
