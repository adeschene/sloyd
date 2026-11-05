# Browser verification: biscuits (fu 769)

**Status: PENDING — not run.** Built on branch `biscuits` (schema 42), not merged; the controller runs this after the final whole-branch
review, and the merge waits for the user's by-eye approval.

Run against the dev server (`npm run dev -- --port 5199`) in the user's own Chrome over the MobaXterm tunnel, driven through
claude-in-chrome with the user watching (spec §12). Setup steps and state reads go through the app's own module instances (import the store
with the `?t=…` URL the app loaded); the actions themselves are clicked in the panel. No paid call is needed. Test projects are LEFT in the
dev profile (the user's 2026-10-17 ruling); never clear the profile. Undo and redo are checked against the document's JSON before and after
the action. Record PASS or FAIL per check, with what was seen; the by-eye items go to the user.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Biscuiting a frame: a 2 1/2" picture frame (frame miters, standing on edge), selected whole; Biscuit the miters, Size Auto, Count Auto. | `4 mitered corners`; the note `Biscuited 4 corners, 1 biscuit each`; one #20 slot per side of each corner (the size the plan measured for 2 1/2": #20 × 1, centred); the project gains a `#20 biscuits` hardware type (pack 100) in the same step. | PENDING |
| 2 | Biscuiting a box: a 12" mitered box of 3/4" stock (12 × 16 outside), selected whole; Biscuit the miters, Size Auto, Count Auto. | `4 mitered corners`; the plan's measured result: #20 × 3 per corner, slid to 5/16" from the nearer face edge, stations 13/16", 4 11/16", 8 5/8" on the first part. A second click on the same corners refuses with `already biscuited`. | PENDING |
| 3 | Display: the slot lines and arcs in the viewport with X-ray (`R`) and one biscuited part selected. | The mouth's rectangle on the miter face and the arc on each of the two walls; no lines across the curved floor; the neighbours faded. | PENDING |
| 4 | Display: a section through a slot (the section tool), then explode to about 0.6. | The cap shows the slot's void as the arc (not a flat box); explode splits the joint, each part keeping its own slots. | PENDING |
| 5 | Display: the cut list and the Hardware row. | Each part's line `N #<size> biscuit slots in the miter at the length <end> end` (the centred frame); the box's slid slots name the fence setting, `3 #20 biscuit slots, 5/16" from the thickness <min|max> side, in the miter at the length <end> end` (ruling R16), and so does each part's diagram note; NO Splines block; the Hardware section lists `#<size> biscuits` with one per joined pair (frame: 4; box: 12) and the holder `Biscuit joints`. | PENDING |
| 6 | Display: Buying (default shop) of the box. | The biscuit type in the Hardware block, bought in packs of 100; no spline blank. | PENDING |
| 7 | Display: the Plans sheet. | A `Biscuit slot #<size>` row in the Plans key and the Plans Hardware table's biscuit row; the slot lines drawn on the views; no fill. | PENDING |
| 8 | Editing: undo once after check 2, then redo. | Undo: JSON equal to the pre-state, with no `miterSlots` key on any part and no `#20 biscuits` type; redo restores both. One step each way. | PENDING |
| 9 | Hardware dialog: open Materials & prices, the Hardware section, with a biscuit type. | The marked row shows `Counted from the biscuit joints`; deleting it is refused (`Used by N — remove it from them first.`) while any biscuit slot of its size exists, joined or not (ruling R17); Save with no edits keeps the marker (the document JSON's type still has `biscuit`). | PENDING |
| 10 | Properties: select one biscuited part. | The Miter slots list shows `#<size> biscuit slot, … in the miter at the length <end> end` as a read-only row with Remove (a box part's slid slot adds `, 5/16" from the thickness <min|max> side` after the station, ruling R16); Remove drops that slot and its pair no longer counts. | PENDING |
| 11 | Refusals both ways: Spline the miters, Key the miters and Dowel the miters on the biscuited frame. | Each refuses with the biscuit words (`… is already biscuited; remove its biscuit slots first`). | PENDING |
| 12 | Editing: on the biscuited frame, resize one rail's width so a slot no longer fits. | The resize is NOT refused; the slot's fault is KEPT and noted: a `slot-fault` in the design checks naming a biscuit slot, ` — check: …` on Properties' row. | PENDING |

**By eye (the user's):**
- The edge-on arc: on the Plans sheet (and a drawing) a biscuit slot whose arc plane is edge-on to the view is drawn as ONE segment, not a
  thick doubled line (`arcOutline`, ledger Task 4). PENDING.
- A faulted biscuit's edge-on segments (check 12's part on Plans): the faulted convention draws about ten collinear hidden segments edge-on;
  confirm it does not read as clutter. PENDING.
- The arc's look in the viewport (X-ray) and the section cap, on real hardware (26a). PENDING.
- The slot's place across the miter face (slid versus centred) reads right at the bench on the 3/4" box. PENDING.
