# Sloyd — compound curves (fu 366, narrowed)

Date: 2026-12-21. Status: BUILT on branch `compound-curves-366`, MERGED and DEPLOYED 2026-12-21 in `5f403873` (`index-CrSxLYy8.js`; no schema change). Claude's pick under "choose a feature-sized task or a set
of related follow-ups to work on, use your best judgement when it comes to questions, and build it"; every ruling below
(C1–C8) is Claude's call under that standing "use your best judgement", recorded with its reason. The look is owed to the
user's eye.

## 1. The problem

A cabriole leg is sawn from square stock with one pattern traced on two ADJACENT faces: saw the first face's curves, tape
the offcuts back on to restore a flat face, then saw the second. The curves spec (2026-10-15 §12) left it as "two profiles
on two faces is two curves, allowed, but nothing is designed for it". Since free curves (fu 364) the shape is possible, but
the user must build each curve on the second face by hand, number by number, and the bench lines read as unrelated curves.

## 2. Measured before choosing (the advisor's five checks, on a 28 × 2-3/4 × 2-3/4 leg with four Free curves)

Front and back curves on the width sides (through the thickness) and the same two on the thickness sides (through the width):

- **Geometry is exact.** The bodies' volume equals an independent integral of (W − f₁ − b₁)(T − f₂ − b₂) along the length,
  built from `localSegments`' chords, for every subset of the four curves (one, a face's pair, one per face, three, all four;
  94.5552 in³ for all four). Two-axis waste is removed as a union and never counted twice.
- **The mesh is watertight** (`unmatchedEdges`, 8,086 triangles, none unmatched).
- **Caps:** a spline counts 96 chords, so four Free curves count 388 of a part's 768 (`CAPS.chordsPerPart`); the store takes all four.
- **Cost:** 1,156 convex bodies (about the product of the two axes' chord counts); the part mesh in 0.41 s, its edges
  146 lines; one leg's isometric drawing (hidden lines on) 0.44 s, four legs 1.8 s (node, this VPS). Slow but usable; recorded
  as residue (C8), not this round's fix.
- **Lines:** fu 386 (two through axes losing drawn lines) is closed; its cause was not two-axis.

So nothing in the geometry needs fixing: the round is the authoring and the words.

## 3. Rulings

- **C1. Trace on the next face.** An Arch, a Half-round notch or a Free curve row gets a `Trace on <edge>` button: it
  ADDS the curve's twin on the adjacent face, the same curve reflected across the plane where the part's two cross
  dimensions swap. `through` and the curve's edge dimension trade places; `along`, `side`, `from`, `start`, `span` and the
  rise or the offsets are kept. On a square leg with a curve on the width min side the twin is on the thickness min side, so
  the two meet at the same corner (the knee), as a cabriole's do. *Why:* one pattern on two faces is how the leg is laid
  out; the reflection across that diagonal is the one transform that keeps the knee at its corner. ONE writer, `tracedCurve` (curves.ts),
  through the kinds' own writers (`archCurve`, `freeCurve`), so the twin is the canonical stored form.
- **C2. A copy, not a link.** The twin is an ordinary curve; editing one does not move the other. *Why:* a link is a stored
  field (a schema bump, a migration step, a refusal gate) for a convenience; two curves edited apart are still two good
  curves. A linked pair is residue.
- **C3. Which kinds.** Arch, notch and Free curve. Not a Bow (it refits to the run between shoulders, fu 417: its twin's
  run is another edge's), not a Rounded corner (a corner through the thickness only; a through-length one is a profile),
  not a profile. *Why:* those three are the shapes a pattern is; the others place themselves.
- **C4. Withheld, then refused.** A trace whose OWN curve faults (`curveFaults` on this part) is WITHHELD: no button (the
  Add presets' rule, "withheld, not added and refused"; a thin apron's Arch or Free curve can never trace onto its 3/4"
  thickness). *Amended after the advisor's close-out review:* first built as a button refused on every click there. Judged
  once per stored part and curve (memoised). On the click the twin is judged as an Add is: the curve's own faults
  (`refusalFor` with no stored curve), a hole it would put into the waste, then a profile, band or mortise fault it would
  add (`traceRefusal`; a mortise pinned), then the store's own joint refusal (`addCurves`). A refusal shows on the row in
  those words; nothing is stored. A thinner other dimension (a 3 × 2 leg) traces as long as the twin fits it.
- **C5. Shown once, on either diagonal.** The button is hidden while the part holds the twin exactly (`tracedTwin`), and
  the row notes `Traced on <edge> too.` (the twin's OWN edge) instead. `tracedTwin` matches either diagonal: the trace as
  written, or the same trace on the other side. *Why:* a leg mirrored along a cross dimension flips one curve's side and not
  its twin's (inv 44), so its pair sits on the other diagonal, still meeting at one corner; matching only the first lost the
  pair and offered a trace onto a face that already holds the other pattern (the advisor's close-out review, measured
  before fixing). The trace as written is preferred when both exist.
- **C6. Words.** A curve and its exact twin, both unfaulted, collapse to ONE bench line (the four-corners precedent, ruling Q6,
  in `curveLineEntries`), printed where the first stands, its `ids` naming both: the first curve's line, then
  `; traced on <edge> too` (the twin's own edge). Profile and span view curves are skipped (defensive: none reads as an Arch
  or Free curve, measured). The part's FIRST such line adds the shop order:
  ` (a compound curve: saw one face, tape the offcuts back on, saw the other)`. A faulted curve keeps its own line.
- **C7. No schema change.** Nothing new is stored: the twin is an ordinary curve every build since schema 17 (arcs) or
  fu 364 (splines) reads. Rollback is free.
- **C8. Not this round (residue).** A linked pair; a cabriole preset (post block, knee, ankle and pad sized to the leg);
  tracing a whole face's curves at once; a faster build for two-axis curves (the body count is the product of the axes'
  chords); pad feet turned on a lathe; Generate/Refine authoring (fu 322).
