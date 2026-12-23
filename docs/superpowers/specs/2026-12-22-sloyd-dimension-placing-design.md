# Placing a dimension's line: off its points, and which row (fu 616)

**Shipped:** merged in `b61fb998` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Amends `2026-10-31-sloyd-placed-dimensions-design.md` §1 (non-goal "dragging a dimension's row or offset"). Claude's calls, in the
autonomous run; review fu 1221.

**Why.** In the viewport a dimension's line lies on the very edge it measures, so several from one corner cover one another and the wood.
On the sheet the packer picks each row, and the one the maker reads first may land farthest out.

- **P1. Two optional keys on a LENGTH, independent:** `offset` (a world vector, inches) for the viewport, `row` (0 nearest) for the sheet.
  Neither moves the other, nor the value or an anchor (inv 65). An angle has neither.
- **P2. SCHEMA 91.** A 90 build's `validateDimensions` rebuilds an entry without either, silently (the `view` argument of 88). A malformed
  one drops the KEY alone. No step.
- **P3. The offset is read only through `offsetOf`,** which takes out what runs along the dimension. The line stands off; a dashed leg
  runs from each point to it, square to it. `placedDimsDrawn` is the one derivation, so the picker and Save image follow.
- **P4. The drag:** press the dimension ALREADY selected (its value or line) and pull. An unselected one orbits as before. It moves along
  the one of the two directions square to it that the pointer follows (never one within a fifth of edge-on), on the drag grid; the other
  direction keeps what it had (inv 25). One gesture, one undo entry. Escape or a delete ends it where it is, as the gizmo's does.
- **P5. It turns with its parts** (ruling 17's rule): both ends' parts turned alike carry the vector through `axisFrame`, exactly; a half
  turn keeps the axis and flips the side. Otherwise it stays as it was in the world.
- **P6. The row is a preference.** Lines that ask are placed first (the first along wins a row; the next goes one farther out, then in),
  the rest pack round them, an empty row closes up. If honouring them would leave ANY line out, the sheet packs exactly as without them.
- **P7. Controls:** the selected row in Dimensions gains `Row: Auto / Row 1 … 6` and, when the line is off its points, `Put back`.

**Not built, stays open in fu 616:** dragging on the sheet itself. It is a printed page over an inert app: it takes no edits, and undo does
not run while it is open. An angle's arc cannot be pulled out either.
