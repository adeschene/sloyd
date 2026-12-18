# Browser verification — pins through round tenons (fu 1099 (d))

Dev server `localhost:5199` (branch `round-pins-1099d`, head `42c368d8`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-17. A NEW project `fu 1099d check: round pins` (+ New project, LEFT on dev), loaded with the app's own
store (`replaceDocument`, the `?t=` module URL). Parts: three post/rung pairs (Post 20 × 2 × 2, a 1" socket 1-1/2" deep in its
length max end; Rung 10 × 2 × 2, a 1" × 1-1/4" tenon at its min end, seated): A plain, B to be drawbored, C reamed 6° (socket and
tenon); and one Leg Shape (16-3/4 × 2 × 2 upright, a 1" × 3/4" top tenon) placed four times, turned 0/90/180/270°, each in an
upright socket of its own 4 × 4 × 1 pad. Pins written through the store's `setRoundPin`.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Pin A (1/4", 1/2", width min), B (draw 1/16", thickness max), C (plain), Leg 0 (3/8", width min) | every call returns null (no refusal) | pass |
| 2 | The four pads after Leg 0's pin | `width min`, `length min`, `width max`, `length max`: each from the same side of its own leg | pass |
| 3 | Rung B's Pin block | Pin `1/4" (suggested)`, In from the face, Draw, Bored from (4 sides, `… face, 2" through`), note `Drawbored 1/16".` | pass |
| 4 | Viewport, Rung B | the pin's mouth on Post B's top face beside the joint; in X-ray the tenon's own bore through its top | pass (look: the user's eye) |
| 5 | Cut list | each pinned part opens a pin view; bench lines `bored across for a 1/4" pin 1/2" in from the face` (posts), `bored for a 1/4" pin 7/16" from the shoulder` (Rung B: 1/2" less the draw), `… 3/8" from the shoulder` (the Leg Shape) | pass |
| 6 | Rung C (reamed) | no Draw field; `Pinned.` | pass |
| 7 | Leg 0 / Leg 2 panels | `Width min face, 4" through` / `Width max face, 4" through`, both `Pinned.` | pass |
| 8 | Leg 2's Bored from → `Length min face` (the panel's select) | all four pads re-pinned, each turned with its leg (`length max`, `width min`, `length min`, `width max`); one undo entry; no alert | pass |
| 9 | Reload; console | the project persists; no console errors | pass |

Screenshots `/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797520960365-62.jpg` (taken mid-load, blank),
`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797520971781-63.png` (the pads' pin mouths). 9/9 PASS. The look is the user's eye.
Noted for the copy review: a socket's line says "bored across" without naming the side it is bored from.

The look, 2026-12-18: the user, by eye on dev (Claude driving their Chrome), "looks right" (recorded in `docs/follow-ups.md`).
