# Glue seams in the viewport and on Plans (fu 562) — design

2026-12-14. The user: "go ahead with 562", then "use your best judgement" on the purpose and the approach. Every choice
below is Claude's call unless marked otherwise. Parent specs: `2026-10-29-sloyd-glue-ups-design.md` §9 (where this
follow-up was recorded) and `2026-12-14-sloyd-stored-glue-up-design.md` (fu 556, which stores the strip count).

## 1. Intent and the why

A part with a stored glue-up (`Board.glueUp = { strips: N }`, fu 556, schema 61) is built at the bench from N strips
edge-glued side by side. Today the model shows it as one solid piece of wood. The woodworker cannot see where the joints
fall. That matters most where a joint meets the work: a hole bored on a glue line, a dado or a curve that ends at a
seam, a leg mortise that straddles two strips. Seeing the seams on the model and on the printed Plans lets them move a
feature or change N before they cut.

**Purpose (Claude's call, the user deferred):** show where each glue seam sits on the finished part, through whatever
features the part has, so seams can be checked against holes, joinery and shaping, and the Plans sheet shows the panel
as built. Plain panels are the easy case; the value is on parts with features. So seams stop exactly where the wood
stops.

## 2. Goals, non-goals, anti-goals

**Goals**
- A part with a stored glue-up that applies (`glueUpStrips(part)` non-null: solid wood, grain not `thickness`) shows
  N − 1 seams in the 3D viewport, on every surface the seam meets: both faces, the ends, and the walls of any hole,
  cut, curve or profile the seam crosses.
- The same seams on the Plans sheet, in every drawn view (front, side, top, the exploded isometric, and the Section A–A
  block's lines past the cut), wherever they are visible. Never on a section cap face.
- A seam looks different from an edge on screen and on paper, so it is never read as a cut or a hidden edge.

**Non-goals (v1)**
- Buying's DERIVED glue-ups (no stored glue-up): the document cannot see the shop's stock list, so those parts have no
  seams. Unchanged.
- Face laminations, scarf joints and end-grain glue-ups: they are Buying-only (derived); no stored form exists.
- Hidden seams on Plans: a seam behind wood is NOT drawn (no dashes). Dashed lines already mean hidden edges, and
  hidden seams would clutter every glued top's side view.
- Seams in the section cut's cap faces, the cut list's diagrams, the board layouts and the Labels sheet. (The board
  layouts already draw each strip as its own piece.)
- Seams as snap points or tape-measure targets. Recorded as a follow-up.
- Changing the strip count from the viewport.

**Anti-goals** (a failure even if it works)
- **Any change for a part without a stored glue-up**, or one whose glue-up does not apply (end grain, sheet goods):
  its viewport lines and every Plans drawing are byte for byte as today.
- A seam drawn where there is no wood: across a hole's opening, past a curved edge, beyond an angle cut, or into an
  edge band.
- A seam that can be mistaken for an edge or a hidden line.
- A second geometry for seams: the viewport and Plans draw the SAME seam segments from ONE function.

## 3. Constraints

- No schema change (the stored field exists since 61). Rollback is free.
- Layer order: seam geometry lives in `document`; the viewport and panels only draw it.
- Inv 16 (edge lines come from `edgesOf` via `partGeometry(b).edges`): seams are NOT edges. They are a separate list,
  so nothing that reads edges (snapping, edge picking, the Plans hidden-line pass's own edge list, the tape) changes.
  Inv 16 gains one sentence: seams come only from the new ONE home, sit only on the part's own surface, and are never
  part of `edges`.
- Inv 48 (`boardBodies` is the ONE place features become geometry; bodies stay convex) and inv 51 (caps only from
  `sectionCaps`): seams are built from the same slicing of those bodies the section cut uses, never re-derived from
  feature fields.
- Inv 54: the model is the FINISHED size; a banded part's strips are its CORE (the cut list prints the core, and fu 556
  sizes strips from the core). Seams divide the core, not the finished size, and never enter a band.
- Linked parts, definitions placed twice and mirrored copies draw through the composition (inv 45, 46): seams are
  computed in part-local coordinates from the resolved part, so every placement gets them in its own frame.
- Performance (builder check): a drilled part's slice costs about 15 ms (the section-cap cache's measurement), so a
  resize drag on a drilled 24-strip top could cost ~350 ms a frame. Moves are free (the geometry key holds). The builder
  measures; if a resize gesture is slow, seams are held back during the gesture and drawn on release.
- A glued top with many strips must not slow drags. Seams are cached per part geometry and count, like
  `partGeometry` and the section cut's local cap cache, and recomputed only when the part's geometry, N or bands change.

## 4. Approaches

- **A. Slice the part along each seam plane (chosen).** A seam is the plane, across the grain direction, between two
  strips. Slice the part's own bodies with that plane, as the section cut already does (`localCapPieces`/`unionOutline`
  in `section.ts`, which cut the convex bodies, union them and return the outline with bores removed). The slice's
  OUTLINE is exactly where the glue joint meets the part's surface, through every feature the part has. One function
  feeds the viewport and Plans.
- **B. Straight lines on the plain box faces only.** Cheap, but a curved, drilled, cut or profiled part gets no seams
  or wrong ones, which defeats the purpose (§1).
- **C. Paint seams into the grain texture.** Viewport only; textures are shared and cached (inv 12), so per-part seams
  break that; Plans would still need A.

A was chosen (Claude's call): it is the only one that serves the purpose on featured parts, and it reuses tested
slicing.

## 5. The geometry (decided)

- **Which planes.** Strips run along the grain. With grain `length`, seams are planes of constant local width
  coordinate; with grain `width`, of constant local length coordinate (`grainFootprint(part).h` is the across
  dimension). The core's across extent `[c0, c1]` (the part's extent minus the bands on the two edges that run along
  the grain, via `banding.ts`) is divided into N equal strips: seams at `c0 + k·(c1 − c0)/N`, k = 1..N−1. Equal finished
  strips, matching fu 556's equal strips.
- **Where they are drawn.** For each plane, the slice's outline segments (local), clipped to the core's extent along
  the grain too (so a seam stops at an end band). The outline already excludes bore openings, so a seam stops at a
  hole's rim and runs down the hole's wall.
- **ONE home:** a new `src/document/glueSeams.ts`, `glueSeams(part, bandTypes)` → local 3D segments, empty when
  `glueUpStrips(part)` is null. Cached by part geometry key, N and band key. Listed in the module map's ONE-homes table.
- **Leaning parts** (inv 57): settled by the code (builder check). The slicer `buildLocalPieces(board, li, u, keepLow)`
  works in the part's own coordinates; leaning parts lose section CAPS only because the section plane is a world plane.
  A seam plane is local, `BoardMesh` already draws local lines inside the leaned group, and Plans' `toWorld` applies the
  lean. Leaning parts get their seams with nothing extra.
- **Bands** (builder check): a band with thickness needs a straight side its full length (`judge` in `banding.ts`
  marks it `needs-straight` otherwise), so clipping to the core by `coreSize`'s box is safe; tape bands have zero
  thickness and leave the core at full size.

## 6. How it looks (decided; the user's eye at the browser check)

- **Viewport:** a second line set beside the edges in `BoardMesh`, same clipping planes as the edges (so the section
  cut and X-ray treat seams like edges), thinner-looking and lighter than edges: the edge colour at reduced opacity.
  Exploded view moves them with the part. Hidden parts hide them (inv 43).
- **Bands and seams look different (Claude's call, builder check Q2).** An edge band's glue line is drawn as an edge
  today, and stays so (anti-goal 1). That is right: a band is a separate piece, often another material, whose joint
  is a visible boundary; a seam joins like wood to like and is meant to disappear. The browser check includes a banded
  glued top so the user sees both side by side.
- **Plans:** `drawView` returns a third list, `seams: Seg2[]`, run through the SAME hidden-line pass as edges with the
  same occluders; only the visible spans are kept. Those occluders are the hole-, mortise- and slot-free bodies, so a
  seam on a blind hole's floor or a mortise wall counts as hidden on paper though the viewport shows it. Accepted for
  v1 (it never draws a seam where there is no wood, and the face seam still stops at the rim); a recorded follow-up. `PlanFigure` draws them as `plan-seam`: solid, thinner than a
  visible edge (about 0.75) and lighter. Save image of Plans and the printed sheet follow from that.
- Exact colour, opacity and width are tuning values; the user judges them by eye in the browser check.
- **The user's ruling (2026-12-14, browser check): "keep them as strong as the edges".** At half the edges' opacity a seam was
  invisible on an unselected part (the edges themselves barely show against the grain), so viewport seams take the edges'
  own colour and opacity (`SEAM_OPACITY = 1` in `BoardMesh`). Plans keeps its thinner, lighter `plan-seam`.

## 7. Left to the builder

- How to reach the slicer from `glueSeams.ts` (export a part-local slice from `section.ts`, or move the shared slicing
  into a module both use) without breaking inv 51's "caps only from `sectionCaps`" (seams are not caps; the rule is
  about cap FACES).
- The cache's size and key shape.
- How the viewport builds the seam geometry (a memo beside `lines.edges`), and the exact CSS.
- Whether a seam segment lying exactly on an existing edge (a seam meeting a face corner) needs trimming.

## 8. Testing

- `glueSeams` unit tests, hand-derived: a plain 40 × 22 × 3/4 top, N 4 → 3 seams at width 5.5, 11, 16.5, each a
  rectangle loop around the section (two face lines, two end lines); grain `width` swaps the axis; a face hole (bored
  through the thickness) crossed by a seam → the face lines break at the chord and the hole's two wall lines run
  through the thickness; a hole bored into the edge along the width axis, on a seam → the hole's circle, no line
  across the opening (both hand-derived); an angle cut end → the seam stops
  at the cut; a banded part → seams divide the core and stop short of end bands; end grain, sheet good, no glue-up →
  empty.
- `drawView` tests: a glued top's top view has 3 seam lines across its length, its front view none visible (seams
  behind the front face are hidden, not drawn); a part without a glue-up returns `seams` empty and its
  `visible`/`hidden` byte for byte as before.
- Identity: every existing drawing fixture unchanged (anti-goal 1).
- Mutation tests for the hidden-seam rule, the core division and the empty cases.
- Browser check on dev in the user's Chrome: a glued top in the viewport (plain, then with a hole and a curve),
  section cut, explode, Plans views and print preview; the user judges the look.

## 8a. Builder check (2026-12-14, fresh opus reader)

Settled by the code: leaning parts (§5), the band box (§5), the strip division agreeing with the cut list, the
front-view hiding, the hole test's geometry (§8). Claude's calls: the Section A–A block draws seams past the cut (Q1);
band lines keep their edge look (Q2, §6); hidden-by-occluder seams inside features on Plans accepted (§6); resize cost
measured, seams held back during a gesture if slow (§3). Nothing for the user.

## 9. Rollback

No schema change: free. An older build draws no seams.

## 10. Follow-ups to record when it ships

- Seams as snap points and tape targets.
- Seams inside bores, mortises and slots on Plans (§6: hidden by the hole-free occluders).
- Hidden seams on Plans as an option, if wanted.
- Copy review of any new words (none planned: seams carry no text).
