# Sloyd — rounded pocket floors (a core-box bit; fu 1158 (a), 1152 (d)'s other half) — design

**Shipped:** merged in `7e42db30` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Date: 2026-12-21. Claude's pick under the user's "Choose another feature-sized follow-up and build it"; every ruling is
Claude's call (the user delegates), each with its reason and what pins it.

## Intent

A pocket or recess today has a flat floor and square walls (a straight bit). Trays, finger pulls and scoops are routed
with a CORE-BOX bit: the wall runs straight down, then turns into the floor on a quarter round of the bit's radius. A
finger pull is the extreme: a slot whose floor is round right across (radius = half its width). Goal: a recess or pocket
may carry a floor radius, drawn, cut, judged and described as a core-box bit makes it. Non-goals: a cove at the MOUTH
(that is a profile, fu 1156 (a)); a ball-end floor on any other form (1154 (b)); a floor radius on a through opening.

## Approaches

1. **One convex piece of tilted planes under recessView (picked).** The square pocket's waste is already one convex piece per
   `splitPieces` cell (wall planes + the floor slab). With a floor radius, every wall plane is replaced by the wall plane AND,
   for each chord of the quarter round, that plane shifted inward along the chord's line (a plane tilted toward the floor):
   the round's chorded inset is the max of its chord lines, so the waste is the intersection of those half-spaces — still one
   convex piece (inv 48), no layers, no seams between layers. Reuses `stoppedPieces`' piece shape and `subtractPieces`; one
   new body tag (`cove`) for the edge rule. (Claude's call at the advisor's review: a stack of layered lofts was the first
   draft; one piece is simpler, exact at every chord, and makes no seams to judge.)
2. Reusing `sweep.ts` with a section below the face: the swept machinery assumes a section on the broad face (keptSection,
   the skeleton's wave, the air tester); bending it to a buried section touches every swept reader. Rejected.
3. A stepped stack of prisms (terraces): simple but draws a staircase, every step an edge (inv 16). Rejected.

## Rulings

- **F1. Field.** `recess.floor?: number` — the floor's radius (the core-box bit's radius), inches, > 0; absent = flat (no key
  stored for flat). Only on a recess (a handhold's form or a cut-out's).
- **F2. Bound.** r ≤ depth, and r ≤ the plan's corner radius (a cut-out's `radius`; a handhold's width / 2): a bit of radius r
  cannot make a tighter corner in plan. Past either: KEPT and faulted (`floor-too-big`, a curve fault, named on the bench line),
  and every writer refuses it.
  - **F2a.** A floor past its bound builds AS STORED (as `too-deep` does): the fault names it; nothing is silently replaced.
    A faulted curve is no opening, so a mouth profile round it reads "not open on this face" until the floor is fixed
    (recorded as residue).
- **F3. Geometry home.** `recessView` carries the floor on its span (`span.floor`); `bodies.ts` builds the piece from it
  (`floorPieces`), the one place. r → 0 is byte-for-byte today's pocket (no key, no tilted planes).
- **F4. Chords.** The quarter round is chorded as every arc is: `arcChords({ radius: r, sweep: π/2 }, CURVE_TOLERANCE,
  CURVE_SEGMENTS_MAX)` (not a fixed count), its last point exactly at the floor (r, r). One tilted plane per wall plane per
  chord; the floor slab is unchanged.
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
- **F11. Words.** Bench line: `… 3/8" deep in the thickness max face, 1/4" round floor, …`, and the bit by case: when 2r
  reaches the form's narrow side (the round spans the whole width, a finger pull) "rout with a {2r} core-box bit"; otherwise
  "rout with a bowl-and-tray bit with a {r} corner radius" (a core-box bit of 2r would not leave a flat floor; a
  bowl-and-tray bit does). Plans key: `Pocket, 4" × 2", 3/8" deep, 1/4" round floor`.
- **F12. Schema 84.** Master's loader rebuilds `recess` as `{ face, depth }`: an older build would silently cut a FLAT floor.
  So a bump: v84 refuses-older; the loader keeps a finite positive `floor` on a recess and DROPS THE WHOLE CURVE on a
  malformed one (as a malformed recess, R2: dropping the field alone builds something else).

## Oracle

- r → 0 (absent) equals today's pocket exactly (bodies equal).
- Watertight (`unmatchedEdges` 0) on both faces, cut-out and handhold forms, r < bound, r = corner radius, r = depth, and the
  full-round finger pull (handhold, r = width / 2); with a mouth profile too.
- Volume by length difference: two slots differing only in length differ in volume by exactly the section's area × the
  length difference, the section being w·d less twice the chord polygon the round leaves (`leftover(r)`): exact, no
  tolerance loosened.
- Edges: a floored pocket's `edges` hold the mouth's lines and none below it.

## Residue

Recorded at close-out as fu 1160: the round's facets are flat-shaded; holes and joinery judge the square pocket's air (F7);
a faulted floor makes the pocket no opening for a mouth profile (F2a); a ball-end floor on other forms stays 1154 (b).

## Found in the browser check

Plans threw (`profileSilhouettes` read the cove's suppressed seams as a profile's joins and found no profile). Fixed where a
round tenon's facets already were: `smoothJoins` leaves out a face tagged `cove` (pinned by `pocketFloors.test.ts`, every
view and `profileSilhouettes` over a floored part).
