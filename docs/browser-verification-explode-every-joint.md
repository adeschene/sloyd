# Browser verification — explode along every joint (fu 1142 (a))

Date: 2026-12-21. Run on the dev server (localhost:5199) in the user's Chrome, Claude driving claude-in-chrome, on branch
`explode-every-joint-1142`. The two projects were created with `storage.createProject(…, { activate: false })` (the bookcase through
the real `findSites`, `defaultChoice` and `applyJoints`; the box through the real `keyPlan`) and opened through the project menu;
everything after that went through the real UI. Both are left in place. No paid runs.

| # | Check | Result |
|---|---|---|
| 1 | `fu 1142 check: joined bookcase`, Explode 50%, Iso, `Along joints` on | PASS: the sides slide off sideways, the back straight back, the top up, the bottom down, both shelves level with their dados |
| 2 | `Along joints` off | PASS: the radial spread as before (shelves climb past their dados) |
| 3 | Plans | PASS: `Along joints` starts checked; the exploded figure is the along-joints spread, its balloons in place |
| 4 | `fu 1142 check: keyed box`, Explode 50%, `Along joints` on | PASS: the four parts move straight out; the kerfs show in the mitered ends, and the stored project holds keys on all four |

Not looked at in the browser: a staked stool (its seat's one reach is pinned by test), biscuits, splines, cam locks (by test).
