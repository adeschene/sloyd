# Running lines for placed dimensions (fu 623)

**Shipped:** merged in `935c8e96` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

A band of the Plans sheet holds six rows of placed dimensions. Heights all measured from the floor overlap, so each took a row and the seventh was only
named in a note.

- **D1. Only when a band overflows,** and only if fewer lines are then left out. A sheet whose dimensions all had a row is exactly as before.
- **D2. A running line** holds dimensions measured from one place (a shared low end or a shared high end, to 1e-6"). It starts at a circle on
  that place; each value stands inside, against its own end, so it does not read as the space between two ticks. Each member draws only the
  stretch past the one before it.
- **D3. Room:** a member joins the first running line whose last end leaves its label's width and pad; otherwise a second line starts. One alone on its
  line goes back to an ordinary row. The place most lines share is taken first. A running line spans what its longest member spans, so rows never go up.
- **D4. The note:** `Front: dimensions sharing one line are each measured from its circle`.
- **D5. The cap of six stays,** and what still has no row is named as before.
- **Not here:** choosing the style, running lines when there is room, the elevation's own chain and overall dimensions.
- Nothing is stored; no schema change.
