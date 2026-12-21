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

**Before the last fix.** These checks ran at `12dcbb49`. The rule for choosing between several ways out then changed (`0328a5ff`: a SHORT way
counts too, so a panel thicker than a third of its frame comes straight off), and they were not repeated: the bookcase's and the
frames' moves are pinned by test at the final code, the look is review 1169.

Not looked at in the browser: a rabbeted frame and panel, a staked stool (its seat's one reach is pinned by test), biscuits, splines, cam locks (by test).
