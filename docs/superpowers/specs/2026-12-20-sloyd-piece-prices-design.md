# Sloyd — per-project piece prices (fu 1136 (a))

Status: DEPLOYED 2026-12-20 (merge `e10e1710`, `index-CIw_xnJF.js`, SCHEMA 81) on the user's "Yes, merge and deploy"; BUILT on
branch `piece-prices-1136`.

Claude's pick under "Choose another feature-sized follow-up and build it". Every ruling below (P1–P8) is Claude's call, recorded
with its reason, per the user's standing "use your best judgement". Extends fu 265 (`2026-12-20-sloyd-project-prices-design.md`),
whose non-goal this was: "the shop's sizes are browser-level and keyed by ids another browser does not share".

## The problem

A project's own price (fu 265) applies only where the browser buys that material by the board foot or by the sheet. A solid
bought by the piece (pine by default, any nominal custom solid, any solid a user switches to By the piece) keeps the browser's
per-board prices, and its entry says the project price is not used. So a project bought at one yard and quoted from another
browser cannot carry what its boards cost.

## Rulings

- **P1. Where it lives: a `size` on a `ProjectPrice`** (`{ material, size: { thickness, width, length }, price }`, inches).
  It goes in the same `doc.prices` array, so every carrier fu 265 set up comes with it unchanged: `pruneMaterials`, both
  Refine/joinery carries in `run.ts`, undo and export. The cost is that readers must tell sized from unsized entries; every
  reader is in `projectPrices.ts` and the store. `projectPriceOf` reads only the unsized entry, and `piecePriceOf` and
  `pricedSizes` read the sized ones. A separate document field was rejected because it needs five carriers added by hand,
  and missing one silently loses prices.
- **P2. Keyed by SIZE, never by stock id; matched as the stock table reads it.** Shop ids are local to a browser: a user's
  added sizes get minted ids. Two sizes are the same when each dimension reads the same at 1/64" (`pieceSizeKey`, the rule
  fu 1050 (a) uses for rough sizes, since the stock table is imperial, ruling P1 of the metric spec). An ulp off matches, and
  19.05 mm matches 3/4". 1/64" off does not.
  - A price applies to EVERY stock entry of that size. A shop may list one size twice; the project price is the price of the
    size.
  - `projectShop` writes the price into the browser's stock entry. The packer, the price-plan search, the swap-down,
    fu 558's glue-up thickness by price and fu 273's "a smaller size would hold it" note therefore all read it as the
    browser's own price. A project price can change WHICH boards are bought, not only the total; a test pins this.
- **P3. Schema 81.** A v80 `validatePrices` ignores `size` and keeps the first entry per material. A sized price would become
  that material's price per board foot, or would shadow the real per-bd-ft price, and the next autosave would write it back
  that way. That is a silent wrong price, so an 81 file must be refused by an 80 build.
  - The loader keeps the first entry per material and size, separately from the unsized entry. It drops an entry whose
    `size` is malformed (not an object of three positive finite numbers), and a sized entry on a sheet good.
  - It writes `{ material, size, price }` and drops extra keys.
- **P4. One writer: `setProjectPrice(material, price, size?)`.** It enforces the same rules and still makes one undo entry.
  Re-pricing a size keeps its STORED size, so a re-typed size cannot drift by an ulp. A sized price on a sheet good, or at a
  size that is not one, is refused with `PROJECT_PRICE_NO_SIZE`; no field offers either.
- **P5. The fields.** A Buying entry for a material this browser buys by the piece shows:
  - one per-board field for each size the purchase buys;
  - one for each smaller unpriced size that fu 273's note says would hold the parts. The browser check found this gap: the note
    named a 1×4 with "no price set" and there was nowhere to price it. Pricing it lets the price-plan search buy it;
  - one for each size the project prices, so a stored price can always be seen and cleared, even after the purchase stops
    buying that size;
  - its per-bd-ft field only while one is stored.

  An entry bought any other way shows its sized fields only while they are stored. Each field is labelled
  `This project's price per <size as Buying prints it> board ($)`. Its placeholder is the browser's price for that size,
  `No price`, or `Not used`.
  - The draft rules are `ProjectPriceField`'s (inv 5). The fields sit inside `EditLock` (inv 47) and are hidden in print.
  - *Change to fu 265 D3:* the per-bd-ft field used to show on a piece-bought entry with `Not used` as its placeholder. It is
    now hidden there until a price is stored. Beside the size fields it was noise, and a stored price still shows.
- **P6. The notes** come first among the entry's notes, after fu 265's:
  - A priced size the purchase buys: `Priced at this project's $25.00 per 3/4" × 8" × 8' board (this browser: $30.00).`
  - A priced size this browser does not stock: `This project's price per … board is not used: this browser has no such size
    of Walnut.`
  - A stocked size the purchase does not buy: no note.
  - A material bought by the board foot: one note, `This project's prices per board are not used: this browser buys Walnut by
    the board foot.`

  Print shows these notes and not the fields.
- **P7. Draft words.** Every new string goes to copy review fu 1141.
- **P8. No Generate/Refine change.** Refine carries `doc.prices` whole, as before.

## Non-goals (residue: fu 1140)

- Pricing any stocked size from the project. The fields offer only the sizes the purchase buys, the smaller unpriced sizes
  its note names, and sizes already priced. A size the browser does not stock is not offered either.
- Per-project stock LISTS: which sizes a yard sells (fu 1136 (c)'s kin).
- A sized price that follows a stock size the user edits in Materials & prices. The price stays at the old size and its note
  says the size is not stocked.
