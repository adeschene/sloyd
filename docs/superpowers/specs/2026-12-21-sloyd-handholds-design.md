# Sloyd — handholds (fu 1146 (b), narrowed)

Date: 2026-12-21. Status: DEPLOYED 2026-12-21 (merge `b3fb849f`, `index-CAY0qZkS.js`, no schema change). Claude's pick under "Choose another feature-sized follow-up
and build it"; every ruling below (H1–H10) is Claude's call under the user's standing "use your best judgement", recorded
with its reason. The look and the words are owed to the user.

## 1. The problem

A tote's ends, a step stool's sides and a box's ends carry a HANDHOLD: a slot with round ends cut right through the part,
bored at each end and sawn between. Sloyd's curves are all on a side (an Arch, a notch, a Bow, a corner, a Free curve);
fu 1146 (b) recorded "a free curve not on a side: an inner cut-out" as residue. A stored curve's outline is any closed path,
so an inner loop is storable today, but nothing writes one, its row is the bench line and Remove only, and its words are
`Curve cut through the thickness: 2 arcs and 2 lines`.

## 2. Measured before choosing (master `8175c7cd`, a 4" × 1" stadium centred on a 16 × 6 × 3/4 end)

- **Geometry is right**: no fault, watertight (`unmatchedEdges`), volume 68.4177 in³ against the exact 68.4110 (the arcs'
  chords, within `CURVE_TOLERANCE`). Mirrored along each dimension: the same volume, watertight, no fault.
- **The winding matters and fails silently**: with its arcs bowing `left` the same four segments build a rectangle with two
  half-round bites, about 1.16 in³ off, with no fault. So the writer is ONE function and an independent volume test pins it.
- **The loader keeps it** (`migrateDocument` round trip: the curve survives `validateCurveCuts`, `outlineDropped`, caps), so
  an older build reads a handhold as a plain `Curve cut`: no schema change, rollback free.
- **The outer edge is untouched**: a Roundover all round and a band on the width min side judge exactly as without it.
- **Holes**: a bore into the opening, or breaking into it, is `breaks-out` into `a curve cut` (the kind word is missing); one
  clear of it is clean.
- **Sections, snap points, drawings** take the loop (a section through the opening has more cap pieces; 16 more snap points;
  the iso drawing draws it). The look is checked in a browser.
- **A 1/16" wall** to the edge is accepted (no minimum-wall rule exists): residue.

## 3. Rulings

- **H1. The stored form.** `[line, arc, line, arc]` closed, through `through`, in the curve's stored (u, v) with its flags: the
  two straight sides run along `along`, the arcs are half circles of radius width / 2 bowing OUTWARD (`right` of travel
  when `along` is u, `left` when it is v: the swapped coordinates reverse the winding). ONE writer `handholdCurve`, ONE reader
  `handholdFields` (the exact form within `CURVE_EPS`, else null). No new segment type and no new field: an ordinary curve.
- **H2. Fields.** `through`, `along` (the in-face dimension its length runs along), `from` (the end of `along` its centre is
  measured from), `side` (the side of the other in-face dimension its centre is measured from), `at` (centre from `from`'s end),
  `inset` (centre from `side`), `length` (overall, end to end), `width`. Length > width > 0 (a length equal to the width is a
  round hole: a through hole row already makes one). The end radius is width / 2, derived, never stored.
- **H3. A new kind, no Kind select.** `CurveKind` gains `handhold` (`deriveCurveKind`, `curveKindWord` "the handhold"). It is
  not a Kind select option and its row has no Kind select: a handhold has no side placement, so no conversion to or from a
  side curve means anything (`curvePlacement` null; the select would offer only disabled options).
- **H4. The row.** Through, Along, From, Side (selects); Centre, Inset, Slot length, Slot width (fields; not Length and Width, which are the part's own Size labels); a note naming the end radius
  and where the centre is measured from. Refusals in the row's words: `A handhold is longer than it is wide — make the Slot
  length more than the Slot width first.` (a width of zero is the field's own `Must be greater than zero`); a fault by `refusalFor` (`Runs past <edge> — move it in first.` for Centre or Inset,
  `reduce the Slot length`/`Slot width` for those); then holes, profiles, bands and mortises as every curve edit.
- **H5. The preset.** + Add curve ▸ `Handhold` (`A 4" × 1" slot through the thickness, centred`): through the thickness, along
  the length, centred on the face; 4" × 1", narrowed to fit (length at most half the part's length, width at most a third of
  the width, and less than the length); withheld where it faults or puts a hole, profile, band or mortise into the waste (the
  Add presets' rule).
- **H6. Words.** The bench line: `Handhold <length> × <width>[, cut through the <dim>], centred <at> from the <along> <from>
  end and <inset> in from the <dim> <side> side: bore each end with a <width> bit, saw between` (a tape and a square, then the
  shop order). The Plans key: `Handhold, <length> × <width>`. A hole into it: `runs into the handhold`.
- **H7. Mirrors, turns, resize, stretch** (measured at close-out, each pinned in `handholds.test.ts`). A mirror is a flag flip (inv 44):
  the same wood, watertight, still a handhold on each axis. A Turn (the part's or an assembly's) is placement: the stored curve is
  untouched. A stretch whose line misses the opening moves the whole loop +δ exactly (`rebaseCurves`), still a handhold; one
  through it is refused (`stretchPart`'s `crosses`: an arc cannot stretch). A roundover all round with a handhold is
  watertight and the opening takes exactly its own wood from the eased part. Nothing new was needed.
- **H8. Generate and Refine.** No design form (fu 322): a part holding one is carried (`worldOf` null, `curvesCarried`).
- **H9. No schema change** (§2).
- **H10. Not this round (residue).** A minimum wall between the opening and an edge; a roundover or chamfer around the
  opening (a profile along an inner loop); rectangular and free-curve cut-outs; dragging it in the viewport; Generate/Refine
  authoring one.
