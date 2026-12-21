# Sloyd — rounded pocket floors (a core-box bit; fu 1158 (a), 1152 (d)'s other half) — design

Date: 2026-12-21. Claude's pick under the user's "Choose another feature-sized follow-up and build it"; every ruling is
Claude's call (the user delegates), each with its reason and what pins it.

## Intent

A pocket or recess today has a flat floor and square walls (a straight bit). Trays, finger pulls and scoops are routed
with a CORE-BOX bit: the wall runs straight down, then turns into the floor on a quarter round of the bit's radius. A
finger pull is the extreme: a slot whose floor is round right across (radius = half its width). Goal: a recess or pocket
may carry a floor radius, drawn, cut, judged and described as a core-box bit makes it. Non-goals: a cove at the MOUTH
(that is a profile, fu 1156 (a)); a ball-end floor on any other form (1154 (b)); a floor radius on a through opening.

## Approaches

1. **Layered lofts under recessView (picked).** The pocket's waste becomes: the outline prism from the mouth down to
   depth − r (today's square span, shortened), then N layers down the quarter round, each the outline's chorded polygon
   with every chord moved inward by the round's offset, linear between the layer's top and bottom (each layer is the
   intersection of half-spaces, so convex, inv 48), the last layer's bottom the floor. Reuses `stoppedPieces`' piece shape
   and `subtractPieces`; one new body tag for the edge and shading rules.
2. Reusing `sweep.ts` with a section below the face: the swept machinery assumes a section on the broad face (keptSection,
   the skeleton's wave, the air tester); bending it to a buried section touches every swept reader. Rejected.
3. A stepped stack of prisms (terraces): simple but draws a staircase, every step an edge (inv 16). Rejected.

## Rulings

- **F1. Field.** `recess.floor?: number` — the floor's radius (the core-box bit's radius), inches, > 0; absent = flat (no key
  stored for flat). Only on a recess (a handhold's form or a cut-out's).
- **F2. Bound.** r ≤ depth, and r ≤ the plan's corner radius (a cut-out's `radius`; a handhold's width / 2): a bit of radius r
  cannot make a tighter corner in plan. Past either: KEPT and faulted (`floor-too-big`, a curve fault, builds as flat-floored
  so the part is still whole? no: a faulted curve builds as today's faults do — see F2a), and every writer refuses it.
  - **F2a.** A floor past its bound builds the flat pocket (the floor radius ignored) and is named; the row refuses it.
- **F3. Geometry home.** `recessView` carries the floor on its span (`span.floor`); `bodies.ts` builds the layers from it
  (`floorPieces`), the one place. r → 0 is byte-for-byte today's pocket (no key, no layers).
- **F4. Layers.** N = 8 per quarter round (as a profile's arcs read at this size), offsets r − √(r² − s²) at s = r·sin(θ),
  θ in equal steps; the chords' offset is the chorded polygon's (its corners' chords stay parallel, so layers meet exactly).
- **F5. Edges (inv 16).** Every face a floored recess makes carries `cove: <curve id>`; two such faces of one curve meet
  without a crease (the walls into the round, the round's facets, the round into the floor are all tangent). The mouth keeps
  its line (the wall against the broad face). So a floored pocket draws only its mouth.
- **F6. Shading.** The round's facets flat-shaded at first; smooth normals only if the browser check shows facets (residue).
- **F7. Holes and joinery** judge the recess as today (the square pocket's air ⊇ the rounded one's): conservative, recorded.
- **F8. Snap points.** With a floor radius the floor's marks (arc ends and crowns at the floor) are not offered (they sit in
  the round, on no drawn line); the mouth's marks and the arc centres stay.
- **F9. A mouth profile** (fu 1156 (a)) must stop above where the wall turns: its depth down the wall < depth − r
  (`past-floor`).
- **F10. The row.** A recess's row gains `Floor radius` (0 = flat, stores no key), refused past F2 with its reason.
- **F11. Words.** Bench line: `… 3/8" deep in the thickness max face, 1/4" round floor, …: rout with a 1/2" core-box bit`
  (the bit's diameter, 2r) in place of the straight bit. Plans key: `Pocket, 4" × 2", 3/8" deep, 1/4" round floor`.
- **F12. Schema 84.** Master's loader rebuilds `recess` as `{ face, depth }`: an older build would silently cut a FLAT floor.
  So a bump: v84 refuses-older; the loader keeps a finite positive `floor` on a recess and DROPS THE WHOLE CURVE on a
  malformed one (as a malformed recess, R2: dropping the field alone builds something else).

## Oracle

- r → 0 (absent) equals today's pocket exactly (bodies equal).
- Watertight (`unmatchedEdges` 0) on both faces, cut-out and handhold forms, r < bound, r = corner radius, r = depth, and the
  full-round finger pull (handhold, r = width / 2); with a mouth profile too.
- Volume against the closed form: the flat pocket's volume minus the wood the round leaves (per unit of the floor's perimeter
  path: r²(1 − π/4), by Pappus round the inset outline, plus the corners), within the chorded factor measured on a straight
  slot (a long handhold's straight part), never a loosened tolerance.
- Edges: a floored pocket's `edges` hold the mouth's lines and none below it.

## Residue

Recorded at close-out as a new follow-up.
