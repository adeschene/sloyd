# Sloyd — an editable rough-sizes (surfacing) table (fu 1027)

**Date:** 2026-12-12 · **Status:** approved by the user 2026-12-12 ("one table for the whole shop is right, go ahead"). A small
change: no schema change (shop settings are browser storage, not the document).

## Intent

fu 271 prices rough lumber in fixed classes (`QUARTERS`, `purchase.ts`, module-private): 4/4 tallied at 1" and planed to 13/16",
through 16/4. A shop whose yard sells other thicknesses, or whose planing takes a different amount, gets wrong board feet and
cost, and cannot fix it. The table becomes the shop's to edit.

**Goals:** one table for the whole shop, read by every rough board-foot material's Buying; rows to add, remove and edit (bought
thickness, planed thickness); Reset to standard. **Non-goals:** a table per material (*the user's*: one for the whole shop);
resawing (fu 1026); quarters for by-the-piece stock (fu 1028); changing how a part picks its class. **Anti-goals:** a stored
default (a shop that never edits the table stores nothing new); a silently corrected table; any change to a shop's Buying
until it edits the table.

## Approaches

1. **A `surfacing` field on `ShopSettings` (picked).** Read and written with the rest of Lumber & prices in its one Save,
   validated by `validateShop`, merged by `mergeShop`.
2. A separate storage key (as the band library's). A second write per Save and its own unwritten-state handling, for nothing
   gained. Rejected.
3. In the document. A schema bump, and the table describes the shop, not a project. Rejected.

## Design

- **Model.** `interface RoughSize { tally: number; surfaced: number }` (inches: the bought, nominal thickness and what it planes
  to). `ShopSettings.surfacing?: RoughSize[]`: ABSENT = the standard table (today's seven rows, `STANDARD_SURFACING`). Written only
  when the person changed it in the dialog and it differs from the standard; a Reset to standard that is saved removes it.
- **Validity (one rule, `surfacingFault`).** At least one row; every `tally` and `surfaced` finite and > 0; `surfaced < tally`;
  no two rows with the same `tally` (exact). Stored rows are sorted by `tally`. `validateShop`: an invalid stored table is dropped
  (standard) and `ok` is false, so the dialog says the stored settings needed repair, as today.
- **Use.** `quarterFor` takes the table: the first row (by `tally`) whose `surfaced` holds the part (`thickEnough`, today's
  test) — the cheapest class that holds it, whether or not the planed sizes rise with the bought ones. The rough-lines loop reads
  the shop's table in place of `QUARTERS`.
- **Names.** `roughName(tally, units)`: `${tally × 4}/4` when `tally × 4` is a whole number (4/4, 5/4, 7/4), else
  `formatLength(tally, units)` (`27 mm`). The past-the-table note names the thickest row: `<label>: thicker than <name>, priced at
  its own thickness`.
- **Older builds.** An older build reads `surfacing` as an unknown key it ignores and drops on its own next Lumber & prices
  Save: the shop then falls back to the standard table. Recorded as the rollback cost (no project is affected).
- **The dialog.** A `Rough sizes` section in Lumber & prices, after the materials, applying to every material with Rough
  lumber ticked: one row per size, `Bought` and `Planed to` length fields, typed and shown in INCHES whatever the project's units (*Amended (build)*: the dialog's
  ruling P1, which every size in Lumber & prices follows; the table is the shop's, not a project's),
  the derived name beside them, a `✕` per row, `Add rough size` and `Reset to standard`. A field that does not parse is marked
  invalid (as the waste factor's); a table that breaks a rule shows one message and Save is refused:
  - `Each planed thickness must be less than its bought thickness.`
  - `Two rough sizes are bought at the same thickness.`
  - `Keep at least one rough size.`
  (Copy: Claude's drafts, for the user's review.) Rows display in the order entered; the stored table is sorted.
- **Merge.** `mergeShop` takes whether this Save changed the table (judged against what the dialog opened with, as materials
  are): changed → the saved table (or none); unchanged → whatever is stored now.

## Left to the builder

Where the draft/parse helpers live (a small pure module beside the dialog); the section's markup and CSS (follow
`.lumber-sizes`); the tests' fixtures.

## Verification

Unit: `surfacingFault` each rule; `validateShop` keeps a valid table, drops an invalid one with `ok` false, sorts; `mergeShop`
both branches; `buildPurchase` with a custom table (a 7/4 row picks a 1-1/4" part's class; a raised planing loss moves a part up a
class; the past-the-table note names the thickest row) and with none (byte-identical lines to today's); `roughName` both forms.
Dialog: add, edit, remove, reset, each refusal, a Save writing the table and a Save of an untouched table writing none. Browser
(the user's Chrome): edit the table, see Buying change on a rough walnut project, Reset, reload.
