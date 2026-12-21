# Sloyd — curved recesses (fu 365's blind curved recesses, narrowed)

Date: 2026-12-21. Status: DEPLOYED 2026-12-21, merge `556a142d` (`index-Uypgx0J2.js`), SCHEMA 82. Claude's pick under "Choose another feature-sized follow-up and
build it"; every ruling (R1–R12) is Claude's call under the user's standing "use your best judgement", recorded with its reason.

## 1. The problem

fu 365 left one piece open: "blind curved recesses (their own spec)". A pen tray's well, a finger pull routed into a drawer
front, a recessed grip on a box lid: a slot with round ends routed to a depth from one face, its floor flat. Handholds (fu
1146 (b), deployed today) are that slot cut right through; nothing can stop it short.

## 2. Measured before choosing (master `e396ff28`)

- **The geometry is already there.** `boardBodies` builds a square-span view curve (`CurveSpan.square`: a round tenon's or a
  dovetail's waste) as a blind pocket. A 4" × 1" stadium, 1/4" deep in a 3/4" part, from either face: 71.0559 in³ against the
  exact 71.0537 (the chords), watertight (264 triangles, 0 unmatched), 17–26 ms, drawn with its hidden lines.
- **The span is view-only and five readers skip it** (`curveText`, `holeFaults`' `pieceIntoCurve`, `snapPoints`, `diagram`, the
  cut list's identity): a stored recess cannot carry `span.square`, or it would build and be invisible to every other reader.
- **An older loader drops unknown keys and keeps the curve**: master's `migrateDocument` returns a curve carrying `depth`/`face`
  without them, so an older build would cut a stored recess RIGHT THROUGH the part, and its next autosave writes that back.
- With the view span, a hole bored into the recess floor judges nothing, and the recess offers no snap points (both skip it).

## 3. Rulings

- **R1. Stored form.** `CurveCut.recess?: { face: CutFrom; depth: number }`: the face of `through` it opens on and its depth
  from that face, inches, > 0. Absent: through, byte for byte as before (`curveValues` appends it only when present). Only on a
  handhold form (`handholdFields` non-null) in this round.
- **R2. Schema 82.** The bump exists for the refusal gate (§2, an older build cuts it through). The step adds nothing. The
  loader DROPS a curve whose `recess` is malformed (not an object, a face not min/max, a depth not finite > 0) or sits on any
  form but a handhold's: dropping only the field would cut it through. A recess at or past the part's `through` size is
  well-formed and KEPT, faulted (R5).
- **R3. One view.** `recessView(board, c)` (curves.ts) is THE place a stored recess becomes a span: square walls, `recess:
  true` on the span, lo/hi from the face and depth. `boardBodies`' curve loop, `holeFaults` and `snapPoints` read it.
- **R4. Joint waste vs a recess.** `jointSpan(c)` (a square span NOT marked `recess`) replaces `squareSpan` at the readers that
  skip a joint's waste (holes, snap points); `squareSpan` keeps its meaning (no run-out) everywhere else.
- **R5. Faults.** `curveFaults` gains `too-deep`: a recess whose depth reaches the far face (≥ the `through` size less
  `CURVE_EPS`). Row words: `Goes through the <dim> — reduce the Depth first.`
- **R6. Holes.** A hole meeting the recess's waste (in plan and along `through`, touching is meeting) `runs into the recess`; one
  stopping short of its floor from the other face is clean.
- **R7. Snap points.** The arcs' ends, crowns and centres at the open face; the ends also at the floor.
- **R8. The kind.** `deriveCurveKind` → `recess` (`curveKindWord` "the recess"); no Kind select (as a handhold); no design form
  (Generate/Refine carry it, fu 322).
- **R9. The row.** The Handhold row's `Cut` select: `Right through` / `Recess`; a recess adds a Face select (the two faces of
  `through`, `faceOptionText`) and a `Depth` field; its title is `Recess`. Through ↔ Recess keeps every other number;
  the first Recess takes 1/4" (at most a third of the `through` size) from the max face.
- **R10. The preset.** + Add curve ▸ `Recess` (`A 4" × 1" recess, 1/4" deep in the thickness max face, centred`), the
  Handhold preset's slot with depth min(1/4", thickness / 3); withheld where it faults or meets a hole, profile, band or mortise.
- **R11. Words.** The bench line: `Recess <length> × <width>, <depth> deep in the <face words>, centred … side: rout with a
  <width> straight bit between stops`. Plans key: `Recess, <length> × <width>, <depth> deep`.
- **R12. Edits on the `through` axis.** A mirror along `through` flips `face` (inv 44). A resize keeps the depth from its face
  (a max-face recess follows that face). A stretch along `through` (never the thickness: no part's thickness stretches; so a recess cut through the width or length, in an edge or an end) whose line passes through the recess is refused (the
  curve's `crosses` refusal); otherwise the stored curve is unchanged (it moves with its face or stays). Turns are placement.

- **R13. The part diagram** (found in the browser: it drew a max-face recess hatched in the min face's view, as a through
  opening). The diagram's curve list reads a recess through `recessView`: its span stops at the far face, so the stopped-profile
  rule (`reachesEnd`) opens and draws it in its own face's view only.

## 4. Not this round (residue)

A recess on any other curve form (a blind Arch or notch on a side is a curved rebate; a free-curve pocket); a stretch that
deepens a recess; profiles, bands and mortises judge a recess as if it ran through (conservative: they may refuse a
combination that would fit); a rounded floor (a core-box bit); the part diagram dimensioning the depth; dragging it.
