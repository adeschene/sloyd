# Browser verification — follow-ups branch `followups-2026-12-10` (fu 868, 842, 828; 811 recorded)

**Status: PASSED, 3 of 3** (2026-12-10, at `7b851816`). A first attempt found the tunnel down; run once it was up, in the user's own Chrome over
the MobaXterm tunnel, Claude driving claude-in-chrome; the three test projects LEFT in place (made with `storage.createProject(…, { activate: false })`
from the test fixtures, opened by `setActiveProject` and a reload). No paid run. No console errors.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (fu 828) | `fu 828 check: tapered rail` — the `holeFaults.tiltedEntry.test.ts` rail (2-1/2" × 3/4" × 12", 45° frame miter at the max end, 0.2" thickness taper over the last 6"), its 1/4" bore from the max end at width 1, inset 0.44, 2" deep. Select it; look at the bore in the viewport, Properties' Holes row, and the Plans sheet. | The bore's void runs from the MITER face (rims on the cut, none at the stock end in air); no fault note on the row; its line reads `… deep from the end cut`. | PASS. The bore's rim sits on the miter face; the row reads `Hole 1/4" dia × 1" deep from the end cut in the length max end, …` with no check note; Plans note C reads the same. (The taper shows as `3/16"`: 0.2 at display precision.) |
| 2 (fu 828) | `fu 828 check: miter and bevel` — the identity case `end cut: miter and bevel`. | Still flagged (`hole 1 sits where a cut has removed the wood`); the line reads `3/8" dia × 1" deep from the end cut …`. | PASS. `Hole 3/8" dia × 1" deep from the end cut in the length max end, … — check: hole 1 sits where a cut has removed the wood`. |
| 3 (fu 842) | `fu 842 check: 3-9/16" frame` — `frame(3.5625)` from `biscuits.plan.test.ts`. Select all four, Biscuit the miters, Size #0, Count 2. | Refused under the button: `The miter between Left and Top is too short for 2 #0 biscuits.`; nothing written; no undo entry. At Count Auto it plans. | PASS. Count 2: that message under the button, Undo still disabled, nothing written. Count Auto: `Biscuited 4 corners, 1 #0 biscuit each` (8 slots), left in place. |

fu 868 (an internal assertion) and fu 811 (recorded, no code) have nothing to see.
