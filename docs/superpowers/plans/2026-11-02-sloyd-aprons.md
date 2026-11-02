# Aprons between splayed legs (fu 480) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** With two upright legs selected, one action adds a plumb apron between them at a typed top height. Each end is cut to its
leg's face (a single or compound end miter), and N dowels join each end: N blind bores in the apron's end, entering through the
end cut's face, coaxial with N tilted blind bores in the leg. The design check holds the apron by its two dowel joints. A second
action re-fits it after the legs change. No schema change.

**Architecture:**
- **`holeFaults.ts`** gains ONE recogniser, `cutEntry`: a square, headless, blind bore on a part's `length` face that ENTERS
  THROUGH an end miter's face (spec §3.4). `offFlat` exempts that one cut for that one bore; `holeInStock` stays false for it, so
  the mesh draws it on the faulted hole's CLIPPED path (its wall stops at the wood; no new mesh code). The drawings, snap points
  and bench text learn the cut-face mouth.
- **`dowelJoints.ts`** (new, `document` layer): THE dowel-pair and dowel-joint recogniser (spec §5.1). `designCheck.ts` adds its
  joints to inv 39 (d)'s `partners` beside the round tenons'.
- **`legSockets.ts`** gains `dowelLegRow`, a leg bore of a TYPED depth over the existing ONE core `boreRow`.
- **`aprons.ts`** (new, pure, `document` layer) is the ONE apron planner: the frame (run, section, end cuts, length), the add plan
  (dowel stations, default depths, stagger, linked reuse), the structural finder and the re-fit closure. Strings live in
  `apronText.ts` (it takes the `→ units` edge). Geometry reused from `stretchers.ts` where it is the same thing (`rungLine`'s run,
  the leg refusals), never copied.
- **`store.ts`**: `addApron`, `fitApron`, each ONE `edit` through `mapWorld`, ending in `judgeHeld()` (the stretcher actions' shape).
- **`panels/Apron.tsx`** (new): the multi-selection section and the apron's readout.

**Tech Stack:** TypeScript, React, Zustand, Vitest (`npx vitest run <file>`), and `npm run build` (the typecheck gate).

**Spec:** `docs/superpowers/specs/2026-11-02-sloyd-aprons-design.md` (APPROVED 2026-11-02). Read it first, then the stretchers spec
and plan it copies (`2026-10-25-sloyd-stretchers-design.md`, `docs/superpowers/plans/2026-10-25-sloyd-stretchers.md`) and
`src/document/stretchers.ts`. Where this plan and the spec differ, the spec wins and the difference is reported.

## Global Constraints

- **No schema change.** `CURRENT_VERSION` stays 36; `types.ts` gains no field. A project with no apron, no bore entering through a
  cut face and no dowel pair is byte for byte as before: every existing test passes unchanged.
- The apron is an ordinary part: posture `on-edge`, unleaned, rotation 0 (runs along world X) or 90 (along Z); its section is
  width (vertical) × thickness (horizontal); its end cuts are ordinary `AngleCut`s (`kind 'miter'`, `face 'length'`, `along` the
  width; `across: { rise, from }` when the leg cants across the apron, `rise` in (0, 1]); its dowel bores are single-hole rows.
  Each leg's dowel bores are single-hole blind rows on the leg (a linked leg's on its Shape, inv 45).
- Geometry (spec §3), comparisons at `1e-9` unless stated:
  - the run: each leg's `partAxis` point at the apron's mid-height `y_m = top − width/2`; the two must differ in exactly one of X
    and Z to **1e-6**; the centre plane is exactly axis-aligned through their midpoint (Add: offset 0; Fit again: the kept offset);
  - each end's cut plane IS the leg's entry face plane (`rungEntryOf`, toward the other leg) in the apron's frame; the stored
    `length` is the long-point distance, EXACT (never rounded); no apron point lies inside a leg's wood;
  - reach: every corner of each end section lies on the leg's entry face inside its rectangle (`faceCrossing`) AND on the kept
    side of every leg angle cut (`keptHalfSpace`), else out of reach;
  - dowel stations: N centres on the centre plane in thickness, one centred in each of N equal width bands, then all shifted by the
    stagger `s` (Add: the first clear of 0, +g, −g, +2g, −2g, …, `g` = `snapStep`; each centre ≥ `d` from the apron's top and
    bottom faces, else that shift is skipped);
  - leg bore: along its dowel's line (parallel to the run, through the station), into the entry face, depth along the bit from the
    mouth = **depth in leg**, exact; tilt bound `withinTiltBound`;
  - apron bore: square, `face 'length'`, `from` that end, along its dowel's line, stored `depth` = its run through the end cut's
    waste + **depth in apron** (exact).
- Defaults (spec §4): Top = the lower of the two legs' highest world Y (`partBounds(leg).max[1]`), rounded DOWN to the grid; Width
  3" (metric 75 mm); Thickness 3/4" (19 mm); Dowels 2; Dowel diameter 3/8" (10 mm); Depth in apron 1" (25 mm); Depth in leg =
  `defaultLegDepth` (Task 5): the largest grid multiple ≤ 1" (25 mm) whose bore's deepest point (leg-local, along the entry face's
  axis, the tilt included, `holeRegion`) stays at least `d/2` short of the leg's centre plane parallel to the entry face, the
  smaller over the two legs; on the stool's 1-1/2" legs about 1/2" (the test pins the actual value).
- Copy (verbatim; one home `apronText.ts` for the new ones; every one goes to the copy-review follow-up):
  - not square: `These legs aren't square to each other at that height — an apron must run straight along the front, back or sides.`
  - out of reach: `<Leg> doesn't reach that height.` (stretchers', reused)
  - containers: `Select two legs in the same assembly.` (reused)
  - mirrored copy: `An apron can't join a leg inside a mirrored copy yet: <Leg>.`
  - turned leg: `Set <Leg> square to the sides first (Lean).` (reused)
  - too few: `Fewer or smaller dowels would fit this apron.`
  - leg bore fault: `<Leg>'s dowel holes would <words> — choose a different height, or smaller dowels.` (`<words>` as
    `socketFaulted`'s)
  - too steep: `socketTooSteep(<Leg>)` (existing)
  - end too steep: `<Leg>'s face is too steep for an apron's end cut.` (a `rise` past 1)
  - taken: `These legs already have an apron at that height: <Apron>.`
  - different holes: `<Leg> already has different holes there — remove them first.`
  - link note (one line per part): `<Part> got these holes too, through its link.`
  - readout: `Between <A> and <B>, top at <h> · <N> dowels <d> × <len> at each end`
  - stale: `No longer fits <A> and <B> — Fit the apron again.`
  - closure: `These linked legs need their shared holes in different places: <apron names>.`
  - turned apron: `<Apron> would now run the other way — add it again.`
  - ambiguous: `<Leg> has two holes this dowel could be in — remove one.`
  - not positive: `An apron's top, width, thickness, dowel size and depths must be more than zero.`
  - bench depth of a bore entering through a cut face: `<diameter> dia × <in-wood depth> deep from the end cut`
  - section heading `Apron`; fields `Top`, `Width`, `Thickness`, `Dowels`, `Dowel diameter`, `Depth in leg`, `Depth in apron`;
    buttons `Add apron`, `Fit the apron again`.
  - Lengths in sentences through `units/length.ts` (inv 52).
- Layer order: `document` imports nothing from `store`, `generate`, `panels` or `viewport`. `holes.ts` cannot import
  `angleCuts.ts` (`bodies → cuts → holes`); the recogniser lives in `holeFaults.ts`.
- Every refusal is decided before any mutation. Each action is ONE undo entry; while exploded (inv 47) or gesturing it does nothing
  and returns null (stretchers ruling T4a). A refusal changes nothing.
- On the dev server: no `localStorage.clear()`; test projects stay (the user's ruling). No paid runs are needed.

## Review Focus

1. **Four aprons on the square stool at the defaults**: every corner's two leg bore sets clear each other (`holeFaults` clean), the
   linked mates' rows are reused by the second apron of each pair, and `checkDesign` is clean (Tasks 5, 7).
2. **A metric project**: Top on the 1 mm grid, the default depths in whole mm, the readout and the bench line in mm (Tasks 5, 8).
3. **Unleaned upright legs** (a plain table): square ends (no angle cut), square leg bores (no tilt keys), the apron bores' stored
   depth equal to the depth in apron (no waste run), the check clean (Task 4, 5).
4. **A leg that only splays in the apron's plane** (rake 0): a single-slope end miter (no `across`); the side apron on the square
   stool takes `across` (Task 4).
5. **Undo** after Add or Fit again restores the document exactly (`toEqual` the before), and a held tape point on a leg survives
   (Task 7).

---

### Task 1: A bore entering through an end cut's face — recogniser, faults, text

**Files:**
- Modify: `src/document/holeFaults.ts`, `src/document/holeText.ts`
- Test: `src/document/holeCutEntry.test.ts` (new)

**Interfaces:**
- Produces:
  - `interface CutEntry { cut: string; n: V3; d: number; run: number }`: the end miter's id, its kept half-space (`n·x + d ≥ 0`,
    board-local, as `keptHalfSpace`) and `run`, the axial distance from the stock end to where the bore's AXIS crosses the plane.
  - `cutEntry(board: Board, h: Hole): CutEntry | null` (exported through `document.ts` beside `holeFaults`): non-null exactly when
    `h` is square (`!tiltedHole(h)`), headless, blind, on the `length` face, and exactly ONE angle cut of `geometryBoard(board)`
    has its removed side reached by the bore, that cut is an end miter at the bore's own end (`face 'length'`, `from` = the bore's
    `from`), and every generator line crosses the plane strictly inside `(0, depth)`: closed form, the plane's axial crossing over
    the mouth disc, `run ± r·hypot(n_u, n_v)/|n_a|`, both in `(HOLE_EPS, depth − HOLE_EPS)`.
  - `offFlat`'s plane test skips the `CutEntry` cut for that hole (via `StockChecks` carrying each plane's cut id, or a board
    argument; the builder's call, but `offFlat`'s output for every other hole is unchanged).
  - `holeInStock` returns FALSE when `cutEntry` is non-null (the clipped draw path, spec §3.4).
  - `holeSizeText(r: HoleRow, units: Units, inWood?: number): string`: when `inWood` is given, `<dia> dia × <inWood> deep from the
    end cut` (head text never applies: the shape is headless). `holeLine` (the bench line) passes `inWood = depth − run` for a row
    whose hole has a `cutEntry`; every other call site is unchanged, so every other line is byte for byte.

- [ ] **Step 1: Failing tests** in `holeCutEntry.test.ts`, on a 20 × 3 × 0.75 `on-edge` part with a single-slope end miter at its
  `max` end (12°, along `width`) and a second fixture with a compound miter (`across`):
  - a 3/8" square blind bore on `length`/`max`, centred on the end, depth = run + 1: `cutEntry` non-null, its `run` equals the
    plane's axial crossing at the centre to 1e-9; `holeFaults` returns `[]`; `holeInStock` false;
  - the same bore with depth = the run − 0.01 (bottom still in the waste): `cutEntry` null, `off-flat` reported;
  - a bore whose disc straddles the plane's far crossing (`run + r·slope ≥ depth`): `off-flat`;
  - a bore at the OTHER end (`min`, no cut there) near the miter: unchanged behaviour (pinned literal faults);
  - a tilted bore through the same miter: `cutEntry` null, `off-flat` (tilted bores are out of scope, report it in the task);
  - a part with a miter AND a bevel both reached: `cutEntry` null;
  - `holeLine` for the entering bore reads `3/8" (10 mm) dia × 1" deep from the end cut`-shaped (the existing diameter text, then
    `× 1" deep from the end cut`); in a metric document the depth reads whole mm (`25 mm deep from the end cut`);
  - byte-for-byte: every existing `holeFaults*.test.ts`, `holeText*.test.ts` and drawing identity test passes unchanged;
  - mutation: drop the `(0, depth)` bound and the straddling case passes (fails the test); drop the "exactly one cut" rule and the
    miter-plus-bevel case passes.
- [ ] **Step 2:** `npx vitest run src/document/holeCutEntry.test.ts` FAILS (no `cutEntry`).
- [ ] **Step 3:** Implement `cutEntry`, the `offFlat` exemption, `holeInStock`'s false, and `holeSizeText`'s `inWood`.
- [ ] **Step 4:** `npx vitest run src/document` PASS.
- [ ] **Step 5: Commit** `feat(aprons): a bore entering through an end cut's face`.

### Task 2: The cut-face mouth in the drawings and snap points

**Files:**
- Modify: `src/document/holeDrawing.ts`, `src/document/snapPoints.ts`, and any further reader the survey in Step 1 finds
  (`diagram.ts`, `section.ts`, `featureZones.ts`, `jointOverlap.ts`, `camBolt.ts` are the candidates)
- Test: `src/document/holeCutEntry.test.ts`

**Interfaces:**
- Consumes: `cutEntry` (Task 1).
- Produces: `cutMouthT(board: Board, h: Hole): number`: the axial offset of the drawn mouth along the axis, `run` for an entering
  bore, `0` otherwise (exported from `holeFaults.ts`).
  - `holeDrawing.ts`: an entering bore's mouth rim is the ring where the cylinder meets the cut PLANE (each ring point slid along
    the axis to the plane), and its wall silhouettes run from that rim to the bottom; every other hole's lines are unchanged
    (`drawingIdentity` stays green).
  - `snapPoints.ts`: an entering bore's mouth-centre snap point sits at `centre + run·axis` (on the cut face; inv 16), its bottom
    point unchanged.

- [ ] **Step 1: Survey.** List every reader of a hole's mouth, wall or rims (`grep` for `holeRing`, `holeRims`, `holeInstances`,
  `boardHoles`, `partGeometry(...).holes`, `holeInStock`, `.centre` on a `Hole`) in the task report, each marked "reads the mouth"
  or "does not". The mesh (`grainTiling.ts` `holeMesh`) takes the clipped path for any non-clean hole: confirm with a test that the
  entering bore's mesh has no vertex on the removed side of the cut (every vertex `n·x + d ≥ −1e-9`, board-local).
- [ ] **Step 2: Failing tests:**
  - `holeDrawingSegments` of the Task 1 part from a view square to the part's face: no segment endpoint lies on the removed side of
    the miter (`n·x + d ≥ −1e-9` after mapping back to local); the mouth rim's points all lie on the plane to 1e-9;
  - snap points: the entering bore's mouth point lies on the plane to 1e-9;
  - the mesh test of Step 1;
  - every reader the survey marks "reads the mouth" gets a test of the same shape, or a sentence in the report saying why the stock
    end is right for it (a section through the waste meets no wood; the part diagram's end view projects along the axis, so the
    circle is the same).
- [ ] **Step 3–4:** FAIL; implement; `npx vitest run src/document src/viewport` PASS.
- [ ] **Step 5: Commit** `feat(aprons): draw and snap a cut-face mouth`.

### Task 3: The dowel joint and the checks

**Files:**
- Create: `src/document/dowelJoints.ts`, `src/document/dowelJoints.test.ts`
- Modify: `src/document/designCheck.ts` (the `anyTenon` block at the joints scan, ~line 772)

**Interfaces:**
- Consumes: `boreAlongAxis`, `boreEnds` (`legSockets.ts`), `cutEntry`/`cutMouthT` (Task 1–2), `camRowIds`, `worldParts`.
- Produces:
  - `isDowelPair(a: Board, ra: HoleRow, b: Board, rb: HoleRow): boolean` (world parts): `a !== b`; both rows `count === 1`, blind,
    headless, not in `camRowIds`; equal diameters (1e-9); coaxial by `boreAlongAxis(b, rb, axisOf(a, ra))` (the axis through
    `ra`'s mouth along its bit); facing each other (their bits opposite in the world); mouth centres (each at its `cutMouthT`)
    within `TOUCH`.
  - `interface DowelJoint { a: number; b: number; pairs: { rowA: string; rowB: string }[] }` (indices into `doc.boards`).
  - `dowelJoints(doc: FlatDocument): DowelJoint[]`: every pair of parts with **two or more** dowel pairs, each row used in at most
    one pair (the first match in world order); only pairs of parts whose bounds come within `TOUCH` are compared; a part with no
    blind single-hole headless row is skipped before any geometry.
  - `designCheck.ts`: `const dowels = dowelJoints(doc)` computed once; `partners` is non-null when `anyTenon || dowels.length > 0`,
    with each dowel joint pushed both ways as a tenon joint is; `pairBodies`/`withoutTenon`/the tenon hint stay gated on
    `anyTenon` alone.

- [ ] **Step 1: Failing tests:**
  - two unleaned parts, a rail between two posts 1/16" off the floor (unsupported today), each end with two coaxial blind 3/8"
    bores meeting at the shared face: `dowelJoints` has two joints; `checkDesign` reports no `unsupported` for the rail;
  - one pair only per end: no joint; the rail is still reported (a single dowel holds nothing, spec §5.1);
  - the bores 1/32" apart at the mouths (beyond `TOUCH`): no joint; different diameters: none; one bore through: none; a headed
    row: none; a recognised cam pair's bolt bore: none;
  - a rail whose posts float (neither reaches the floor): still unsupported (`groundedWithout`'s guard);
  - byte-for-byte: `leanFreeChecks.test.ts`, `designCheck*.test.ts` and the tenon tests pass unchanged; one new sha pin over the
    eight lean-free fixtures shows `dowelJoints` returns `[]` and the violations are identical;
  - mutation: change `>= 2` to `>= 1` (the single-pair test fails); drop the facing test (a same-direction pair fixture fails).
- [ ] **Step 2–4:** FAIL; implement; `npx vitest run src/document` PASS.
- [ ] **Step 5: Commit** `feat(aprons): the dowel joint holds a part toward the floor`.

### Task 4: `aprons.ts` — the apron's frame and end cuts

**Files:**
- Create: `src/document/aprons.ts`, `src/document/apronText.ts`, `src/document/aprons.test.ts`
- Modify: `src/document/stretchers.ts` only to let `rungLine` take its not-square sentence as a parameter (default the stretcher's),
  so the run is ONE function

**Interfaces:**
- Consumes: `rungLine`, `partAxis`, `rungEntryOf`, `faceCrossing`, `leanMap`, `keptHalfSpace`, the stretchers' leg refusals (turned
  leg, container, mirrored copy: reuse the helper `stretcherPlan` uses, parameterised by sentence if needed).
- Produces:
  - `interface ApronFrame { axis: 0 | 2; rotation: 0 | 90; position: Vec3; length: number; angleCuts: AngleCut[]; entries:
    [{ face: Dimension; from: CutFrom }, { face: Dimension; from: CutFrom }]; ends: [V3, V3] }`: `ends` the world points where the
    centre line at `y_m` meets each leg's entry face (min end first).
  - `apronFrame(legA: Board, legB: Board, o: { top: number; width: number; thickness: number; offset: number }, units: Units):
    ApronFrame | string`: the run, section, end cuts and exact length of Global Constraints; refusals not-square, out-of-reach,
    end-too-steep.
  - `apronText.ts`: every sentence of Global Constraints, as constants or small functions.

- [ ] **Step 1: Failing tests** (`squareStoolDocument()`, world parts via `worldParts(flatDocument(doc))`):
  - front apron (Front right, Front left), top 16, width 3, thickness 0.75: `axis` 0, rotation 0; both end cuts compound
    (`across` present), mirror images of each other (the cut at `min` equals the `max` one by the flag flips of inv 44); for 400
    sampled points on each end cut's face (the apron's kept body, `partGeometry`), the leg's entry-face plane distance is ≤ 1e-9;
    no apron vertex is inside either leg (`insideBody` probe of each leg's leaned bodies, 1e-9);
  - the side apron (Front right, Back right): `axis` 2, its cuts compound with the rake in-plane;
  - a stool with rake 0 (build legs with `slopeOf(0)` rake via the fixture's pattern): the front apron's cuts carry NO `across`;
  - two unleaned upright legs 12" apart (posts 1.5 square): no angle cut; `length` = 12 − 1.5 exactly;
  - top above a leg's level top (16.01): out-of-reach naming it; width larger than the leg's face height: out-of-reach;
  - legs not square (Front left nudged 0.01 in Z): the apron not-square sentence;
  - metric document: the same geometry (units do not change the frame; only Top's default rounds, Task 5);
  - each refusal mutated once (its condition removed) fails a test.
- [ ] **Step 2–4:** FAIL; implement; `npx vitest run src/document/aprons.test.ts src/document/stretchers.test.ts` PASS.
- [ ] **Step 5: Commit** `feat(aprons): the apron's frame and end cuts`.

### Task 5: The add plan — dowels, default depths, stagger, linked reuse

**Files:**
- Modify: `src/document/aprons.ts`, `src/document/legSockets.ts`, `src/document/aprons.test.ts`, `src/document/legSockets.test.ts`

**Interfaces:**
- Consumes: `apronFrame` (Task 4), `boreRow`, `rungEntryOf`, `faceCrossing`, `withinTiltBound`, `holeFaults(…, { camPairs: false })`,
  `holeRegion`, `isDowelPair` (Task 3), `cutEntry` (Task 1), `nextId`, `uniqueName`, `snapStep`, the stretchers' `StretcherLeg`
  shape and their storage-target grouping (reuse the helper `stretcherPlan` uses to produce one `legs` entry per storage target).
- Produces:
  - `dowelLegRow(leg: Board, line: WorldAxis, towardOther: V3, diameter: number, depth: number): Omit<HoleRow, 'id'> | string`
    (`legSockets.ts`, beside `rungSocketRow`): its entry and mouth as `rungSocketRow`'s; `depth` stored exact (no rounding);
    `socketTooSteep(leg.name)` past the bound.
  - `interface ApronOptions { top: number; width: number; thickness: number; dowels: number; diameter: number; legDepth: number;
    apronDepth: number }`
  - `interface ApronPlan { apron: Board; container: string | null; legs: StretcherLeg[]; notes: string[]; stagger: number }`
  - `apronPlan(doc: SloydDocument, legIds: [string, string], o: ApronOptions, keep?: { offset: number; stagger: number }):
    ApronPlan | string`: Add when `keep` is absent (offset 0, stagger searched); every refusal of Global Constraints in this order:
    not positive; turned leg; container; mirrored copy; frame (Task 4); too few; each leg bore's tilt bound; reuse (a planned apron
    bore that `isDowelPair`s an existing leg row is reused when that row pairs with no OTHER part, else `taken`; a leg row the
    planned bore meets without pairing refuses `different holes`); then `holeFaults` on each leg's final rows (`meets-hole` makes
    the stagger search try the next shift before refusing). The apron gets `angleCuts` from the frame and one row per dowel per end;
    it is named `Apron` through `uniqueName` among the legs' container's siblings (inv 8); its material is the legs' when they
    share one, else the project default; grain along its length (spec §3.2).
  - `defaultTop(doc: SloydDocument, legIds: [string, string]): number`, `defaultLegDepth(doc: SloydDocument, legIds: [string,
    string], o: Pick<ApronOptions, 'top' | 'width' | 'thickness' | 'dowels' | 'diameter'>): number` (Global Constraints).

- [ ] **Step 1: Failing tests** (square stool unless stated):
  - `dowelLegRow`: `boreAlongAxis` true along its line; depth exactly the given one; on an unleaned leg, no tilt keys;
  - front apron at the defaults: 4 apron rows (2 per end) and 2 leg rows per front leg; every apron row's in-wood depth
    (`depth − cutEntry.run`) is 1 to 1e-9; `holeFaults` of every row is `[]`; applied by hand, `dowelJoints` finds 2 joints and
    `checkDesign` reports nothing for the apron;
  - the link: the front apron's leg rows appear on Back left and Back right (shared Shapes); `notes` name them;
  - then the back apron at the defaults REUSES those rows (leg hole counts unchanged); then both side aprons at the defaults: every
    leg's rows fault-free (the corners clear at `defaultLegDepth`), 4 aprons, 8 dowel joints, `checkDesign` clean (Review Focus 1);
    `defaultLegDepth` on the stool pinned to its computed value (record it in the task report; spec §3.4 expects about 1/2");
  - a typed Depth in leg of 1" for the side apron with the front apron present: the stagger moves the stations (`stagger ≠ 0`) and
    the result is fault-free, or, if no shift clears, the leg-fault sentence; pin which one happens;
  - the same pair again at the same top: `taken`, naming the first apron;
  - 4 dowels of 3/8" in a 1" wide apron: `too few`;
  - Review Focus 2 (metric document: Top's default in whole mm; leg and apron depths in whole mm) and 3 (unleaned legs: no waste
    run, `depth` = Depth in apron exactly);
  - each refusal mutated once fails a test.
- [ ] **Step 2–4:** FAIL; implement; `npx vitest run src/document/aprons.test.ts src/document/legSockets.test.ts` PASS.
- [ ] **Step 5: Commit** `feat(aprons): the add plan`.

### Task 6: The finder and the re-fit

**Files:**
- Modify: `src/document/aprons.ts`, `src/document/aprons.test.ts`

**Interfaces:**
- Produces:
  - `interface FoundApron { legs: [Board, Board]; top: number; offset: number; seated: boolean; dowels: number; diameter: number;
    legDepth: number; apronDepth: number; stagger: number }`: `legs` min end first; `offset` the apron centre plane's signed
    distance from the legs' axis plane; the dowel fields read back from its rows (spec §6.4).
  - `apronOf(world: readonly Board[], apron: Board): FoundApron | null`: non-null only for an unleaned `on-edge` part level along X
    or Z whose two ends each find an upright leg: seated when each end's rows all `isDowelPair` with that leg's rows (a dowel joint
    per end); once stale, the leg whose world bodies the end's bore axes, carried past the mouths by the leg depth, meet (stretchers
    ruling T3c's measure).
  - `interface ApronRefitPlan { aprons: { id: string; patch: Partial<Board> }[]; legs: StretcherLeg[] }`
  - `apronRefitPlan(doc: SloydDocument, apronId: string): ApronRefitPlan | string`: the closure of spec §6.3 over APRONS (a row a
    member uses pulls in every apron using it; one entry per STORED apron, ruling T3d); each member re-planned through
    `apronPlan`'s geometry with `keep` = its found offset and stagger, re-searching the stagger only if the kept one now faults;
    rows moved IN PLACE (ids kept: the paired row, or once stale the nearest single blind bore of the dowel diameter that pairs with
    no other part; a tie refuses `ambiguous`); a run now along the other axis refuses (`turned apron`); a shared row planned
    differently refuses (`closure`). A row that also seats a round tenon is out of reach (a dowel and a tenon of one diameter in
    one bore); no test is required, but a found case refuses with `closure`.

- [ ] **Step 1: Failing tests:**
  - after all four aprons, Front right's rake 8 → 10 then Level the ends (`levelPlan`): `apronOf` finds the front and back aprons
    stale; `apronRefitPlan(front)` re-plans the front and back aprons (closure), every id kept, then 8 dowel joints and the check
    clean;
  - `apronRefitPlan` on a fitted apron changes nothing (`toEqual`);
  - an apron moved 1/4" outward then re-fitted keeps the offset (its centre plane 1/4" off the axis plane to 1e-9) and its stagger;
  - an apron moved 3" away: `apronOf` null;
  - a hand-made duplicate leg bore: `ambiguous`;
  - an asymmetric linked case (the back apron at another top sharing a row): `closure`, nothing planned;
  - each refusal mutated once fails.
- [ ] **Step 2–4:** FAIL; implement; PASS.
- [ ] **Step 5: Commit** `feat(aprons): find an apron's legs and fit it again`.

### Task 7: Store actions

**Files:**
- Modify: `src/store/store.ts`
- Test: `src/store/store.aprons.test.ts` (new)

**Interfaces:**
- `addApron(legIds: [string, string], o: ApronOptions): string | null`: null on success (the apron selected through
  `selectionPatch`), else the refusal sentence. ONE `edit`: the apron added to the legs' container through the write-back, each leg
  storage target's holes written through `mapWorld` once, then `judgeHeld()`. Does nothing while exploded or gesturing (returns
  null, ruling T4a). The stretcher action (`addStretcher`, store.ts ~2731) is the template.
- `fitApron(apronId: string): string | null`: `apronRefitPlan` written in ONE `edit`; a fitted apron is a no-op with no undo entry.

- [ ] **Step 1: Failing tests:** add the front apron on the stool: one undo entry; undo restores `toEqual` the before; redo
  re-applies; the store result agrees with `apronPlan`; inside an assembly (the stool grouped) the apron is a sibling of the legs
  and the world result the same; exploded: nothing changes; a held tape point on a leg survives Add (inv 24); `fitApron` after a
  rake edit and Level the ends: one entry, the check clean.
- [ ] **Step 2–4:** FAIL; implement; `npx vitest run src/store` PASS.
- [ ] **Step 5: Commit** `feat(aprons): store actions`.

### Task 8: The panels

**Files:**
- Create: `src/panels/Apron.tsx`, `src/panels/Apron.test.tsx`
- Modify: `src/panels/Properties.tsx` (mount `ApronSection` beside `StretcherSection` under the same two-upright-parts gate,
  ~line 544; mount `ApronReadout` in the single-part panel beside `StretcherReadout`, ~line 838, with the link notes after an Add as
  ruling T5a does for stretchers)

**Interfaces:**
- `ApronSection({ legIds, onAdded })`: the seven fields of Global Constraints (`DimensionField`s; Dowels a whole-number field,
  1–8), defaults through `defaultTop` and `defaultLegDepth` memoised on the pair as `defaultHeight` is (ruling T5c), `Add apron`,
  its refusal as `role="alert"` (cleared on any field change). Inside `EditLock` (inv 47).
- `ApronReadout({ board, notes })`: the readout when `seated`, else the stale sentence and `Fit the apron again`; its refusal as an
  alert. Selectors return primitives or memo over `worldParts` (inv 43).

- [ ] **Step 1: Failing tests:** the section shows only for two upright parts (with the Stretcher section; not for one, three, or a
  flat part); the defaults; Add selects the apron; a refusal shows verbatim and changes nothing; the readout's two states; Fit
  clears the stale state; a metric project's readout in mm.
- [ ] **Step 2–4:** FAIL; implement; `npx vitest run src/panels` PASS; `npm run build` passes.
- [ ] **Step 5: Commit** `feat(aprons): the Apron section and the apron readout`.

### Task 9: Records

- `docs/invariants.md`: invariant **66** in full: Add apron and Fit again are ONE planner (`aprons.ts`); the apron is found
  structurally, never stored; the end cuts lie on the leg's face, the length exact; the dowel joint (`dowelJoints.ts`) is THE
  recogniser and the SECOND exception to "holes are ignored"; a bore entering through an end cut's face (`cutEntry`) is the ONE
  recogniser of that shape. Inv 38's "holes are ignored" and inv 39 (d) name the dowel joint beside the tenon (every PROHIBITION
  verbatim); inv 50 names `cutEntry` and `dowelLegRow` over `boreRow`.
- `CLAUDE.md`: condensed inv 66; inv 38/39/50 condensed lines updated; the homes table gains `aprons.ts`, `dowelJoints.ts`; the
  `→ units` edge names `apronText.ts`; the test count. **Stay ≤ 60,000 bytes** (`wc -c`), moving detail, never rules.
- `docs/module-map.md`, `docs/rounds.md` (the round row: no schema change, rollback free), `docs/follow-ups.md` (480 closed for
  dowelled plumb aprons; the spec §11 follow-ups added; a copy-review entry listing every new sentence; any deferred review minor),
  `docs/feature-gaps.md`'s splayed-legs row, the spec's status line and an *Amended (build)* block for every ruling made during the
  build (awaiting the user's approval), including Task 1's narrowing to SQUARE bores.
- Spec §7's check: on the four-apron stool, run Refine's keep decision (`keptParts`/`keepsExactly`) and a plain Refine's base;
  record whether each apron is kept exactly. A single-slope apron (the rake-0 stool) that is NOT kept goes to a follow-up, not a
  fix here.
- [ ] **Step 1:** Write them; `npx vitest run` and `npm run build` pass (timing guards: re-run quiet before calling a failure a
  regression); record the counts in `docs/rounds.md`.
- [ ] **Step 2: Commit** `docs(aprons): records`.

### Task 10: Browser verification (the user's Chrome over the tunnel)

The dev server on `localhost:5199`, driven through claude-in-chrome in the user's own Chrome with the user watching (the
deployment rule; software GL lies). Write `docs/browser-verification-aprons.md`; leave the test project in place.

1. Import the square-set stool (or build it: four legs, Lean square-set, Level the ends). Select Front right and Front left: the
   Apron section with its defaults; Add apron: the apron appears flush under the top, selected, the link note naming the back legs.
2. Back left and Back right: Add at the defaults: the leg rows are reused (hole counts unchanged).
3. The two side aprons at the defaults: the design check is clean; the cut list's apron line with its compound end-cut lines and
   `… deep from the end cut` hole lines; the legs' tilted hole lines; the readout.
4. 3D close-up of an apron end on its leg (no wall or rim in air; the end flat on the face), a section through the aprons, the
   Plans sheet, X-ray to see the dowel bores meet.
5. Front right's rake 8 → 10, Level the ends: the stale note; Fit the apron again: front and back re-fitted in one undo entry, the
   check clean. Undo, redo.
6. Refusals: Front right with Back left (not square); a top above the legs.
7. `npm run build` exits 0; the console has 0 errors.

Record PASS/FAIL per check, and any finding as a follow-up. By-eye items (the end on the face, the bore rims) are the user's.
- [ ] **Step 1:** Run and write it. **Step 2: Commit** `docs(aprons): browser verification`.
