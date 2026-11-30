# Browser verification — fu 878 G-b, G-c and G-d, 2026-11-30

**Status: RUN 2026-11-30 in the user's Chrome: 3/3 PASS; the close look at the mesh owed to the user.** On `master`; DEPLOYED 2026-11-30 as `fd659083` (`index-C0605N6U.js`).
Gates: `npm run build` exit 0; `npm test` 504 files, 16403 passed, 2 todo.

Dev server (`localhost:5199`) serving `master`, in the user's own Chrome, Claude driving through claude-in-chrome. No paid call;
production untouched. File: `tmp/fu-878-gd/g-check.sloyd`. **Project (dev profile, left in place):** `fu 878 G-b/G-c/G-d check`:
`Mitered (G-c)` (R7's part: a 45° end miter, a 1/4" bore 0.0518" clear of its face), `Arched apron (G-d)` (an arched apron with a
solid maple edging on its top edge and a broad-face mortise the edging faults `off-flat`), `Panel (G-b)` (carrying R7's crossing
curve in the file).

| # | Check | Result |
|---|---|---|
| 1 | Import: `Panel (G-b)`'s crossing curve | **PASS**: dropped on load (stored with 0 curves); the panel draws whole, no longer a 0.05 in³ sliver. |
| 2 | `Mitered (G-c)` and `Arched apron (G-d)` draw | **PASS**: both drawn, the bore and the mortise mouth visible, no gap seen at this distance. |
| 3 | The console | **PASS**: no errors. |

Owed, by eye (the user's): orbit close to the mitered part's miter face beside the bore and to the apron's mortise, and look for a
hairline crack (the watertight tests, `holes.test.ts` and `mortiseWatertight.test.ts`, are the evidence; before the fix these
showed 52 and 16 open edges).
