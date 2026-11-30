# Browser verification — a part jointed at two neighbouring ends (fu 882 B-1), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome: 2/2 PASS.** On `master`; DEPLOYED 2026-11-30 as `5f35608c` (`index-BTzedADz.js`). Gates: `npm run build` exit 0; `npm test` 504
files, 16410 passed, 2 todo.

Dev server (`localhost:5199`) serving `master`, in the user's own Chrome, Claude driving through claude-in-chrome. No paid call;
production untouched. File: `tmp/fu-882-b1/two-ends.sloyd` (one 10 × 6 × 1/2 oak `Corner panel`, box-jointed at its length-min end
across the width and its width-min end along the length, 1" fingers 1/2" deep, a notch at each corner — the shape files from before
2026-11-02 can carry). **Project (dev profile, left in place):** `fu 882 B-1 check`.

| # | Check | Result |
|---|---|---|
| 1 | Import, open the Cut list | **PASS**: two setup lines — `Box joint — 6 fingers 1" wide, 1/2" deep, at the length min end; this part has a finger at the width max edge.` and `Box joint — 10 fingers 1" wide, 1/2" deep, at the width min end; this part has a finger at the length max edge.` — each with its diagram; no line per notch (before the fix: eight cut lines, no box joint). |
| 2 | The console | **PASS**: no errors. |

The Import was driven by handing the file to the app's own file input in-page (the native picker cannot be driven); nothing in the
app was changed.
