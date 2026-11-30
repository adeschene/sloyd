# Browser verification — the cut and chord limits (fu 878), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome: 3/3 PASS.** On `master`; DEPLOYED 2026-11-30 as `39990ab4` (`index-CyERsA7j.js`). Gates: `npm run build` exit 0; `npm test` 504
files, 16399 passed, 2 todo (the `keysPerf` timing guard failed once under load, 3/3 alone).

Dev server (`localhost:5199`) serving `master`, in the user's own Chrome, Claude driving through claude-in-chrome. No paid call;
production untouched. Files: `tmp/fu-878-limits/over-cells.sloyd` (one 30 × 12 × 3/4 panel, `Grid panel`, with 32 stopped dados at
their own depths: 139k grid cells, past 50,000) and `tmp/fu-878-limits/at-cut-limit.sloyd` (one panel, `Full side`, with exactly
1,000 cuts). **Project (dev profile, left in place):** `fu 878 check: at the cut limit`.

| # | Check | Result |
|---|---|---|
| 1 | Import `over-cells.sloyd` | **PASS**: refused with `This project is too large for Sloyd to open: it has “Grid panel” with more cuts, or cuts crossing more finely, than Sloyd can draw.`; no project written (139 before and after). |
| 2 | Import `at-cut-limit.sloyd` | **PASS**: opens; stored with all 1,000 cuts; the part draws. |
| 3 | Select `Full side`, press + Add cut | **PASS**: nothing added (1,000 cuts stored, Undo still disabled); the banner `That change wasn’t made: the project would have “Full side” with more cuts, or cuts crossing more finely, than Sloyd can draw, more than Sloyd can open.` No console errors. |

The Imports were driven by handing each file to the app's own file input in-page (the native picker cannot be driven); nothing in
the app was changed. Noted for the copy: in the edit banner the new phrase meets the existing tail, giving "than Sloyd can draw, more
than Sloyd can open" (as the R7 phrases already read, e.g. holes); recorded, not changed (the phrases were approved as written).
