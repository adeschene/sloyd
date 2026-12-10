# Browser verification: follow-ups 2026-12-10c (fu 676, 708, 677, 678)

2026-12-10, on the dev server (`localhost:5199`) in the user's own Chrome over the MobaXterm tunnel, Claude driving via
claude-in-chrome, branch `followups-2026-12-10c` (fu 677 at `05f4a7d7`, the set-back fix at `dd6e42cb`). One NEW project, "fu
676/677/678 check: dowelled table", left in place (dev rule): four 1-1/2" × 28" upright legs (the `linkedTableDocument(false)` layout)
set up through the store (`replaceDocument`, the app's own `?t=` store URL). The actions were real clicks in the panels and dialogs;
results were read from the store and the page. Schema 52 confirmed on the page (`CURRENT_VERSION`, the document's `version`).

## fu 676: Set back (front legs, Dowels)

- Set back `1"`, **Add apron**: first showed `Front left doesn't reach that height.` (the frame's stretcher sentence) — WRONG CAUSE: a 1"
  set back takes a 3/4" apron past the 1-1/2" leg's inside face. FIXED in `dd6e42cb` (`APRON_SET_BACK_OFF_LEGS`, its own test). After
  the fix the panel shows `That set back takes the apron off the legs — set it back less.` PASS.
- Set back `3/8"`, **Add apron**: the apron at z **7.5** (centred is 7.875; 3/8" back toward the middle, flush with the legs' inside
  faces). PASS.

## fu 677: dowels as hardware

- The same Add made the hardware type `3/8" dowels`, pack 100, no price, `dowel: 0.375`, in the same edit (one type).
- Cut list → Hardware: `3/8" dowels 4 · Dowel joints: 4`; Buying: `3/8" dowels: 4, buy 1 pack of 100 · no price`. PASS.
- Materials & prices: the type's row shows `Counted from the dowel joints`. Closed with Cancel. PASS.
- The tenon apron below added no dowel type and left the count at 4. PASS.

## fu 678: the Plans key

- Plans: `A Dowel joint, 2 holes 3/8" dia × 1/2" deep (2×)` (the legs), `B Dowel joint, 2 holes 3/8" dia × 1" deep (2×)` (the apron's
  ends); the elevations carry the A and B callouts. No console errors. PASS.

## fu 708: shoulders (back legs, Mortise and tenon)

- Top shoulder `3/4"`, Bottom shoulder `1/2"`, **Add apron**: `Apron (1)`'s two tenons are **1-3/4"** wide (3" − 3/4" − 1/2"), inset
  **1/2"** from the width min side (the bottom edge). PASS.

Not checked in the browser: fu 696 and fu 660 (planner behaviour with no new UI; covered by their unit tests). Paid runs used: 0.
