# Browser verification — the corner planner's touching neighbours (fu 891, the planner half)

**Status: RUN 2026-11-30 in the user's Chrome: 5/5 PASS.** Built on `master` as `396f812b` (docs `f114ea28`), NOT deployed.
Gates: `npm run build` exit 0; `npm test` 503 files, 16358 passed, 2 todo.

Dev server (`vite --port 5199 --strictPort`, origin `http://localhost:5199`) serving `master`, in **the user's own Chrome**
over the MobaXterm tunnel, Claude driving through claude-in-chrome. No paid call; production is not touched.

**Project (dev profile, left in place):** `fu 891 touching drawers check`, made with + New project, its document loaded
through the app's own store (`replaceDocument`): two butt drawers (Front/Back 12" between full-depth 17" sides, all 1/2" x 4"
on edge) set flush BACK TO BACK (the second drawer at z = 17"), the case that refused before planning. Every action below went
through the Properties panel's buttons with all 8 parts selected. `localStorage` is not cleared (dev rule).

| # | Check | Result |
|---|---|---|
| 1 | Box joint the corners, 1/2" fingers, over both drawers (before the fix: `Back meets two parts at one end.`) | **PASS**: `Jointed 8 corners: 8 fingers, 1/2" wide.`; Front, Back, Front 2, Back 2 each `now 1" longer` (as one drawer alone). |
| 2 | Re-plan the jointed pair at 3/4" (the side-by-side re-plan refusal's family) | **PASS**: `Jointed 8 corners: 6 fingers, 3/4" wide (one odd finger 1/4").`; no length lines (the ends are already at the far faces). |
| 3 | Undo both, then Dovetail the corners (the shared planner, the dovetail kind) | **PASS**: `Dovetailed 8 corners: 3 tails, 1:8.`, tails on all four sides; the fronts and backs `now 1" longer`. |
| 4 | Re-plan the dovetails | **PASS**: `Dovetailed 8 corners: 3 tails, 1:8.`, no length lines. |
| 5 | Reload: the project restores dovetailed (every part 2 dovetails, fronts and backs 13"), the shared-plane corners drawn; the console has no errors | **PASS**: read back from `sloyd.project.<id>`; the joints draw when selected (as every part's do); no console errors or exceptions. |
