# Sloyd — free curves (fu 364, narrowed)

Date: 2026-12-21. Status: BUILT on branch `free-curves-364`, MERGED and DEPLOYED 2026-12-21 in `7f8c8854` (`index-CwNaTfKw.js`; no schema change). Claude's pick under "Choose another feature-sized
follow-up and build it"; every ruling below (F1–F12) is Claude's call under the user's standing "use your best judgement",
recorded with its reason. The look (a fair curve, smooth shading, no facet lines) is owed to the user's eye.

## 1. The problem

Sloyd's curves are arcs: an Arch, a Half-round notch, a Bow, a Rounded corner. A shaped apron, a chair's crest rail or a
bracket foot is drawn in the shop with a batten bent through offsets measured in from a straight edge at stations along
it. Sloyd cannot hold that shape. The curves spec (2026-10-15 §2.4) planned for it: the stored form is a path of
segments, and every build from schema 17 refuses a segment type it does not know, so a new type needs no schema bump.

## 2. Measured before choosing (the advisor's two conditions)

- The loader refuses an unknown segment type (`refuseUnknownSegment`, document.ts), so a project holding the new type
  is REFUSED by any older build, never misread: a content-keyed refusal, no bump (CLAUDE.md, Versioning). Rollback past
  this round refuses only projects that hold a free curve; export first.
- Segment-type branches: ~8 on the stored type, ~15 on the local kind. Binary sites where a new kind would silently be
  treated as an arc are compile errors (the arc's fields are missing); the ones that fall to the LINE branch are correct by
  F2's construction (each piece of a spline IS a straight chord). The places where "line" means "a straight side" (profile
  paths, bands, the clip plan's boundary test, snap marks, words) are handled one by one (F5–F9).

## 3. Rulings

- **F1. The stored form.** `CurveSegment` gains `{ type: 'spline'; to: [u, v]; through: [u, v][] }`: the NATURAL cubic
  spline, parametrised by chord length, through the previous point, each `through` point in order, and `to` (a batten
  bent through the points: it passes through every one, with no bending moment at its ends). 1–${SPLINE_THROUGH_MAX} through
  points; every pair finite; consecutive points distinct. The loader drops a malformed one (inv: a malformed entry is
  DROPPED). Stored in the curve's own (u, v) with its `uFrom`/`vFrom` flags, so a mirror or turn is a flag flip (inv 44)
  and the shape is reflection-equivariant (the spline's construction commutes with a reflection).
- **F2. The spline IS its chords.** `localSegments` emits a spline as consecutive straight pieces of a new local kind
  `'spline'` (`a`, `b`, `segment`), the curve sampled so each chord's sagitta is within `CURVE_TOLERANCE` (0.005"),
  at most `SPLINE_CHORDS_MAX` chords (over the cap each span takes its share of `max − n`, then at least one, so the sum never
  passes it: measured 97 before that budget). Every reader of the true outline (waste tests, distances, hits, faults, holes, joinery)
  reads those chords exactly, so what is judged is what is built. A join inside one spline is SMOOTH (no edge line, inv 16;
  smooth shading); its chords are flagged like an arc's in `curveOutline.arcEdge` (a curved surface, not a flat side).
- **F3. The Free curve.** A curve kind `Free curve` on a side, placed as an Arch is (Through, Side, From, Start, Span) plus
  OFFSETS: rows of (At, Depth) — the station from the From end, and how far in from the edge. 1–8 rows; stations strictly
  inside the span and increasing; depths > 0. Stored as `[spline to the span's end through the offsets, line back]`, the
  Arch's shape with the arc replaced. The preset: on the width min side where the Arch preset goes, offsets at the quarter
  points of the Arch preset's own arc (so it starts as a near-copy of the Arch). The Kind select converts Arch ↔ Free curve
  (an Arch becomes offsets at its quarter points; a Free curve becomes an Arch of its deepest offset's depth).
- **F3b. Start, Span and the offsets (added while building).** Start moves the whole curve, its offsets with it; Span
  stretches the stations from the Start (depths kept). So no Start or Span edit can leave an offset outside the span; an
  offset edit that would (or would put stations out of order, or a depth of zero) is refused in its own words
  (`freeOffsetsRefusal`, before any fault). A fault refusal on a Free curve names the offsets, never one field ("Runs past
  <edge> — change the offsets first."): raising a depth can be the cure (measured: 1/2" at 21" after 2-1/4" at 15" dips
  past the edge).
- **F4. Faults.** The existing two (`runs-off`, `cuts-through`) on the chords — a batten that swings out past the edge
  between offsets runs off it — plus `crosses-itself`. As built (the advisor's close-out review): ONE predicate,
  `outlineDropped` (two consecutive spline points within `CURVE_EPS`, no area, or two non-adjacent chords crossing, on the
  built outline in the min frame), is what the loader drops on and what `curveFaults` reports, ALONE, as `crosses-itself` for
  a curve holding a spline. So no writer can store what a load would lose; pinned by a 1,200-curve sweep across From, Side and
  Along. A batten that dips below its own edge crosses its closing line, so that common overshoot reads `crosses-itself`.
- **F4b. Holes and joinery.** Judged on the chords as on any outline: `holeFaults` and the joint readers have no
  arc-specific branch (measured by grep before building), so no refusal was needed (the advisor's condition, closed).
- **F5. Profiles and bands do not follow a free curve (v1).** An edge profile or band whose side runs along a spline chord
  is refused with its own fault (`free-curve`). *Why:* a swept profile needs exact offsets of its path (arcs have them in
  closed form); a faceted sweep would show facets. Residue. As built: a swept-judgement fault, so every authoring path
  (a profile edit, a curve edit, + Add curve) refuses it in its words; a profile reached by a loaded file falls back
  straight under Q10/I1 (a stop or End to end) with its cause named, or stays faulted (All round).
- **F6. Words.** The bench line: `Free curve on the <edge>, from <a> to <b> from the <along> <from> end, offsets <d> in at
  <x>, …` (stations from the same end as Start, the numbers a woodworker marks with a tape). The Plans key: `Free curve,
  <span> span, <n> offsets`.
- **F7. Snap points.** The spline's ends ('corner') and each offset point ('edge-mid'), on both faces square to `through`.
- **F8. Drawings and shading.** Edge lines only where a feature is drawn: none at a spline's interior joins. The Plans
  sheet draws the chords (they are the curve at 0.005"). Shading: a spline chord face takes the normal interpolated from its
  neighbours (the curve's tangent), never its flat normal.
- **F9. Resize and stretch.** A resize that rebases a curve moves its `through` points with `to`; Stretch moves them as it
  moves the curve (a curve crossing the line is refused as today).
- **F10. Generate and Refine.** The design form has no free curve (fu 322: no `DESIGN_SCHEMA` change); a part carrying one
  is carried as authored curves are (`curvesCarried`), never written or misread by the world form.
- **F11. Size limits.** A spline counts as `SPLINE_CHORDS_MAX` chords in `curveChords` (caps).
- **F12. No schema bump** (§2).

## 4. Non-goals (residue)

Profiles and bands along a free curve; a free curve not on a side (an inner cut-out, a curve from edge to edge); dragging
offsets in the viewport; Generate/Refine authoring one; a fairness check (curvature plot).

## 5. Measured while building

- The default Free curve on a 30 × 4 × 3/4 part builds 18 convex bodies against the Arch's 15 (the spline never takes the
  clip path); 18 chords a face against the Arch's 15. Its lines through the thickness are the Arch's exactly (only at the
  curve's two ends).
- The kept wood equals the board less the outline's area × thickness (to 1e-9), every body convex.
- The spline is pinned by two values worked by hand (a single offset; three, so the elimination runs).
- 18 mutants red (smooth flags, crossing, rebase, loader, snap marks, profile and band faults, caps, the offsets refusal,
  Start and Span, the solver's sign, the parametrisation, shading normals, the knot flag, the copy).
- 22 mutants red in all (the 18 above; the shared predicate skipped by the decider; its near-equal rule; the chord budget).
- Full suite at `1cf3164c`: 855 files, 22558 passed + 3 todo; build clean.
