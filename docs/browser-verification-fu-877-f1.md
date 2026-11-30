# Browser verification — a twin re-stored an ulp off still links (fu 877 F1), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome: 3/3 PASS.** On `master`; DEPLOYED 2026-11-30 as `4959e247` (`index-CAtvt5Ue.js`). Gates: `npm run build` exit 0; `npm test` 503
files, 16383 passed, 2 todo.

Dev server (`localhost:5199`) serving `master`, in the user's own Chrome, Claude driving through claude-in-chrome. **One paid Refine**
(≈ $0.04, claude-opus-5-5; 1 of the 10 approved for this feature). Production untouched. **Projects (dev profile, left in place):**
`F1 check (turned metric twins)` (imported; the file is `tmp/fu-877-f1/f1-turned-metric-twins.sloyd`: two 16 × 12 × 3/4" on-edge
rails, one Shape, `Rail B` its 180° turn candidate stored as a mirrored user, one metric dowel row (10 mm, two holes at 32 mm, station
106 mm from the far end, inset 3/8") — the unit test's reproducing pair) and its result, `F1 check (turned metric twins) — refined`.

| # | Check | Result |
|---|---|---|
| 1 | Refine with "change nothing", Open: the result's two rails | **PASS**: the dialog said `No changes.`, `0 new issues`; stored: ONE Shape, `Rail A` (0°) and `Rail B` (180°, mirrored) both its users; the Shape's row `max`, station 4.1732283464566935, inset 0.375, exactly the original. |
| 2 | The same echo replayed in the page through the dev modules, roles stripped: is there an EXACT match? | **PASS (the fix is what linked them)**: converted alone, `Rail A` stores station 10.566929133858267 and `Rail B` 10.566929133858268 (one ulp apart); no turn or mirror candidate of `Rail B` matches `Rail A` exactly; with roles, both are users of one Shape. |
| 3 | The console | **PASS**: no errors. |

Before the fix, check 1's pair came back as two plain parts (`roleLinks.test.ts` "a Refine echo of a linked turned metric pair…",
red before `settledOnto`). The Import was driven by handing the file to the app's own file input in-page (the native picker cannot be
driven); nothing in the app was changed.
