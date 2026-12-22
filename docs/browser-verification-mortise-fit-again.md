# Browser verification — Fit again for a hand-fitted mortise (fu 738)

2026-12-22, branch `mortise-fit-again-738`, dev server `localhost:5199` in the user's Chrome (Claude driving through claude-in-chrome).
Dev project `Fit again check (fu 738)` (new, left in place): two 30" stiles, a 14" rail between them. Positions were set through the store.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Add tenon, Mortise to fit | one mortise in Left stile; no `Fit again` | PASS |
| 2 | The rail raised 1" | `Fit again replaces the empty mortise there: cuts a 1/4" × 2-1/2", 1-1/16" deep mortise in Left stile`; Mortise to fit greyed | PASS |
| 3 | Fit again clicked | the same mortise 1" higher; `Rail's tenon already has its mortise.`; the button gone | PASS |
| 4 | Raised 6" more | both readouts (`6" away`), both buttons live | PASS |
| 5 | Fit again, undo, redo | one mortise moved, back, and moved again | PASS |
| 6 | Console | no errors | PASS |

By the user's eye: copy review 1185.
