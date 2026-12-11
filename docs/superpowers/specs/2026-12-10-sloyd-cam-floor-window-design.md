# Sloyd — the cam's floor window (fu 599): design

Status: DRAFT 2026-12-10, for the user's review (builder check done; the user's ruling on near-touching pairs in §3.1). Follow-up 599 (`docs/follow-ups.md`). Extends the cam-and-bolt spec
(`2026-10-30-sloyd-cam-and-bolt-design.md`, "the base spec" below). The base spec's §2 non-goal named this: "an edge bore
... that dips into the cam's floor ... needs ... a floor opening". Calls marked **my call** are Claude's; the rest is the
user's.

## 1. What and why

Real cam fittings are drilled to catalogue depths. Häfele lists a **13.5 mm** cam bore for 19 mm board. With the 8 mm
bolt at mid-thickness, the bolt's section reaches exactly 13.5 mm on 19 mm board (it TOUCHES the floor) and 13.525 mm
on 3/4" (19.05 mm) board (it dips **0.025 mm below the cam's floor**). Base clause 4 requires the bolt's section to sit strictly inside the cam's depth, so Sloyd refuses the
catalogue depth today. Since fu 599's narrowing (`3a9658b5`), it refuses with a clearer sentence ("make the cam at least
13.6 mm deep"), but it still refuses a depth a woodworker reads straight off the hardware's sheet.

The real drill does the obvious thing: the bolt bore runs on below the floor and cuts a groove in it. This round makes
Sloyd recognise and model exactly that.

## 2. Goals, non-goals, anti-goals

**Goals**
- A pair whose bolt dips below the cam's floor is recognised as a pair (the user's ruling: **up to the bolt's centre
  line**, so a groove no deeper than the bolt's radius).
- The model is the TRUE shape: the cam's wall window opens down into the floor, the floor has a slot, and the bolt's
  round wall runs on below the floor to the bolt's end (the groove). Watertight, as a clean pair is today.
- Every reader of a pair that draws, edges, outlines or voids it shows the groove. Readers that judge, count or print
  need no change but inherit the wider recogniser (§6).
- The refusal for a cam still too shallow names the shallowest depth that now pairs (§3.3).

**Non-goals**
- A bolt whose centre line is at or below the floor (the user's ruling, option (b) declined).
- A bolt meeting the cam's MOUTH plane, a through cam, a bolt that runs on past the cam's far wall: unchanged, still
  faults (base §2).
- The Cam lock preset's depth (`t/2 + 4 mm + 0.5 mm`, rounded up) is unchanged (**my call**: existing presets and new ones
  keep a clean pair; a user types their hardware's number, which now pairs). A later follow-up may offer catalogue depths.
- No schema change (§7).

**Anti-goals** (would make this a failure even if it "works")
- A pair that is not dipping changes by a single byte: mesh, rims, drawings, diagrams, voids, text (`drawingIdentity`,
  `diagramIdentity`, the existing watertight and perf guards all unchanged).
- Any drawn shape that differs from the stored numbers (no "draw the cam a hair deeper"), with ONE ruled exception: a
  touching pair (§3.1) is drawn exactly touching, at most DIP_MIN (1e-4", 0.0025 mm) from its numbers, far under any
  display precision. Stored numbers, faults, text and every judging reader stay exact.
- Cracks or pinholes in the mesh (the B approach was declined for this).
- A recogniser decision that depends on the facet count (the recogniser reads the TRUE circles, base §3.1).

## 3. The recogniser

### 3.1 Clause 4, widened (the ONE home stays `camBolt.ts` `meets`)

Let `t` be the bolt's centre and `D` the cam's floor, both measured from the cam's mouth along the cam's axis (`a`),
and `r` the bolt's radius. Clause 4 today: `t − r > HOLE_EPS` and `t + r < D − HOLE_EPS`.

Widened: the mouth side is unchanged (`t − r > HOLE_EPS`); the floor side holds when `t < D − DIP_MIN` (the bolt's
centre line is above the floor: the user's ruling) and the pair then falls in exactly one of THREE cases, by
`δ = t + r − D` (how far the bolt's section passes the floor):
- **clear**: `δ < −DIP_MIN`. Built by today's paths, byte for byte.
- **touching** (new; the user's ruling 2026-12-10, "draw them as touching"): `|δ| ≤ DIP_MIN`. RECOGNISED, and BUILT as
  if `δ = 0` exactly (§4.1). This is Häfele's 13.5 mm on 19 mm board (`δ = 0`).
- **dipping** (new): `δ > DIP_MIN`. Built with the groove (§4). Häfele's 13.5 mm on 3/4" board (`δ ≈ 0.00098"`).

Past the centre line (`t ≥ D − DIP_MIN`) the pair is not recognised and stays `meets-hole`, as today. Pairs today
recognised with a clearance between HOLE_EPS and DIP_MIN move from the clear build to the touching one; those were
degenerate on today's path (its bowed-row sag goes to zero), and the change to their drawing is under DIP_MIN.

**`DIP_MIN` = 1e-4 inch (about 0.0025 mm), my call.** Why a floor at all: as the dip goes to zero the MESHED slot (§4
builds it on the 48-gon, where only the extreme vertex dips until δ reaches r(1 − cos(π/48)), 0.0013" for an 8 mm bolt)
narrows linearly with δ, and the groove's triangles shrink below what the mesh's facing test draws (`facing` under
1e-12), opening the mesh. At 1e-4" the meshed slot on the presets' 8 mm bolt is about 0.003" wide; at the 3/4" Häfele
dip (0.00098") one ring vertex dips and the slot is about 0.030" wide. The builder MEASURES this (the watertight sweep, §8) and may raise it only with a written reason, never as high as
the 3/4" Häfele dip (0.00098"), which must stay a dipping pair. The same margin guards the centre line (a side generator a hair above the floor makes the same slivers
on the wall).

Clause 6 is unchanged for clear and touching pairs and still read on the true circles (a dipping pair reads it on the
inscribed radius: §4): the bolt's whole bottom disc lies inside the cam's cylinder
radially (`s² + r² ≤ R² − HOLE_EPS`). Part of that disc is now below the floor, in wood; that is the groove's end (§4).

Every new comparison is conservative (a borderline case is NOT a pair) and gets a mutation test: each side of each
inequality by one ulp-scale step (1e-12) at the boundary, both margins removed, and the centre-line test flipped to `≤`.

### 3.2 What the pair carries

Nothing new is stored and `Hole.mate` keeps its keys: whether a pair dips is a pure function of the two holes' geometry
(the bolt's centre and radius, the cam's centre, `dir` and `depth`, all already in `mate`). One helper in `holes.ts`
(the builder names it, e.g. `camDip(bolt)`, and its cam-side twin through `mateHole`) answers it, read by every geometry
reader. It is NOT a second recogniser: it is called only on a hole that already has a `mate`.

### 3.3 The near-miss refusal (fu 599's `camFloorReach`, reworked)

`camFloorReach`'s meaning changes from "fails only because the bolt reaches the floor" to "**fails only because the
bolt's centre line is at or below the floor**" (the only floor failure left). Its suggested depth changes from "the first tick past
the bolt's reach" to "**the shallowest tick DEEPER than the cam's current depth at which `meets` holds**", found by
walking up the display ticks (0.1 mm metric, `units.precision` imperial, as today) and confirming each with `meets`,
bounded by `max` (the cam stays blind). `camFloorRefusal` has no holes and `holeFaults` no units, so the fault carries
the exact range of cam depths that pair (computed in `camBolt.ts`, the clauses' home) and the text picks the tick (**my
call**, from the builder check). So the suggestion is the first tick past the centre line that pairs (a dipping pair, or touching for a thin bolt).

The sentence is unchanged: `The bolt bore reaches the cam's floor — make the cam at least X deep.` The ordinary sentence when no tick up to `max` pairs,
as today. The 13.5 mm case no longer refuses at all.

## 4. The shape (exact)

Cam F (axis `a`, radius R, depth D), bolt E (axis `b`, radius r, centre `t` along `a`), `c` the third dimension. For a
dipping pair:

For a DIPPING pair (the touching case: §4.1):

- **The groove** is the part of E's bore below the floor (`a` past D) inside F's footprint, from F's near wall to E's
  bottom. Outside F's footprint E is an ordinary round bore, as today.
- **E's wall**: each generator (a ring vertex ruled along `b`) ABOVE the floor runs from E's mouth to F's cylinder (the
  intersection loop, as today). Each generator BELOW the floor runs from E's mouth to E's bottom. The two facets that
  cross the floor plane are split along their crossing line, a line along `b` at `c = c₁` and `c = c₂`.
- **The groove's end stays inside the DRAWN floor (my call, from the builder check).** Clause 6 is read on the true
  circle, but the floor is the 48-gon inscribed in it, up to R(1 − cos(π/48)) short (0.016 mm for a 15 mm cam). A
  groove end (`Q₁`, `Q₂`) past that chord would cut under the cam's wall facet, a second opening this design does not
  build. So for a DIPPING pair only, clause 6 is read against the inscribed radius `R·cos(π/HOLE_SEGMENTS)`: `s² + r²
  ≤ (R cos(π/48))² − HOLE_EPS`. This makes the dipping case (never the clear one) depend on the model's facet constant,
  an exception to §2's anti-goal, written here with its reason; the 96-segment drawing floor is inscribed outside the
  48-gon, so it holds there too. Real fittings stop the bolt near the cam's centre (`s ≈ 0`), far from this limit.
- **E's bottom** is drawn only below the floor: the part of the bottom ring below the floor, closed by the chord
  `Q₁Q₂` where it crosses the floor plane.
- **F's wall** has a window bounded by the loop's above-floor part and the floor line between the loop's two floor points
  `P₁`, `P₂` (where the crossing lines meet F's cylinder). The window is open at the bottom: no wall between `P₁` and `P₂`.
- **F's floor** is its disc with a NOTCH: the rectangle `P₁ Q₁ Q₂ P₂` (from the wall to E's bottom, between the crossing
  lines) is open into the groove.

**Exactness and watertightness (as base §5.1 and R1):** `c₁`, `c₂` are computed ONCE, on E's FACETED ring (the crossing of
the facet edge with the floor plane), and `P₁`, `P₂` are those lines' points on F's TRUE cylinder, as the loop's points
are today. Every face that shares an edge uses the same numbers bit for bit (F's wall window, F's floor notch, E's split
facets, E's bottom piece), whatever function computes them, so the pair closes with no tolerance. E's ring has vertices
at the exact extremes along `a` (two of k = 0, 12, 24, 36 of 48, which two by E's frame; likewise of 96; checked), so the faceted bolt dips exactly when the true one
does; the recogniser need not know the facets.

`P₁`, `P₂` lie on F's true cylinder, a hair outside F's floor polygon's chord. F's floor polygon INSERTS them between the
two far-ring vertices they fall between, so the floor and the wall share that edge. (It stays a simple planar polygon.)

**Near-vertex cases (left to the builder to make robust, with a required test):** a ring vertex of E lying within a
rounding of the floor plane makes a crossing point coincide with a vertex. The builder handles it (e.g. snapping a vertex
within a tiny tolerance onto the plane, so the crossing IS the vertex), and the watertight sweep (§8) steps the cam depth
across every ring vertex's height.

### 4.1 The touching case

Built as if the bolt's lowest point lies exactly on the floor: E's extreme generator (the ring vertex at the extreme along
`a`, which exists exactly, below) is taken ON the floor plane, so the loop touches F's far row at ONE point `P` (that
generator's point on F's true cylinder at the floor). There is no slot, no groove and no bottom piece. F's window
contour touches the far row at `P` (a pinch: the window is one contour through `P`, not a ring with a hole); F's floor
polygon inserts `P` between the far-ring vertices it falls between; rims are today's (E's closed loop, F's far ring with
`P` inserted). The builder shows it watertight like every clean pair.

A clear pair takes today's paths unchanged (`camLoop`, `camWall`, the bolt band), byte for byte.

## 5. Readers that draw it

### 5.1 The mesh (`grainTiling.ts` `holeMesh`)

- **Bolt** (`mate.role === 'cam'`): the band from the mouth ring to the loop for above-floor generators, full length for
  below-floor ones, the two split facets, and the bottom piece (§4).
- **Cam** (`mate.role === 'bolt'`): `camWall`'s window, now open at the bottom (its outer contour is no longer a ring with
  a hole; today's bowed-row trick, which assumes the loop clears both rows, needs reworking for the far row: the builder's),
  and the floor disc with its notch (earcut, as `camWall` uses).
- The faulted (clip) path clips the same triangles to every body, as today; not watertight, as no faulted hole is (base
  R2).
- Normals: E's pieces radial to E, F's radial to F, the floor and E's bottom flat. Creases at every edge in §5.2.

### 5.2 Rims (`holeRims`, viewport edges, inv 16)

Each crease drawn once (the builder assigns which hole draws each):
- E: the mouth ring; the loop's above-floor part, an OPEN polyline `P₁ … P₂`; the slot's two lines `P₁Q₁`, `P₂Q₂`; the
  bottom ring's below-floor part `Q₁ … Q₂`; and the chord `Q₁Q₂` (E's end face meets F's floor).
- F: the mouth ring; the far ring with `P₁`, `P₂` inserted and the run between them LEFT OUT (the window opens there, no
  crease).

### 5.3 Drawings (`holeDrawing.ts` `boltLines`, `camLines`)

- E's wall silhouettes: a generator above the floor ends on F's cylinder (today); one below the floor runs to E's bottom.
  E's bottom rim: its below-floor part and `Q₁Q₂`. The loop rim: the open polyline. The slot lines.
- F: its floor rim broken between `P₁` and `P₂`; `camLines`' window split already clips at the floor (`hi < depth`), so
  its silhouettes need no change; the builder confirms with a test.
- Hidden-line handling, `visibleOnly` and tags as today. `drawingIdentity` holds for every non-dipping pair.

### 5.4 Part diagrams (`diagram.ts`)

- In F's entry view (down the cam's axis), E's band today ends on F's circle (`√(R² − r²)`). For a dipping pair the band's
  part between `c₁` and `c₂` runs on to E's bottom (the groove, seen through the floor's slot). The builder picks the
  representation within `DiagramHoleSide` (e.g. the band ends on the circle as today and a second band, `c₁..c₂` wide, runs
  from the circle to E's bottom with a bottom line), adding only what this needs; an unpaired or non-dipping band is byte
  for byte as before (`diagramIdentity`).
- In the view across both axes (along `c`), E's band below the floor line runs to E's bottom with its bottom line there;
  F's wall gap is as today.
- In E's entry view, nothing changes.

### 5.5 X-ray voids (`holeFaults.ts` `holeVoid`, fu 830)

The bolt's void gains the groove, and the CAM's void changes too: today it takes the ordinary branch (a closed
cylinder with a full floor cap), and for a dipping pair that cap would cover the notch. `VoidCap` is a ring or an
annulus and `holeVoids.ts` fans each cap from vertex 0, so a notched floor needs a new cap form or a partition of the
cam's void (the builder's). The pieces stay CONVEX and closed but where they open into another void, and no region is
covered twice. A clear pair is unchanged; a touching pair follows its rims (fu 830). *(Amended in place 2026-12-11, ruling R13: the user's touching ruling, §3.1 and §4.1, changes a touching pair's drawn shape in every reader, so only a CLEAR pair is byte for byte; the old sentence read "A non-dipping pair is unchanged".)*

### 5.6 Unchanged by construction (stated so the plan pins them, not rebuilds them)

- **Section caps** (`sectionCaps`): both bores' full prisms are subtracted, which already includes the groove.
- **Snap points:** mouth centres only.
- **Regions, boxes, inside tests** (`holeRegion`, `holeTouchesBox`, `featureZones`, `section.ts`: per-bore boxes;
  `insideHole`: the cylinder): the groove is inside E's own box and cylinder.
- **Faults:** E is judged as its whole cylinder by every rule but the exempted partner meeting (base §3.2). A groove that
  would break out of the board's back face is already `breaks-out` on E, refused as today. A third hole met by the groove
  is found by the exemption's keep-searching rule.

## 6. Readers that inherit the wider recogniser (no code change; pin with tests)

`camPartners`, `camPairRows`, `camRowIds` and everything reading them now include dipping pairs:
- the Holes panel's pair line and summary, and the cut list's one line (`holeText.ts`);
- `Cam locks` hardware counts (inv 55, `hardware.ts`);
- the joined recogniser `camJoints` and support (d) (inv 39), `camJointPlan`;
- the exemption in `holeFaults`, and the no-socket rules (`tenonJoints` `seatedIn`, `stretchers` `usedRow`,
  `dowelJoints`);
- `separatesPair`: an edit from a clear pair to a dipping one (deepening the bolt, thinning the cam) no longer separates
  it, so it is accepted; one past the centre line separates it and is refused, as today.

Each gets one pinning test on a Häfele-depth pair (13.5 mm cam, 8 mm bolt at mid-thickness of 3/4" stock).

## 7. Versioning

No bump (base §3.1's harm argument, argued for THIS change): a build from before it, loading a dipping pair, keeps both
rows (well-formed rows are kept) and shows a kept `meets-hole` fault and the two bores drawn through each other. Nothing
is dropped or rewritten, no wrong number is autosaved, and there is no refusal gate to protect. Production today does
exactly that with such a pair. Rollback to `3a9658b5` costs nothing.

## 8. Tests and checks

- **Recogniser** (`camBolt.test.ts`): Häfele 13.5 mm pairs on 19 mm (touching) and on 3/4" (dipping); each boundary of §3.1 by mutation; the near-miss refusal's two
  regimes (§3.3) with their ticks, metric and imperial.
- **Watertight** (`curvesWatertight.test.ts`): touching pairs (`δ` = 0, ±DIP_MIN) and dipping pairs on a plain part (Häfele's 3/4" dip; a dip just under the
  centre line; just past `DIP_MIN`); on a curved part; on a mirrored part; beside a counterbore; and a SWEEP of the cam depth
  in small steps from the centre line to the clear case, crossing every ring vertex's height and both edges of the touching band (§4).
- **Byte identity:** every existing pair test, `drawingIdentity`, `diagramIdentity`, and the voids' tests unchanged.
- **Perf** (`holesPerf.test.ts`): a part with four dipping pairs under the existing budgets (≤ 40 ms healthy, ≤ 100 ms
  faulted, the minimum of 9). Never raised.
- **Rims, drawings, diagrams, voids:** each new line or piece asserted on the Häfele case and a deep dip.
- **Browser check** (`docs/browser-verification-cam-floor-window.md`, the user's Chrome on the dev server): type 13.5 mm on
  a Cam lock's cam in a 19 mm part (touching) and a 3/4" part (dipping): accepted, pair line shown; the groove seen in the viewport with Section through both
  bores and in X-ray; the edges; the Plans sheet and part diagram; a deep dip; a cam past the centre line refused with the
  new depth.

## 9. Records owed with the build

- `docs/invariants.md` inv 50: clause 4's dipping case and `DIP_MIN` in the full text; CLAUDE.md's condensed inv 50
  needs no new words unless the builder adds a ONE-home.
- Base spec: an "Amended" note pointing here for clause 4 and §5.
- `docs/module-map.md`: the new helper(s); `docs/follow-ups.md`: 599's Status.

## 10. Left to the builder

- Names (`camDip`, any new rim or loop helper), and whether `camLoop` grows a variant or a sibling.
- The triangulation details of F's open window and notched floor, within exactness and watertightness (§4).
- The near-vertex robustness mechanism (§4), with the sweep test.
- The X-ray void partition (§5.5) and the part diagram's representation (§5.4), within their stated limits.
- Which hole draws each shared crease (§5.2).
