# Sloyd — round-edged cut tenons in round-ended mortises (fu 926)

Date 2026-12-02. **Schema 49** (a rect tenon's `ends`). Follows round-ended mortises (fu 898, schema 48,
`2026-12-02-sloyd-round-ended-mortises-design.md`, inv 67's round-ends clause) and through tenons / haunches (inv 67's both-or-neither
haunch rule, the pattern this round copies). The user picked fu 926 and said "use your best judgement" on the question of what matters
most; every call here is Claude's (marked **C-n** in §10, with its cost if wrong).

## 1. What and why

A router with a spiral bit cuts a mortise with HALF-CIRCLE ends. The shop then either squares the ends with a chisel (an ordinary
square mortise, already modelled) or rounds the tenon's two narrow edges to match (a rasp, a file, or a round-over bit). Sloyd can now
draw a round-ended mortise (fu 898), but only the loose tenon planner writes one, and a round mortise seats no cut tenon (inv 67): a
router-cut mortise-and-tenon cannot be modelled, so the drawing lies (square corners) and the cut list never says to round the tenon.

This round: a cut (rect) tenon can have ROUND edges; Mortise to fit cuts a round-ended mortise for it; a hand-placed mortise can be made
round in Properties; a round tenon seats only in a round mortise and a square one only in a square one (both or neither, as a haunch);
the tenon is built, drawn, weighed and described with its stadium section.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) `RectTenon.ends?: 'round'` (schema 49): the tenon's section is a STADIUM, the rectangle's two ends along its LONGER side rounded to
  half circles (diameter = the shorter side), exactly `stadiumRings`' shape on the same rectangle. A square section (width = thickness)
  is a circle (a cylindrical tenon), as `stadiumRings` already draws it.
- (G2) Properties: the tenon form (add and edit) gets an `Ends` select, `Square` / `Round`; the hand-placed mortise form (add and edit)
  gets the same select, writing `Mortise.ends`.
- (G3) Mortise to fit copies the tenon's `ends` onto the mortise it plans; an apron's Fit plans each leg mortise with its tenon's ends.
- (G4) `seatedInMortise`: a round tenon seats only in a round-ended mortise and a square tenon only in a square one; a DOMINO mortise
  still seats no cut tenon.
- (G5) Built, drawn and cut as the stadium: the tenon body (viewport mesh, section caps, drawings, X-ray, Plans, part diagrams via the
  bodies), its edge lines WITHOUT facet lines (inv 16), snap points on the drawn geometry, weight (inv 63, from the bodies, exact).
- (G6) Words: the Properties line, the cut list's machining line and the Plans key say a round tenon is round (§7).
- (G7) A project with no `ends` on any rect tenon is byte for byte as before (geometry, edges, drawings, snaps, text, recognisers); a
  project whose only round thing is fu 898's loose tenons is byte for byte as before.

**Non-goals**
- A round tenon on a HAUNCHED tenon (a round-ended mortise is never stepped, inv 67): a fault (§5).
- A round, TILTED mortise (raked legs): `roundEnded` is false on a tilted mortise (fu 898 C10) and the loader drops one; Mortise to fit
  refuses to plan a round mortise that would tilt (§6). A round tenon on a mitred end is still allowed (it just cannot be fitted that way).
- The Aprons section's `Tenons` planner writing round tenons (a new apron's tenons are square; the user rounds one in Properties).
- Generate, joinery, Repair or Refine AUTHORING round tenons (Refine keeps a tenoned part whole already, inv 56).
- Changing how a mortise is JUDGED: faults, overlaps and every meets test keep the rectangle (inv 67's round-ends clause, unchanged).
- Exact grain mapping on the curved ends (each facet takes the grain of its nearest stock face, as today; see §9's by-eye check).

**Anti-goals**
- A joint that reads as held in one build and as unheld in another for the same file (the schema gate exists for this, §3).
- A tenon fault UNDER-reported because a test used the stadium where the rectangle governed (tenon faults stay on the rectangle, §5).
- Facet lines down a round tenon's ends, in the viewport or on paper (inv 16).
- A perf regression on a part with round tenons (inv 50: perf guards are MINIMUMS).

## 3. What is stored (schema 49)

- `RectTenon.ends?: 'round'` — present only when round; never `undefined`, never `'square'`. SHARED with the tenon (inv 45): it rides
  through Shapes, Definitions, write-back, Stretch, Refine keep, copy and mirror. A mirror carries it unchanged (a stadium is symmetric).
- It joins `RECT_TENON_FIELDS` (inv 40) and `OPTIONAL_KEYS`, so every key built from `rectTenonValues` (the cut list's grouping, the
  geometry key, the mesh key, links) sees it, and an `ends`-free tenon's comparable string is unchanged.
- `Mortise.ends` is unchanged (schema 48): already legal on any step-free, untilted, untwisted non-Domino mortise. This round adds
  writers (Properties, Mortise to fit, apron Fit); the types.ts comment saying only the loose planner writes it is corrected.
- **The loader drops a mortise carrying `ends` with a step, tilt or twist** (schema 48's gate). Until now only the read-only loose
  planner wrote `ends`, so nothing reached that; with Properties writing it, a NEW mortise fault `round-shape` (§5) makes the
  combination unauthorable: an add refuses it, an edit that ADDS it (Round on a stepped/tilted mortise, or a step/tilt on a round one)
  refuses; the panel disables the conflicting fields with a title saying why. The loader gate is unchanged (C10).
- **Migration 48→49:** no step. Loader gate in `validateRectTenons`: `ends` present must be exactly `'round'`, and not on a HAUNCHED
  tenon; otherwise the tenon is DROPPED (a malformed entry is dropped, the house rule). The pushed tenon carries `ends` when round.
- **Why a bump (the harm one version back):** a schema-48 build rebuilds each tenon field by field and would silently drop `ends`: the
  tenon reverts to square while its mortise stays round, `seatedInMortise` fails, and the joint reads as unheld (a support fault on a
  frame that was fine). A refusal is better than a silently different design. `CURRENT_VERSION` 49; `docs/versioning.md` row 48→49.

## 4. Geometry: the ONE section home

- **`tenonHalfSpaces(b, t)`** is the ONE place a rect tenon's section becomes planes (bodies, waste, the surface test all read it). For a
  round tenon it returns the stadium prism's side planes: the two flat sides' planes plus the chord planes of each half circle, built
  from `stadiumRings` on the tenon's rectangle (per end `HOLE_SEGMENTS / 2` chords, inscribed: every vertex on the arc, as the drawn
  mortise; the viewport and drawings read the same body, so one count). A square tenon's four planes are byte for byte as before.
- Because a round tenon's DRAWN stadium (inscribed) equals its round mortise's drawn stadium only when both use the same chord count and
  phase, the tenon's stadium is built by the SAME `stadiumRings` call shape as `mortiseShapes`' round rings (same `perEnd`, same
  orientation rule: the LONGER side's ends are rounded), so a seated pair draws flush with no sliver.
- Followers that need no change (they read `tenonHalfSpaces` or the bounding rectangle correctly): `onRectTenonSurface`,
  `rectTenonWaste` (and so `stockProbe`: snapping and probes follow), the bodies loop (bodies.ts ~279–327: the tenon body is still one
  convex intersection), wedge kerf slabs (clipped from the already-clipped tenon piece), `sectionOf` (the bounding rectangle: its callers
  want the centre, span or haunch), `clearZone`, `builtRectTenons`, every copy/mirror/compare helper. Weight and overlap read the real
  bodies (inv 63, inv 38), so they follow exactly.

## 5. Faults (tenon side, CONSERVATIVE)

- Every existing `rectTenonFaults` test keeps judging the RECTANGLE (size, length, wedges, clear): the stadium lies inside it, so nothing
  is under-reported.
- NEW fault `round-haunch`: `ends: 'round'` together with a haunch. Authoring refuses it (an add refuses any fault, an edit one it adds,
  the house rule); the loader drops it outright (§3) since a file cannot be "edited into" it.
- NEW MORTISE fault `round-shape` (`mortiseFaults`, THE decider): `ends: 'round'` with a step (`hasStep`), a tilt or a twist. Words
  (draft): `A round-ended mortise can't be stepped or tilted: make its ends square first.` It is decided before every other mortise
  fault so its words win; a mortise without `ends` is judged byte for byte as before.
- The Properties tenon form disables the Haunch select while `Ends` is Round and the `Ends` select while a haunch is set (the fault is
  the guard; the disabling is the courtesy), each with a title saying why.

## 6. Seating, Mortise to fit, apron Fit

- **`seatedInMortise`** (THE recogniser, inv 67): replace "a round-ended mortise seats no cut tenon" with: a Domino mortise seats no cut
  tenon; otherwise `(t.ends === 'round') === roundEnded(m)` is required (a new numbered condition beside check 7, the haunch rule). All
  other checks unchanged (sizes compare the bounding rectangle; the stadium rounds the longer side on both, so the turned pairing still
  agrees).
- **Mortise to fit** (`mortiseToFitPlan`): the planned mortise carries `ends: 'round'` when the tenon does. New refusals, decided before
  any mutation and in this order inside step 5: a round tenon whose planned mortise is TILTED or TWISTED: `MORTISE_FIT_ROUND_TILTED`
  (draft: `A round tenon can't be fitted on a raked leg: its mortise would be tilted. Make the tenon square to fit it.`). A new twin
  check beside `stepTwin`: a mortise at the planned place that differs only in `ends` (`endsTwin`): `MORTISE_FIT_ENDS_CHANGED` (draft:
  `This tenon's mortise is already cut with square ends (or round): change its Ends to match, or remove it and fit again.`), so a tenon
  rounded after its fit does not read as meeting another mortise.
- **Apron Fit** (`aprons.ts`): kept tenons are carried as stored (they spread), and each re-planned leg mortise takes its tenon's
  `ends`. When a tenon was rounded (or squared) after its fit, Fit's existing fallback (`usedMortise`: the nearest unheld mortise of the
  same section) finds the old mortise and RE-CUTS it with the tenon's ends, no refusal: so Add apron → round its tenons in Properties →
  Fit is one click (C8, C11). A round tenon on a raked apron refuses as Mortise to fit does. Mortise to fit, a single-tenon action with
  no re-cut path, keeps its `MORTISE_FIT_ENDS_CHANGED` refusal (its twin pattern). Every apron re-fit/stale check reads `seatedInMortise`, so it
  follows. The Add apron `Tenons` planner writes square tenons (non-goal).
- **Properties mortise edit**: setting `Ends` on a hand-placed mortise that a tenon seats unseats it unless the tenon matches; that is
  the user's edit, and the design check reports the unheld part as it would any unseated tenon (no silent change of the other part).
- A loose-tenon pair's mortises stay read-only (inv 71); the loose planner is unchanged.

## 7. Drawn readers (inv 16) and snaps

- **Edge lines:** a part with a built rect tenon takes `bodyEdges` with no smoothing today (a SHAPED part takes `curvedEdges`, with its
  own smoothing), which would draw a line at every facet of the round ends. BOTH paths get ONE shared smooth predicate for rect tenons
  (so a curved or profiled rail with a round tenon is correct too): two faces that BOTH carry the same `{rtenon}` tag, are BOTH parallel to
  the tenon's axis (normals ⟂ axis to 1e-9), and meet at an edge running along the axis, draw no line when they turn by no more than one
  chord's angle (`2π / HOLE_SEGMENTS`, plus 1e-9) — the arc's own facets and the flat-to-first-chord join at the tangent point. The
  shoulder-ring and tip-ring edges (where an axis-parallel face meets the shoulder or the tip face) still draw: they are the stadium
  outlines. A square tenon's edges are byte for byte as before (no face pair qualifies: its sides turn by 90°).
- **Plans silhouettes:** NOT through `joins` (its one reader, `profileSilhouettes`, assumes a profile). A round tenon's silhouette
  generators come straight from its own stadium, as the round mortise's do in `holeDrawing.ts` (fu 898's rule: a generator where the
  two adjacent facets face opposite ways to the view, or where an edge-on run begins; none looking down the axis), from shoulder to tip,
  tagged as the tenon's (`rectTenonTagger`), occluded like every other line. A new source run ONLY for parts with a round tenon, so
  every other drawing is byte for byte unchanged (`drawingIdentity`).
- **Snap points:** `rectTenonCorners`' eight section corners (shoulder and tip) are in AIR on a stadium. For a round tenon the snap list
  takes, in their place, the four APEXES (each rounded end's farthest point, at the shoulder and at the tip) and the shoulder and tip
  section CENTRES; the four stock corners (indices 8–11) and every centre/plane reader of `rectTenonCorners` are unchanged.
- **Viewport:** flat-shaded facets as the round mortise *(superseded 2026-12-16 by fu 1101, the user's pick: the round sides and the round mortise's walls shade as one surface, `stadiumNormal`)*; the grain on each facet follows its nearest stock face (non-goal: exact grain).

## 8. Words (drafts for a copy review, fu 928)

- Properties' tenon form: `Ends` select, `Square` / `Round` (reusing `LOOSE_ENDS_SQUARE` / `LOOSE_ENDS_ROUND`; the label is the tenon
  form's own, `TENON_FIELDS`); the mortise form: the same.
- The ONE tenon text (`rectTenonText`, read by Properties, the cut list's machining line and the Plans key): a round tenon reads
  `Round-edged tenon …` where a square one reads `Tenon …` (the mortise precedent `Round-ended mortise …`). Domino words unchanged.
- The new fault's words (`round-haunch`): `A round tenon can't have a haunch: the haunch's mortise step can't be round. Make the tenon
  square, or remove the haunch.`
- The two Mortise to fit refusals in §6.

## 9. Testing and checks

- Unit (TDD, mutation-tested where an ordering, refusal or both-or-neither rule justifies them): the loader gate (kept round, dropped
  bad value, dropped with a haunch; a v49 file refused by v48 is covered by the version table), `tenonHalfSpaces` (square byte-identical;
  round = the stadium; circle case), the body's volume equal to the stadium prism's exactly (inscribed area × length), the seated rule
  in all four combinations plus Domino, Mortise to fit (copies ends; tilted refusal; ends twin refusal; then seats), apron Fit with a
  round kept tenon (the leg mortise round, seated), the edge rule (no line between two arc facets; shoulder and tip rings drawn; a square
  tenon's edges identical; a mitred-end round tenon; a curved/profiled part's round tenon), the `round-shape` mortise fault (add and edit
  refusals, both directions), Plans silhouettes in side, end and oblique views (two generators; none down the axis; non-round drawings
  identical), snaps (apexes and centres,
  no air corners), the words, the panel selects (enable/disable with haunch).
- Perf: a new guard modelled on `roundMortisePerf.test.ts`: a frame with eight round tenons, rebuild minimum of 9, bound 3× the measured
  median, mutation into a slow path fails it.
- Browser check `docs/browser-verification-round-cut-tenons.md` (user's Chrome, dev server): add a round tenon in Properties; Mortise to
  fit; viewport flush with no facet lines; X-ray; a section; Plans side and end views; the cut list/Properties words; seated (no support
  fault); change the tenon to square → Mortise to fit's ends-twin refusal, and the design check's unseated report; an apron rounded in
  Properties then Fit → its leg mortises re-cut round, seated; Round on a stepped hand mortise refused; a round tenon on a profiled rail
  (no facet lines); a round tenon + haunch refused; export/re-import; by
  eye (the user): the round ends' look and grain in the viewport and on paper.

## 10. Calls made (Claude's, under "use your best judgement")

- **C1** Both sides store it (approach A); not a square tenon seating in a round mortise (B: draws a gap that isn't there) nor a tenon
  rounding derived from its mortise (C: breaks inv 48's "a part builds from its own fields"). Cost if wrong: a second field to keep in
  step, guarded by the seated rule.
- **C2** The field is named `ends` on the tenon too (the stadium's ends, the same word and values as `Mortise.ends`), so one predicate
  shape and one label set serve both. Cost: low; the UI words go to the copy review.
- **C3** Round + haunch is a fault, not a feature (a round mortise is never stepped). Cost: a router user with a haunch must square the
  tenon; rare.
- **C4** Mortise to fit refuses a round tenon on a raked leg instead of planning a square mortise for it. Cost: raked round tenons wait
  for a future tilted-stadium round.
- **C5** One chord count (`HOLE_SEGMENTS / 2` per end) for the tenon body, shared by viewport and drawings, matching the round mortise's
  body exactly so a seated pair is flush. Cost: paper shows 24 chords per end where a clean round mortise's own outline uses 48; at
  drawing scale both read as smooth (by-eye check).
- **C6** The edge rule suppresses facet lines only between same-tenon, axis-parallel faces turning by at most one chord's angle; it
  records them as joins for the Plans silhouettes. Cost if wrong: a silhouette missing in some oblique view (tested in three views).
- **C7** Snaps: apexes and section centres replace the air corners; the stock corners stay. Cost: none known.
- **C8** A new apron's tenons stay square; rounding is a Properties edit. Cost: one extra click per apron for router users.
- **C10** A round mortise that is stepped, tilted or twisted is a mortise FAULT (refused when added), not a quiet clear of `ends` and not
  a loader change; the panel disables the conflicting fields. Cost: one more fault kind in inv 67's decider.
- **C11** Apron Fit re-cuts a mortise whose ends no longer match its tenon (one click); Mortise to fit refuses with words. Cost: two
  actions answer the same change differently, each in its own idiom (Fit re-plans the closure; Mortise to fit adds one mortise).
- **C12** Round-tenon silhouettes come from the tenon's own stadium (the round mortise's precedent), not from edge joins; the shared edge
  predicate covers shaped parts. Cost: a second silhouette source to keep in step with `holeDrawing`'s rule.
- **C9** Schema 49 for the refusal gate (§3's harm). Cost: rollback past it refuses projects saved after it (export first).

## 11. Left to the builder

- The exact plumbing of the panel's selects (the `TenonFields` pattern beside Wedges and Haunch; `AddMortise` / `StoredMortise`), the
  store's input types (`RectTenonInput`, `rectTenonOf`, the mortise add/update inputs) and where the new refusal constants live.
- Whether the edge rule is a `smoothPair` predicate passed to `bodyEdges` or a post-filter, as long as square-tenon edges and every
  non-tenon part's edges are byte for byte unchanged and the joins reach the Plans silhouettes.
- Invariants to update: inv 67 (round-ends clause: a round cut tenon; the seated rule), inv 16 (the round tenon's edge rule), inv 40
  (`RECT_TENON_FIELDS`), versioning table, module map.
