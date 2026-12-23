# Doubled joints on the hardware line (fu 863)

**Shipped:** merged in `d1776ed4` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Decisions are Claude's, under the autonomous backlog run (the user, 2026-12-21); copy review fu 1202.

- **R1.** A biscuit or Domino type's derived line says which of its joints are doubled: `Biscuit joints: 8 (2 rows of 4)` when that is its one joint, else
  `Biscuit joints: 21 (2 rows of 4 in each of 2 joints)`, one item per row length, longest first. On the cut list, Plans and the hardware label (one line,
  cut short with an ellipsis when it is too long).
- **R2.** Doubled is what the Plans callouts call doubled: `printedRows` over the pairs' across places on one part (two places, equal counts). A joint is
  one recogniser entry: two straight parts meet at one place.
- **R3.** Nothing is stored and no total changes (inv 55). A line with no doubled joint is byte for byte what it was, with no `rows` key.
- **R4.** The cut list's part rows are not touched: a doubled joint's slots still print one line per row, each with its across setting (doubled biscuits C7).

Tests: `hardware.rows.test.ts`. Mutants 8: five red at first; two more went red with the "measured from the other side" test, the last with a check of the line's exact keys.

Residue (fu 1201): shop-made loose tenons are a cut-list piece, not hardware, and their row does not say it; nor do dowels'.
