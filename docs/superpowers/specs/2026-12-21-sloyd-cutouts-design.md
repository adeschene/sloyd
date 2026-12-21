# Sloyd — cut-outs and pockets (fu 1150 (c) and 1152 (a), narrowed)

Date: 2026-12-21. Status: DEPLOYED 2026-12-21, merge `2e3986cb` (`index-srb7JnoK.js`), SCHEMA 83. Claude's pick under "Choose another feature-sized follow-up and
build it"; every ruling below (C1–C12) is Claude's call under the user's standing "use your best judgement", recorded with its
reason. The look and the words are owed to the user.

## 1. The problem

A handhold (fu 1146 (b)) is a slot with ROUND ends; a recess (fu 365) is one routed to a depth. Shop work also wants an opening
with SQUARE-ISH corners: a tray's pocket, a speaker or grommet panel's window, a lid's inset, a box divider's cut-out. Router
work leaves a radius in every inside corner (the bit's), a jigsaw cut-out is bored at each corner first: so the opening is a
ROUNDED RECTANGLE with a corner radius. fu 1150 (c) recorded "rectangular, round-cornered and free-curve cut-outs"; fu 1152 (a)
"a recess on any other curve form". This round builds the round-cornered rectangle, right through or to a depth.

## 2. Measured before choosing (master `32f9de86`, a 16 × 6 × 3/4 part, the loop centred)

- **Geometry is right** with the handhold's winding (arcs bowing OUTWARD, `right` of travel when the length runs along u):
  5 × 3 r 1/2 takes 11.0823 in³ against the exact 11.0890 (the chords); r 1/4 11.2060 / 11.2098; 4 × 1 r 3/8 2.9040 / 2.9095;
  3 × 3 r 1 6.0911 / 6.1062. Every one watertight (`unmatchedEdges` 0), no fault, 1–8 ms.
- **The winding fails silently** again: bowing `left` takes 0.1–1.7 in³ less, no fault. ONE writer; a volume test pins it.
- **The loader keeps a through one** (an ordinary 8-segment curve): an 82 build reads it as `Curve cut through the
  thickness: 4 arcs and 4 lines` (key `Curve: 4 arcs and 4 lines`). 30 snap points.
- **A recessed one builds right** through `recessView` (5 × 3 r 1/2, 1/4 deep: 3.6941 / 3.6963, watertight).
- **But an 82 loader DROPS a recessed one whole** (`validateCurveCuts` keeps `recess` only on a handhold form): the pocket
  vanishes with no word, and the next autosave writes the part without it. That is the harm (C9).
- **A hole into the opening** is `breaks-out`, as for a handhold.

## 3. Rulings

- **C1. The stored form.** `[line, arc, line, arc, line, arc, line, arc]` closed, through `through`, in the curve's stored (u, v)
  with its flags; the first line runs along `along` at the `side` edge's near side; each arc a QUARTER circle stored with
  `radius` (not `rise`: a quarter arc's rise is irrational), bowing OUTWARD by the handhold's winding rule (`right` with
  `along` as u, `left` with `along` as v). ONE writer `cutoutCurve`, ONE reader `cutoutFields` (the exact form within
  `CURVE_EPS`, else null). No new segment type, no new field.
- **C2. Fields.** The handhold's (`through`, `along`, `from`, `side`, `at`, `inset`, `length`, `width`) and `radius`,
  the corner radius: 0 < radius < half the shorter of length and width (each straight side is longer than zero). Length and
  width are free of each other (a cut-out may be wider than long). Square corners are NOT this form (a radius of zero has no
  arcs): residue.
- **C3. Kinds.** `CurveKind` gains `cutout` ("the cut-out") and `pocket` ("the pocket", a recessed cut-out). Like a handhold,
  no Kind select (no side placement).
- **C4. One row for the openings.** The handhold row gains an `Ends` select: `Round` (a handhold) and `Rounded corners` (a
  cut-out). Round → Rounded corners keeps every number and takes a radius of a quarter of the shorter side, at most 1/4";
  Rounded corners → Round keeps the numbers and drops the radius (a handhold's length must exceed its width: the handhold's
  refusal). The row's title: Handhold, Recess, Cut-out or Pocket. A cut-out's fields are labelled `Opening length`, `Opening
  width`, `Corner radius` (a slot is round-ended; not Length and Width, the part's Size labels). `Cut`, `Face`, `Depth` as the
  recess (fu 365 R9).
- **C5. The radius refusal.** `The corners meet — make the Corner radius less than half the Opening <width|length> first.`
  (the shorter side; a radius of zero is the field's own `Must be greater than zero`). An Opening length or width edit that
  would make the corners meet is refused with the same sentence naming `reduce the Corner radius first`.
- **C6. Presets.** + Add curve ▸ `Cut-out` (`A 4" × 2" opening through the thickness, 1/4" corners, centred`) and ▸ `Pocket`
  (`A 4" × 2" pocket, 1/4" deep in the thickness max face, centred`): along the length, centred; length at most half the
  part's length, width at most a third of its width, radius 1/4" at most a quarter of the shorter side, the pocket's depth the
  recess preset's (1/4", at most a third of the thickness). Withheld where it faults or puts a hole, profile, band or mortise
  into the waste (the Add presets' rule).
- **C7. Words.** Through: `Cut-out <L> × <W>, <R> corners[, cut through the <dim>], centred <at> from the <along> <from> end and
  <inset> in from the <dim> <side> side: bore each corner with a <2R> bit, saw between`. Recessed: `Pocket <L> × <W>, <D> deep in
  the <through> <face> face, <R> corners, centred …: rout with a straight bit no wider than <2R>`. The Plans keys `Cut-out, <L> ×
  <W>` and `Pocket, <L> × <W>, <D> deep`. A hole into one: `runs into the cut-out` / `the pocket`.
- **C8. Geometry, holes, snaps, the part diagram, stretch, mirrors** go through what the handhold and the recess use
  (`boardBodies` with `recessView`, `jointSpan`, R13's diagram rule, `stretchPart`'s `crosses`, `mirrorCurveCut`), each
  pinned in `cutouts.test.ts`.
- **C9. SCHEMA 83.** The recess gate widens to a cut-out. An 82 build would drop a pocket's whole curve silently (§2), so an 83
  file must be refused by an 82 build. A through cut-out alone would not need it, but one bump covers both (the gate is
  per version, not per content). Rollback past this round refuses projects saved at 83: export first.
- **C10. Generate and Refine.** No design form (fu 322): a part holding one is carried.
- **C11. Mutation.** The writer's winding, the reader's radius check, the loader gate, the refusal and the kind words are each
  mutated.
- **C12. Not this round (residue).** Square corners (a radius of zero; a chiselled corner); a free-curve or any other inner
  loop; a radius per corner; dimensions on Plans and the part diagram (words only, as the handhold); dragging it; a roundover
  round the mouth; Generate/Refine authoring one; a minimum wall to the edge (fu 1150 (a)).
