# Browser verification — the cap refusal copy (fu 878), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome: 2/2 PASS.** On `master`; DEPLOYED 2026-11-30 as `3005b9b5` (`index-DChlKOpa.js`).
Gates: `npm run build` exit 0; `npm test` 504 files, 16411 passed, 2 todo.

Dev server (`localhost:5199`), the user's own Chrome, Claude driving through claude-in-chrome. No paid call; production untouched.
File: `tmp/fu-878-limits/at-cut-limit.sloyd` (`Full side`, exactly 1,000 cuts), imported again (a second `fu 878 check: at the cut
limit` project, left in place).

| # | Check | Result |
|---|---|---|
| 1 | Select `Full side`, + Add cut | **PASS**: nothing added (1,000 cuts); the banner `That change wasn’t made: the project would have “Full side” with too many cuts, or cuts crossing too finely, and Sloyd couldn’t open it again.` |
| 2 | The console | **PASS**: no errors. |
