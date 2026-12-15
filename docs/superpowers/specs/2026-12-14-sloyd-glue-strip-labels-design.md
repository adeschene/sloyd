# Sloyd: a Labels-sheet sticker per glue-up piece (fu 563)

**Date:** 2026-12-14 · **Status:** approved and shipped: merge `9ed32178` (fu 563), DEPLOYED 2026-12-14 (`docs/rounds.md`).

**Origin:** fu 563 (glue-ups spec §9): "A Labels-sheet sticker per glue strip." The user: "go ahead with 563"; what the stickers are
for: "keeping strips together until glue-up"; every other call: "use your best judgement" (so each call below is Claude's, with its
reason).

## Intent

When Buying glues a part up, its pieces are cut and milled separately and glued later. A sticker on each piece, naming its part and
its place in the glue-up, keeps them together until then. The part's own sticker stays: it goes on the finished panel.

## Goals, non-goals, anti-goals

**Goal:** the Labels sheet prints, right after each glued part's own sticker (per copy), one sticker per piece of its glue-up, in
glue-up order: `Top strip 1 of 2`, `Top strip 2 of 2`; a lamination's `Leg layer 1 of 3`; a scarf's `Rail piece 1 of 2`.

**Non-goals (Claude's calls)**
- End-grain blocks and panels (fu 561): a block or panel is ONE piece cut for one part, and the part's sticker names it. Only when an
  end-grain panel is itself glued from strips do those strips get stickers (`Board panel strip 1 of 2`), as any glue-up's do.
- A toggle. Strip stickers are physical pieces like any other ("one label per physical piece"), so they print whenever there are
  any; a toggle can follow if wanted.
- New sticker layouts: a piece's sticker uses the part sticker's lines and drawing.

**Anti-goals**
- **A sticker that disagrees with Buying.** The pieces come from the SAME `buildPurchase` result the Cut List's Buying shows, with
  the same stored shop (stock list and prices: since fu 558 price can decide a glue-up). Never a second glue-up rule.
- Any change to a project with no glue-up: its labels are byte for byte as before.
- Stored state: nothing is stored, no schema change.

## Approach

One sensible way: Buying already decides every glue-up's pieces (`glued`, each with its final pick), so it reports them, and
`labels.ts` turns them into stickers. Rebuilding strips in `labels.ts` (calling `gluePlan` itself) was ruled out: it would skip
price, the joint switch, lamination and scarfs, and disagree with Buying.

## Design

1. **Buying reports its glue-ups** through an optional out array of `buildPurchase` (`glueUps`, as its `bought` map; corrected
   while planning from a field on `PurchaseEntry`, which would have changed the identity hashes that cover Buying's whole output): each glued entry whose final pick is a glue-up (not a planed part's board pick), its pieces in
   order. `partId` is the placed part's id (for an end-grain panel's strips, the panel's id, walked back by `glueStripPart`).
2. **Labels.** `labelsOf(flat, list, glueUps?)`: after each piece's own sticker, its glue-up pieces' stickers. A piece's sticker:
   the part's row NUMBER (the cut list's series, as Buying's layouts already number strips), the piece's own NAME, its SIZE
   (`formatSize([length, width, thickness])`, the piece as Buying lists it), the part's MATERIAL, `grain along length`, the
   project, no copy line (the name says `1 of 2`), no finished line. Key `${part sticker key}#${piece id}`.
3. **The sheet** passes the App's shop (as it does to the Cut List) and builds the purchase once per document or shop change.
4. **Words:** none new. The names are Buying's own (`strip i of n`, `layer`, `piece`); the lines are the part sticker's.

## Testing (hand-derived, each mutated red)

- A 3/4" × 22" × 40" Top on the default pine list: stickers `Top`, `Top strip 1 of 2` and `Top strip 2 of 2` (3/4" × 11-1/8" × 41"),
  number 1 on all three; a band-free project with no glue-up is byte for byte unchanged.
- Two copies of a glued row: each copy's strips follow that copy.
- A lamination and a scarf: their pieces' names.
- A priced glue-in-place-of-planing (fu 558): the stickers follow the price choice; unpriced, no strip stickers.
- An end-grain panel glued from strips: the strips get stickers; a block alone gets none.
- The sheet: rendered with a shop prop, the stickers appear in order; pages count them.

## Records on shipping

fu 563 DEPLOYED; `docs/module-map.md` (`labels.ts`, `purchase.ts`, `LabelsSheet.tsx` lines); a browser check of the sheet (no prices
needed: a too-wide part glues on the default list).
