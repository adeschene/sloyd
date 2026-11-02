# Mortise-and-tenon aprons (fu 673) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add apron gains a Joint select. With `Mortise and tenon`, the apron goes in where the dowelled one would, with a stored
rectangular tenon on each end (its shoulder on the leg's face) and a stored, possibly oblique, mortise in each leg. The design
check holds the apron by its seated tenons, Fit the apron again re-fits it, and the cut list prints what the bench needs.
**Schema 37.**

**Architecture:**
- **`rectTenons.ts`** (new): the `RectTenon` helpers (field table, same/copy/with/mirror/lower), the shoulder plane, the section
  half-spaces, `rectTenonFaults`, `builtRectTenons`. `bodies.ts` `buildBodies` gains ONE clip step (split at the shoulder, the
  end side cut to the section), all inside the stock.
- **`mortises.ts`** (new): the `Mortise` helpers, `mortiseFrame` (axis, section edges, mouth and bottom corners, board-local),
  `mortiseFaults`, `insideMortise`. A mortise is hole-like: never in the bodies. It reaches the mesh, caps, drawings and snaps
  beside holes.
- **`mortiseJoints.ts`** (new): THE seated-tenon recogniser and `withoutRectTenon`. `designCheck.ts` adds its joints to inv 39
  (d)'s `partners` and inv 38's exemption.
- **`aprons.ts`** gains the tenon branch of `apronPlan`, its defaults, the finder and the re-fit (one closure for both joints).
  `apronText.ts` and a new `rectTenonText.ts` hold the strings.
- **Store and panels**: `addApron`/`fitApron` write mortises beside holes; Remove actions; `panels/Apron.tsx` gains the Joint
  select; `panels/RectTenons.tsx` lists tenons and mortises read-only, with Remove.

**Tech Stack:** TypeScript, React, Zustand, Vitest (`npx vitest run <file>`), and `npm run build` (the typecheck gate).

**Spec:** `docs/superpowers/specs/2026-11-02-sloyd-apron-tenons-design.md` (APPROVED 2026-11-02). Read it first, then the aprons
spec and plan it extends (`2026-11-02-sloyd-aprons-design.md`, `docs/superpowers/plans/2026-11-02-sloyd-aprons.md`),
`src/document/roundTenons.ts`, `tenonJoints.ts` and `aprons.ts`. Where this plan and the spec differ, the spec wins and the
difference is reported (CLAUDE.md: plan-supplied code has been wrong more than ten times; mutate every test this plan supplies).

## Global Constraints

- Work on branch `apron-tenons` in the main checkout (the dev server runs from it, as the aprons round did).
- **Schema 37.** `CURRENT_VERSION = 37`, with a 36→37 row in `docs/versioning.md` (document-level, no step) and the harm stated:
  a 36 build silently drops both keys, so the leg loads unmortised, the apron's stock runs past its shoulders into the leg, and
  the next autosave loses both. A project with neither key is byte for byte as before: no key, never `[]`, never `undefined`.
- Stored types (spec §3.1, §3.3), in `types.ts`, on `Board` after `dovetails`:
  ```ts
  rectTenons?: RectTenon[];   // at most one per end, canonical order min first; SHARED
  mortises?: Mortise[];       // SHARED
  interface RectTenon { id: string; end: 'min' | 'max'; length: number;
    width: number; widthFrom: CutFrom; widthInset: number; thickness: number; thicknessFrom: CutFrom; thicknessInset: number }
  interface Mortise { id: string; face: Dimension; from: CutFrom; along: Dimension; alongFrom: CutFrom; station: number;
    acrossFrom: CutFrom; inset: number; long: number; short: number; depth: number;
    tiltAlong?: number; tiltAcross?: number; twist?: number }   // the optional three: present only when non-zero
  ```
- Geometry (spec §3.2, §3.3), board-local `[length, width, thickness]`, comparisons at `1e-9` unless stated:
  - **tenon**: the tip is the end (square, or the end's ONE end miter, `endCutOf`); the shoulder is the tip plane moved `length`
    back along the length axis; the tenon body is the section prism (the two insets and sizes) between shoulder and tip;
  - **mortise axis**: `bitVector` (`holeTilt.ts`, narrowed to `Pick<…>`) of its face/from/along/alongFrom/acrossFrom/tilts,
    normalised; the face crossing at `station` along `along` and `inset` across;
  - **mortise section**: `e0` = the unit `along` direction made square to the axis; `e1` = axis × `e0`; the long edge is
    `cos θ·e0 + σ·sin θ·e1`, `θ = atan(twist)`, `σ` the flag-relative sign that makes Task 2's mirror test pass (start from
    `σ = sign(from)·sign(alongFrom)·sign(acrossFrom)`, `sign('min') = 1`); short edge = axis × long;
  - **mortise prism**: each of the 4 section corners' lines parallel to the axis, from its crossing with the face plane to
    `depth` further along it. The bottom is parallel to the face;
  - **seated** (spec §5.1): axes parallel, section edges parallel, sizes equal (each 1e-9); centre lines within `TOUCH`; the
    shoulder plane on the face plane (within `TOUCH`); `length ≤ depth + TOUCH`.
- Apron defaults (spec §4.1, §4.2), constants in `aprons.ts`, imperial / metric:
  `APRON_TOP_SHOULDER {1/2, mm(12)}`, `APRON_BOTTOM_SHOULDER {1/4, mm(6)}`, `MORTISE_CLEARANCE {1/16, mm(2)}`,
  `APRON_TENON_OFFSET {1/8, mm(3)}`, `APRON_TENON_LENGTH_CAP {1.25, mm(32)}`; tenon thickness default = apron thickness ÷ 3
  rounded to the grid (`snapToGrid`): 1/4" for 3/4", 6 mm for 19 mm. Joint default `Dowels`.
- **Outside** (spec §4.2): the apron face farther from the centre, at the apron's mid-height, of the `partAxis` points of every
  upright part in the legs' container. If the centre plane passes within 1e-9 of that centre, it is −Z for an apron along X and
  +X for one along Z. Offset range `0 ≤ offset < (T − thickness)/2`.
- Joint is per apron: both ends dowelled or both tenoned (spec §4.3). One seated tenon is a joint (§5.1).
- Copy (new strings, one home each; every one goes to the copy-review follow-up). Joint select `Joint`, options `Dowels` and
  `Mortise and tenon`; fields `Tenon`, `Offset`, `Tenon length`. Refusals use the aprons' shapes:
  `<Leg>'s mortise would <words> — choose a different height, or a smaller tenon.` and `<Apron>'s tenon would <words> — choose a
  shorter or smaller tenon.` The readout appends `· tenons <t> × <w> × <L> at each end, offset <o> toward the <side>`, where side
  is `front`/`back`/`left`/`right` from the world axis. The cut-list and key wording is drafted in Task 6 and goes to copy review.
- Refine keeps every part with a rect tenon or a mortise exactly, and its assembly whole (the user's ruling): `keptWhole` gains
  `hasRectTenons(b) || hasMortises(b)`, read only at the keep sites.

## Review Focus

1. **A plain table between plumb legs (G4).** Square ends, an untilted, untwisted mortise. The part routes off `pocketEdges` and
   `drawsAsBox`, and the check is clean. Pinned in Tasks 3, 5 and 8 on `unleanedPosts()` (the aprons tests' fixture).
2. **A metric project.** Every default is in mm (6 mm tenon, 3 mm offset, the length search on the 1 mm grid). Pinned in Task 8.
3. **Linked legs and mixed closures.** Front right/Back left share a Shape: the front apron's mortise is the back apron's too,
   reused, never doubled. Fit again over a closure holding a dowelled and a tenoned apron. Pinned in Tasks 8 and 9.
4. **Edits after Add.** A lean edit or a move makes the joint stale (the readout's stale line, Fit again restores it). A
   Properties resize of the apron keeps the tenon at its stored values and reports `unsupported` until Fit. Undo of Add, Fit
   and Remove is ONE entry each. Pinned in Tasks 9 and 10.
5. **Old files.** A 36 file loads at 37 byte for byte (no new key), and a 37 file with one malformed mortise loads with that
   entry dropped and the rest kept. Pinned in Task 1.

---

### Task 1: Types, schema 37, and the per-key plumbing

**Files:**
- Create: `src/document/rectTenons.ts`, `src/document/mortises.ts` (helpers only in this task)
- Modify: `types.ts` (the two keys), `document.ts` (`CURRENT_VERSION`, version comment, `validateRectTenons`,
  `validateMortises`, the `validateBoard` field builder), `links.ts` (`LINK_FIELDS`, `_sharedPrimitives`, `sharedOf`,
  `sharedPatch`, `sameShared`), `shapes.ts` `resolveBoard`, `treeEdit.ts` (`lower`, `lowerEdit`, `withShapeFeatures`,
  `lowerOwnMirror`, `storedValue`, `groupSignature`, `copyDefinition`), `treeOps.ts` (both copy chains), `frames.ts`
  `mirrorFeatures`, `roleLinks.ts` (`alignedTo`'s gate and id remap), `holeTilt.ts` (`bitVector`'s parameter narrowed),
  `store/store.ts` (`copyBoard`'s fresh ids; the shape-mate destructure at ~1802 strips `rectTenons` and `mortises` too;
  `fitStretcher`'s key whitelist unchanged)
- Test: `src/document/rectTenons.test.ts`, `src/document/mortises.test.ts`, `src/document/document.test.ts` (load cases)

**Interfaces:**
- Produces (`rectTenons.ts`): `RECT_TENON_FIELDS` (`satisfies Record<Exclude<keyof RectTenon,'id'>, true>`),
  `rectTenonValues(t): string`, `sameRectTenon(a, b): boolean`, `copyRectTenon(t): RectTenon`, `rectTenonsOf(b): readonly
  RectTenon[]`, `hasRectTenons(b): boolean`, `rectTenonAt(b, end): RectTenon | undefined`, `withRectTenons<B>(b, ts): B` (empty
  REMOVES the key), `mirrorRectTenons(ts, d): RectTenon[]` (length: `end` swaps and re-sorts; width/thickness: that `*From`
  flips; the SAME array when nothing changes), `lowerRectTenons(stored, draft, d): { rectTenons?: RectTenon[] }`.
- Produces (`mortises.ts`): `MORTISE_FIELDS`, `mortiseValues`, `sameMortise`, `copyMortise`, `mortisesOf`, `hasMortises`,
  `withMortises`, `mirrorMortise(m, d): Mortise` (the flag of `d`'s role flips: `from` if `d === face`, `alongFrom` if `d ===
  along`, else `acrossFrom`; slopes and twist unchanged as numbers: they are flag-relative), `mirrorMortises(ms, d)`,
  `lowerMortises(stored, draft, d): { mortises?: Mortise[] }`.
- Produces (`document.ts`): `validateRectTenons(raw, fields): RectTenon[] | undefined` and `validateMortises(raw, fields):
  Mortise[] | undefined`. A malformed entry (wrong type, non-finite or non-positive size, unknown flag, a slope/twist present as
  0) is DROPPED. Ids go through `takeId` per board. A second tenon on one end is dropped (the first wins).

- [ ] **Step 1: Write the failing tests.** `document.test.ts`: `a schema-36 file loads with no rectTenons or mortises key`
  (deep-equal to the 36 load, `JSON.stringify` byte-equal); `a 37 file round-trips both keys exactly`; `a malformed mortise
  (long: 0) is dropped, its siblings kept`; `duplicate mortise ids: the first keeps its id, the later is re-minted`; `a file at 38
  is refused with the newer-version sentence`. `rectTenons.test.ts` / `mortises.test.ts`: `mirror along each dimension is its own
  inverse` (each of the 3 dims, exact equality); `withRectTenons(b, [])` has no key (`'rectTenons' in b === false`);
  `lowerRectTenons` returns the stored array when nothing changed (`toBe`). `links.test.ts`: `sameShared tells apart two parts
  whose mortises differ only in twist`.
- [ ] **Step 2: Run** `npx vitest run src/document/document.test.ts src/document/rectTenons.test.ts src/document/mortises.test.ts`
  and expect FAIL (missing exports).
- [ ] **Step 3: Implement** the types, helpers and loader, then follow `tsc` (`npm run build`) through every
  `LINK_FIELDS`-driven compile error and every per-key chain in the inventory above. The `lower`/`storedValue` handling is
  `tenons`' exactly: a key present as `undefined` removes it, and empty is `ABSENT`.
- [ ] **Step 4: Run** the three files plus `npx vitest run src/document src/store` and expect PASS (every existing test
  unchanged); `npm run build` clean.
- [ ] **Step 5: Commit** `feat(tenons): schema 37 — RectTenon and Mortise stored, loaded, linked, mirrored`.

### Task 2: Mortise geometry and faults

**Files:**
- Modify: `src/document/mortises.ts`; `roundTenons.ts` (`TenonFeature` gains `'mortise'`; `tenonFaults` reports a mortise
  reaching its zone)
- Test: `src/document/mortises.test.ts`

**Interfaces:**
- Produces: `mortiseAxis(b, m): V3` (unit, into the part); `mortiseFrame(b, m): { centre: V3; axis: V3; long: V3; short: V3;
  mouth: [V3, V3, V3, V3]; bottom: [V3, V3, V3, V3] }` (board-local; corners in the order −long−short, +long−short, +long+short,
  −long+short); `insideMortise(b, m, p: V3): boolean` (strict interior); `type MortiseFault = 'size' | 'tilt' | 'off-flat' |
  'breaks-out' | 'meets'`; `mortiseFaults(b, m): MortiseFault[]` (spec §3.4's order; `meets` against every other mortise and
  every hole instance of `b`, conservative: a separating-axis test on the two convex prisms, with a bore as its bounding prism
  along its bit); `builtMortises(b)` = all of them (a faulted mortise is still drawn, but `seated` requires none of `size`,
  `tilt`, `breaks-out`).

- [ ] **Step 1: Write the failing tests:**
  - `a square mortise on an unleaned post is an axis-aligned box`: the corners equal the box from `station ± long/2`, `inset ±
    short/2`, `0..depth` exactly.
  - `the bottom is parallel to the face`: for a tilted, twisted mortise, every `bottom[i] − mouth[i]` equals `depth·axis` to 1e-12.
  - `twist turns the section about the axis`: `long·axis = 0`, `|long| = 1`, and the angle from `e0` is `atan(twist)`.
  - `mirror equivariance on chiralPart` (`turnFixtures.ts`): for each posture and each of the 3 dims, `mortiseFrame(mirror(b),
    mirrorMortise(m, d))`'s corners equal `mortiseFrame(b, m)`'s reflected along `d` (as a set, 1e-12). A tilted, twisted mortise
    with all three flags `min` and again all `max`. This test fixes `σ`.
  - Faults, one each: long 0 → `size`; a 46° tilt → `tilt`; a mouth past the face's edge → `off-flat`; depth past the far face →
    `breaks-out`; two mortises from adjacent faces whose prisms overlap by 1/32" → `meets`, and the same pair moved apart by 1/32" →
    `[]`; a mortise reaching a round tenon's zone → `off-flat`, and `tenonFaults` names `'mortise'`.
- [ ] **Step 2: Run** `npx vitest run src/document/mortises.test.ts src/document/roundTenons.test.ts` and expect FAIL.
- [ ] **Step 3: Implement** in `mortises.ts` over `bitVector` (never re-derive the axis). The `off-flat` judgement uses the
  same face, edge and feature region tests `holeFaults` uses for a bore's mouth (import, do not copy), applied to the mouth
  parallelogram's bounding region.
- [ ] **Step 4: Run** the tests and expect PASS. **Mutate:** flip `σ` and expect the mirror test to fail; drop the `meets`
  check and expect the overlap test to fail.
- [ ] **Step 5: Commit** `feat(tenons): mortise geometry and mortiseFaults`.

### Task 3: The rect tenon in the bodies, and its faults

**Files:**
- Modify: `src/document/rectTenons.ts`; `bodies.ts` (`buildBodies`' clip step, `geometryKey`, `edgesOf`'s routing);
  `viewport/grainTiling.ts` (`boardUVSignature` term; `drawsAsBox` false on a part with a built rect tenon); `designCheck.ts`
  (`realBodied` gains `builtRectTenons(b).length > 0`)
- Test: `src/document/rectTenons.test.ts`, `src/document/bodies.test.ts`

**Interfaces:**
- Produces: `shoulderPlane(b, t): { n: V3; d: number }` (half-space kept by the main body, `n·x + d ≥ 0`); `tenonHalfSpaces(b, t):
  { n: V3; d: number }[]` (the 4 section sides); `type RectTenonFault = 'size' | 'end' | 'length' | 'clear'`;
  `rectTenonFaults(b, t): RectTenonFault[]` (spec §3.4, `clear` as round tenons' `featuresMeeting` region boxes for cuts, angle
  cuts, holes, bands and mortises, and `featureMeetsBox` for curves and profiles); `builtRectTenons(b): RectTenon[]` (fault-free).
- Body faces of the tenon carry a new clip tag `rtenon: <id>` (`bodies.ts` `clip`'s tag object), so drawings can tag them as
  `featureTag(id, 'tenon', …)` does for round tenons.

- [ ] **Step 1: Write the failing tests:**
  - `a square-ended part with a centred tenon has two bodies`: the main body's max length is `L − length`, and the tenon body is
    exactly the section box from `L − length` to `L`.
  - `on a compound end miter the shoulder is parallel to the tip`: every tenon-body vertex on the shoulder side satisfies the
    tip plane's equation offset by `length` along the axis (1e-12), and the two planes' normals are equal.
  - `no body vertex lies outside the stock box` (the stool apron with tenons, both ends).
  - `geometryKey differs for a tenoned and a plain part of the same size`.
  - `a tenon-free part's bodies are the same object as before` (`toBe` on the cache).
  - `edgesOf routes a square-ended tenoned part to the bodies path` (its edges include the four shoulder lines on the faces).
  - Faults: a width inset making `inset + width > W` → `size`; an end with a bevel and a miter → `end`; a round tenon on the same
    end → `end`; two shoulders crossing on a short part → `length`; a hole in the tenon region → `clear`; a faulted tenon builds
    nothing (the part's bodies equal the tenon-free part's).
- [ ] **Step 2: Run** `npx vitest run src/document/rectTenons.test.ts src/document/bodies.test.ts` and expect FAIL.
- [ ] **Step 3: Implement.** In `buildBodies`, after the existing bodies are built (angle cuts, curves and profiles applied),
  for each built tenon replace every body `B` with `clip(B, shoulder)` plus `clipAll(clip(B, ¬shoulder), tenonHalfSpaces)`,
  dropping empty results. Keep the untouched path byte for byte (no tenon, no change).
- [ ] **Step 4: Run** and expect PASS. Then run `npx vitest run src/viewport` (the perf guards: re-run quiet before claiming a
  regression). **Mutate:** clip the end side by the shoulder plane without its offset and expect the parallel-shoulder test to
  fail.
- [ ] **Step 5: Commit** `feat(tenons): rectangular tenon bodies and rectTenonFaults`.

### Task 4: The mortise in the mesh, caps, drawings, snaps and probes

**Files:**
- Modify: `bodies.ts` (`PartGeometry.mortises: readonly MortiseShape[]`, set in `partGeometry`; mortises in `geometryKey`);
  `viewport/grainTiling.ts` (`drawsAsBox` false when a mortise touches the body's box; a rectangular cutter beside the round one
  in face triangulation; walls and bottom beside `holesMesh`; `boardUVSignature` term); `viewport/BoardMesh.tsx` (mouth rim
  lines beside `cutHoleRims`); `section.ts` (`buildLocalPieces`, `buildLeaningPieces`: subtract each mortise prism, as
  `holePrism`); `holeDrawing.ts` (`mortiseDrawingSegments(b, toward, visibleOnly)`: mouth visible, walls and bottom hidden);
  `drawing.ts` `drawView` (tags `featureTag(id, 'mortise', m.id)`; `featureKeys.ts` `FeatureKind` gains `'mortise'`);
  `snapPoints.ts` (`preLeanSnapPoints`' gate and the mouth's 4 corners and centre); `cuts.ts` `stockProbe` and `lineFaces.ts`
  (`insideMortise` beside `insideHole`); `diagram.ts`/`panels/PartDiagram.tsx` (the mouth outline on the part diagram)
- Test: `src/viewport/mortiseWatertight.test.ts` (new), `src/document/section.test.ts`, `src/document/drawing.test.ts`,
  `src/document/snapPoints.test.ts`

**Interfaces:**
- Consumes: `mortiseFrame`, `insideMortise` (Task 2).
- Produces: `type MortiseShape = { id: string; mouth: [V3,V3,V3,V3]; bottom: [V3,V3,V3,V3] }` (board-local, `mortiseFrame`'s
  corners); `mortiseDrawingSegments`.

- [ ] **Step 1: Write the failing tests:**
  - `a mortised post's mesh is watertight`, for a square and for a tilted, twisted mortise on a stool leg (the
    `curvesWatertight.test.ts` edge-pairing check).
  - `a section through a mortise subtracts it` (the cap area drops by `long·short` for a square one cut square, 1e-9).
  - `drawView of a mortised post tags the mouth 'mortise'`, and `a mortise-free drawing is byte for byte as before` (the
    `drawingIdentity` sha).
  - `snap points include the mouth's corners`, and `stockProbe reads air inside a mortise`.
- [ ] **Step 2: Run** the four files and expect FAIL.
- [ ] **Step 3: Implement**, following each hole reader's shape. A mortise never enters `bodies` (inv 50).
- [ ] **Step 4: Run** the files plus `npx vitest run src/viewport src/document/drawing.test.ts` and expect PASS (the perf guards
  quiet).
- [ ] **Step 5: Commit** `feat(tenons): mortises drawn, capped, snapped and probed`.

### Task 5: The seated tenon and the checks

**Files:**
- Create: `src/document/mortiseJoints.ts`
- Modify: `designCheck.ts` (`partners`, the `joint` walk, `pairBodies`, `checkedLevelFaces`, `contactRegions`, the gates)
- Test: `src/document/mortiseJoints.test.ts`, `src/document/designCheck.test.ts`, the lean-free sha test
  (`leanFreeChecks.test.ts`)

**Interfaces:**
- Produces: `seatedInMortise(a: Board, t: RectTenon, b: Board, m: Mortise): boolean` (world parts, lean composed);
  `interface MortiseJoint { tenonPart: number; tenon: string; mortisePart: number; mortise: string }`; `mortiseJoints(doc:
  FlatDocument): MortiseJoint[]` (first match wins per mortise, as `tenonJoints`); `withoutRectTenon(faces: BodyFace[][], b,
  t): BodyFace[][]` (the bodies on the shoulder's kept side).

- [ ] **Step 1: Write the failing tests** (fixtures built by hand: two `unleanedPosts()` with a plain rail between, a square
  tenon and a matching square mortise; and the same mitred, between two raked posts):
  - `seated: matching tenon and mortise` → `true`; `a tenon 1/32" off the axis` → `false`; `a section 1/64" narrower` → `false`;
    `length = depth + 1/16"` → `false`; a faulted mortise (`breaks-out`) → `false`.
  - `checkDesign: the tenoned rail between posts is clean` (no overlap, no unsupported); `with one mortise removed the rail is
    unsupported and overlaps its post`; `one seated tenon holds toward the floor only` (the rail holds nothing up when the posts
    rest on it).
  - `a document with no rect tenon passes partners and joint exactly as before` (the sha, `leanFreeChecks.test.ts`' form).
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement** beside `tenonJoints.ts`. The `partners` gate widens to `anyTenon || dowels.length > 0 ||
  mortiseJoints.length > 0`. `pairBodies` exempts a seated rect tenon's wood against its mortise's part ONLY.
- [ ] **Step 4: Run** and expect PASS. **Mutate:** exempt the tenon against every part and expect a third-part overlap test
  (add one: a block placed over the tenon is reported) to fail.
- [ ] **Step 5: Commit** `feat(tenons): a seated tenon is a joint (inv 38, 39 (d))`.

### Task 6: Text, the cut list, and Properties

**Files:**
- Create: `src/document/rectTenonText.ts`, `src/panels/RectTenons.tsx`
- Modify: `cutlist.ts` (`setupLines`; `rowKey` appends `rectTenonSignature` and `mortiseSignature` ONLY when present);
  `featureKeys.ts` (`jointFeatures`: `'tenon'` lines for rect tenons; `partFeatures`: `'mortise'` lines); `store/store.ts`
  (`removeRectTenon(id, tenonId)`, `removeMortise(id, mortiseId)`: one `edit` through `mapWorld`, then `judgeHeld()`, never
  refused); `panels/Properties.tsx` (`<RectTenons board/>` after `<RoundTenons/>`)
- Test: `src/document/rectTenonText.test.ts`, `src/document/cutlist.test.ts`, `src/panels/RectTenons.test.tsx`

**Interfaces:**
- Produces: `rectTenonLine(b, t, units): string`; `mortiseLine(b, m, units): string`; `rectTenonSignature(b): string`;
  `mortiseSignature(b): string` (multisets over the field values, ids ignored, inv 40).
- Draft wording (copy review): tenon `Tenon 1/4" × 2-1/4", 9/16" long — length includes it; shoulders at the end-cut angle`;
  mortise `Mortise 1/4" × 2-1/4" × 5/8" deep, centred 1-3/8" from the top end and 3/4" from the side, chopped at 12° and 8°,
  turned 3°` (station and inset words as hole rows print them, tilts as `holeText`'s tilt words, the turn only when twist ≠ 0).
  A faulted one appends its fault words, as holes do.

- [ ] **Step 1: Write the failing tests:** the two lines verbatim for a square case and for a stool leg, imperial and metric;
  `two aprons whose tenons differ only in id share a cut-list row`; `a part with neither key keeps its rowKey byte for byte`;
  `RectTenons lists a mortise and Remove deletes it in one undo entry` (undo restores it, `toEqual`).
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement** through `units/length.ts` only (inv 52); this module takes the `→ units` edge (`docs/module-map.md`).
- [ ] **Step 4: Run** and expect PASS.
- [ ] **Step 5: Commit** `feat(tenons): cut list, Plans key and Properties lines`.

### Task 7: Every other reader refuses or keeps

**Files:**
- Modify: `store/store.ts` `setLean` (refuse a part with a rect tenon, beside the dovetail refusal); `stretchPart.ts` (a part
  carrying either refuses unless it moves wholly); `generate/joints/tapers.ts` (`joineryRefusal`: one sentence, a part with
  either, after `tenonRefusal`); `featureZones.ts` `featureAllowed` (mortise regions join `holeRegions`, so a site touching one
  is ruled out); `leanKeep.ts` (`keptWhole` += `hasRectTenons(b) || hasMortises(b)`; `keptWhy`/`whyKept`/`keptNote` words
  `'tenon'`/`'has tenons'`/`'have tenons'` and `'mortise'`/`'has mortises'`/`'have mortises'`); `generate/run.ts`
  `guardedKept` (no change in logic; its test gains the case); the add gates of round tenons, dovetails, box joints and the cam
  joint (`featureOf`/`endFeature` return `'tenon'` for a rect tenon; their word unions gain it); `jointOverlap.ts` and
  `store.ts` `holesZoneRefusal` (mortises reaching a dovetail or finger zone, as holes); `levelEnds.ts` `levelPlan` (a part
  with mortises or a rect tenon refuses: `Remove <Part>'s mortises first, then level the ends.` / `…tenons…`, my call at
  planning: Level the ends moves the end and would carry no mortise rebase)
- Test: the files' own tests (`store.test.ts`, `stretchPart.test.ts`, `generate/joints/tapers.test.ts`,
  `featureZones.test.ts`, `leanKeep.test.ts`, `generate/run.test.ts`, `dovetails.test.ts`, `boxJoints.test.ts`)

- [ ] **Step 1: Write the failing tests**, one per reader: `setLean refuses a tenoned apron and changes nothing`; `stretch
  refuses through a mortised leg`; `joinery refuses a document with a tenoned part, naming it`; `Refine keeps a tenoned apron and
  its mortised legs exactly, and their assembly whole`; `Level the ends refuses a mortised leg and changes nothing` (the square stool with tenoned aprons from Task 8's fixture; until Task 8
  lands, a hand-built one); `dovetail the corners refuses a part with a rect tenon`, and the same for box joints and round
  tenons.
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement** each refusal before any mutation.
- [ ] **Step 4: Run** `npx vitest run src` and expect PASS.
- [ ] **Step 5: Commit** `feat(tenons): every reader refuses or keeps a tenon or mortise`.

### Task 8: Add apron's tenon plan

**Files:**
- Modify: `src/document/aprons.ts`, `src/document/apronText.ts`, `src/document/stretchers.ts` (`StretcherLeg` gains
  `mortises?: Mortise[]`, present only when the plan changes them; `legsByTarget` carries it), `store/store.ts` `addApron`
  (writes `mortises` beside `holes`; the zone refusal covers mortises)
- Test: `src/document/aprons.test.ts`, `src/document/apronTenonsFixture.ts` (new, TEST-ONLY: the square stool with four tenoned
  aprons at the defaults, for Tasks 7, 9 and 10)

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces: `interface TenonApronOptions { joint: 'tenons'; top: number; width: number; thickness: number; tenon: number;
  tenonLength: number; offset: number }`; `ApronOptions` gains `joint?: 'dowels'` (absent = dowels, so every existing caller is
  unchanged); `apronPlan(doc, legIds, o: ApronOptions | TenonApronOptions, keep?, except?)`. On the tenon branch the plan's
  `apron` carries `rectTenons` and no holes, `legs[i].mortises` the new lists, and `stagger` 0.
  `defaultTenon(thickness, units): number`; `defaultTenonLength(doc, legIds, o: Omit<TenonApronOptions, 'tenonLength'>):
  number` (memoised per pair, as `defaultLegDepth`); `outsideSign(doc, legIds, frame): 1 | -1` (spec §4.2's rule);
  `mortiseFor(leg, entry, worldTenon): Omit<Mortise, 'id'> | string` (the world prism taken into the leg's frame: entry
  face/from from `rungEntryOf`, the centre's `station`/`inset`, the tilts as `bitVector`'s inverse, the twist from the
  world-vertical long edge).

- [ ] **Step 1: Write the failing tests** on `squareStoolDocument()` and `unleanedPosts()`:
  - `the stored length grows by both tenon lengths and each end miter moves out by its length`: the shoulder planes lie on the
    legs' entry faces (1e-9).
  - `mortiseFor round-trips`: `mortiseFrame(leg, m)` in world equals the planned world prism (8 corners, 1e-9) for each of the 8
    stool joints.
  - `each mortise is deeper than its tenon by the clearance`: `depth === tenonLength + 1/16` exactly (metric `+ mm(2)`).
  - `the tenon is planned seated`: `seatedInMortise` for all 8; `checkDesign` clean for the stool with 4 tenoned aprons.
  - `defaults on the square stool`: tenon 1/4", offset 1/8", length = 9/16" (pin the measured value; the spec's sampled
    measurement, which the exact search may refine); on `unleanedPosts()` the mortise has no `tilt*`/`twist` keys.
  - `outside is away from the piece's middle`: on the stool the front apron's tenon is offset toward world +Z (front); with only
    two posts and the plane through the middle it is −Z.
  - `metric`: tenon 6 mm, offset 3 mm, the length on the 1 mm grid.
  - `linked legs`: adding the back apron after the front reuses no mortise wrongly (each leg Shape gains exactly its new
    mortises), and the link note names the mate.
  - Refusals: a tenon thicker than the apron leaves no shoulder → the size refusal; a typed length making the mortises meet → `<Leg>'s
    mortise would meet another mortise — …`; offset ≥ `(T − t)/2` → refused.
- [ ] **Step 2: Run** `npx vitest run src/document/aprons.test.ts` and expect FAIL.
- [ ] **Step 3: Implement.** The frame (`apronFrame`) is called with the frame's `length` extended by the two tenon lengths and
  each end cut moved out along the run (the cut's points shifted by the length, exactly). Then build the tenon on each end (width
  = `width − top − bottom shoulders`, `widthFrom` the bottom side, `widthInset` the bottom shoulder, the thickness inset from the
  outside face), the mortise per end via `mortiseFor` with depth `tenonLength + MORTISE_CLEARANCE`, then judge every mortise
  (`mortiseFaults`) and tenon (`rectTenonFaults`) and refuse on the first fault, naming the part.
- [ ] **Step 4: Run** and expect PASS. **Mutate:** drop the clearance and expect the seated test to still pass but the clearance
  pin to fail; set `σ` wrong in Task 2's helper and expect the round-trip test to fail.
- [ ] **Step 5: Commit** `feat(aprons): mortise-and-tenon aprons (Add apron)`.

### Task 9: Finding a tenoned apron and Fit again

**Files:**
- Modify: `src/document/aprons.ts` (`FoundApron` gains `joint: 'dowels' | 'tenons'` and, for tenons, `tenon`, `tenonLength`,
  `offset`-as-found, `clearance`; `apronOf`; `apronRefitPlan`), `apronText.ts` (`apronReadout` for tenons), `store/store.ts`
  `fitApron` (writes mortises)
- Test: `src/document/aprons.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - `apronOf finds a tenoned apron, joint 'tenons'`; `mixed ends are not an apron`.
  - `a fitted apron's re-fit changes nothing` (no undo entry: `edit` returns the same document).
  - `after re-raking both front legs Fit again restores a clean check`, with ids kept for both tenons and every mortise.
  - `the clearance is kept as found` (a mortise deepened by hand by 1/32" keeps that extra depth after Fit).
  - `a closure with a dowelled front apron and a tenoned side apron sharing Front right re-fits both in one entry`.
  - `stale: the apron moved 1/2" up reads the stale line`, and Fit again restores it at the moved top.
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement**, reusing the closure walker. The stale-end finder carries the tenon's axis past the shoulder into
  the leg's bodies (`rungLegAt`'s measure) and picks the nearest mortise that seats no other part (ties refuse,
  `apronAmbiguous`'s tenon wording).
- [ ] **Step 4: Run** `npx vitest run src/document/aprons.test.ts src/store` and expect PASS.
- [ ] **Step 5: Commit** `feat(aprons): find and fit a tenoned apron again`.

### Task 10: The Apron section's Joint select

**Files:**
- Modify: `src/panels/Apron.tsx`, `apronText.ts` (`APRON_FIELDS` gains `joint`, `tenon`, `offset`, `tenonLength`;
  `APRON_JOINTS = { dowels: 'Dowels', tenons: 'Mortise and tenon' }`)
- Test: `src/panels/Apron.test.tsx`

- [ ] **Step 1: Write the failing tests:** `the Joint select defaults to Dowels and shows the dowel fields`; `Mortise and tenon
  shows Tenon, Offset and Tenon length with their defaults` (1/4", 1/8", the Task 8 value); `Add apron with Mortise and tenon adds a
  tenoned apron in one undo entry`; `an offset of 1/4" on a 3/4" apron with a 1/4" tenon refuses in the field and disables Add`;
  `the readout of a tenoned apron prints its tenons and side`.
- [ ] **Step 2: Run** `npx vitest run src/panels/Apron.test.tsx` and expect FAIL.
- [ ] **Step 3: Implement** (the dowel fields unchanged; the select is a plain `<select>` labelled `Joint`, as Properties' Turn
  select).
- [ ] **Step 4: Run** `npm test` (all of it; re-run quiet if a timing guard fails) and `npm run build`, and expect PASS and clean.
- [ ] **Step 5: Commit** `feat(aprons): the Joint select (Dowels / Mortise and tenon)`.

### Task 11: Records and the browser check

**Files:**
- Create: `docs/browser-verification-apron-tenons.md`
- Modify: `docs/invariants.md` (new inv 67 in FULL; clauses in 38, 39, 40, 44, 45, 48, 50, 56, 66), `CLAUDE.md` (inv 67
  condensed, every PROHIBITION verbatim; the Status block after deploy; the ONE-homes table rows; the test count),
  `docs/module-map.md` (the four new files; `rectTenonText.ts` on the `→ units` list), `docs/versioning.md` (36→37),
  `docs/follow-ups.md` (673 closed for plumb tenoned aprons; fu 682 narrowed to dowelled aprons; spec §11's follow-ups added with
  numbers from 707; a copy-review follow-up), `docs/rounds.md`, `docs/feature-gaps.md` (the splayed-legs row), the spec's
  *Amended (build)* block (every ruling made during the build, each with its cost)

- [ ] **Step 1: Write the records** and run `npm run build` and `npm test` (the counts go into CLAUDE.md's Commands line).
- [ ] **Step 2: Write the browser checklist** (dev server in the user's Chrome, `localhost:5199`; test projects left in place):
  (1) square stool, Add apron with Mortise and tenon on the front pair: the tenons visible past the shoulders with X-ray, the leg
  mortises drawn, the check clean; (2) all four aprons, the cut list's tenon and mortise lines; (3) section through a front leg
  at the apron's height: the mortise subtracted; (4) Plans sheet: the key lines and the hidden mortise lines; (5) re-rake both front
  legs, the stale line, Fit again, clean; (6) undo/redo across Add and Fit; (7) a plain four-post table, its square mortises,
  clean; (8) a metric project's defaults; (9) Remove a mortise in Properties: `unsupported` shows, undo restores it. By eye: the
  mortise mouths on a raked leg and the shoulders sitting flush on the face.
- [ ] **Step 3: Commit** `docs(tenons): records, inv 67, browser checklist`. Merge to `master` with `--no-ff` only after the
  user's browser check passes and the whole-branch review is taken; deploy per `DEPLOYMENT.local.md`.
