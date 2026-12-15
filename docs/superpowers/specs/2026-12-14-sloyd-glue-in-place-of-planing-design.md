# Sloyd: gluing in place of planing, by price (fu 558, second half)

**Date:** 2026-12-14 · **Status:** approved and shipped: merge `f94ce646` (fu 558 second half), DEPLOYED 2026-12-14 (`docs/rounds.md`).

**Origin:** fu 558, "Glue-ups: choosing N, or gluing in place of planing, by price". The first half (a glue-up's thickness by
price) DEPLOYED 2026-12-14 (`38cc115c`; spec `2026-12-14-sloyd-glue-thickness-by-price-design.md`). The user's words for this
half: "go ahead with the second half of 558", then "go with only in place of planing, strictly cheaper". Builds on the glue-ups
spec (`2026-10-29-sloyd-glue-ups-design.md`, §3's rule that a part that fits some board is never glued up, which this amends).

## Intent

A part that fits a board only at a thicker thickness is bought as that board and planed down: a 10"-wide 3/4" shelf with a 3/4"
list that stops at 1x8 comes from 5/4x12 and a note says to plane it. Gluing it from thinner strips can cost less. With this change,
when every board in play has a price and gluing is strictly cheaper for the material's whole purchase, Buying glues it up instead.

## Goals, non-goals, anti-goals

**Goal:** a part placed on a board at thickness `t` (`plainThickness`) gains, as extra options, a glue-up at each thickness thinner
than `t` that is thick enough for the part, each at its fewest strips (≥ 2, up to `GLUE_MAX_STRIPS`), counted exactly as `gluePlan`
counts them. The board stays the DEFAULT; an option replaces it only by the first half's rule.

**Non-goals**
- Gluing at the board's own thickness or thicker (approach B, declined: a 1x12 is never swapped for two 1x6).
- Any minimum saving: strictly cheaper (by more than `EPS`) is enough (the user's word).
- Lamination and scarfs (a part that fits a board is never laminated or scarfed for price).
- End-grain stand-ins (fu 561's block and panels): their stock is chosen by the end-grain rule; they stay as placed (Claude's call:
  fu 561 shipped today, and its panel thickness pick is deliberate).
- Edging strips and thin pieces (splines, keys, loose tenons, wedges, pegs): never glued up, as today.
- Board-foot materials and sheet goods.

**Anti-goals**
- **Any change where price cannot decide.** An unpriced purchase on either side keeps the board. A project with no priced
  by-the-piece stock (the default pine list, the user's own profile) buys byte for byte what it buys now.
- Any change for a part that needs no planing (no thickness thinner than `t` is thick enough for it, so there is no option).
- Pricing the glue-up on its own: as in the first half, the material's WHOLE purchase is priced per option.

## Approaches (chosen in conversation)

- **A. Only in place of planing (CHOSEN by the user).** Options only at thicknesses thinner than the board's; fewest strips at each.
- B. Also at the board's own thickness (wide board vs narrower glued boards). Declined: narrow stock is usually cheaper per inch, so
  most wide parts would become glue-ups, the problem fu 564 stopped.

## Design

1. **Options.** In `byThePiece`'s `place`, a part that gets a board at `t` and is not an edging strip, a thin piece or an end-grain
   stand-in asks for glue plans at the thick-enough thicknesses below `t` (the same strip count, allowances, length test and cap as
   `gluePlan`; a thickness with no long-enough size, or needing more than the cap, offers nothing). With no option, the part is
   placed exactly as today.
2. **A glued entry with the board as its default.** With at least one option, the part joins `glued` (in its parts-order place) with
   the default pick `{ thickness: t, strips: [part] }` whose notes are today's (the planing note), and the glue-ups as its `others`.
   The first half's loop then decides it with every other glued part, unchanged: one part at a time in parts order, the whole
   material's purchase priced per option, strictly cheaper and both priced to replace, a tie keeping the earlier (the board, then
   the thinner).
3. **The note when a glue-up wins** (new words, for the user's copy review):
   `Shelf (3/4" × 10" × 36"): glue up from 2 strips, 3/4" × 5-1/8" × 37" — cheaper than planing 1" stock`
   followed, as today, by a planing note only when the strips' thickness reads thicker than the part. (`1"` is `tradeLength(t)`,
   the same text the planing note it replaces would have used. Corrected while planning: the approved example read `5/4 stock`,
   but `tradeLength` prints inches, as the planing note does: `plane 1-1/4" stock to 3/4"`.) The existing glue-up note's `— no … stock is … wide` would be false
   here, so it is not used.
4. **Everything else follows the pick** with existing code: the strips on the layouts, the Cut List's strip numbering
   (`glueStripPart`), the buy line, the swap-down note, the total.
5. **The ONE home** stays `purchase.ts`; nothing stored, no schema change, no shop setting, no UI beyond the note.

## Testing (hand-derived, each mutated red)

- The shelf case: priced 5/4x12 dearer than the 3/4" strips' boards → glued, with the new note; priced the other way → the board.
- A tie keeps the board; an unpriced size on either side keeps the board; the default pine list is unchanged.
- No thinner thick-enough thickness → no option (a part needing no planing never changes).
- No thickness at the board's own `t` or thicker is ever offered (approach B stays out).
- Whole purchase, not alone: a case where the glue-up is cheaper alone but dearer in the whole purchase (or the reverse).
- Order with an existing glue-up in the same material: decided in parts order, the earlier's pick held.
- End-grain stand-ins, edging and thin pieces never gain options.
- Identity fixtures: every Buying and cut-list hash stays, unless a diff shows a priced planed part that is now strictly cheaper
  glued; any such change is diffed and justified before a re-capture.
- Mutations: drop the strictly-cheaper guard, the both-priced guard, the `below t` bound (B creeps in), the stand-in exclusion.
- Speed: the first half's perf guard still holds; add a case of many planed priced parts and measure.

## Left to the builder

How `gluePlan` is asked for thicknesses below `t` (a bound argument, or a shared per-thickness helper), and how the board default
is represented in `glued` (its `texts` gives the planing note or nothing). Measure the cost on the identity fixture as the first
half did.

## Records on shipping

fu 558: second half DEPLOYED; the glue-ups spec §3 gains an amendment line; `docs/module-map.md`'s `purchase.ts` line; copy review
of the new note's words (a follow-up, unless approved with this design).

## Addendum 2026-12-14: the joint switch (final review I2; the user: "add the joint switch to this branch")

**Why:** the price loop decides one glued part at a time with the others held, so identical parts sharing a board never move:
two 3/4" × 10" × 36" shelves (S 3/4" × 7-1/4" $10, B 1" × 11-1/4" $30) stay planed at $30 though gluing both is $20, and adding a
second shelf flips the first back from glued. The first half has the same limit (two equal tops: $90 kept, $75 together).

**Design (Claude's calls, recorded):**
1. After the one-at-a-time pass, ONE joint pass over the material's thicknesses, thinnest first. At thickness `u`, every glued
   entry that offers a pick at `u` (its default or one of its `others`) and is not already at `u` moves to that pick together; the
   material's whole purchase is priced once; the move is kept only when both totals are priced and it is strictly cheaper (by more
   than `EPS`), else every member goes back. The next `u` starts from the state the last one left.
2. It applies to EVERY glued entry the loop decides (too-wide glue-ups, laminations, scarfs and the planed parts of this spec), not
   only this spec's: the limit is the same, and one rule for all reads as one rule. The first half's test that pinned the limit
   ("one at a time: two equal tops … stay at 3/4" ($90)") changes to the joint result ($75), deliberately.
3. Not tried: subsets of a thickness's members, or a second one-at-a-time pass after the joint pass (one pass each keeps the cost
   bounded: at most one extra pack per thickness).

Anti-goals unchanged: an unpriced purchase on either side moves nothing; unpriced projects are byte for byte as before.
