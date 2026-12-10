# Browser verification: follow-ups 2026-12-10b (fu 740, 456, 682)

2026-12-10, on the dev server (`localhost:5199`) in the user's own Chrome over the MobaXterm tunnel, Claude driving via
claude-in-chrome, branch `followups-2026-12-10b` at `452fd797`. Documents were set up through the store
(`replaceDocument`, the app's own `?t=` store URL); the actions were real clicks in the panels and dialogs; results were read from the
store. Each check ran in a NEW project, left in place (dev rule).

## fu 740: Remove shortens (project "fu 740 check: Remove shortens")

- `Rail` 20" long; `addRectTenon` at max, 1" → length 21". Clicked **Remove** in Tenons: length **20"**, position `[0,0,0]`
  unchanged, no tenons. PASS.
- `Faulted rail` 21" with a tenon that runs into an end bore (the panel showed `The tenon would run into a hole — move or remove the hole
  first`). Clicked **Remove**: the tenon is gone, length stays **21"**, no refusal or alert. PASS.

## fu 456: a leg moved past its top (project "fu 456 check: a leg moved past its top")

- Stool legs and seat; `boreLegSockets` (sockets bored). `Front right` moved −1-1/2" in x (past the old socket's line).
- With the seat selected, the Holes section showed `Front right's socket no longer follows its leg — Bore leg sockets again.` PASS.
- Clicked **Bore leg sockets**: the seat still has 4 rows; the OLD row's id is kept and `isSocketOf(seat, row, Front right)` is true
  (replaced in place, no second socket); the note is gone. PASS.

## fu 682: Refine keeps dowelled aprons (project "fu 682 check: dowelled rake-0 stool, Refine")

- `rakedStoolDocument(0)` plus four dowelled aprons (`apronPlan`, dowel joint): `dowelJoints` finds 8.
- ONE paid Refine (claude-opus-5-5, ≈ $0.05): "Make the seat 1 inch thick instead of 1-1/2 inches, keeping its top where it is".
  The done view: `0 new issues · 0 already present`; `Kept exactly as is: Front right (leaning, angled holes), …, Apron (dowelled to a
  kept part), Apron (1) (dowelled to a kept part), Apron (2) (dowelled to a kept part), Apron (3) (dowelled to a kept part)`; the seat
  thinned (the model added a `Seat spacer` below it, its own design choice).
- Opened the result: all four aprons present, their stored records equal to the originals field by field (a deep diff found
  nothing; only key order differs), `dowelJoints` still **8**. PASS.

Paid runs used: 1 (of the 10 allowed for this feature).
