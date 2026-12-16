# Sloyd — round-ended mortises and loose tenons (fu 898)

Date 2026-12-02. **Schema 48** (a mortise's `ends`). Follows loose tenons (fu 674, inv 71, `2026-11-30-sloyd-loose-tenons-design.md`),
Dominos (fu 899, `2026-12-01-sloyd-dominos-design.md`) and the biscuit lens's judged/drawn split (inv 68, `biscuitLens`). The user
picked fu 898, chose nothing among the approaches and said "use your best judgement" twice; every call here is Claude's (marked
**C-n** in §10, with its cost if wrong).

## 1. What and why

A Domino joiner and a router with a spiral bit both cut a mortise whose ends are HALF CIRCLES (a stadium mouth), and the loose tenon is
rounded to match: a strip of tenon stock with both edges rounded over full (a bullnose). Sloyd draws every mortise as inv 67's
rectangle, cuts a square-edged tenon in the viewport, weighs a box, and lists a square blank with no word about rounding. For a Domino
that is simply the wrong shape; for a router-cut shop-made tenon, the plans do not say the edges need rounding.

This round: a mortise can store round ends; Domino mortises are always round; the Loose tenons section can plan round-ended shop-made
tenons; everything that DRAWS or CUTS AWAY a mortise (and the drawn loose tenon) shows the stadium; the weight uses the stadium's area;
the cut list, Buying and the Plans key say the tenon's edges are rounded.

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) `Mortise.ends?: 'round'` (schema 48), written by the loose tenon planner on BOTH halves when the panel's new `Ends` select says
  `Round`.
- (G2) A Domino mortise (`domino` set) is ALWAYS round-ended and never stores `ends` (C2, C9): `roundEnded(m)` is the ONE predicate.
- (G3) Every DRAWN or CUT reader shows the stadium: the viewport mesh (mouth hole, walls, floor), viewport rim lines, section caps,
  drawings (orthographic and X-ray), the part diagram, the air probes behind snapping and line hits, snap points, and the drawn loose
  tenon (fu 909).
- (G4) The weight's loose-tenon fills (inv 63) use the stadium section area exactly.
- (G5) The cut list's Loose tenons row and Buying's planing note say the tenon's edges are rounded; round and square tenons of the same
  size are separate rows. The Plans key names round-ended mortises.
- (G6) A round-ended mortise seats NO cut tenon (`seatedInMortise`).
- (G7) A project with no Domino and no `ends` key is byte for byte as before: geometry, drawings, cut list, weight, Plans, recognisers.

**Non-goals**
- Exact JUDGED geometry on the stadium. Faults, recognisers, overlap, support, regions and every "meets" test keep reading the
  RECTANGLE (§5, C1).
- Round ends on a hand-placed (rect tenon) mortise, on a stepped mortise, or a toggle in Properties. Only the loose tenon planner writes
  `ends`; Properties shows it read-only text (§7).
- Rounding a cut rect tenon to fit a round mortise (a different feature; G6 keeps them apart).
- Changing the ends of an existing pair in place: Remove, then Loose tenon the joints with the other `Ends` (C5).
- Generate and joinery authoring loose tenons (fu 905).

**Anti-goals**
- A fault UNDER-reported because a reader used the smaller stadium where the rectangle governed (faults stay CONSERVATIVE, inv 50's rule).
- A drawn mortise and the drawn loose tenon in it that disagree (the tenon must sit flush in the drawn air, as fu 909's fill does now).
- A perf regression on a Domino-heavy project (inv 50: perf guards are MINIMUMS, lowered only, never raised).

## 3. What is stored (schema 48)

- `Mortise.ends?: 'round'` — present only when round; never `undefined`, never `'square'`. Written by the loose tenon planner on BOTH
  halves of every pair it plans with `Ends: Round`, SHOP-MADE only. A Domino NEVER stores it (C9): `roundEnded` reads `domino`, so a
  Domino planned before and after this round has the same `mortiseValues` (no cut-list, Link or Again split).
- **`roundEnded(m)`** = (`m.ends === 'round'` OR `m.domino` set) AND the mortise is untilted and untwisted (`tiltAlong`, `tiltAcross`,
  `twist` all absent or 0). A tilted mortise is never round-ended (C10).
- It joins `MORTISE_FIELDS` (inv 40) and `mortiseValues`' optional-by-name keys, so an `ends`-free mortise's comparable string is
  unchanged; two parts whose mortises differ only in `ends` are two cut-list groups (accurate).
- `Mortise` is SHARED (inv 45): `ends` rides with the mortise through Shapes, Definitions, write-back, Stretch, Refine keep. A mirror
  carries it unchanged (a stadium is symmetric along both its axes, so no flag flips).
- **Migration 47→48:** no step. The loader gate (the Domino precedent, document.ts ~832): `ends` present must be exactly `'round'` on a
  STEP-FREE, UNTILTED, UNTWISTED mortise; anything else (another value, a stepped or tilted mortise) DROPS THE MORTISE. `ends` on a
  Domino-marked mortise drops the KEY (the mortise kept), so the stored form stays canonical (C9). A THROUGH round mortise is legal (an unpaired
  half can be made through in Properties; a through stadium is a real router mortise).
- **Harm one version back:** a 47 build rebuilds each mortise from known keys: it drops `ends` on load and the next autosave erases it,
  so every round-ended shop-made tenon turns square in drawings, weight, cut list and Plans, silently. A 48 file must be refused by a 47
  build. Rolling back past this round refuses every project saved at 48: export first. `docs/versioning.md` gets the row,
  `docs/rounds.md` the boundary.

## 4. The stadium — ONE home

`mortises.ts` gains the ONE stadium reader (name left to the builder, e.g. `mortiseOutline`). Given a `MortiseShape` of a round-ended
mortise it returns its DRAWN mouth ring and bottom ring as matching N-gons (vertex i of the bottom is vertex i of the mouth moved along
the axis; a through mortise's bottom is its exit), built from the rectangle:

- the rounded ends are the two edges of the LONGER section side's ends: radius `r = min(long, short) / 2`; `long == short` is a
  circle; the straight run is `|long − short|`;
- each half circle is approximated by chords with vertices ON the arc (an INSCRIBED polygon: the drawn air is never larger than the
  real air), the chord count from `arcChords` at the viewport's curve tolerance for the viewport and at the drawings' cap for drawings
  (the builder picks the exact constants from `CURVE_TOLERANCE`/`CURVE_SEGMENTS_MAX` and `DRAWING_CURVE_SEGMENTS_MAX`, and states them);
- vertex order follows the rectangle's winding, so the ring's orientation matches `mouthRing`'s for every consumer.

`MortiseShape` gains an optional field carrying these rings (e.g. `round?: { mouth: V3[]; bottom: V3[] }`), set in `mortiseShapes` only
when `roundEnded(m)` and the mortise is step-free. `mouth`/`bottom` stay the RECTANGLE: every judged reader keeps working untouched.

The drawn prism is the same `prismPlanes` construction generalised to an N-gon (N side planes, then the mouth cap, then the bottom cap),
so `minusPrism`, `touchesPrism` and `inMortiseAir` work on it once `inMortiseAir` stops assuming six planes (it must read "all but the
last two are sides"). `mortisePrism(s)` returns the DRAWN prism (stadium when `round`, rectangle otherwise; C3) because its every caller
cuts or probes drawn air: section, grainTiling's fallback split, `cuts.ts` and `lineFaces.ts` air probes, and `mortiseTouches`
(which faces a mortise cuts; its box rejection and own-plane test keep reading the rectangle's corners, a conservative envelope). Every
consumer that INDEXES the prism's planes must be generalised: `inMortiseAir` (sides = all but the last two), `mortisesMesh`'s wall
normals `prism[i]` for i in 0..N−1 and floor `prism[N+1]` (today 0..3 and `[5]`), and any other index reader the builder finds.
`exitShape` (`grainTiling.ts` ~354) rebuilds a shape with mouth and bottom swapped: it must carry the round rings, swapped likewise, or
a through round mortise's exit opens as a rectangle.

## 5. Judged readers — unchanged (C1)

`mortiseFaults`, `mortiseHulls` (and through them miter slot and key kerf faults), `insideMortise`, `mortiseRegion`, `shapeRegion`
(box envelopes: section's ring fast-path guard, grainTiling's `drawsAsBox` gate), `mortiseFrame` in `seatedInMortise`,
`mortiseJoints`, `looseTenonJoints`, the planner's corner rule and meets tests, joint overlap (inv 38), round tenons' and
`featureZones`' regions: all keep the rectangle. The stadium lies inside it, so a fault judged on the rectangle can only be
over-reported, never under-reported. Accepted cost: see C1.

## 6. Drawn readers (G3)

Each switches to the stadium when `shape.round` is present, and is byte for byte unchanged otherwise:

- **Viewport mesh** (`grainTiling.ts`): the mouth hole ring (`mergeHoledPlanes`, `mortisedFace`: their 4-corner centroid and
  convex-quad `mouthHome` test generalise to the N-gon, which is convex), the through exit ring, and `mortisesMesh`'s walls (N quads,
  each with its own outward normal; flat-shaded *(superseded 2026-12-16 by fu 1101: the walls take the stadium's true normal per vertex, `stadiumNormal`)*, NO edge lines on the arc facets, inv 16) and floor (the N-gon). The fallback split
  uses the drawn prism (§4).
- **Viewport rim lines** (`mortiseLines` → `BoardMesh`): the mouth ring, the bottom ring where it is drawn today, the exit ring; NO
  wall lines (a stadium's walls meet tangentially: like a hole, rims only, inv 16). A faulted round mortise's lines likewise.
- **Section caps** (`section.ts`): subtract the drawn prism.
- **Drawings** (`holeDrawing.ts` `mortiseDrawingSegments`): mouth and bottom rings as outlines at the drawings' chord count, plus the
  view-dependent SILHOUETTE wall lines, as a bore draws its two tangent lines (`holeDrawing.ts` ~333–350; C11): a generator from mouth
  vertex i to bottom vertex i is drawn when the two wall facets meeting there face opposite ways to the view (one toward, one away);
  a view down the axis draws none. So an elevation of a stile shows a closed outline. The rectangle's four fixed wall edges are not
  drawn for a round mortise. Hidden/visible classification is unchanged in kind. Inv 16's "no facet lines" holds: a silhouette is not
  a facet edge (the bore precedent).
- **Part diagram** (`diagram.ts`): the projected mouth ring.
- **Snap points** (`snapPoints.ts`): the centre (computed as today from the RECTANGLE's corners, which is exact), and, in place of the
  four corner snaps, the two END APEXES (the arcs' midpoints) as corner-kind snaps (C4). A faulted round mortise as a clean one.
- **Air probes** (`cuts.ts` `stockProbe`, `lineFaces.ts`): through `inMortiseAir` on the drawn prism.
- **The drawn loose tenon** (`looseTenonHalves`, fu 909): when the pair's tenon is round (`looseTenonOf.round`, C6), each half's piece
  is the convex hull of a stadium ring built from THAT side's rectangle by the ONE stadium builder (whatever that side's own `ends`),
  and the same ring lerped toward its bottom by `h / depth` (today's construction over the N-gon). On a round side it coincides with the
  drawn air (flush); on a square half (an imported mixed pair only) it is a round tenon sitting in a square mortise, which is what
  would be in the wood. *(Amended 2026-12-16 by fu 1102: a round half also carries that side's rectangle, `stadium`, and is drawn
  by `halfGeometry` with the stadium's true normal per vertex on its sides, so it shades as one surface; its caps stay flat.)*

## 7. Planner, panel, Properties, recognisers

- **`LooseFields.ends?: 'round' | null`** (absent/`null` = square, today's behaviour byte for byte). `looseTenonPlan` writes
  `ends: 'round'` on every mortise it plans when the field says round OR the joint is a Domino (§3), on both sides, among the optional
  keys before `material` (never `undefined`) — on SHOP-MADE joints only (a Domino never stores it, C9). Nothing else in the plan
  reads it: steps 2–10 judge the rectangle (§5), the output assertion (inv 71) still pairs by geometry. `agreeMortises`
  (`looseTenonPlan.ts` ~126) compares `ends` with `domino` and `material` (its hand-written list; better, derive it from
  `MORTISE_FIELDS`, inv 40 — the builder's call).
- **Panel** (`LooseTenons.tsx`): an `Ends` select, `Square` (default) / `Round`, beside `Tenon`. With a Domino picked it shows `Round`
  and is disabled (a Domino is always round).
- **Again** (`looseAgainPlan`): keeps each joint's ends — both old halves round-ended re-plan round; otherwise square — whatever the
  panel's `Ends` says (C5). Implemented as a per-joint hook beside `materialFor`. A Domino joint is round by its size anyway. Remove is
  unchanged.
- **`looseTenonOf`** gains `round: boolean`: true when EITHER half is `roundEnded` (C6). Never a joint condition.
- **`seatedInMortise`**: a `roundEnded` mortise seats no cut tenon (beside the existing early returns, mortiseJoints.ts ~76–79).
  Consequence: such a mortise stays free for `looseTenonJoints`.
- **Properties** (`RectTenons.tsx` `StoredMortise`): the row text names round ends for any `roundEnded` mortise (paired rows stay
  read-only, Domino rows stay read-only). An UNPAIRED shop-made round mortise keeps today's editable fields (Station, Inset, Long,
  Short, Depth, Through); its ends are not editable (non-goal).

## 8. Weight, cut list, Buying, Plans

- **Weight** (`looseFills`, inv 63): a round pair's fill section is the stadium's exact area `(W − T)·T + π·T²/4` (T = the smaller
  section side), times `h`; square pairs keep `T × W × h`. The fill is the EQUAL-volume material swap as now (`fillDelta`: volume ×
  (tenon density − part density); holes and mortise air stay ignored in the bodies, inv 50), so only a side whose material differs
  from the tenon's changes, by `(1 − π/4)·T²·h × (tenon density − part density)`, either sign; a one-material project's weight does
  not change at all (C2).
- **Cut list** (`looseTenonsOf`, `looseTenonRowLine`): a round pair's row keeps the blank's numbers (L × W × T: the strip it is cut from)
  and adds the rounding to the text, e.g. `…, loose tenons, edges rounded`; rows key on `round` so round and square of one size do not
  merge. Dominos stay off the cut list.
- **Buying** (`looseTenonPlaneNote`): a round piece's note adds the rounding, e.g. `…, grain along the tenon, round both edges over
  full`.
- **Plans key** (`looseTenonKeyText`): round mortises read e.g. `Loose tenon, 2 round-ended mortises 1/4" × 2", 1" deep`; Domino keys
  unchanged (the size says it).
- All strings are drafts; a copy review follows, as every round.

## 9. Invariants and docs

- **Inv 67** gains: *A mortise may be ROUND-ENDED (`ends: 'round'`, schema 48, or any Domino): `roundEnded` the ONE predicate, the
  stadium's ONE home in `mortises.ts`; faults, recognisers and every meets/overlap test JUDGE the rectangle, everything drawn or cut away
  reads the stadium. A round-ended mortise seats no cut tenon.* **PROHIBITION (new): never judge a fault, a pair or an overlap on the
  stadium, and never draw or cut a round-ended mortise as its rectangle.**
- **Inv 71** gains: *a round pair's tenon (`looseTenonOf.round`: either half round-ended) is drawn, weighed and listed rounded.*
- **Inv 63**: the loose tenon fill is the stadium area for a round pair.
- `docs/versioning.md` (47→48 row), `docs/module-map.md`, `docs/rounds.md`, `CLAUDE.md` (status, condensed invariants).

## 10. Claude's calls, and what each costs if wrong

- **C1, judged on the rectangle** (the biscuit lens precedent, inv 68). Faults stay CONSERVATIVE (over-report only, in the four corner
  slivers of area `(1 − π/4)·r²` each). *Cost:* a fault at a corner sliver is reported though the real round mortise clears (rare:
  a feature within `r` of the mouth's corner); joint overlap (inv 38) forgives a third part reaching into a corner sliver of a
  recognised joint's mortise air (unreachable in practice: nothing else sits in a mortise).
- **C2, every Domino is round, including those saved at 45–47.** It is the true shape. *Cost:* existing Domino projects draw round
  after the deploy; where a side's material differs from the tenon's, its weight moves by `(1 − π/4)·T²·h × Δdensity` (either sign;
  none in a one-material project); nothing stored changes.
- **C3, `mortisePrism` becomes the drawn prism.** All its callers cut or probe drawn air. *Cost:* none if that census (§4) is complete;
  the builder re-checks every caller.
- **C4, snaps: centre and the two end apexes** replace the corners. *Cost:* a user who snapped a mortise's corner loses that point on a
  round mortise (it is not on the wood).
- **C5, Again keeps ends; changing ends is Remove then plan.** *Cost:* one extra action.
- **C6, the tenon is round when EITHER half is round** (a round tenon fits a square mortise; a square one does not fit a round mortise).
  Unreachable through the UI (the planner writes both halves alike; paired halves are read-only).
- **C7, `ends` is never offered in Properties.** *Cost:* a hand-placed router mortise cannot be drawn round (and a rect tenon could not
  seat it, G6).
- **C8, inscribed chords.** The drawn air is a hair smaller than the real air; the drawn tenon uses the same rings, so it stays flush.

**Settled after the builder check (2026-12-02; Claude's calls under the user's "use your best judgement", no question for the user):**
- **C9, a Domino never stores `ends`; the loader drops the key on one.** Otherwise a Domino planned after the deploy and one planned
  before would differ in `mortiseValues` and split cut-list groups, Links and Again's comparisons. *Cost:* none; `roundEnded` reads the
  size.
- **C10, a tilted or twisted mortise is never round-ended**; the loader drops a mortise storing `ends` with a tilt or twist. The
  planner never tilts and Properties cannot tilt, so only an imported file reaches it. (A tilted Domino, import-only, keeps drawing
  as its parallelogram.) *Cost:* none reachable; it avoids defining a stadium on a sheared mouth.
- **C11, drawings draw silhouette lines** on a round mortise, as a bore does, so a side elevation shows a closed outline rather than
  two open lines. *Cost:* view-dependent code in `mortiseDrawingSegments`; by eye on a printed sheet.
- **C12, a mixed pair's drawn tenon** is the stadium built from each side's own rectangle (§6). The loader cannot make halves agree (it
  does not recognise pairs). *Cost:* none reachable through the UI.

## 11. Verification

Unit: loader gate (kept; another value or a stepped mortise drops the mortise; through kept); the 47→48 refusal; `roundEnded` (flag,
Domino, neither); the stadium rings (vertex count, vertices on the arc, straight run, a circle at `long == short`, winding matches the
rectangle's, both orientations of long/short); `inMortiseAir` on an N-gon prism; `seatedInMortise` refusing a round mortise; the
planner writing `ends` on both halves (and nothing when square), Domino plans writing it; Again keeping each joint's ends; `looseTenonOf`
`round` both/either/neither; weight (stadium area exact, square unchanged); cut-list rows split by round; the byte-for-byte guards (an
`ends`-free, Domino-free fixture's mesh triangle count, drawing segments, cut list, weight and `mortiseValues` unchanged); a perf guard
on a round-mortise rebuild (MINIMUM of 9, inv 50); the drawing's silhouette lines (a side elevation closes, a view down the axis has
none); a through round mortise's exit ring is the stadium; the loader dropping `ends` on a Domino (key) and on a tilted mortise
(mortise); a mixed imported pair's drawn tenon is the stadium on both halves. Mutate: the either-half rule, the Domino clause of `roundEnded`, the `seatedInMortise`
refusal, `inMortiseAir`'s side count.

Browser (dev server in the user's Chrome, `docs/browser-verification-round-ended-mortises.md`): a door frame loose-tenoned with
`Ends: Round` — the mouths are stadiums in the viewport, the X-ray, a section and the Plans drawings; the drawn tenon sits flush; the
cut list and Buying say rounded; Plans key reads round-ended; a Domino joint draws round; an older Domino project re-opened draws round;
export and re-import keep `ends`. By eye: the stadium's smoothness in the viewport and on a printed sheet (owed to the user).

## 12. Left to the builder

File layout inside the homes named; helper names; chord constants (stated, from the existing ones); test fixtures; the exact strings
(copy review follows); how `MortiseShape`'s rings are typed; whether the drawing's ring and the viewport's ring share one builder with a
chord-count argument (expected).
