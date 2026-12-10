# Mortise-and-tenon aprons (fu 673) — design

Status: APPROVED by the user 2026-11-02 ("Approved, write the plan"); builder check taken; the two open calls ruled. The user chose this round ("Apron mortise & tenon") and asked to skip the design
questions ("skip the questions, write the design"), so every decision below not quoted from the user is **my call**, marked, with
what it costs if wrong (§10). Production `56116af9`, schema 36. **Built 2026-11-02 on branch `apron-tenons` (SCHEMA 37; commits
`c848b396..5059d250`, records in their own commit; inv 67 new; invs 15, 16, 33, 38, 39, 40, 41, 44, 45, 47, 48, 50, 51, 56, 57,
61–64 and 66 extended; fu 673 closed for plumb tenoned aprons, fu 682 narrowed to dowelled ones, residue fu 707–734); merged and
DEPLOYED 2026-11-02 as `5e5d88f7` (`index-BQ2cLci4.js`); the browser check (`docs/browser-verification-apron-tenons.md`) passed 10/10. The *Amended (build)* block at the end was APPROVED by the
user 2026-11-02.** Body passages the build found wrong are corrected in place, each marked with its Amended id.

Builder check taken 2026-11-02: seven claims corrected (the tenon is a new wood-ADDING path, with `geometryKey`, `edgesOf`,
`drawsAsBox` and `realBodied` named; the lean refusal's real site; `clear`'s tests; the imports; `bitVector`'s parameter; a
mortise against a round tenon's zone). **The user's rulings (2026-11-02):** the corner is answered by a typed **tenon offset
toward the outside, now** ("(b) offset now"); mitred tips stay a follow-up. Refine **keeps every tenoned and mortised part and
its assembly whole** ("keep them all for Refine").

**This round is the aprons round's second joint.** The aprons spec (`2026-11-02-sloyd-aprons-design.md`) §8 said what survives a
change of joint: §3.1–3.3 (the run, the posture, the height, the reach, the exact length and the end cuts), §4's frame, §6
(linked legs, finding an apron again, the closure, what a re-fit keeps) and the reach rules. **All of that is reused as it is
and is not restated here.** What this round replaces is that spec's §3.4 (the dowel holes) and §5.1 (the dowel joint), for an
apron whose joint is a mortise and tenon. Dowels stay exactly as they are.

The precedent followed is the ROUND TENON in a bore (inv 58, `roundTenons.ts`, `tenonJoints.ts`), not the dowel joint and not
joinery's `mortise-tenon` (which is built from rectangular `Cut`s and can only hold a square, axis-aligned joint).

## 1. What and why

Dowels shipped first because they need no stored field. But the joint a woodworker usually reaches for on a table or stool
apron is a mortise and tenon: a rectangular tongue on the apron's end, glued into a rectangular slot chopped in the leg. On
splayed legs it is the hardest joint to lay out by hand, and that is the job Sloyd exists to do. The shoulders have to sit on the
leg's sloped face, so they are cut at the end-cut angle (a compound angle on a leg that both rakes and splays). The mortise has
to run along the apron, not square into the leg's face, so it is chopped at an angle.

**Why the mortise must be oblique to the leg (measured in the aprons round, §10 there).** If the mortise were square to the
leg's face (an ordinary rectangular cut could hold that), the tenon's cheeks would tilt by the rake relative to the apron's
faces. On the stool's 8° rake that is a 0.42" drift across a 3" tenon, more than half a 3/4" apron. So the mortise's walls are
parallel to the apron's faces, and in the leg's own frame they are tilted and twisted. That is new geometry, and it needs
storing. **Schema 37.**

## 2. Goals, non-goals, anti-goals

**Goals**
- (G1) **Add apron with a mortise and tenon.** The Apron section gains a **Joint** select: `Dowels` (today's joint, the
  default) or `Mortise and tenon`. With `Mortise and tenon`, one action (one undo entry) adds the apron exactly where the dowel
  apron would go, with the same length and end cuts, plus a stored rectangular tenon on each end and a matching stored mortise
  in each leg. The design check passes: the apron is held by its two seated tenons.
- (G2) **Fit the apron again** works for a tenoned apron as it does for a dowelled one (aprons §6). It re-plans the length, end
  cuts, tenons and mortises in place and keeps every id, the tenon's size and length, and the mortise's depth.
- (G3) **Every number the bench needs is printed.** The apron's cut-list line gives the stock length (tenons included) and the
  end-cut angle, which is also the shoulder angle (§3.2). A tenon line gives its thickness, width, length and shoulders. Each
  leg's mortise line gives its size, depth, place on the face, and the angles to chop it at.
- (G4) **One representation for every leg.** A tenoned apron between unleaned (plumb) legs uses the same stored tenon and
  mortise, square and untilted, never a fallback to rectangular cuts. So an ordinary four-legged table gets mortise-and-tenon
  aprons too.

**Non-goals for this chunk** (each a follow-up, §11)
- **Mortises that meet inside the leg, with mitred tenon tips** (the traditional answer at a corner, §3.4). In v1 two mortises
  in one leg may not meet.

- Haunches, wedged or through tenons, drawbored pins, loose tenons (fu 674), canted aprons (fu 675).
- **Typing a tenon or mortise onto any part by hand.** A Tenons/Mortises section that authors them freely is a follow-up. In
  v1 they are made only by Add apron and Fit again, and Properties lists them read-only, with Remove (§4.2).
- Generate, Refine or Add joinery authoring either. The design schema is byte for byte the same.
- A Plans callout for a mortise-and-tenon joint (fu 457's kind). The Plans key line (`partFeatures`) is in scope (§5.3).

**Anti-goals** (failure even if it "works")
- **Support is never granted by proximity.** A tenon holds only when it is SEATED in a matching mortise by the one recogniser
  (§5.1).
- **The aprons spec's "no overlap is made" is revised, not dropped.** The tenon enters the leg by design. Its wood is exempted
  from overlap ONLY against the part whose mortise seats it, and only by the recogniser. An unseated tenon, or one seated
  against a third part, is measured like any wood and reported.
- **A project with no tenon and no mortise is byte for byte as before**: no key on any part (never `[]`, never `undefined`), the
  checks pinned by sha (as `leanFreeChecks.test.ts`), and the cut list, drawings, mesh, Plans and Buying unchanged.
- **Every reader is correct or refuses** (the inv 59/62 rule). A reader that would mishandle a tenon or a mortise refuses the
  action that would reach it, before any mutation. It never draws, counts or judges them wrongly (§6).

## 3. The stored features (schema 37)

Two new optional `Board` keys. Each is absent on a part with none, SHARED (inv 45, `LINK_FIELDS`), has its own id scope per board
(per Shape for a Shape, inv 33, as `tenons` and `holes`), and has its own exact-equality field table (inv 40). Every mirror is a
flag flip (inv 44), with an exact `lower…` inverse.

### 3.1 `Board.rectTenons?: RectTenon[]` — a rectangular tenon on an end (my call: a new type and key, not a widened `RoundTenon`)

```
RectTenon {
  id;
  end: 'min' | 'max';              // an end of the part's length
  length;                          // > 0: axial, shoulder to tip (§3.2)
  width; widthFrom: 'min'|'max'; widthInset;            // along the part's width: size, and the shoulder on that side
  thickness; thicknessFrom: 'min'|'max'; thicknessInset; // along the part's thickness: likewise
}
```
- At most one per end, canonical order `min` first (as `tenons`).
- **Positions are a side flag plus an inset, never signed offsets from the centre**, so a mirror is a flag flip with no
  arithmetic (inv 44). Add writes the tenon at the typed offset toward the outside (§4.2): `thicknessInset = (T − thickness)/2 − offset`, from
  the apron's OUTSIDE face's side.
- `RECT_TENON_FIELDS` is every field but `id` (inv 40), and the cut list groups by it. `copyRectTenon`, `sameRectTenon`,
  `withRectTenons` (an empty list REMOVES the key) and `mirrorRectTenons` mirror the round-tenon helpers. Only `endCutOf` is
  imported from `roundTenons.ts`; `centreDepth` is private and `shoulderAt` gives a SQUARE shoulder, so the parallel shoulder
  is a new helper (builder check).
- Why not widen `RoundTenon`: inv 58's tenon is coaxial, has a square shoulder and a `diameter`. Every round-tenon reader (the
  seat test, `withoutTenon`, the stretchers' sockets, `tenonFaults`, the callouts) would need a kind guard. *Cost if wrong:* two
  near-twin modules. The shared pieces (end-cut reading, the canonical order) are imported from `roundTenons.ts`, not copied.

### 3.2 The tenon's shape

- **The tip is the part's end, and the shoulder is the tip plane moved `length` back along the length axis** (my call). On a
  square end both are square. On an end carrying ONE end miter (single or compound: `endCutOf` returns the cut), the end miter
  IS the tip and the shoulder is parallel to it. This is inv 58's rule ("a tenoned end is square or carries ONE end miter, the
  tip") with a parallel shoulder instead of a square one. Any other end (`endCutOf` returns `'other'`) faults the tenon.
- So **the stored `length` includes both tenons**, and the end miter stays the ordinary stored `AngleCut` it is today. The cut
  list, the bench line and every reader of the end cut read it unchanged, and it now describes both the tip and the shoulder
  (parallel planes). *Cost if wrong:* a woodworker could read the cut list's length as shoulder-to-shoulder. The tenon line
  (§5.3) says the length includes the tenons.
- Measured along any line parallel to the length (every face line), shoulder to tip is exactly `length`, because the planes are
  parallel. That is the number the woodworker marks off with a gauge.
- **Geometry is BUILT** (inv 48: `boardBodies` is the ONE place features become geometry, and bodies stay convex). The part's
  bodies are its ordinary bodies clipped at each tenoned end's shoulder plane, plus, per BUILT tenon, one convex tenon body: the
  section prism clipped by the shoulder and tip planes. A faulted tenon builds NOTHING (the round-tenon rule, `builtTenons`): the
  part reads as plain stock to its end. A tenon-free body keeps its object and bytes.
- **A new clip in `buildBodies`, inside the stock** (builder check, corrected at planning: the tenon lies inside the stored
  `length`, so nothing is added past the stock box). Each convex body is split by the shoulder plane: the inner side is kept
  whole, and the end side is intersected with the tenon's four section half-spaces. Every piece stays convex, and every reader
  that treats the stock box as the outer limit stays correct. Round tenons reach the bodies as square-span view curves in
  `geometryBoard`, but an oblique shoulder cannot be extruded through a dimension, so this is its own step. The plan must also:
  put rect tenons (and mortises, as holes are) into `geometryKey` and `PartGeometry`, or a tenoned and a plain part of the same
  size share cached bodies; route a tenoned part away from `edgesOf`'s `pocketEdges` path and `drawsAsBox`'s BoxGeometry path (a
  square-ended apron between plumb legs would hit both, G4); and make a part with a built rect tenon `realBodied`
  (`designCheck.ts`), or its overlap, contacts, `stands` and level faces are judged on the full stock box and the seated
  exemption never runs.

### 3.3 `Board.mortises?: Mortise[]` — a rectangular pocket, oblique to the part

```
Mortise {
  id;
  face: Dimension; from: 'min'|'max';            // the entry face (holes' convention)
  along: Dimension; alongFrom; station;           // the axis's crossing with the face: along one face dimension …
  acrossFrom; inset;                              // … and across the other (holes' convention)
  long; short;                                    // > 0: the section square to the axis, `long` on the section's long edge
  depth;                                          // > 0: along the axis from the face plane, on every generator line
  tiltAlong?; tiltAcross?;                        // the axis's slopes, flag-relative, holes' bitVector convention (absent = 0)
  twist?;                                         // the section's turn about the axis, a slope (absent = 0)
}
```
- **The axis** is `holeTilt.ts`' `bitVector` form, reused through its ONE core (not re-derived; its parameter is narrowed from
  a whole `HoleRow` to the fields it reads, so a `Mortise` can pass), so tilt display, the 45° bound
  and the mirror flag flips behave exactly as a tilted hole row's.
- **The roll has to be stored; it cannot be derived** (checked, not assumed). On the square stool a front apron's mortise axis is
  world X, and its section edges are world vertical and world Z. In the leg's own (pre-lean) frame, the projection of the leg's
  length onto the plane square to that axis is off vertical by the rake. Lean is placement (inv 57), so a mortise defined against
  world vertical would break when the leg's lean changes. Hence `twist`: the section's long edge is the board's `along`
  direction made square to the axis, then turned about the axis by `atan(twist)`, its sign flag-relative so a mirror is a flag
  flip. The builder fixes the closed form and its sign and pins equivariance with `chiralPart` (inv 44), never a symmetric
  fixture. A square, untwisted mortise (an unleaned leg) stores neither `tilt*` nor `twist`.
- **The bottom is parallel to the entry face** (my call): every generator line is `depth` long, matching the tenon's tip parallel
  to its shoulder (§3.2). A tenon seats when its length is at most the depth. *Cost if wrong:* a chopped mortise's real bottom is
  whatever the chisel leaves. The planner's 1/16" clearance (§4.1) covers the difference.
- **Like a hole, a mortise is NOT in the bodies** (inv 50: bodies stay hole-free and convex; an oblique box pocket does not split
  into convex pieces the way `pocketCells` boxes do). It is drawn, capped, snapped and listed through the hole-like readers (§6).
  The checks ignore it except as one half of a seated joint (§5.1).
- `MORTISE_FIELDS` is every field but `id` (inv 40).

### 3.4 The faults (each ONE decider, CONSERVATIVE, never under-reported)

**`mortiseFaults`** (a new `mortises.ts`, the ONE home of mortise geometry and faults), in order:
- `size`: `long`, `short` or `depth` not positive.
- `tilt`: past 45° (`holeTilt`'s bound).
- `off-flat`: the mouth (the prism's crossing with the face plane, a parallelogram) is not wholly on the flat entry face: it
  reaches past the face's edges, onto an angle cut's removed side, or into a curve, profile, band, rectangular cut or dovetail
  or box-joint zone, or a round tenon's zone on the same part.
- `breaks-out`: some point of the prism lies outside the part's kept wood (the stock box and every angle cut's kept
  half-space).
- `meets`: the prism meets another mortise's prism or any hole's bore in the same part (touching is meeting, as `holeFaults`).
- An add (the planner) refuses on any fault. An edit elsewhere that causes one KEEPS the mortise, noted (the holes rule). A
  faulted mortise is still drawn (a hole's rule) but seats nothing.

**`rectTenonFaults`** (in a new `rectTenons.ts`), in order:
- `size`: a size or inset not positive, or the section not inside the end section (`inset + size < dimension` on each axis,
  STRICT: a zero shoulder on either side faults; Amended (build) AT-SD6).
- `end`: the end is not square and not one end miter (`endCutOf` returns `'other'`), or the end also carries a round tenon, a
  dovetail or a box joint.
- `length`: the two tenons' shoulders cross, or a shoulder lies outside the part (both judged on the axis and the four section
  corners, as `deepestCorner`).
- `clear`: any other feature (a hole, a mortise, a cut, curve, profile or band) reaches the tenon or its shoulder region.
  Conservative, as round tenons judge it: region boxes for cuts, angle cuts, holes and bands (`featuresMeeting`'s form),
  `featureMeetsBox` for curves and profiles. And the reverse: `tenonFaults` (round) learns mortises, so a mortise reaching a
  round tenon's zone faults from both sides (builder check).
- Authoring refuses any fault, and a later one is KEPT and noted. **A faulted tenon builds nothing.**

## 4. Add apron and Fit again

### 4.1 The plan

Aprons §3.1–3.3 run unchanged. With `Mortise and tenon` selected, aprons §3.4 is replaced by:
- **The stock length grows** by each end's tenon length. Each end miter moves out along the run by that length, and a square
  end stays square. The shoulder lands exactly on the leg's entry face plane (to 1e-9), which is where aprons §3.3 put the end
  cut.
- **The tenon** (§3.1) on each end: `thickness` typed, `width = apron width − top shoulder − bottom shoulder`, moved the typed **offset** toward the apron's outside face (§4.2), `length` typed. **Shoulders (my call):** top 1/2" (12 mm), which keeps the mortise below a flush leg top; bottom
  1/4" (6 mm). Both are constants, not fields; a field is a follow-up.
- **The mortise** in each leg: its axis is the apron's run (world X or Z, taken into the leg's frame, tilt and twist solved),
  its section is the tenon's (`long` = tenon width, on the world-vertical edge; `short` = tenon thickness), and its crossing on
  the entry face is where the tenon's centre line crosses that face. Its depth is the tenon length plus a **clearance of 1/16"
  (2 mm)**, my call (a glue pocket; the tip never bottoms out).
- `mortiseFaults` and `rectTenonFaults` judge every planned feature. **Any fault refuses the whole action**, naming the part, in
  the stretchers' and aprons' sentence shape (new words, copy review).
- **Linked legs (aprons §6.1)**: a mortise is SHARED. An existing mortise in which the planned tenon would be SEATED (§5.1's own
  test, `seatedInMortise`; not `MORTISE_FIELDS` exactly, which fails by ulps off the fixture's coordinates: Amended (build) AT-SD3)
  that seats no other part is REUSED. A different mortise the plan would meet refuses, as for dowel holes — but never with
  "remove it first" when a tenon is seated in it through ANY user of its Shape (removing it would take it from that user too):
  then the taken sentence, or the linked-outsides sentence (Amended (build) AT-SD10). The link note names the mates.
- ONE undo entry, every refusal before `edit()`, and while exploded or mid-gesture nothing happens (aprons §4).

### 4.2 The UI

The Apron section (`panels/Apron.tsx`) gains **Joint**: `Dowels` | `Mortise and tenon`, defaulting to `Dowels` (my call, so
today's behaviour is unchanged). With `Mortise and tenon`, the dowel fields are replaced by:
- **Tenon**, its thickness: default the apron thickness ÷ 3, rounded to the grid (1/4" for 3/4", 6 mm for 19 mm).
- **Offset** (the user's ruling): how far the tenon sits toward the apron's OUTSIDE face from centred. Default 1/8" (3 mm), my
  call: it leaves a 1/8" outside shoulder on a 1/4" tenon in a 3/4" apron. It must be at least 0 and leave a positive outside
  shoulder (`offset < (T − thickness)/2`), else the field refuses. **Outside** is the apron face farther from the middle of the
  piece: the centre, at the apron's mid-height, of the axis points of every upright part in the legs' container (my call). When
  the apron's centre plane passes through that middle (only the two legs, say), outside is the face toward world −Z for an
  apron along X and +X for one along Z, an arbitrary but fixed side, so the readout says which face. Fit again keeps the offset
  as found (it is in the stored insets). **Linked legs (Amended (build) AT-SD10):** when a leg of the pair is linked to a mate
  whose apron's outside lies the OTHER way in the shared frame (a plain table of four identical legs linked as one Shape: the
  back legs' faces are the front legs' faces), one shared mortise cannot sit toward both outsides, so the default Offset for
  that pair is **0** (`defaultTenonOffset`, memoised as the length, which then runs at it), and a typed offset above 0 refuses,
  naming the leg and the mate: `<Leg> is linked to <Mate>, and their aprons' outsides face opposite ways — use Offset 0, or
  unlink the legs.` A link that maps outside to outside (the stool's diagonal links) keeps 1/8".
- **Tenon length**: default the deepest grid step, at most 1-1/4" (32 mm), at which neither leg's planned mortise meets one
  planned the same way from the leg's adjacent face at the same height (aprons AP-SD3's rule, mortise for bore). **Pinned by the builder on the square stool: 1/2" for a 1/4" tenon at the default 1/8" offset** (3/8" centred). The sampled
  9/16" and 7/16" were the MORTISE depths (length + 1/16"), and a 1/4" offset is out of range for a 1/4" tenon in a 3/4" apron
  (`offset < 1/4`; Amended (build) AT-SD1). The search runs at the typed offset.

Every field refuses out-of-range input (inv 5), and the defaults are memoised per pair, as aprons'. The apron's readout (aprons
§4) prints the joint it has: `… · tenons <t> × <w> × <L> at each end, offset <o> toward the <side>` (the plan's Global Constraints;
Amended (build) AT-R13), or the dowel text as today.

**Properties**, read-only: a part with tenons lists them, and a part with mortises lists them, each line with **Remove** (one
undo entry; a removal is never refused, my call). A mortise's line uses the same text as the cut list (§5.3).

### 4.3 Finding a tenoned apron, and Fit again

- Aprons §6.2 generalises: **an apron is an unleaned `on-edge` part, level along world X or Z, each of whose ends has a joint
  with an upright part, both ends the SAME kind** (both dowel joints or both seated tenons; my call: mixed ends read as a plain
  part). A stale tenoned end finds its leg the way a dowelled one does: the tenon's axis carried past the shoulder meets the
  leg's world bodies, and the leg's mortise is the free one (seating no other part) of the tenon's section whose axis faces the
  tenon's run (within 45°), NEAREST measured from the tenon's SHOULDER centre to the mouth centre (ties refuse; Amended (build)
  AT-SD9).
- **Fit again** (aprons §6.3–6.4, the same closure; it joins aprons through a shared row or a shared mortise, so a closure holds
  ONE joint kind: Amended (build) AT-SD8) re-plans a tenoned apron. It keeps the
  tenon's thickness, width, insets and length, and each mortise's depth (so the clearance is kept as found). It moves and
  re-tilts each mortise in place, ids kept. A change that now faults refuses, with no search (there is no stagger here; Amended (build) AT-R11: re-raking the stool's
  front legs to 10° refuses at the default 1/2"). **Amended 2026-12-10 (fu 719, the user's pick):** a refusal because a new mortise would
  meet another mortise searches shorter tenons, as Add's default does, and fits at the deepest that clears (7/16" there), saying so.

## 5. What the checks and readers see

### 5.1 The seated tenon (the one change to the checks)

A new recogniser, ONE home (`mortiseJoints.ts`, my call): tenon `t` on part A is **seated** in mortise `m` on part B when both are
BUILT/unfaulted and, in world terms (lean composed, R1):
- the tenon's axis is parallel to the mortise's axis AND points the same way (a DIRECTED axis), and the section's edges are
  parallel (each to 1e-9; Amended (build) AT-SD5);
- the sections are the same size in either pairing (`thickness = short` and `width = long`, or the same rectangle stored turned:
  `thickness = long`, `width = short`; each to 1e-9; AT-SD5);
- the tenon's centre line is the mortise's axis (within `TOUCH`);
- the tenon's shoulder plane IS the mortise's face plane (within `TOUCH`, both normals parallel); and
- `length ≤ depth + TOUCH`.

**One seated tenon is a joint** (my call: a rectangular tenon resists turning, which one dowel does not). The checks change only
where a seated round tenon already reaches (inv 38, 39 (d)):
- **Inv 39 (d)** gains a third kind of `partners` entry: either part is held by the other ONLY toward the floor
  (`groundedWithout`), and the `groundedSet` walk's `joint` connects the pair. (a)–(c), the coverage threshold and the top-face
  clause run as before (the PROHIBITION stands).
- **Inv 38** gains a third exception to "holes are ignored": a mortise seating a tenon makes the joint. **A seated tenon's wood
  is excluded from overlap against its mortise's part only, and is never a contact** (a `withoutRectTenon` beside
  `withoutTenon`: that part's bodies cut at the shoulder). The gate widens from "any tenon or any dowel pair" to include "any
  rect tenon", and `realBodied` gains a built rect tenon (§3.2).
- A document with no rect tenon is unchanged, pinned by sha.
- The plan's tests pin that the square stool with four tenoned aprons at the defaults is clean; that removing one leg's mortise
  reports the tenon overlapping that leg while the other seated tenon still holds the apron (one seated tenon is a joint; with
  both removed, a free-standing pair reports it `unsupported` too; Amended (build) AT-SD4); and that a tenon 1/16" off the axis
  seats nothing (1/32" is `TOUCH` itself, which the rule admits; AT-SD7).

### 5.2 Geometry readers

- **Mesh**: a mortised part's mesh is a pocket (an opening in the entry face, four walls, a bottom) and stays WATERTIGHT
  (`curvesWatertight.test.ts`'s rule, inv 50). The tenon comes from the bodies.
- **Edges (inv 16)**: a mortise draws its mouth outline and no wall facets. The tenon's edges come from its bodies.
- **Drawings (inv 47)**: the tenon through `boardEdges` and occlusion. A mortise through a hole-like pass beside
  `holeDrawingSegments` (the mouth visible, the walls and bottom hidden), with occluders still from the mortise-free bodies.
  Drawings with neither feature stay byte for byte.
- **Section caps (inv 51)**: a mortise is subtracted from the caps, as bores are.
- **Snap points**: the mouth's four corners and centre. The tenon's corners come from its bodies.
- **Picking, X-ray, explode**: unchanged (bodies).

### 5.3 Text

One text module (`tenonText.ts` extended, or a new `rectTenonText.ts`, the builder's call), through `units/length.ts` (inv 52):
- **Cut list, the apron's line**: `Tenon <t> × <w>, <L> long, both ends — length includes tenons; shoulders at the end-cut
  angle` (wording for the copy review). The end-cut line is unchanged.
- **Cut list, the leg's line**: `Mortise <short> × <long>, <depth> deep` plus where its centre sits on the face (from the end
  and edge, as hole rows print stations) and the chopping angles (the two tilts, printed as a hole row's tilt words, and the
  twist in degrees when non-zero). Everything needed to lay it out and chop it.
- **The Plans key** (`partFeatures`) carries both lines.
- **Weight (inv 63)**: the tenon's wood is weighed through the bodies, and a mortise is ignored as holes are. *Cost:* an
  overcount of the pocket, about 0.1 in³ each on the stool.

## 6. Every other reader (correct or refuses)

| Reader | Rule (my calls) |
|---|---|
| Load (schema 37) | `validateRectTenons`, `validateMortises`: a malformed entry is DROPPED and a faulted well-formed one KEPT; ids repaired by `takeId` per board (inv 33), `/` re-minted; an empty list writes no key |
| Versioning | 36→37: document-level, no step. **Harm in a 36 build:** `validateBoard` rebuilds each part field by field, so a 36 build silently drops both keys. The leg loads unmortised and the apron loads with full-section stock past its shoulders into the leg (an overlap, `unsupported`), and the next autosave loses both for good. So a 37 file must be refused by a 36 build. `docs/versioning.md` row added. |
| Links (inv 45) | both SHARED in `LINK_FIELDS`, compared in `sameShared` like `tenons` (`sameRectTenon`/`sameMortise`, in order, ids included); a shape-mate's patch never carries either (fu 505's rule) |
| Write-back (inv 46) | a key present as `undefined` REMOVES it; `lower…` through a mirrored instance |
| Mirrors (inv 44) | `mirrorRectTenons`/`mirrorMortises` by flag flips (`end`, `*From`, the slopes' and twist's flag-relative signs); the part's own mirror (schema 21) the same along `mirrorDim` |
| Turn, posture | board-local: nothing moves |
| Resize (Properties) | features keep their stored values; a fault caused is KEPT and noted (the holes rule) |
| Stretch (inv 64) | a part carrying either refuses unless it moves wholly as a placement (my call; a per-feature rebase is a follow-up) |
| Lean, Level the ends | a mortised leg keeps its mortises (as hole rows): Level the ends and Tenon the legs CARRY them (`levelEndMortises`, each world prism kept; refused only when the new end would cut one away, `LEVEL_CUTS_MORTISE`) and refuse a part with a RECT tenon (Amended (build) AT-SD2); a lean on a part with a RECT tenon refuses, in the store's lean action beside the dovetail refusal (round-tenoned legs lean as today) |
| Round tenons, dovetails, box joints | refused on an end or part carrying a rect tenon, and the reverse (`rectTenonFaults`' `end`, and each feature's own add gate) |
| Joinery, Repair (inv 41) | `joineryRefusal` refuses a part carrying either, one sentence |
| Refine (inv 56) | **kept exactly, its assembly whole** (the user's ruling) (`keptWhole` gains `hasRectTenons \|\| hasMortises`, the box-joint route, read only at the keep sites). A tenoned apron and its mortised legs are all kept, so its joint survives a Refine. That closes fu 682 **for tenoned aprons only**; dowelled ones remain fu 682 |
| Generate | design schema byte for byte; the model never sees or writes either |
| Cut list (inv 40) | groups by `RECT_TENON_FIELDS`/`MORTISE_FIELDS` as multisets, ids ignored |
| Hardware, labels, Buying | unchanged (no hardware from a joint) |
| Placed dimensions | unchanged (anchors resolve on bodies and lattice) |
| Drawings, mesh, caps, snaps | §5.2 |

## 7. AI paths

Unchanged beyond §6's Refine keep. Generate cannot author either, and its schema is byte for byte the same.

## 8. Performance

A mortised leg's mesh is rebuilt only when the leg changes (hole-like memo keys, inv 15: `boardUVSignature` includes every
mortise, as it does every hole row). Perf guards are run as for holes (the MINIMUM of 9, lowered only).

## 9. Records

A new invariant 67 (the stored rect tenon and mortise, the seated recogniser as inv 38's third exception and inv 39 (d)'s third
kind, every-reader-correct-or-refuses), with clauses in invs 40, 44, 45, 48, 50, 56 and 66. Every PROHIBITION verbatim in both
files. CLAUDE.md is condensed; `docs/module-map.md`, `docs/versioning.md` (36→37), `docs/rounds.md` and `docs/follow-ups.md` (673
closed for plumb tenoned aprons; §11's follow-ups added) are kept current, and the feature-gaps row is updated.

## 10. What it costs if wrong (my biggest calls)

1. **The corner: mortises may not meet, so tenons are short on thin legs.** Measured on the square stool's 1-1/2" legs (both
   aprons at top 16", 3" × 3/4"): two mortises from adjacent faces of one leg stay apart only up to **7/16"** deep for a centred
   1/4" tenon and **9/16"** with the tenon offset 1/8" toward the leg's outside — mortise DEPTHS, so the tenons are **3/8"** and
   **1/2"** (the builder's exact search, Amended (build) AT-SD1). The sample's "11/16" at 1/4"" (barefaced outside) is out of range:
   a 1/4" offset leaves no outside shoulder (AT-SD6). The lean carries them off the leg's centre, as it did the dowels (AP-SD3). Woodworkers solve this with
   tenons offset to the outside, mitred tips where the mortises meet, or both. v1 offsets but does not mitre. A 1/2" tenon on a stool is short
   but glues; on a table's 2"+ legs the default grows. **Ruled by the user: the offset field now (1/2" on the stool at the default 1/8", AT-SD1), mitred tips later.** *Cost if wrong:*
   mitred tips need mortises that are allowed to meet (a fault exemption) and a second tip plane (§11).
2. **A new tenon type, not a widened `RoundTenon`** (§3.1). Cost: two near-twin modules.
3. **The tip is the end and the length includes the tenons** (§3.2). Cost: a misread cut-list length, answered by the tenon line.
4. **The mortise is hole-like (not in the bodies), with a stored twist** (§3.3). Cost: every hole-like reader learns a second
   shape. §5.2 and §6 list them, and the plan must grep for every reader of `holes` / `holeInstances` and assign each one a rule.
5. **One seated tenon is a joint** (§5.1). Cost: the same assumption as a round tenon.
6. **Fixed top and bottom shoulders (1/2", 1/4"), a 1/16" clearance, a 1/8" default offset, and "outside" taken from the
   piece's middle.** Cost: a field later; on a lone pair of legs the outside face may be the wrong one (the readout names it, and
   the user can type 0).
7. **Read-only tenons and mortises in Properties.** Cost: a hand-built mortise-and-tenon still needs joinery's rectangular one,
   or this planner.
8. **Dowels stay the default joint.** Cost: one click per apron.

## 11. Follow-ups to add

Mitred tenon tips and meeting mortises at a corner; typed top and bottom shoulders in the Apron section; haunched tenons;
through and wedged tenons; drawbore pins; hand-authored tenons and mortises (a Properties section on any part); a per-feature
stretch rebase for tenons and mortises; a Plans callout for a mortise-and-tenon joint (fu 457's kind); mortise volume in weight;
loose tenons reusing §3.3's mortise (fu 674, already open).

## 12. Left to the builder

- The closed forms: the mortise's twist definition and sign (pinned by `chiralPart`), the mouth parallelogram, the prism–prism
  and prism–bore `meets` tests (conservative), and the default-length search.
- Whether `rectTenons.ts` and `mortises.ts` are two modules or one.
- The full reader inventory (grep every reader of `holes`, `holeInstances`, `tenons`, `builtTenons`) and each reader's rule
  within §6's table.
- UI wording beyond the quoted sentences (copy review follow-up).
- Invariant numbering and placement (§9).

## Amended (build)

Rulings and differences from the build (2026-11-02, branch `apron-tenons`, commits `c848b396..5059d250`, and AT-SD10 from the final review's fix; this record follows in its
own commit; inv 67 new; records in invs 15, 16, 33, 38–41, 44, 45, 47, 48, 50, 51, 56, 57, 61–64 and 66, and fu 673, 674, 682,
707–734). **Status: AWAITING the user's approval.** Each line says what was built and what it costs if the call is wrong. The body
passages corrected in place are marked with these ids.

**Spec differences**
- **AT-SD1 — §4.2's and §10's default tenon length is exactly 1/2" on the stool, not 9/16" (Task 8).** The builder's exact search
  (§4.2's rule, as written) gives 1/2" at the default 1/8" offset and 3/8" centred; at 9/16" the side apron refuses (`Front right's
  mortise would meet another mortise …`), at 1/2" all four add clean (8 joints). The spec's sampled 9/16" and 7/16" were the
  MORTISE depths (length + 1/16"), and its "11/16" at 1/4"" is out of range (`offset < (3/4 − 1/4)/2 = 1/4`). §4.2 and §10 item 1
  corrected. *Cost if wrong:* none (measured and pinned); a 1/2" tenon is the shorter one the spec already accepted as short.
- **AT-SD2 — Level the ends and Tenon the legs CARRY a leg's mortises (§6, as written); the build's earlier refusal was REVERSED
  (Task 7 review).** The plan had Level the ends refuse a mortised or rect-tenoned part; that stranded a leaned mortised leg
  unlevelled and broke G2 (lean edit → re-level → Fit again). Built: `levelEndMortises` re-anchors each mortise (side-face stations
  and insets shift with a moved end; an end-face mortise deepens and, tilted, slides its crossing), every world prism kept to 1e-9;
  `LEVEL_CUTS_MORTISE` (`Levelling the ends would cut away a mortise — move it or remove it first.`) refuses only a mortise the
  loader would drop (`storableMortise`), a partly cut one carried and KEPT with its fault (inv 50's rule); the refusal stays for a
  RECT-TENONED part only (`Remove <Part>'s tenons first, then level the ends.`: its shoulder is measured from the end that moves).
  §6's row amended. *Cost if wrong:* none known. **The user was told of the refusal call; it was reversed.**
- **AT-SD3 — §4.1's linked-leg mortise reuse is by `seatedInMortise`, not `MORTISE_FIELDS` exact (Task 8 review).** Exact equality held
  only at the fixture's own coordinates; off them (the stool translated by (0.7, −1.3)) the linked mate's mortise differs by ulps and
  Add would have refused. Reuse now asks the joint's own test (the dowels' precedent, aprons §6.1); a same-face mortise the plan meets
  without seating still refuses `apronDifferentMortise`. §4.1 corrected. *Cost if wrong:* none known.
- **AT-SD4 — §5.1's "removing one leg's mortise reports the apron `unsupported`" was wrong (Task 5).** It contradicts §5.1's own "one
  seated tenon is a joint": the other end's joint still holds the apron toward the floor (dowels pin the same, "one dowelled end is
  enough"). Built and pinned: one mortise removed → `overlap` only; both removed on a free-standing raked pair → both overlaps and
  `unsupported`. On the stool, both removed reads overlaps only (checked for the browser list): the apron stays grounded through a part it
  touches, and an overlapping part is never also reported hanging. §5.1 corrected. *Cost if wrong:* a one-ended apron reads held (its overlap is
  still reported).
- **AT-SD5 — §5.1's seat is DIRECTED, and either edge pairing seats (Task 5).** "Parallel" alone would seat a tenon entering from
  behind the mortise; the tenon's outward axis must point the same way as the mortise's. The section may pair width ↔ long or width
  ↔ short (the same rectangle stored either way); the planner and finder never assume width ↔ long. §5.1 corrected. *Cost if wrong:*
  none known.
- **AT-SD6 — §3.4's tenon `size` fault is STRICT on both sides (Task 3 review).** `inset + size < dimension`, so a zero shoulder on
  EITHER side faults (the spec's `≤` let a tenon flush with the far face pass while an inset of 0 faulted), matching the Offset
  field's "a positive outside shoulder". §3.4 corrected. *Cost if wrong:* a barefaced tenon cannot be stored (fu 717).
- **AT-SD7 — §5.1's "1/32" off the axis seats nothing" sits exactly on `TOUCH` (Task 5).** The rule ("within `TOUCH`") admits 1/32";
  pinned at 1/16" refused and 1/64" seated, as the dowel round did (AP-R2). §5.1 corrected. *Cost:* none.
- **AT-SD8 — §4.3's "one closure may hold both kinds" cannot hold (Task 9).** The closure joins aprons through a SHARED row or
  mortise; a dowelled apron uses only rows and a tenoned one only mortises, so each closure holds ONE joint kind. A dowelled and a
  tenoned apron on one leg re-fit as two closures, in either order, with identical clean results (pinned). Joining by leg would break
  the pinned dowel closures. §4.3 corrected. *Cost if wrong:* none (fu 720, record-only).
- **AT-SD9 — §4.3's stale finder measures from the SHOULDER, not "nearest that axis" (Task 9 review).** Distance to the infinite
  axis line tied two in-line aprons on a middle post. Built: the free mortises of the tenon's section (either pairing, 1e-9) whose
  world axis faces the tenon's run within 45°, the nearest by tenon shoulder centre ↔ mouth centre (the dowels' `usedRows` and the
  stretchers' `usedRow` precedent); a tie within 1e-9 refuses `apronAmbiguousMortise` (`<Leg> has two mortises this tenon could be in
  — remove one.`). §4.3 corrected. *Cost:* none.

- **AT-SD10 — linked legs whose aprons' outsides face opposite ways (the final whole-branch review's I1; the controller's ruling
  2026-11-02).** A plain table of four turn-0 legs linked as ONE Shape got only the front apron at the default 1/8": the back
  refused `Back left already has a different mortise there — remove it first.` (and following that advice took the front apron's
  mortise away through the link), the sides `… would meet another mortise`. Cause: the Shape stores ONE leg-local mortise, and
  the link maps the front legs' faces onto the back legs' same faces, whose aprons' outsides lie the other way; the stool's
  diagonal links map outside to outside, so its tests never showed it. Built: **(a)** THE decider `linkedOutsideClash`
  (`aprons.ts`) plans each end's mortise centred and at a positive probe offset, writes both through the link (`mapWorld`), and on
  every other part that receives them compares the copies' shift along the cross axis of the face they land on with that part's
  own outside (§4.2's rule) — direction only, so the default and the refusal agree; every receiving face is judged, an apron there
  or not (conservative; a mate in the same row always agrees). `defaultTenonOffset` (beside `defaultTenonLength`, memoised the
  same way in the panel, and fed into the length default) is 0 when it fires, else 1/8" (3 mm). **(b)** On Add, a typed offset
  above 0 when it fires refuses `apronLinkedOutsides` (`apronText.ts`; `<Leg> is linked to <Mate>, and their aprons' outsides
  face opposite ways — use Offset 0, or unlink the legs.`; copy review fu 716), after the frame and before the per-end loop; Fit
  keeps its tenons as found and never asks it. **(c)** A same-face mortise the plan meets refuses `apronDifferentMortise` ("remove
  it first") only when no tenon is seated in it through ANY user of its storage target (`metMortise`); seated in the leg itself
  it is `apronTaken`, naming the holder (so the pinned top-15.5 case on the stool now reads `These legs already have an apron at
  that height: Apron.`), seated only through a mate it is `apronLinkedSeated` (copy review fu 716: `<Leg> is linked to <Mate>, and the mortise there holds
  <Mate>'s apron — unlink the legs.`; was `apronLinkedOutsides`) when the decider fires for the pair, else
  `apronTaken` (an agreeing link: on the diagonal stool a lower back apron meets the front apron's copy, and is told it is taken). Pinned: the linked table defaults to Offset 0
  and a 1/2" tenon for all four pairs and all four add at the panel's defaults (8 joints, the check clean; the same through the
  panel); a typed 1/8" refuses for every pair, naming the leg and mate, nothing written; unlinked it keeps 1/8"; the diagonally
  linked stool keeps 1/8" for all four pairs in the fixture's order; the pre-fix state (the front apron at 1/8" on the linked
  legs) refuses the back apron with the link sentence. §4.1 and §4.2 amended in place. *Cost:* linked-leg tables whose links
  disagree get CENTRED tenons by default, and a centred tenon's mortise sits nearer an adjacent face's, so on thin legs the
  default length can be shorter (the stool's centred default is 3/8" against 1/2" at 1/8"); on this table the 1/8" default would
  have been 5/8" and is now 1/2" (the 5/8" never added). `apronTaken`'s "These legs already have an apron at that height" is
  said of a mate's apron too (through the link), and of one at a NEAR height the plan meets; wording to the copy review (fu 716).

**Build rulings**
- **AT-R1 (plan R1, Task 8) — `apronFrame` is called UNCHANGED, then the stock grows by both tenons and its min corner moves back by
  the min tenon's length; the end miters' `points` are left unchanged** (they are depths from their own end, so the cut moves out with
  the stock by exactly the tenon length; adding L would put the tip on the leg face). Pinned by the shoulder-on-face test (1e-9).
  `apronFrame` stays the ONE frame. *Cost if wrong:* a second frame path later.
- **AT-R2 (plan R2, Task 4) — drawings tag a rect tenon's edges `'tenon'`, by geometry (`onRectTenonSurface`), after an angle tag**, not
  by the faces' `rtenon` tag (the main body's shoulder cap carries it across the whole section). *Cost if wrong:* an untagged or
  mis-tagged tenon line on Plans (cosmetic).
- **AT-R3 (Task 2) — the mortise's `σ` is `sign(from)·sign(alongFrom)·sign(acrossFrom)`; its overall sign is a convention.** The mirror
  test pins σ's dependence on every flag (the corners are compared as a set, so −σ would be equally equivariant); Add apron's
  `mortiseFor` round trip pins the sign the planner writes. *Cost:* none (geometry is consistent whichever sign one function defines).
- **AT-R4 (Task 2) — `mortiseFaults` judges cuts, zones, curves and profiles against the whole PRISM's box, not the mouth's**
  (conservative, as holes judge their whole span: the mouth's box has no extent on the face axis, so a dado reaching the bottom from the
  far face would be missed). Bands: with `bandTypes`, a banded entry face, an unknown band type or a strip meeting the prism faults;
  without them ANY band faults; the planners, checks, cut list and key pass the document's types. *Cost if wrong:* an over-report near a
  feature or on an edged part without types.
- **AT-R5 (Task 3) — a bevel or a round tenon on a rect-tenoned end reports both `end` and `clear`** (conservative; a doubled note).
  `shoulderPlane` returns null on an end with no tip (callers read built tenons only). *Cost:* a doubled note (fu 731).
- **AT-R6 (Task 4) — probes and snaps.** The probes use a new `inMortiseAir` (open across the section, closed at the caps: the mouth is
  air, as `insideHole`); rect-tenon waste is air to `stockProbe` (`rectTenonWaste`) and the tenon's corners are snap points, with the
  shoulder face's outer corners kept (they lie on drawn edges, where a woodworker measures a shoulder from); a faulted mortise's lines
  and corners are clipped to the stock and its centre offered only on the stock (inv 16). *Cost if wrong:* extra markers.
- **AT-R7 (Task 4 → 6) — round and rect tenon ids share ONE id scope per board** (the loader's `takeId` set; the store mints both
  through `nextId()`), so `featureTag(id, 'tenon', tid)` never names two tenons. *Cost if wrong:* a Plans key line on the wrong tenon.
- **AT-R8 (Task 7) — box joints and dovetails refuse a part with mortises as well as one with a rect tenon (`featureOf`); the cam joint
  refuses a rect-tenoned end.** The corner planners move ends through `resizeEnd`, which rebases holes but not mortises, and test holes
  against the corner region, never mortises. *Cost:* a conservative refusal (fu 721).
- **AT-R9 (Task 7) — joinery and Repair refuse a project with either key (`rectJointRefusal`, `joineryRefusal`'s THIRD step, before
  `compoundRefusal`), and a joined Refine refuses one up front, before any paid call.** The joined-Refine allowance (corner-jointed and
  headed parts) does not gain them: its re-join refuses any document holding one. An unjoined Refine keeps them all, assemblies
  whole (the user's ruling). *Cost:* none (fu 722).
- **AT-R10 (Task 7 review) — `isLevelled` judges the ends' GEOMETRY** (it plans without the rect-tenon key), so a levelled tenoned or
  mortised leg reads levelled (Lean's stale note, Bore leg sockets' `tenonInSeat`); and **`holeFaults` faults a bore meeting a mortise
  (`meets-mortise`)**, the ONE strict hole decider closing a latent under-report for every bore planner (stretchers, aprons' dowels, cam,
  Bore leg sockets, the Holes panel). New copy (fu 716). *Cost:* none.
- **AT-R11 (Task 9) — Fit the apron again does NO length search.** Re-raking the stool's front legs 8° → 10° with the default 1/2"
  tenons makes the front closure's new mortise meet the side apron's and Fit refuses (`Front left's mortise would meet another mortise
  …`); Add's own default at rake 10 is 7/16", and a 7/16" stool re-fits clean (both pinned). *Cost:* a user who re-rakes removes and
  re-adds the apron at a shorter tenon (fu 719). **Reversed 2026-12-10 (fu 719):** Fit now searches the tenon length on that refusal
  (`docs/invariants.md`, inv 66's Fit again).
- **AT-R12 (Task 9) — every re-fit refusal names the real apron** (`keep.name`, for dowels too: the planner had named a fresh `Apron (n)`,
  a latent bug in the dowel path). *Cost:* none.
- **AT-R13 (Task 9) — linked tenoned aprons.** Two linked aprons whose shared tenon sits toward the outside of one and the inside of the
  other refuse with their own sentence, `apronLinkedTenons` (`These linked aprons share one tenon, offset toward the outside of one and the
  inside of the other: <names> — delete one, fit the other again, then add it back.`; the remedy pinned in that order, since unlinking
  alone refuses `apronClosureDisagrees` and a delete-then-add without the Fit refuses `apronDifferentMortise`); `apronLinkedDisagree`
  fires only when the two lowered patches really differ, its wording back to the aprons round's. The readout appends `offset <o> toward
  the <side>` (the plan's Global Constraints; unequal ends print both). *Cost:* wording only.
- **AT-R14 (Task 9 re-review) — the stale finder's facing filter is within 45°** (`dot > cos 45° · |axis|`); a 354-case sweep found no
  fixture telling it from `dot > 0`, accepted. *Cost:* none known.
- **AT-R15 (Task 6) — the mortise line's tilt words say `chopped`, not `bored`** (`tiltText` takes a verb; holes byte for byte), and
  its station and inset words are a hole row's. The cut-list lines are one per tenon (`Tenon <t> × <w>, <L> long — length includes
  it`, `; shoulders at the end-cut angle` only on a mitred end) and `Mortise <short> × <long> × <depth> deep in …`, not §5.3's drafts.
  *Cost:* copy only (fu 716).
- **AT-R16 (Task 7) — a round tenon's add or edit is refused when it ADDS an `end` or `clear` fault to a rect tenon on the part**, judged
  by `rectTenonFaults` itself (a fault already there is not blamed); `tenonFaults` (round) was left as it was. *Cost:* a loaded file
  holding both builds the round tenon, the rect one faulted, unremarked on the round tenon's line (fu 731).
- **AT-R17 (Task 7) — test-file substitutions accepted** (`leanKeep.test.ts` / `rectTenonsRefine.test.ts` for run.test.ts;
  `cornerPlanFeatured.test.ts`; `store.mortises.test.ts`; `store.stretch.test.ts`). *Cost:* none.
- **AT-R18 (Task 10) — the Joint select keeps the mounted fields' refusals on a switch, re-judges the offset on Tenon and Thickness
  edits (its alert, Add disabled) and is labelled `Apron joint`** (a second `Joint` select exists for corner joints). *Cost:* none.
- **AT-R19 (process) — the round ran on branch `apron-tenons` in the main checkout** (the dev server runs from it, as the aprons round
  did). The records placement: the invariant and module-map texts every task deferred land in this commit; `rectTenonText.ts` joins the
  `→ units` list in `docs/module-map.md`, where that list lives. To stay under CLAUDE.md's ~60KB, the condensed texts lost DETAIL only (fix round 1 restored three rules the first pass
  had dropped from invs 61, 62 and 65): inv 38's list of dovetail contact boxes, inv 62's key names and fault order, inv 61's part-local
  segment terms, inv 65's key and notice mechanics, the dowel pair's description in inv 66, two function names in the
  construction-lines row, and the Versioning line's field names; each is in the full text or `docs/module-map.md`. *Cost:* none.

## Copy review (2026-11-02, fu 716)

Reviewed by Claude at the user's request, after the deploy (`5e5d88f7`). Four strings reworded; every other string in fu 716's
list is kept as built.

- **The readout at Offset 0** (`apronReadout`): `… at each end, centred`, in place of `offset 0" toward the <side>`, which read as
  an offset with a direction. A non-zero offset keeps its clause.
- **A mortise seated only through a link mate** (`metMortise`): new `apronLinkedSeated`, `<Leg> is linked to <Mate>, and the mortise
  there holds <Mate>'s apron — unlink the legs.` The old `apronLinkedOutsides` told the user to `use Offset 0`, which never fixes
  this case (a centred mortise still meets the mate's), and said so even to a user already at 0. After unlinking, the leg's own
  copy is an unused mortise (`apronDifferentMortise`), the usual next step. The typed-offset refusal keeps `apronLinkedOutsides`.
- **The off-flat words**: `<Leg>'s mortise would run off the leg's face or into another feature — …` and `The mortise would run off
  its face or into another feature — move it or tilt it less.`, in place of `not lie wholly on the leg's face` / `in its face`:
  the fault also covers a cut, dado, joint zone, curve, profile or band meeting the mortise (Task 2's note).
- **Properties' tenon group name** (accessible name only): `Tenon at the length min|max end`, the cut list's end words, in place of
  `min tenon` (the final review's M4).

Kept on purpose: `turned <n>°`'s signed degrees (the sign is a convention the Plans drawing shows; words for its direction only if
asked); Refine's `with a part with a tenon or mortise`, which matches its round-tenon and leaning siblings.
