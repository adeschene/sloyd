# Browser verification — follow-ups branch `followups-2026-12-10` (fu 868, 842, 828; 811 recorded)

**Status: OWED (not run).** 2026-12-10: the dev server (`localhost:5199`, this working tree) was up on the VPS, but the user's
Chrome showed an error page at `localhost:5199` (the MobaXterm tunnel was not connected). To run in the user's own Chrome over
the tunnel, Claude driving claude-in-chrome; new test projects LEFT in place (made with `storage.createProject(…, { activate: false })`
from the test fixtures, opened by `setActiveProject` and a reload). No paid run.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (fu 828) | `fu 828 check: tapered rail` — the `holeFaults.tiltedEntry.test.ts` rail (2-1/2" × 3/4" × 12", 45° frame miter at the max end, 0.2" thickness taper over the last 6"), its 1/4" bore from the max end at width 1, inset 0.44, 2" deep. Select it; look at the bore in the viewport, Properties' Holes row, and the Plans sheet. | The bore's void runs from the MITER face (rims on the cut, none at the stock end in air); no fault note on the row; its line reads `… deep from the end cut`. | — |
| 2 (fu 828) | `fu 828 check: miter and bevel` — the identity case `end cut: miter and bevel`. | Still flagged (`hole 1 sits where a cut has removed the wood`); the line reads `3/8" dia × 1" deep from the end cut …`. | — |
| 3 (fu 842) | `fu 842 check: 3-9/16" frame` — `frame(3.5625)` from `biscuits.plan.test.ts`. Select all four, Biscuit the miters, Size #0, Count 2. | Refused under the button: `The miter between Left and Top is too short for 2 #0 biscuits.`; nothing written; no undo entry. At Count Auto it plans. | — |

fu 868 (an internal assertion) and fu 811 (recorded, no code) have nothing to see.
