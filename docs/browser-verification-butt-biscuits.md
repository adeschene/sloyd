# Browser verification: butt, edge and T biscuits (fu 832)

**Status: PENDING, not run.** Built on branch `butt-biscuits` (schema 43), not merged. The controller runs this after the final
whole-branch review. The merge waits for the user's by-eye approval.

**How it runs:**
- **Where:** the dev server (`npm run dev -- --port 5199`) in the user's own Chrome over the MobaXterm tunnel, driven through
  claude-in-chrome, with the user watching (spec §14).
- **Setup and state reads** go through the app's own module instances (import the store with the `?t=…` URL the app loaded). The
  actions themselves are clicked in the panel. No paid call is needed.
- **Test projects** are LEFT in the dev profile (the user's 2026-10-17 ruling). Never clear the profile.
- **Undo and redo** are checked against the document's JSON before and after the action.
- **Recording:** PASS or FAIL per check, with what was seen. The by-eye items go to the user.

**Expected values** are the plan's measured Auto table (`docs/superpowers/plans/2026-11-06-sloyd-butt-biscuits.md`, "Measured Auto
values").

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | **A carcase, Auto.** 3/4" sides 11 1/4" × 30" under a top and over a bottom, 36" wide, plus a 1/2" divider and a 3/4" shelf from Left to the divider. Select all, then Biscuit the joints with Size and Count on Auto. | The section reads `N butt joints`. Each side into the top and bottom gets #20 × 2 (stops 1/8", stations 1 9/16" and 7 1/16"). The divider's ends get #20. The shelf gets #20 into Left and #10 into the divider (the 1/2" part receives). The note `Biscuited N joints` names both sizes. The project gains `#20 biscuits` and `#10 biscuits` (pack 100) in the same step. | PENDING |
| 2 | **A glued-up top.** Three 3/4" × 6" × 30" boards edge to edge, the middle one 2" over. Biscuit the joints on Auto. | Two edge ↔ edge joints, #20 × 3 each over the 28" run. The mouths coincide on both boards. | PENDING |
| 3 | **A face frame.** A 3" rail into a 1 1/2" stile, then a 2" rail. Stiles 3/4" × 1 1/2" on the sides' front edges. A 1/2" back on the back edges. | The 3" rail gets #20 × 1. The 2" rail is SKIPPED and named (`too narrow for a #0 biscuit`). The stiles get #20 × 4 on each side's edge. The back is not offered. | PENDING |
| 4 | **Skips and refusals.** Biscuit the joints again on check 1's carcase. Then add a new shelf and biscuit the selection. Then try a selection with a leaning part. | Run again: every joint skipped as `already biscuited`, nothing written. The new shelf: only its joints are cut, the old ones are named skips, and the count rises by its biscuits only. The leaning part: the action refuses with its sentence and the button is disabled. | PENDING |
| 5 | **Display: lines** (Task 4 list). Select one face-slotted part. | Each face slot shows the mouth rectangle on its face and an arc on each of its two v-walls. No line runs across the curved floor. A faulted slot shows nothing floating in the air (clipped to the stock). | PENDING |
| 6 | **Display: redraw on edit** (Task 4 list). Remove one slot in Properties, then resize the part. | The lines redraw at once each time (the `slotSig` memo key). | PENDING |
| 7 | **Display: X-ray** (`R`) with a biscuited part selected. | The slot lines draw on top, as a miter slot's do. The neighbours are faded. | PENDING |
| 8 | **Display: section** (Task 4 list). A section through a slot (Top or Front), then explode to about 0.6. | The cap shows the lens-shaped notch (an arc, not a box). A part with a bore in the same plane still shows the notch. Explode splits the joint, and each part keeps its slots. | PENDING |
| 9 | **The cut list and the Hardware row.** | Each slotted part's line reads `N #<size> biscuit slots in the <face>, centres … from the <dim> <side> side`. The Hardware section lists `#<size> biscuits` with one per joined pair of BOTH kinds (miter and face) and the holder `Biscuit joints`. | PENDING |
| 10 | **Buying** (default shop). | The biscuit types appear in the Hardware block, bought in packs of 100. | PENDING |
| 11 | **The Plans sheet** (Task 4 list). | The slot letters sit on the mouths. There is ONE `Biscuit slot #N` key row per size, whether a slot is on a mitered end, a butt end or an edge. The Plans Hardware table has the biscuit rows. | PENDING |
| 12 | **Undo and redo** after check 1. Undo once, then redo. | Undo: the JSON equals the pre-state, with no `biscuitSlots` key on any part and neither created type. Redo restores both. One step each way. | PENDING |
| 13 | **Properties.** Select one face-slotted part. | The `Biscuit slots` list shows one read-only row per slot (`#20 biscuit slot in the length min end, its centre … from the width min side`) with Remove. Remove drops that slot, and its pair no longer counts. | PENDING |
| 14 | **Dovetails and box joints** on a face-slotted carcase. Dovetail a top whose side carries a slot set out from the jointed end. | Refused in biscuit words, nothing written. A side biscuited only on its broad face, clear of the joint, still dovetails. | PENDING |

**By eye (the user's):**
- The arcs' look in the viewport (X-ray) and in the section cap, on real hardware (26a). PENDING.
- The slots' place on a carcase side's end and on the top's underside reads right at the bench (centred across, the stations from the
  back). PENDING.
- The Plans sheet with face slots: an edge-on arc drawn as ONE segment (`arcOutline`), and a faulted slot's edge-on segments not
  reading as clutter. PENDING.
