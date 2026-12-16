# Browser verification — a reamed bore's mouth and exit drawn as their exact ellipse on the cut-list diagram (fu 1099 (f))

Branch `diagram-cones-1099f` (no schema change; 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome; modules read through the page's own URLs. No paid calls. One project created with
`storage.createProject(…, { activate: false })`, then opened from the project menu; LEFT in place; the dev profile was not cleared.
Run 2026-12-16 on `0bc63578`: ALL 3 PASS by Claude; the look is for the user's eye.

## Setup

`fu 1099f diagram cones check`:
- **Seat**: 18 × 12 × 1-1/2 Maple, flat; a 1" through socket reamed 6° at 9" / 6" in, `tiltAlong` 0.2, `tiltAcross` 0.15 (a
  compound tilt: the ellipse turned); a 1/4" × 1/4" hole in the underside opens that face's view.
- **A square entering** / **B tilted entering**: 20 × 3 × 3/4 Pine on edge, a 12° frame miter at the length max end, a 3/8"
  bore 2" deep reamed 6° entering through it (B `tiltAlong` 0.1): reamed-entry check's A and B.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | In the page (`buildDiagrams` on the store's document): each reamed hole's face-view ellipse against its true ring (the face ring, the far ring at `reach`, or the mouth ring slid onto the miter) | every ring point on the drawn ellipse; the ellipse's centre off the mark | PASS. Seat mouth rx 0.5155 ry 0.5000 rot −36.9°, offset 0.0068", worst 1.4e-15"; exit rx 0.4319 ry 0.4190, offset 0.0057", worst 2.1e-15"; A rx = ry 0.1708 (was the 3/16" circle R), offset 0.0019", worst 4e-16"; B rx 0.1750 ry 0.1704, offset 0.0029", worst 2e-16" |
| 2 | The cut list on screen, Diagrams "Joinery only" | four ellipse paths drawn (the seat's two, A's, B's), no error | PASS (`path.cutlist-diagram-hole` × 4) |
| 3 | The Seat's two face views zoomed | each ellipse round its centre mark | PASS (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797460999808-33.png`, `…-1797461000491-34.png`); the 0.006" offset is below a screen pixel at any framing the cut list offers, so the shape is judged by the numbers in row 1 |
