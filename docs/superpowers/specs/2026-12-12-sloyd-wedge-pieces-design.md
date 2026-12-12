# Wedges as cut-list pieces (fu 751) — design

Status: APPROVED 2026-12-12 (the user: "Go with the worked-out wedges, no schema change", then "yes, write the design doc and
plan"). Short design (a small change). No schema change; rollback free.

## Why

A wedged through tenon's bench line ends `— make 2 wedges per tenon`, and that is all the cut list says: no size, no row, not in
Buying, not weighed (through-tenons spec §10 item 9 accepted that cost). The woodworker wants a blank they can rip at the bench,
like every other shop-made joint piece (splines, keys, loose tenons) already gets.

## Goals, non-goals, anti-goals

- **Goal:** a **Wedges** block in the cut list, a row per exact size, each wedge a piece Buying packs and the weight counts.
- **Non-goals (one new follow-up, ask first):** a picked (contrasting) wedge wood, a typed fat end. Both need stored fields
  (a schema bump); v1 derives everything.
- **Non-goals:** wedges drawn in the viewport, section caps or Plans; a Plans callout; Labels-sheet stickers.
- **Anti-goals:** a stored wedge count, size or any wedge product (inv 55's spirit: derived, never stored); renumbering a
  part row; changing any document without a wedged tenon (byte for byte the same cut list, Buying and weight).

## Approaches

1. **Derived block, the Keys pattern (PICKED).** `cutlist.ts` builds `CutList.wedges` from the document as `keysOf` /
   `looseTenonsOf` do; Buying and weight read it through the paths keys already use. No schema change.
2. **Typed on the tenon** (`wedgeMaterial`, `wedgeThick` on `RectTenon`, schema 56): contrasting wedges, but rollback past it
   refuses projects. Declined for v1 by the user; recorded as the new follow-up.
3. A wedge as a real document part: rejected; it would be stored, selectable, and drift from its tenon.

## The design

- **Which tenons:** every BUILT wedged rect tenon (`builtRectTenons`: the tenons whose kerfs are drawn; a faulted tenon has no
  kerfs and gets no wedges) of every flat part, hidden parts and every Definition copy included (inv 43, as keys). Seated or not:
  the existing bench line says "make n wedges" regardless. *Claude's call.*
- **Per tenon, `wedges` pieces, each the BLANK:**
  - length `ceilToGrid(wedgeDepth + 1/2", units)` (a drive-and-trim allowance, rounded UP: never short; `keyOf`'s rule);
  - width the tenon's `thickness` (the wedge spans the kerf across the tenon), exact;
  - thickness (the fat end) `max(3 × wedgeKerf, 3/16")`; *Claude's call* (the user did not size it otherwise; the rule is one
    named constant pair, easy to retune);
  - grain along its length (`grain: 'length'`); material the tenon part's own.
- **Rows:** collapsed EXACTLY by (material, length, width, thickness) (inv 18); sorted by material label, then size descending
  (as keys); numbered after the Loose tenons block's rows (one series); piece ids tagged `#wedge:<row>.<i>`; absent key on a
  document with no wedged tenon.
- **Row line (draft, copy review):** `4 × 1-1/4" × 3/4" × 3/16", Oak, cut to a wedge, trim flush` (length × width × fat end,
  each rounded UP to the display tick, as keys print). Piece name `Wedges, row N`. All strings in a text home with the
  `→ units` edge (`rectTenonText.ts` or a new `wedgeText.ts`: the builder's call, recorded in `docs/module-map.md`).
- **Buying:** wedge pieces join the material's thin pieces exactly as keys do (fu 786: resawn from the material's own lumber;
  the folded line names `the 3/16" wedges`; their own nesting per thickness; a planing note naming the row).
- **Weight (inv 63, `weight.ts` the one home):** the bodies already carve the kerfs, so the part's wood lacks the kerf volume.
  The wedge puts it back: per built wedged tenon, `wedges × wedgeKerf × wedgeDepth × thickness` added at the part's density
  (the model's kerf, not the tapered blank; the spread squeezes the rest). Through `jointFills`, gated on a wedged tenon being
  present, as an EMPTY fill of NEGATIVE volume (`material: null`): every fills reader takes `-pounds(volume, own)` for an empty
  fill, so the negative volume adds the wood back at the part's density in `fillDelta` and `weightByMaterial` alike (a flag only
  `fillDelta` knew would be subtracted a second time by `weightByMaterial`). This supersedes the through-tenons spec's §10 item 9
  for weight: a wedged part now weighs what its unwedged twin does (`weight.test.ts`' wedge test changes).
- **The tenon's bench line keeps** `— make n wedges per tenon` (it says which tenon they go to). *Claude's call.*

## Checks

- Unit (TDD): the block's rows, grouping, numbering after loose tenons, ids, the rounding (never short, metric too), the fat
  end's floor, a faulted tenon contributing nothing, Definition copies counted; Buying folds and packs them; weight rises by
  exactly the kerf volume × density and a wedge-free document is unchanged. Mutate the tests that rest on an ordering or a
  floor.
- Browser (dev server, the user's Chrome): a trestle with two wedged through stretchers; the Wedges block, Buying, weight.

## Left to the builder

The text home; the fill's type shape; how the CutList panel and Buying render the new block (copy the Keys block).

## Follow-ups to add

- A picked wedge wood and a typed fat end (stored, schema bump; ask first).
- Copy review: the new words (row line, piece name, folded line, planing note).

## Amended (build)

Two controller rulings during the build (2026-12-12, branch `wedge-pieces`); where they differ from the text above, they govern.

- **The fat end is a blank size, rounded UP to the tick** (Task 1's review). The row line already printed the length and width
  through `ceilToTick`; the fat end now goes through it too, and the Buying pieces carry all three ceiled sizes (row identity
  stays exact). A blank never reads, nests or buys short.
- **The fill is the twin's wood, exact** (Task 3's review), replacing the formula `wedges × wedgeKerf × wedgeDepth × thickness`
  in "Weight" above. The fill per part with a built wedged tenon is ONE empty fill of volume
  `-(woodVolume(unwedged(b)) - woodVolume(b))` (`wedges.ts` `unwedged` strips the wedge keys), so a wedged part weighs exactly
  its unwedged twin: right also for round ends, where a kerf cuts only a chord of the stadium, and for any tip or shoulder angle,
  where the formula was not. The rest of the weight paragraph stands (an empty fill of negative volume, every reader linear in
  volume, gated on a wedged tenon, the part's own density, nothing with none). Recorded in inv 63.
