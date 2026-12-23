# Sloyd — dimensioned openings on the part diagram (fu 1154 (e), 1150 (f), 1152 (e))

**Shipped:** merged in `9d9d0d8a` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

2026-12-21. Claude's pick under "Choose another feature-sized follow-up and build it"; every ruling below is Claude's call
(the user delegates them: memory "Delegates decisions; record them").

## The problem

A cut-out, a handhold and a pocket (a recess on either form) are drawn on the part diagram as their waste outline, but
located only in words: the bench line says `centred 4" from the left end, 3" from the near edge`. A rectangular cut gets
leaders (edge to cut, its width, its depth); an opening gets none, so laying one out means doing arithmetic from the
centre. fu 1150 (f), 1152 (e) and 1154 (e) are the same gap.

## Rulings

- **D1. Scope: the part diagram only.** Every curve `cutoutFields` or `handholdFields` reads (inv 53: never re-derived from
  the segments), through or a recess, in every view that draws its waste (`view.face === through`, `reachesEnd`).
  Plans' dimensions (`dimensionView`, whole parts across an assembly) are a separate layout problem: residue. A placed
  dimension can already measure to an opening's snap points there.
- **D2. Edge-to-edge runs.** Each opening gets one ROW leader (the view's horizontal) and one COLUMN leader (its vertical),
  each three runs: the near edge to the opening (`before`), the opening's extent (`band`), the opening to the far edge
  (`after`). The runs sum to the part, so the lines are laid out from either edge with a square. The CENTRE stays in the
  bench line (its words are unchanged), which is where the row measures it; not a fourth mark.
- **D3. A pocket's depth stays in words** (its bench line, printed under the figure), as its floor radius does. Built first
  as the row's trailing label (a rectangular cut's way); the browser check found it reading as one number beside the
  far-edge run (`10"  4"  2"  1/4" deep`: "2 1/4"), which a rectangular cut, having no far-edge run, never meets. The
  leaders carry place and size only. A depth drawn inside the pocket is residue.
- **D4. Corner radius and round ends stay in words** (the bench line, the Plans key): the drawn outline shows them.
- **D5. Nothing else moves.** The leaders ride a new optional `DiagramView.openings`, present only on a view that dimensions
  one, and `PartDiagram` appends their leaders AFTER every existing row and column, so a diagram with no opening is byte for
  byte as it was, and an existing cut's leaders keep their rows. Strings are built in `diagram.ts` (inv 19).
- **D6. Only a whole opening is dimensioned.** One whose box does not lie strictly inside the face (a faulted one running
  off it) gets no leaders; its bench line (with its fault) still says where it is.
- **D7. The flip.** Spans are board inches from each dimension's min end, as `DiagramCut`'s; a vUp view's column is flipped
  by `orientColumn` (the ONE home of the vUp flip, fu 215), so the label nearer the drawn bottom names the run drawn there.
- **D8. No schema change.** Nothing is stored; rollback is free.

## Residue (record-only)

Plans dimensions for openings; a centre mark; a dimensioned floor radius or corner radius; openings on the Plans sheet's own
part diagrams if any differ from the cut list's.
