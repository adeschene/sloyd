# Sloyd — per-project prices (fu 265) — design

Date: 2026-12-20. Status: DEPLOYED 2026-12-20 (merge `fca476db`, `index-Biz58TZV.js`), SCHEMA 79; built on branch `project-prices-265` (browser 6/6,
`docs/browser-verification-project-prices.md`). Was DESIGN (Claude's pick under "Choose another feature-sized follow-up and build it"; every ruling below is
Claude's call, marked D1–D10, each owed to the user). fu 265 is the lumber yield round's option C ("Per-project overrides are a later
round", lumber yield spec §1); no index marks it ask first.

## Intent

Prices live in the browser (`sloyd.shop.v1`), so an exported project does not say what it was priced at, and one project cannot be
priced differently from the shop's usual price (a lot bought at a special price; a quote priced for a customer's yard). Let a
project carry its own price for a material, beside the kerf and the allowances it already carries, and let Buying use it.

## Goals

- A project may hold a price for any material it uses: per board foot for a solid wood, per sheet for a sheet good.
- Buying prices that material at the project's price wherever the shop buys it the same way, and says so on the entry.
- It is part of the document: undoable, exported and imported, carried through Refine, locked while exploded (inv 47).

## Non-goals (residue, fu 265's own follow-up)

- By-the-piece prices (a stock size's price): the shop's sizes are browser-level and keyed by ids another browser does not share. (*Built as fu 1136 (a), schema 81, keyed by SIZE rather than id: `2026-12-20-sloyd-piece-prices-design.md`.*)
- A per-project currency (D7).
- Overriding how a material is bought (mode, waste factor, rough), or the rough sizes.
- Band-tape and hardware prices: already the project's (their types are in the document).

## Anti-goals

- A total that silently mixes the project's prices with the shop's without saying which is which.
- A file this build cannot open written by this build (the store refuses what the loader would drop).

## Design

- **D1 Shape.** `SloydDocument.prices: ProjectPrice[]`, `ProjectPrice = { material: string; price: number }`, ALWAYS present
  (`[]` = none; `createDocument` writes `[]`). `price` is a non-negative finite number (the shop's `validPrice` rule, null
  excluded: no price is no entry), per board foot when the material is solid (`!isSheetGood`) and per sheet when it is a sheet
  good. The unit is DERIVED from the material's kind (inv 49: a custom material's kind is in its id), never stored. One entry per
  material, in the order set.
- **D2 Which price Buying uses.** ONE place: `buildPurchase` derives an effective shop first (`projectShop(shop, doc)`): for each
  project price whose material the shop buys by the board foot (solid) or by the sheet (sheet good), that entry's
  `pricePerBoardFoot`/`pricePerSheet` is replaced. Everything below reads the effective shop, so every reader of a price (lines,
  totals, anything a price decides) agrees; `CutList` and `LabelsSheet` both reach it through `buildPurchase`. A solid the shop
  buys BY THE PIECE keeps the shop's piece prices; the project price is not used, and the entry says so (D6).
- **D3 Where it is edited.** In the cut list's Buying section, each material's entry: a field under its heading,
  `This project's price per bd ft (<symbol>)` or `… per sheet (<symbol>)` (the shop currency's symbol, fu 270's
  `currencySymbol`), empty = the browser's price. Inside `EditLock` (inv 47), as kerf and the allowances. A draft field (inv 5):
  commits on blur or Enter (`priceDraft.ts`'s `parsePrice`/`keptPrice`: text, parse, keep rule); a refused text shows the field
  invalid and commits nothing. *Amended at build:* the placeholder is the browser's price as typed, `No price`, or `Not used` where
  the browser buys the material by the piece (the field is still shown there, so a stored price can be seen and cleared; *amended at 81, fu 1136 (a) P5:* on a piece-bought entry it is now shown only while a price is stored, beside the per-board fields); the field is
  hidden in print (on paper the entry's note says which price was used). Not in Materials & prices: that dialog is the browser's and stays enabled while exploded (fu 270 D4).
- **D4 The store.** `setProjectPrice(material, price: number | null)`: one `edit()` (one undo entry; refused while exploded by
  `edit()` itself); null removes the entry; an unchanged value is a no-op (the same document); refuses (returns a message, writes
  nothing) a price the loader would drop (negative, non-finite) or a material the loader would drop: one neither built-in nor
  among the document's custom materials (*amended at build*: a built-in no part uses is accepted, as the loader keeps it, D5).
- **D5 Lifecycle.** A built-in material's price is KEPT when no part uses it any more (like `bandTypes`: changing a part's material
  away and back keeps it). A CUSTOM material's price goes with the material: `pruneMaterials` (inv 49's one pruner, run on load and
  by every edit) drops the prices of the custom materials it drops, so store and loader agree.
- **D6 Words** (draft, owed to copy review). The entry's note when the project's price is used:
  `Priced at this project's <money> per bd ft (this browser: <money | no price>).` (or `per sheet`); when it is not used:
  `This project's price per bd ft is not used: this browser buys <Material> by the piece.` The field's refusal: the field is
  marked invalid with the title `Price must be a number or empty.` (fu 270's words).
- **D7 Currency.** Plain numbers in the shop's currency: the relabel rule of fu 270 D5/D8, as band and hardware prices already are.
  An exported project opened in a browser set to another currency prints its prices in that currency (recorded, residue: a
  per-project currency label). fu 270's approach 2 rejected a per-project currency because "prices do not travel with a file";
  with 265 some do, so that reason is amended there, and the currency stays the browser's for one reason left: a project's band and
  hardware prices and the shop's prices mixed in one total must share one currency.
- **D8 Schema 79.** A v78 build rebuilds the document field by field and drops `prices`: the project reopens priced at the
  browser's prices without a word and its next autosave erases the project's. So a 79 file must be refused by a 78 build. The
  78→79 step adds nothing; `validatePrices` (after materials) keeps an array of well-formed entries whose material is built-in
  (`MATERIALS`) or in the document's `materials`, the first per material; a malformed entry, an unknown material, a later
  duplicate are DROPPED; a non-array is `[]`. Entries are bounded by the material count, so no size limit is added.
- **D9 Every path that builds or carries a document.** `createDocument` (`[]`); the loader (D8); Refine (`run.ts` rebuilds the
  refined document field by field: `prices: doc.prices` beside `stock`, then `pruneMaterials`); Generate (a new project: `[]`);
  export and import (the JSON as is; pinned by a round-trip test); a duplicated project (the document copied whole).
- **D10 Generate/Refine's design form.** No change (prices are not the model's business; `DESIGN_SCHEMA` untouched, fu 322).

## Rollback

SCHEMA 79: every build before it REFUSES a project saved at 79 (nearest `3cc2e41e`, schema 78): export first.

## Build notes

- Mutation-tested (15 mutants): 14 red. M10 (the joined re-join site in `run.ts` without `prices`) is EQUIVALENT: joinery's
  result is built from `refined`, which the first site already gave the prices; the explicit carry is kept for symmetry with
  `stock` and `guides`, and the re-join path is pinned anyway (`run.test.ts`).
- fu 270's spec, approach 2, amended in place (D7).
