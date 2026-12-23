# Sloyd — square corners on cut-outs and pockets (fu 1154 (a) and (d))

**Shipped:** merged in `f1607f08` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Date: 2026-12-21. Status: BUILT on branch `square-corners-1154a`, since merged (above). Claude's pick under "choose a feature-sized task or a
set of related follow-ups to work on, use your best judgement when it comes to questions, and build it"; every ruling below (S1–S10)
is Claude's call under that standing instruction, recorded with its reason. The look and the words are owed to the user.

## 1. The problem

A cut-out or pocket (fu 1150 (c)) is a ROUNDED rectangle: `cutoutFits` refuses a radius of zero. Shop work also wants SQUARE
corners: a chiselled window, a square-cornered inlay pocket, a through mortise-like opening sawn and pared. fu 1154 (a) recorded
it. fu 1154 (d) recorded that the Ends switch forgets a cut-out's radius on the way back from Round (it takes the quarter rule
again); the same row grows the square option, so both are this round.

## 2. Measured before choosing (master `87cb1bc1`, a 16 × 6 × 3/4 part, a 4 × 2 loop centred)

- **Geometry is right already**: a closed four-line loop through the thickness takes exactly 6.000 in³, a 1/4" recessed one
  2.000 in³; watertight (`unmatchedEdges` 0), no fault, 1–4 ms. Winding does not matter (no arcs): either order takes the same.
- **An 84 loader keeps the through one** as an ordinary curve (`Curve cut through the thickness: 0 arcs and 4 lines`).
- **An 84 loader DROPS the recessed one whole** (`validateCurveCuts` keeps `recess` only on a handhold's or a cut-out's form):
  the pocket vanishes with no word, and the next autosave writes the part without it. That is the harm (S8).
- No other kind's reader claims a closed four-line loop (`deriveCurveKind` gives null).

## 3. Rulings

- **S1. The stored form.** A cut-out with `radius` 0 is `[line × 4]` closed, starting at the (along min, across min) corner, the
  first line along `along` (the rounded form's order with the arcs collapsed). ONE writer (`cutoutCurve`, which branches on
  radius 0 and never writes a zero-length arc), ONE reader (`cutoutFields`, which reads this exact form too). No new field, no new
  segment type.
- **S2. The bound.** `cutoutFits`: radius 0, or a radius above zero with every straight side longer than `CURVE_EPS`; length
  and width above `CURVE_EPS` either way. A radius between 0 and `CURVE_EPS` is not a square corner (refused).
- **S3. The row.** The Ends select gains `Square corners` (Round / Rounded corners / Square corners); `Corner radius` is hidden
  for square corners (not a field taking 0: the shape is the choice, and the field keeps its `Must be greater than zero`).
  Reason: the Ends select already chooses the opening's shape; a third option reads plainer than a radius of 0.
- **S4. The switch remembers (fu 1154 (d)).** Leaving Rounded corners (for Round or Square) remembers the radius on the row; coming
  back takes the remembered radius when it still fits, else the quarter rule (a quarter of the shorter side, at most 1/4"). Round
  → Square keeps every number; Square → Round needs the length to exceed the width (the handhold's refusal). The memory is the
  row's, not the document's (nothing stored; a reload forgets it): a stored field would be a schema bump for a convenience.
- **S5. Words.** The bench lines: `Cut-out 4" × 2", square corners, centred …: bore inside the waste, saw to the lines, pare the
  corners square` and `Pocket 4" × 2", 1/4" deep in the thickness max face, square corners, centred …: rout with a straight
  bit, then chop the corners square`. The Plans keys gain `, square corners` (`Cut-out, 4" × 2", square corners`; `Pocket, 4" ×
  2", 1/4" deep, square corners`): the rounded keys are unchanged. The row note: `Square corners. <centre note>`.
- **S6. A round floor needs rounded corners.** `floorBound` is the corner radius, 0 here: any `floor` faults
  (`floor-too-big`, kept, as a loaded file's). The row hides `Floor radius` for a square pocket, and Rounded → Square on a pocket
  with a round floor is refused: `A round floor needs rounded corners — set the Floor radius to 0 first.`
- **S7. No profile round a square opening.** A router's bearing cannot follow a sharp inside corner (it leaves its own radius), so
  a run `around` a square cut-out or pocket is not built: `openingCurve` refuses it and the run faults `square-opening`
  (`the opening it runs round has square corners — a bearing cannot follow them`); the Add item is withheld; the Curves row
  refuses Rounded → Square while a profile runs round it (`The <profile> runs round this opening — remove <it> first.`, the
  existing refusal for a run made faulted).
- **S8. SCHEMA 85.** An 84 build drops a square pocket's whole curve silently (§2), so an 85 file must be refused by an 84 build.
  A through square cut-out alone would not need it (kept, as a plain curve); one bump covers both. No step. Rollback past this
  round refuses projects saved at 85: export first.
- **S9. Everything else** (holes `runs into the cut-out`, snaps, stretch, mirrors, the part diagram, section caps) goes through
  the generic curve machinery as the rounded cut-out does; pinned in `squareCorners.test.ts`, mirrors on all three axes reading
  back.
- **S10. Not this round (residue).** A radius per corner (1154 (c)); an Add-menu preset for a square one (the Ends select is the
  way in); a profile round a square opening with its corners left round (a bearing's radius); Generate/Refine authoring one
  (fu 322).
