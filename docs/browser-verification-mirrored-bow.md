# Browser verification — a mirrored whole-edge Bow (fu 877 F3), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome: 4/4 PASS.** On `master`; DEPLOYED 2026-11-30 as `e734bb8b` (`index-DihJDzW3.js`). Gates: `npm run build` exit 0; `npm test` 503
files, 16367 passed, 2 todo.

Dev server (`vite --port 5199 --strictPort`) serving `master`, in the user's own Chrome, Claude driving through claude-in-chrome. No
paid call; production untouched. **Project (dev profile, left in place):** `fu 877 F3 mirrored bow check`, made with + New project, its
document loaded through the app's own store (`replaceDocument`): five 30" on-edge aprons, `Bowed apron` (a whole-edge Bow, 1/2", from
MIN), `Mirrored twin` (the same Bow through `mirrorCurveCut` along length: stored `uFrom: 'max'`, what a mirrored link's or mirrored
copy's world part reads), `Short mirrored` (a 24" Bow, mirrored), and `To link`, `To link 2` (plain Bows).

| # | Check | Result |
|---|---|---|
| 1 | `Mirrored twin` in Properties: the curve row is a Bow (before the fix: `Curve cut`) | **PASS**: Kind `Bow`, a Rise field, `Bow the width min side 1/2" (radius 225-1/4")`. |
| 2 | Its Rise set to 3/4": the edit keeps the stored flag | **PASS**: stored `uFrom: 'max'`, rise 0.75, still a Bow. |
| 3 | `Short mirrored`: a mirrored Bow short of the whole edge stays a plain curve | **PASS**: `Curve cut through the thickness: 1 arc and 3 lines`. |
| 4 | The Plans key; the console | **PASS**: `A Bow 1/2" over 30" (radius 225-1/4") (3×)`, `C Bow 3/4" over 30" (radius 150-3/8")` (the edited twin), the short one a curve cut; no console errors. |

Not driven: a mirrored LINK made with the Link action (a symmetric bowed apron links plain, so the stored-flag part stands in for the
mirrored user's world part, which is what every reader sees); Refine (a paid run): `worldCurves` is pinned by `curveWorld.test.ts`.
