# Joint inserts on a section (fu 796, 805, 838)

**Shipped:** merged in `cee3e98f` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Splines, keys and biscuits were left as voids where a section cuts them (through splines C12: "the cap fill is a follow-up"). Decisions are Claude's,
under the autonomous backlog run (the user, 2026-12-21); the look review is fu 1200.

## Rules
- **R1. What fills.** Every JOINED insert: splines (through and stopped), keys, biscuits (miter and face), and loose tenons (Dominos), which had the
  same void by the same ruling. A slot with no partner, or a faulted one, is in no joint and stays a void.
- **R2. The caps are untouched.** `sectionCaps`' pieces, outline, cache and snap points are byte for byte as before: an insert depends on the partner
  part, so it never enters a per-part cap. `insertCaps.ts` is the ONE home: `jointInserts(doc)` (part-local halves, once per document object, empty
  without a flatten when no part has a candidate) and `insertCaps(board, halves, section, offset)` (world inches, where the part is drawn).
- **R3. The solid is what the cap cut away**: the drawn halves (`throughSplineHalves`, `keyHalves`, `looseTenonHalves`), a stopped slot's prism, a
  biscuit slot's DRAWN lens (inv 68, 70). A loose tenon leaves its floor clearance.
- **R4. The cut** is the hull of the vertices on the plane and the crossings between the two sides, null when nothing is on the kept side.
- **R5. Viewport.** In the insert's own wood at the cap's shade, faded with its part, casting (nothing lies under it), clicked as its part. A biscuit has
  no material in the document: one display colour, in `BoardMesh` only. Worked out only while a section is on.
- **R6. Plans.** One entry per insert, its two halves together, so no line is drawn where they meet. A flat tone, not a hatch: a 1/8" spline is about
  one unit wide at sheet scale and the hatches' gaps are 4 and 8, so no hatch line landed in it (seen on screen). Painted after the lines beyond, which
  the void would show, and before the caps' heavy outlines.
- **R7. Under a drag** (a new document each pointer move): the splines are recognised once per build, and the viewport's fills are keyed on
  `insertsSignature` (as fu 814 did the halves), so moving an unrelated part rebuilds none. Measured: 0.6–2.3 ms a frame, only while a section is on
  (`insertsPerf.test.ts`).
- No schema change.

## Found while building
- The hull lost a corner on a leaning part: an edge along y whose ends differ in x by 1e-15 was walked out of order. The points go on a 1e-9 grid.
- A plane flush with a slot's wall: the cap keeps its wood there (`minusPrism` separates), so the insert is drawn over it from its own side only.

## Tests
`insertCaps.test.ts`: cap area + insert area = the cap of the same part with no slots, over eight documents, three axes, both flips, turned, re-postured,
swung, leaning and exploded; the flush wall; the pair's missing middle line. `PlansSheet.test.tsx`: the paint order.

Mutants: 14, 12 red at first; the two that lived (the plane's tolerance, the paper under the tone) each got a test and are red.

## Residue (fu 1199)
Dowels and pins stay voids; a biscuit fills its whole slot; a loose tenon's end has no line of its own in the viewport.
