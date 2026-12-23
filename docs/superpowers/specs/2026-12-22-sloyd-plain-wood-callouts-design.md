# Plain wood in the Plans callouts (fu 652)

**Shipped:** merged in `473de1f7` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

An uneven corner (fu 485) leaves the taller part plain past the joint. The Plans sheet draws it and the cut list names it by the part's own edges; the callout said
nothing. The user asked for the backlog; design choices below are Claude's.

- **W1.** The callout ends with it: `Through dovetails, 4 tails, 1:8, 1" plain above`; box joints the same.
- **W2.** It is named by the way it faces in the drawing, not by the part's edges (`at its width max edge`): `above`, `below`, `at the left`, `at the right`,
  `at the front`, `at the back`; above before below, left before right, front before back. Off the drawing's axes: `at one edge`, the smaller first.
- **W3.** It is said of the CORNER, so on both its parts: one joint keeps one letter. The parts are paired by the joints' own pairings (`storedCorners`,
  `fingerCorners`), never by nearness; an unpaired end says only what it stores itself.
  A box corner speaks only where both callouts print the corner's reading: read alone, the taller part may count its plain wood as an odd finger, and
  a line saying both would name one piece of wood twice.
- **W4.** Corners with different plain wood are different lines, so different letters. That is right: they are laid out differently.
- **W5.** A faulted dovetail's plain wood is never named, on either part; a sound taller part whose partner is faulted still names its own (true, and the fault's words part
  the letters already). Even corners read byte for byte as before. View only: nothing stored, no schema change.
- One home: `src/document/plainWood.ts`.
