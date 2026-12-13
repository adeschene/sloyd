# Browser verification — drawbore pins (fu 711)

Dev server `localhost:5199`, the user's Chrome (claude-in-chrome), 2026-12-13, branch `drawbore-711`. Project "fu 711 check:
drawbore pins" (new, left in place). Three oak legs, 28 × 1-1/2 × 1-1/2, upright and unlinked. A front tenon apron, 3 × 3/4 with
1" tenons, was added through `addApron` at the panel's other defaults. A side apron at 1" tenons was refused, correctly, because
its mortise would meet the front one in the corner leg (the corner case is unit-tested at the default 5/8" tenons).

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Select the Apron | each seated tenon's row shows a `Drawbore pin` block with `Pin: None` | PASS |
| 2 | Pin → `1/4" (suggested)` on the min-end tenon (the real select) | one undo entry. The tenon stores `pinDiameter 1/4, pinAt 7/16`; the Front left mortise stores `1/4, 1/2, min`; the other joint is untouched (unlinked). The row reads `From the shoulder 1/2"`, `Draw 1/16"`, `Bored from: Thickness face — min side`, `Drawbored 1/16"`. The tenon line gains `bored for a 1/4" pin 7/16" from the shoulder` | PASS (zoomed screenshot) |
| 3 | The derived bores | the apron's `pin:` bore: mouth on the tenon cheek, 1/4" deep, 7/16" from the shoulder. The leg's: from its thickness-min face, right through (1-1/2"), 1/2" in from the mortise mouth | PASS (read from `partGeometry`) |
| 4 | Front view | the pin's mouth draws as a round hole on the leg's front face at the joint | PASS (zoomed screenshot) |
| 5 | X-ray | the tenon shows inside the faded leg with its bore, a hair toward the shoulder from the leg's mouth (the draw) | PASS (zoomed screenshot) |
| 6 | Undo, then Redo (the toolbar) | undo clears both parts; redo restores both | PASS |
| 7 | Reload | the project reopens at version 57 with both pin groups; no console errors or exceptions | PASS |

Not in the browser (unit-tested): the shared-storage closure on a linked table and mirrored users; refusals; carry through
edits and Fit again; the metric defaults.
