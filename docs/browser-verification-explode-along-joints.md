# Browser verification — explode along joints (fu 257)

Date: 2026-12-20. Run on the dev server (localhost:5199) in the user's Chrome, with Claude driving claude-in-chrome, on branch
`explode-joints-257`. Projects were created with `storage.createProject(…, { activate: false })` from the test fixtures and
opened through the project menu; everything after that went through the real UI.

The projects are left in place: `fu 257 check: tenoned stool` (the four-apron mortise-and-tenon stool) and `fu 257 check:
dovetailed drawer`. Each exists TWICE (a first script's result did not come back and it was run again); the copies are the
same.

| # | Check | Result |
|---|---|---|
| 1 | The toolbar | PASS: `Along joints` sits after the Explode value |
| 2 | Stool, Explode 100%, centre | B unchanged: aprons fly out and up, the seat up, the legs out |
| 3 | Click `Along joints` | PASS: the button shows pressed; the aprons hold their ring at their own height, each leg slides off diagonally along its two tenons, the seat lifts |
| 4 | Open the drawer (the mode kept across the switch), Explode ~95% | PASS: front and back slide off along the sides, the sides off along the front and back |
| 5 | Plans | PASS: the sheet's `Along joints` starts checked; its figure is the along-joints spread |
| 6 | Uncheck it in the sheet | PASS: the figure goes back to the radial spread; the viewport's mode is untouched |

The look (the 0.3 reach, the button's words) is owed to the user's eye (fu 1143). A page-side `import('/src/store/store.ts')`
after a hot reload is a SECOND copy of the store (it read "Untitled"), so the checks drove the UI instead. No paid runs.
