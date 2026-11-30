# Browser verification — a still click on a gizmo handle (fu 872 (d)), 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome: 9/9 PASS.** On `master`; DEPLOYED 2026-11-30 as `dd16373d` (`index-BpIESLKx.js`). Gates: `npm run build` exit 0; `npm test` 503
files, 16361 passed, 2 todo. The viewport has no unit tests by design; this is the check.

Dev server (`vite --port 5199 --strictPort`) serving `master`, in the user's own Chrome, Claude driving through claude-in-chrome. No
paid call; production untouched. Project: `Copy review check 2026-11-30` (dev profile, left in place; `Dadoed` moved by check 5).
`Dadoed` selected and framed (`f`): its blue arrow tip has only floor behind it, its green tip lies over `Two arches`.

**Before the fix (reproduced):** a still click on the blue tip DESELECTED `Dadoed`; on the green tip it SELECTED `Two arches`.

| # | Check | Result |
|---|---|---|
| 1 | Still click, blue tip (floor behind) | **PASS**: `Dadoed` stays selected. |
| 2 | Still click, green tip (another part behind) | **PASS**: `Dadoed` stays selected (no pick through the handle). |
| 3 | Double-click, green tip | **PASS**: `Dadoed` stays selected; nothing opens. |
| 4 | After 1–3, Undo | **PASS**: still disabled (a still press writes nothing, D5). |
| 5 | A real drag of the blue arrow | **PASS**: the part moves along Z (53 7/16" after), stays selected, Undo enabled. |
| 6 | Shift-click on empty floor | **PASS**: the selection is kept. |
| 7 | Click on `Two arches`' body | **PASS**: it is selected. |
| 8 | Plain click on empty floor; an orbit drag on the floor with `Dadoed` selected | **PASS**: deselects; the orbit turns the view and keeps the selection. |
| 9 | Mutation: the guard disabled (`&& false`), page reloaded, check 1 again; restored, reloaded, check 1 again; console | **PASS**: disabled, the click deselects (red); restored, it holds; no console errors. |

Owed: touch (fu 106, the user's device).
