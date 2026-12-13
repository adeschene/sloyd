# Drawbore pegs as cut-list pieces (fu 1057) — design

Status: APPROVED 2026-12-13 (the user: "Approved, go ahead with the plan"). The user picked fu 1057 from four candidates, then "Go with derived only".
Short design (a small change). No schema change; rollback free.

## Why

A drawbored joint is drawn with its bores and its line says `drawbored 1/16"`, but nothing says to make the pegs: no count, no
size, no wood, nothing in Buying. The woodworker wants a blank to rive or rip at the bench, the way wedges, splines, keys and loose
tenons already get one.

## Goals, non-goals, anti-goals

- **Goal:** a **Pegs** block in the cut list, a row per exact blank, each peg a piece Buying packs.
- **Non-goal (new follow-up, ask first):** a picked peg wood (`Peg wood` on the Drawbore pin block). It needs a stored field, so a
  schema bump; v1 derives everything (the user's ruling, as fu 751 shipped before fu 1053).
- **Non-goals:** pegs drawn in the viewport, section caps or Plans; a Plans callout; Labels-sheet stickers; bought dowel stock as
  hardware.
- **Anti-goals:** a stored peg count, size or any peg product (inv 55's spirit); renumbering an existing row; changing any document
  without a drawbored joint (byte for byte the same cut list and Buying); changing any weight.

## Approaches

1. **Derived block, the Wedges pattern (PICKED).** A `pegs.ts` home derives every peg from the seated joints; `cutlist.ts` builds
   `CutList.pegs` after the Wedges block; Buying reads it through the thin-piece path wedges and keys use. No schema change.
2. **Derived plus a picked wood** (`Mortise.pegMaterial`, schema 60): contrasting pegs, but rollback past it refuses projects.
   Declined for v1 by the user; recorded as the new follow-up.
3. Pegs as hardware (counted in `hardware.ts`, like dowels): rejected; a drawbore peg is shop-made from the project's wood, and the
   hardware table has no wood.

## The design

- **Gate:** only when some board has a mortise with `pinDiameter` (one cheap scan) does the block run `mortiseJoints` and
  `drawbore`; `cutlist.ts` computes neither today, so a pin-free document pays nothing and stays byte for byte the same.
- **Which joints:** every joint of `mortiseJoints(flat)` (seated, world order; hidden parts and every Definition copy count, inv 43)
  whose `drawbore(...)` state is `drawbored`. A `misaligned` or `half` joint already carries its warning in its line and gets no peg.
  *Claude's call.*
- **How many:** one peg per BORE of the mortise's pin, so a pair (`pinSpacing`, fu 1063) gives two. This answers fu 666's fraction
  question: a peg crosses two parts' bores and is counted once, from the joint, never per part.
- **Each peg's BLANK** (one named constant each, easy to retune; *Claude's calls*):
  - length: that bore's own length through the mortised part (each of `mortisePinHoles(b, m)`'s `depth`: probed 2026-12-13 on a
    1-1/2" leg, 1.5 right through, `pinDepth` on a stopped pin (fu 1058), the same for both bores of a staggered pair), plus `PEG_DRIVE = 1"` (a tapered lead end to start the draw, plus a proud end to trim flush), rounded
    UP to the document's grid (`ceilToGrid`: never short);
  - section: square, side `pinDiameter + PEG_OVER` with `PEG_OVER = 1/16"` (riven or ripped oversize, then driven through a
    dowel plate to the bore's size);
  - grain along its length; material the MORTISED part's own (the peg shows on its face). A wedge takes the tenon part's.
    Known limit, as the wedges' was before fu 1053: a mortised part of a sheet good makes pegs of that sheet; the picked-wood
    follow-up addresses it.
- **Rows:** collapsed EXACTLY by (material, length, section) (inv 18); sorted by material label, then size descending (as wedges);
  numbered after the Wedges block's rows (one series); piece ids tagged `#peg:<row>.<i>`; the `pegs` key absent on a document with
  no drawbored joint. Every printed size and every Buying piece is ceiled to the display tick (`ceilToTick`, wedges' Amended (build)
  rule); the row keeps the exact sizes.
- **Row line (draft, for the copy review):** `4 × 2-1/2" × 5/16" × 5/16", Oak, plated to a 1/4" peg, point one end`. Piece name
  `Pegs, row N`. All strings in a text home with the `→ units` edge (a new `pegText.ts`, beside `wedgeText.ts`).
- **Buying:** pegs join the material's thin pieces exactly as wedges do (resawn from the material's own lumber; the folded line
  names `the 5/16" pegs`; their own nesting per thickness; a planing note naming the row).
- **Weight: no change.** Holes never enter bodies (inv 50), so the bore and its peg cancel, as a dowel's do (drawbore pins spec §4).
  `weight.ts` is untouched, and the cut list's `pounds`/`weight` sum only the part groups (`cutlist.ts`), never a block's pieces;
  a test pins that a drawbored document's weight is unchanged.
- **Readers of the block** (every reader of `CutList.wedges` today, grepped 2026-12-13): `cutlist.ts` (build, id tag
  `isPegPiece`), `purchase.ts` (`thinPiece`, the planing note), `CutList.tsx` (the board-number map the diagrams label with, and
  the block's section). The Plans sheet and Labels carry no wedges and get no pegs (non-goal).
- **The joint's line keeps** `drawbored <draw>`.

## Checks

- Unit (TDD): the rows, grouping, numbering after wedges (and after loose tenons with no wedges), ids, rounding (never short,
  metric too), a through pin, a stopped pin and a staggered pair's two lengths, a pair counting two, `misaligned` and `half` joints
  contributing nothing, Definition copies and hidden parts counted; Buying folds and packs them; a peg-free document's cut list and
  Buying unchanged; weight unchanged. Mutate the tests that rest on a count, an ordering or a rounding.
- Browser (dev server, the user's Chrome): the stool or table with drawbored aprons (one pair, one stopped); the Pegs block and
  Buying.

## Left to the builder

The plumbing into `CutList`; how the CutList panel and Buying render the new block (copy the Wedges block).

## Follow-ups to add

- A picked peg wood (stored, schema bump; ask first).
- Copy review: the new words (row line, piece name, folded line, planing note).

*Outcome: built and merged as `46231dd4`, DEPLOYED 2026-12-13 (`index-B3QaJfZ0.js`, schema 59 unchanged); browser check 6/6 PASS. Copy review fu 1068 (merge `d9172b69`) then changed the row's `plated to a <D> peg` to `drive through a <D> dowel plate`, and the planing note to `split or rip the pegs square, the grain running straight along their length`. The metric `6 mm` for a 1/4" pin stands. Left: fu 1067, 1069.*
