# Browser verification — proud fingers and tails (fu 487/499)

2026-12-19, dev server `localhost:5199` in the user's Chrome (claude-in-chrome), branch `proud-ends-487` (`741394bf` + the proud line's
last clause). Test project left in place: **"fu 487 check: proud ends"** (the even 4" box-jointed drawer, 1/2" pine, Proud allowance 1/16").

| # | Check | Result |
|---|---|---|
| 1 | The `Proud allowance` field shows beside the glue-up allowances (found by its label). Typed back to `0` after check 4: `17" × 4"`, `Box joint … 1/2" deep`, no proud line (then `1/16` again, the project left at 1/16") | PASS |
| 2 | Typed `1/16` + Enter in the field: rows become `17-1/8" × 4"` (Side left, Side right) and `13-1/8" × 4"` (Front, Back); each `Box joint` line reads `9/16" deep`; the proud line follows the joint lines | PASS |
| 3 | Buying: the board layout places Side left, Side right, Back, Front on one 1×6 × 6′ (nested at the cut sizes, unit-tested at 17.125 / 13.125) | PASS |
| 4 | Page reload: the project reopens with the field at `1/16"` and the proud lines present (saved and loaded at schema 77) | PASS |
| 5 | The diagrams under each row keep `1/2" deep` (the finished joint), so the proud line now ends `its diagrams show the finished joint` (since `its drawings …`) (added after this check) | PASS (by Claude's eye; the user's eye owed) |

After the checks, the final review's fixes changed words only on proud rows: the line now reads `cut this part 1/16" over at each of the length min and max ends` (unit-tested), a banded part's `cut … before banding` note prints the cut size (unit-tested), and the line's last clause reads `its drawings show the finished joint` (the dovetail bench stays the finished joint, pinned identical).
