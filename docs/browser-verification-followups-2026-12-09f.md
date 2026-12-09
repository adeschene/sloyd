# Browser verification — follow-ups branch `followups-2026-12-09f` (fu 995 (a))

**Status: RUN 2026-12-09, 4/4 PASS; MERGED `d6929444` and DEPLOYED 2026-12-09 (`index-ByaTAm2W.js`).** Run on the dev server (`localhost:5199`, branch `followups-2026-12-09f`) in the user's own Chrome
over the MobaXterm tunnel, Claude driving claude-in-chrome. No paid run. One new project, `fu 995 check: plywood, one panel too big
(2026-12-09)` (made with `storage.createProject(…, { activate: false })`, opened from the Project menu); the others are this session's
earlier test projects. All LEFT in place; the units switch in row 3 was switched back. Every expected weight below is derived by hand
from the Buy line the page prints.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (board feet) | `fu 524 check: oak top, no-density leg (2026-12-09)`: the cut list's Buying. | Oak buys 2.60 bd ft = 374.4 in³ at 44 lb/ft³ = 9.53 lb: `As bought: about 9.5 lb.` after its finished-piece note. The no-density material: no As bought note. | PASS. Oak: `Oak — 1": buy 2.60 bd ft (2.00 bd ft net × 1.3) · no price`, `In the finished piece: about 7.3 lb.`, `As bought: about 9.5 lb.` Reclaimed: its finished-piece `not known` note only. |
| 2 (sheets, a part not placed) | `fu 995 check: plywood, one panel too big`: a 30 × 11 shelf and a 100 × 50 panel no sheet holds. | One 4 × 8 × 3/4" sheet = 3456 in³ at 36 = 72 lb: `As bought: about 72 lb, not counting 1 part not placed.` | PASS. `Plywood — 3/4": buy 1 sheet · no price`, `In the finished piece: about 83 lb.` (the unplaced panel is in the model), `As bought: about 72 lb, not counting 1 part not placed.` |
| 3 (metric) | The same project in `mm`. | 72 lb = 32.7 kg. | PASS. `As bought: about 33 kg, not counting 1 part not placed.`; finished `about 38 kg`. Switched back to `in`. |
| 4 (by the piece) | `fu 504 check: touching drawers (2026-12-09)` (pine, nominal stock). | `Buy 1 × 1×10 × 6′`: 0.75 × 9.25 × 72 = 499.5 in³ at 28 = 8.09 lb. | PASS. `As bought: about 8.1 lb.`; finished `about 3.8 lb`. |
