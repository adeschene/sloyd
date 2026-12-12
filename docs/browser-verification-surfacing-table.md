# Browser verification: editable rough-sizes table (fu 1027)

2026-12-12, dev server `localhost:5199` (branch `surfacing-table`), the user's Chrome over the tunnel, Claude driving.
Project: the dev duplicate "Placed dimensions check copy". Its Shelf (3/4" × 12" × 22-1/2") was set to Walnut, which
is bought rough by default, and LEFT that way (a dev test project).

| # | Check | Result |
|---|---|---|
| 1 | Lumber & prices shows a Rough sizes section after the materials: seven rows in inches, named 4/4 … 16/4, with Add rough size and Reset to standard | PASS. First look: the ✕ column was ragged where names are wider (10/4 onwards); fixed with `.rough-name`'s min-width, then aligned |
| 2 | Baseline Buying: `Walnut — 4/4 (3/4" parts): buy 2.44 bd ft (1.88 bd ft at 4/4 × 1.3)` | PASS |
| 3 | 4/4 planed to 5/8", Save: Buying shows `Walnut — 5/4 … (2.34 bd ft at 5/4 × 1.3)` at once | PASS |
| 4 | Reload: the table is still there and so is the 5/4 line | **FAIL first**: `setShopSettings` wrote only `layout` and `materials`. Fixed TDD (`browser.shop.test.ts` round-trip, RED→GREEN), then PASS |
| 5 | Bought 1" on row 2 (planed 1-1/16"): the planed-thickness refusal shows and Save is off | PASS |
| 6 | Add rough size 7/8" → 3/4": named `7/8"`; Save: `Walnut — 7/8" (3/4" parts): buy 2.13 bd ft (1.64 bd ft at 7/8" × 1.3)` | PASS |
| 7 | Reset to standard, Save, reload: seven rows, 4/4 at 13/16", Buying back to 4/4 at 2.44 bd ft; no console errors | PASS. The dev shop is left on the standard table, which stores no `surfacing` key |

Not checked in the browser: a metric project (Buying's lines in mm are unit-tested); the older-build read (by code: master's
`validateShop` ignores an unknown top-level key without flagging the shop as damaged).
