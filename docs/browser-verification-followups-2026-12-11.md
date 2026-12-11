# Browser verification — follow-ups 2026-12-11 (fu 780, 781)

Dev server `localhost:5199`, the user's Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome, 2026-12-11,
branch `followups-2026-12-11` at `7662604b`, CURRENT_VERSION 54 (no schema change). Two NEW projects, left in place:
`fu 781 check: edging thickness` (Rail A, a mitered 20 × 2-1/2 × 3/4 rail with a spline slot, edged on its width-max side
with `Slot tape`; Shelf, 30 × 12 × 3/4 with a hand mortise 1" in from its width-min edge, edged there with `Mortise tape`;
Rail B, Rail A's twin edged with `Kept tape` 2.2", which already reaches its slot (`meets`); Rail C, the twin unedged) and
`fu 780 check: slot touching a curve` (Rail C with a notch curve whose waste ends EXACTLY on the slot's box). Fixtures built
from the app's own modules and `replaceDocument`, then named through the store (an edit, so autosaved); the dialog driven by
typing into its fields; results read from the DOM and the app's store module (the `?t=` URL the page loaded).

| # | Feature | What was done | Result |
|---|---|---|---|
| 1 | fu 781, a slot | Materials & prices, `Slot tape` Thickness typed `3/4` (the slot's reach is 0.7071") | PASS: `Rail A: the thicker edging would run into its spline slot — keep the edging thinner or move the slot first.`; Save disabled |
| 2 | fu 781, short of it | `Slot tape` typed `11/16` | PASS: no refusal, Save enabled; after Save, stored 0.6875 and Rail A's slot fault-free |
| 3 | fu 781, a mortise | `Mortise tape` typed `1-1/16` (the mortise starts 1" in) | PASS: `Shelf: the thicker edging would run into its mortise 1 — keep the edging thinner or move the mortise first.`; Save disabled; then `1/2`, saved 0.5, mortise fault-free |
| 4 | fu 781, a kept fault | `Kept tape` typed `2-5/16` (Rail B's slot already `meets`) | PASS: no refusal; saved 2.3125 in the same Save; Rail B still `meets` only |
| 5 | fu 780 | Rail C: `addCurves` with a notch whose side lies ON the slot box's near end; then one 1/64" clear | PASS: the touching notch refused, `This would run into Rail C's spline slot — keep it clear or remove the slot first.`, no curve stored; the clear one accepted |
| 5b | fu 780, on load | The second project (the touching curve stored), Rail C selected; then the Cut list | PASS: Properties and the cut list both read `Spline slot 1/2" × 1/8", 1/4" deep, in the miter at the length max end — check: runs into another cut, hole or joint` |

Console: no errors from the point tracking began (row 5b); earlier rows were not tracked.
