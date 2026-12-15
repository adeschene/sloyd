# Sloyd: a glue-up's thickness chosen by price (fu 558, first half)

**Date:** 2026-12-14 · **Status:** approved and shipped: merge `38cc115c` (fu 558 first half), DEPLOYED 2026-12-14 (`docs/rounds.md`).

**Origin:** fu 558, "Glue-ups: choosing N, or gluing in place of planing, by price". The user's words: "just closing it out; do the
first half only", then "go with price picking the thickness, fewest strips". Builds on the glue-ups spec
(`2026-10-29-sloyd-glue-ups-design.md`, §4 as amended by fu 564) and `document/purchase.ts` (`gluePlan`, `byThePiece`).

## Intent

A part too wide for every listed board is bought as a glue-up. Today the thickness that needs the FEWEST strips wins (fu 564), and
price plays no part. So a glue-up can be planed from thicker, dearer stock when the part's own thickness would do for less. The
band-free identity fixture's `Top` shows it: 3 strips of 3/4" cost $45, 2 strips planed from 1-1/2" cost $48, and Buying buys the
$48 plan. With this change, when every board in play has a price, price picks the thickness.

## Goals, non-goals, anti-goals

**Goal:** for a glued part, each thickness that can supply it (the same qualifying thicknesses as today) offers ONE plan: the fewest
strips that fit at that thickness, up to `GLUE_MAX_STRIPS` (24), exactly as `gluePlan` counts them now. Among those plans, the one
whose material purchase costs strictly less wins.

**Non-goals**
- The strip count within a thickness. It stays the fewest that fit (the user's choice of option A over B and C). More, narrower
  strips are never chosen for price.
- Gluing up a part that fits on one board today (fu 558's second half; not taken, fu 558 closes with it recorded).
- Board-foot materials and sheet goods (they have no glue-ups). The note text, the strip sizes, the allowances, the cap and its
  refusal: all unchanged.

**Anti-goals**
- **Any change where price cannot decide.** When a candidate's purchase has an unpriced board, it cannot beat today's choice, and
  when today's choice is unpriced, nothing replaces it. A project with no priced by-the-piece stock (the default pine list) buys byte
  for byte what it buys now.
- Any change for a project with no glue-up, or with a glue-up that has only one qualifying thickness.
- Pricing a glue-up on its own. Strips share boards with other parts, so a candidate is judged by the whole material's purchase.

## Approaches (chosen in conversation)

- **A. Price picks the thickness; the fewest strips at each thickness (CHOSEN by the user).** Fixes the known case and keeps fu 564's
  "no 16 strips of 1×2" ruling within each thickness.
- B. Price picks thickness and strip count (any count up to 24; a tie to fewer strips). Declined: on priced stock, narrow boards are
  usually cheaper per inch, so it would bring back the many-strip glue-ups fu 564 stopped.
- C. As B, limited to two strips beyond the fewest. Declined: the "+2" is an invented rule.

## Design

1. **Candidates.** `gluePlan` keeps its loop over qualifying thicknesses and its per-thickness strip count, but reports every
   thickness whose count is within the cap, not only the winner. Its default (today's answer: fewest strips, a tie to the thinner)
   stays first. `too long` and `too many` are unchanged.
2. **Choice, in `byThePiece`.** Glued parts are decided one at a time, in the parts' order (the order their notes print). For a part
   with more than one candidate, every other glued part is held at its current choice (earlier parts at their decided choice, later
   ones at their default), the material's whole purchase is priced once per candidate (the same packing, price-plan search and
   swap-down as today), and a candidate replaces the default only if both totals are priced and it is strictly cheaper (by more than
   `EPS`). Among several cheaper candidates, the cheapest wins; a tie keeps the earlier (the default, then thinner).
3. **What prints** follows the choice with the existing code: the glue-up note (its strip count and strip size are the chosen
   thickness's), the planing note (said only when the chosen thickness reads thicker than the part), the strips on the layouts, the
   buy line, the swap-down note and the total.
4. **The ONE home** is `purchase.ts`; nothing is stored, no schema change, no shop setting, no UI.

## What it costs

- A glued part with k qualifying thicknesses adds k−1 extra packs of its material, and only when prices are set. Glued parts are
  rare and k is the number of listed thicknesses (a handful), so the cost is small; the builder measures it on the identity fixture.
- Rollback: free (no schema change); an older build buys the fewest-strips plan again.

## Testing (hand-derived, each mutated red)

- The identity fixture's `by the piece` Buying hash is re-captured once, after diffing: only the Top's note (3 strips of 3/4"), its
  planing note (gone), its strips' boards, the buy line and the total ($48 → $45) may change. The other three hashes and every
  cut-list hash stay.
- A priced case where the thicker plan is cheaper keeps it (price is not "prefer thinner").
- A tie in price keeps the default.
- An unpriced size in either plan's purchase keeps the default; the default pine list (unpriced) is unchanged.
- Strips sharing boards with other parts: a case where the candidate is dearer on its own but cheaper in the whole purchase (or the
  reverse) is judged by the whole purchase.
- Two glued parts in one material: the second is judged with the first's decided choice.
- Mutations: drop the strictly-cheaper guard, drop the both-priced guard, price the part alone, sort candidates thick-first.

## Left to the builder

How `gluePlan` returns its candidates (a list, the default first), how the material's purchase is re-run per candidate (refactor
the packing out of `byThePiece` into a function it can call), and whether to re-pack only the thickness groups a candidate touches
(the result must equal a whole re-pack).

## Records on shipping

fu 558: first half DEPLOYED, second half recorded as not taken (the user's "first half only"); the glue-ups spec §4's amended block
gains a line; `docs/module-map.md`'s `purchase.ts` line; copy review: none (no new words).
