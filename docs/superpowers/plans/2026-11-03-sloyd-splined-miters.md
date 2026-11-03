# Splined Miters (fu 276, chunk 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A part's mitered end can carry stopped MITER SLOTS (schema 39). Two facing slots are a spline joint the checks hold, and **Spline the miters** cuts matching slots in every mitered corner of a selection, with the splines on the cut list and in Buying.

**Architecture:**
- **The feature:** a new hole-like stored feature, `Board.miterSlots?: MiterSlot[]`. It has ONE home (`src/document/miterSlots.ts`: table, frame, prism, faults, lines) and is never in the bodies.
- **The joint and the planner:** a new `src/document/splines.ts` holds the recogniser (`splineJoints`), the corner finder (`miterCorners`) and the planner (`splinePlan`).
- **Hull math:** the separating-axis test and the bore hull move from `mortises.ts` into a leaf `src/document/hulls.ts`, so slots and mortises share them without an import cycle.
- **Everything else is a reader branch**, each gated on the key being present, so a slot-free project is byte for byte as before.

**Tech Stack:** TypeScript, Vitest, React, react-three-fiber (the viewport has no unit tests by design except pure helpers).

**Spec:** `docs/superpowers/specs/2026-11-03-sloyd-splined-miters-design.md` (APPROVED 2026-11-03). Its §§ and calls C1–C15 are cited below. Before touching their areas, read in `docs/invariants.md` invs 33, 38, 39, 40, 44, 45, 46, 48, 50, 56, 63, 64 and 67, plus `docs/module-map.md`'s per-file rules for every file you modify.

## Global Constraints

- Branch `splined-miters` off master (`1c587b43` or later). Merge locally with `--no-ff` at the end; no PRs.
- **SCHEMA 39.** `CURRENT_VERSION` goes 38 → 39. The 38→39 step adds nothing; absent means none. Add a `docs/versioning.md` row in spec §8's words: "a build one version back would drop every miter slot on load and on save".
- **Identity (G5):** a slot-free part has NO `miterSlots` key (never `[]`, never `undefined`). Every reader branch is gated on presence. Existing snapshots and sha pins stay unchanged: `drawingIdentity`, `leanFreeChecks.test.ts`, `holesSquare.snapshot.json` and the fault snapshots.
- `MiterSlot` is exactly spec §3's interface (`id, end, stationFrom, station, long, insetFrom, inset, short, depth`). `depth` is the WOOD depth, square to the face, and the floor is parallel to it.
- Canonical writes (C13): the planner always writes `stationFrom: 'min'` and `insetFrom: 'min'`, and stores a part's list sorted by `end` (min first), then `station`.
- Tolerances: geometry agreement to 1e-9. Where faces and mouths meet, `TOUCH` (from `checkTolerances.ts`, never looser). The face's own miter is tested at `HOLE_EPS` (C9).
- Auto defaults (spec §7.2, C10–C12), imperial with the metric value in brackets:
  - **Kerf:** 1/8" (3 mm).
  - **Depth**, decided first: `min(T/2, 1/2")`, cut back to leave 1/16" (2 mm) of wall to the faces the v-walls approach, then rounded DOWN to 1/16" (1 mm).
  - **Stops**, two values, decided second: at each end, the least that clears BOTH parts' stock, plus 1/8" (3 mm), rounded UP to 1/16" (1 mm).
  - **Count:** 1 to 8. Gaps equal one slot's length, so each slot is `(run − stopA − stopB) / (2N − 1)` long.
  - In a metric project, round to whole mm.
- Lengths become text only through `units/length.ts`. The planner returns numbers, and its sentences are built in one new text module, `src/document/splineText.ts`. New words are copy-review candidates.
- Every refusal is decided before `edit()`. One undo entry per action. Refused while exploded or gesturing (`readOnly()`).
- **Mutate every refusal and exemption test** (drop the rule and see red). Record each mutation in the task's commit message.
- `npm run build` is the typecheck gate. Run `npm test` alone before each code commit; timing guards flake under load, so re-run that file quietly.

## Review Focus

1. **Resizing a splined part** (its width, or the miter angle edited): the slot keeps its numbers. Its fault is KEPT and noted, the joint stops being recognised, and the frame's rail reads `unsupported` again. Test in Task 6.
2. **A mirrored copy of a splined frame** (`copyMirrored`, a mirrored instance): its corners are still spline joints, and the stored flags are lowered, not world-hand. Test in Task 2 (flags) and Task 6 (joint).
3. **Undo after Spline the miters:** one step restores every part's slots to absent, with no `miterSlots` key left behind. Test in Task 7.
4. **A metric project:** Auto values are whole mm (3 mm kerf, the depth and stops in mm), and the panel's fields show mm. Test in Task 7.
5. **A frame whose rail is narrower than its stile:** the shared face is the overlap, both parts' slots are fault-free, and the stops take the larger need. Test in Task 7.

---

### Task 1: The stored feature, loader, field table, ids, schema 39

**Files:**
- Create: `src/document/miterSlots.ts`
- Modify: `src/document/types.ts`, `src/document/document.ts` (`CURRENT_VERSION`, the `validateBoard` return list, the id repair), `docs/versioning.md`
- Test: `src/document/miterSlots.test.ts`, `src/document/document.v39.test.ts`

**Interfaces:**
- Produces in `types.ts`: `MiterSlot` (spec §3) and `Board.miterSlots?: MiterSlot[]`.
- Produces in `miterSlots.ts`:
  - `MITER_SLOT_FIELDS` (satisfies `Record<Exclude<keyof MiterSlot,'id'>, true>`);
  - `miterSlotValues(s): string`, `sameMiterSlot(a, b): boolean`, `copyMiterSlot(s): MiterSlot`;
  - `miterSlotsOf(b): readonly MiterSlot[]`, `hasMiterSlots(b): boolean`;
  - `withMiterSlots<B>(b: B, ss: readonly MiterSlot[]): B`: empty removes the key; sorts per C13.
- Produces in `document.ts`: `validateMiterSlots(raw, fields): MiterSlot[] | undefined`.

- [ ] **Step 1: Write the failing tests.**
  - The loader round-trips a slot.
  - It DROPS each of: a non-object; an `end` of `'top'`; an unknown `stationFrom` or `insetFrom`; `long: 0`; `short: -1`; `depth: NaN`; `station: -0.1`.
  - It KEEPS `station: 0` (well-formed but faulted).
  - A duplicate slot id on one board is re-minted for the LATER slot only (inv 33); the same id on two boards is kept.
  - A schema-38 fixture loads to the same JSON bytes as before (hard-coded), with no `miterSlots` key.
  - A document saved at 40 is refused.
  - The field-table mutation loop: dropping any key from `MITER_SLOT_FIELDS` fails `tsc` (the `satisfies`) and changes `sameMiterSlot` on a slot differing only there.
- [ ] **Step 2: Run** `npx vitest run src/document/miterSlots.test.ts src/document/document.v39.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.**
  - The tolerances follow spec §3's Load paragraph: `station` and `inset` must be ≥ 0; the others > 0 and finite.
  - Id repair scope is per board (per Shape for a Shape), as tenons'.
  - Bump to 39 and add the versioning row (Global Constraints).
- [ ] **Step 4: Run** the files and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splines): miter slots stored, loaded and repaired (schema 39, fu 276)`.

### Task 2: Mirrors, links, tree write-back, Group/Ungroup

**Files:**
- Modify:
  - `src/document/miterSlots.ts`: `mirrorMiterSlots`, `lowerMiterSlots`;
  - `src/document/links.ts`: `LINK_FIELDS` `miterSlots: 'shared'`, `sharedOf`, `sharedPatch`, `sameShared`, the `_shape…`/`_shared…` tables;
  - `src/document/shapes.ts`: a `resolveBoard` skip line;
  - `src/document/treeEdit.ts`: `valueOf`, `changedKeys`, `withShapeFeatures`, `lowerOwnMirror`, `storedValue`, `groupSignature`, the deep copy;
  - `src/document/treeOps.ts`: Group and Ungroup copies;
  - `src/document/frames.ts`: the mirrored-instance step;
  - `src/store/store.ts`: the shape-mate patch exclusion list (fu 505/672).
- Test: `src/document/miterSlots.mirror.test.ts`, `src/document/treeEdit.miterSlots.test.ts`, `src/document/links.test.ts`

**Interfaces:**
- Produces in `miterSlots.ts`:
  - `mirrorMiterSlots(ss: MiterSlot[], d: Dimension): MiterSlot[]`: along `length` flip `end`, along `width` flip `stationFrom`, along `thickness` flip `insetFrom`, then re-sort per C13;
  - `lowerMiterSlots(stored, draft, d): { miterSlots?: MiterSlot[] }`: the exact inverse, on `lowerMortises`' pattern.

- [ ] **Step 1: Write the failing tests.**
  - **Mirrors:** on `chiralPart('flat')` with a miter and one slot, `mirrorMiterSlots` along each dimension, then `lowerMiterSlots`, returns the original exactly.
  - **Mirrored instance:** a slot written through `writeBackParts` on a mirrored instance's part is stored with LOWERED flags. This one is the most dangerous site: assert the stored `end`/`stationFrom`/`insetFrom` against hand-worked values.
  - **Links:**
    - Link makes a Shape carrying the slots;
    - `resolveBoard` on a slot-free shaped part has no key (`'miterSlots' in b === false`);
    - `sameShared` compares by value, so two resolved users with equal slots match;
    - `sharedPatch` with `[]` removes the key;
    - a shape-mate's patch never carries `miterSlots`.
  - **Group/Ungroup:** the resulting parts do not share an array (`!==`).
  - **Shape change:** a Shape's `miterSlots` change moves every user.
- [ ] **Step 2: Run** the three files. Expected: FAIL.
- [ ] **Step 3: Implement** each site in spec §9.1's list, with an explicit `miterSlots` branch (copy and lower) where the code falls through to a generic `b[k]` read.
- [ ] **Step 4: Run** the files and `npm run build`. Expected: PASS. Then run the full `npm test` to confirm identity.
- [ ] **Step 5: Commit** `feat(splines): slots mirror by flag flips, link SHARED, write back lowered`.

### Task 3: The face frame and the prism (`hulls.ts` extracted)

**Files:**
- Create: `src/document/hulls.ts`, holding these moved out of `mortises.ts` with their bodies unchanged:
  - `Hull`, `hullsMeet`, `hullOf`, `boreHull`;
  - the vector helpers they need.
- Modify: `src/document/mortises.ts` (it imports them back), `src/document/miterSlots.ts`
- Test: `src/document/miterSlots.frame.test.ts`

**Interfaces:**
- Produces in `hulls.ts`: `export interface Hull { verts: V3[]; edges: V3[] }`, `hullsMeet(A: Hull, B: Hull): boolean`, `hullOf(mouth, bottom, axis): Hull`, `boreHull(h: Hole): Hull`.
- Produces in `miterSlots.ts`:
  - `slotMiter(b: Board, end: 'min'|'max'): AngleCut | null`: the end's ONE usable end miter, by `endCutOf`'s rule plus spec §3's conditions (no `across`, `miterFields` non-null, `face 'length'`);
  - `slotFace(b, end): { o: V3; u: V3; v: V3; n: V3; U: number; V: number } | null`:
    - `o` is the face corner on (`min`, `min`);
    - `u`, `v`, `n` are unit vectors, part-local in DIMENSION_ORDER;
    - `U` × `V` is the face's size;
  - `slotPrism(b, s): { mouth: [V3,V3,V3,V3]; floor: [V3,V3,V3,V3] } | null`: honours `stationFrom`/`insetFrom` by measuring from the far edge (`U − station − long`, `V − inset − short`);
  - `slotHull(b, s): Hull | null`.

- [ ] **Step 1: Write the failing tests.**
  - `slotFace` on a frame miter (2 × 3/4, `miterCut(..., across 'width', ratio 1)`): `U = 2√2` to 1e-12, `V = 0.75`; `u·v = u·n = v·n = 0` exactly; `n` points into the kept wood (`keptHalfSpace` positive at `o + 0.01·n`).
  - `slotFace` on a case miter (10 × 3/4, across `thickness`): `U = 10`, `V = 0.75·√2` to 1e-12.
  - At 30° (`miterRatio(30)`): `U = 2/cos30°` for the frame miter, `V = 0.75/cos30°` for the case miter.
  - Each mouth corner lies on the miter plane to 1e-12; each floor corner is at `mouth + depth·n`.
  - All four (`stationFrom`, `insetFrom`) encodings of one slot give the same mouth as a set.
  - `slotFace` is null for a compound miter, an offset miter, a square end and a taper.
  - `mortises.test.ts` is unchanged and green (the extraction moved nothing).
- [ ] **Step 2: Run** the test. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `u` is the in-face unit vector square to the part's thickness axis, signed toward +width. Fall back to +length when the width component is 0, which cannot happen for a usable miter (the second builder check measured it never 0).
  - `v` is `n × u`, signed toward +thickness.
- [ ] **Step 4: Run** the test, `src/document/mortises.test.ts` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splines): the miter slot's face frame and prism; hull math in hulls.ts`.

### Task 4: `miterSlotFaults`, the guards on other edits, C15

**Files:**
- Modify:
  - `src/document/miterSlots.ts`;
  - `src/store/store.ts`: add the guard to these authoring actions: `addCut`, `updateCut`, `addAngleCuts`, `updateAngleCut`, `addHoleRows`, `updateHoleRow`, `updateHoleRows`, `addTenon`, `updateTenon`, `addRectTenon`, `updateRectTenon`, `addMortise`, `updateMortise`, `addCurves`, `updateCurve`, `addProfiles`, `updateProfile`, `setBands`;
  - `src/document/boxJoints.ts`, `src/document/dovetails.ts`: each `featureOf`.
- Test: `src/document/miterSlots.faults.test.ts`, `src/store/store.miterSlots.test.ts`

**Interfaces:**
- Produces in `miterSlots.ts`:
  - `type MiterSlotFault = 'size' | 'no-miter' | 'off-face' | 'breaks-out' | 'meets'`;
  - `miterSlotFaults(b: Board, s: MiterSlot, bandTypes?: readonly BandType[]): MiterSlotFault[]`;
  - `addedMiterSlotFaults(before: Board, after: Board, bandTypes?): { id: string; fault: MiterSlotFault } | null`: the first slot of `after` that has a fault it lacked in `before`.
- Produces in `splineText.ts` (created here): `slotFaultSentence(name: string, f: MiterSlotFault): string`.

- [ ] **Step 1: Write the failing tests.** Each fault kind must fire on a minimal case and be absent on its neighbour:
  - `size`: `long` NaN.
  - `no-miter`: the miter removed (stop after it: no further kinds).
  - `off-face`: `station + long > U`; a mouth corner under a chamfer on that end.
  - `breaks-out`: `depth` past the far thickness face.
  - The C9 case: a slot fault-free with a mouth corner −1.8e-15 under its own miter. Build it at `end: 'max'`, `longSide: 'min'`, `stationFrom: 'max'` and assert it is fault-free.
  - `meets`, one case each: a bore through the slot's prism; a mortise; a second slot; a rectangular cut; a finger zone; a dovetail zone; a round tenon zone; a profile; a band.
  - Touching counts as meeting.
  - **Store guards:**
    - `addHoleRows` with a bore into a slot is refused with `slotFaultSentence`'s words;
    - a resize that faults a slot is NOT refused, and the fault is kept and listed;
    - a slot-free part's actions are unchanged (an existing store test file run green);
    - `boxJointCorners` and `dovetailCorners` on a slotted part's other end are refused, with the mortise sentence's pattern naming the slots.
  - Mutate: drop the C9 tolerance and the planner-style case goes red; drop one guard and its test goes red.
- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The fault order and rules are spec §4's.
  - `meets` uses `hullsMeet` against `boreHull` of every hole (`holeEnvelope` pieces), each mortise piece (export a `mortiseHulls(b): Hull[]` from `mortises.ts`), the other slots, and boxes for the zones (`stockChecks` regions, `dovetailZones`, `fingerJointZones`, `tenonZone`), `featureMeetsBox` and `bandRegions`.
  - Each store guard is one line: `const hit = hasMiterSlots(after) ? addedMiterSlotFaults(before, after, doc.bandTypes) : null`, then refuse. A resize path (`updateBoards`) does not refuse.
- [ ] **Step 4: Run** the two files, the full `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splines): miterSlotFaults, the ONE decider; edits that add a slot fault refused (C9, C15)`.

### Task 5: Lines, drawings, section caps, snap points, viewport, diagram note

**Files:**
- Modify:
  - `src/document/miterSlots.ts`: `miterSlotLines(b, s): { mouth: [V3,V3][]; walls: [V3,V3][]; floor: [V3,V3][] }`, with `mortiseLines`' visibility rule;
  - `src/document/holeDrawing.ts`: `holeDrawingSegments` appends slot segments when present;
  - `src/document/section.ts`: `sectionCaps` subtracts slot prisms, as bores are subtracted;
  - `src/document/snapPoints.ts`: `boardSnapPoints` adds the mouth corners and centre;
  - `src/viewport/BoardMesh.tsx`: slot lines in the edge set, red when faulted (as a faulted mortise);
  - `src/document/diagram.ts`: an HTML note listing slots (inv 19).
- Test: `src/document/miterSlots.lines.test.ts`, `src/document/drawingIdentity.test.ts` (unchanged, green), `src/document/section.test.ts`

- [ ] **Step 1: Write the failing tests.**
  - The mouth gives 4 segments on the miter plane.
  - The floor and walls are present on a blind slot.
  - `holeDrawingSegments` on a slotted part includes them, and on a slot-free part returns the same array contents as before.
  - A section through a slotted case corner has a cap with the slot's hole in it.
  - The snap points include the mouth centre and never a floor corner.
  - The diagram note reads one line per slot (exact text lives in `splineText.ts`: `Spline slot <long> × <kerf>, <depth> deep, in the <end> miter`, with `<end>` as `rectTenonText`'s end words).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The viewport has no unit test (by design); it is checked in Task 11's browser pass.
- [ ] **Step 4: Run** the tests, `npm test` and `npm run build`. Expected: PASS, with `drawingIdentity` unchanged.
- [ ] **Step 5: Commit** `feat(splines): slot lines in the viewport, drawings, section caps and snaps`.

### Task 6: `splineJoints` and the checks

**Files:**
- Create: `src/document/splines.ts`
- Modify: `src/document/designCheck.ts` (`partners` gains spline joints; a `slot-fault` `ViolationKind` beside `hole-fault`)
- Test: `src/document/splines.joints.test.ts`, `src/document/taperChecks.test.ts`

**Interfaces:**
- Produces in `splines.ts`:
  - `interface SplineJoint { a: number; b: number; pairs: { sa: string; sb: string }[] }`;
  - `splineJoints(doc: FlatDocument): SplineJoint[]`;
  - `splineOf(doc: FlatDocument, j: SplineJoint, k: number): { long: number; width: number; short: number; material: MaterialId }`: `width` is `sa.depth + sb.depth`, the material is part `a`'s.

- [ ] **Step 1: Write the failing tests.** Build fixtures by hand-placing canonical slots, not with the planner (the planner is Task 7).
  - The upright frame of `taperChecks.test.ts` with one slot per corner on both parts checks clean (`unsupported:Top rail` absent). Keep the existing unsplined test as it is (still reporting).
  - Mutate each recogniser condition and the joint disappears:
    - a faulted slot (`depth` too deep);
    - normals not opposite (the rail's miter changed to 40°);
    - planes apart by `2·TOUCH`;
    - one mouth shifted by `2·TOUCH` along u;
    - `short` differing by `2·TOUCH`.
  - A mirrored instance of the whole frame is still joined.
  - A corner across two assemblies is still joined.
  - Each slot is used once (three parts, one slot each, two candidate pairs: first match wins).
  - Review Focus 1: resizing the rail's width faults its slots (kept, listed as `slot-fault`), and the rail reads `unsupported` again.
  - A slot-free document's `checkDesign` output is unchanged (`leanFreeChecks` pins green).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** per spec §6.
  - In world terms: transform each slot's mouth with `toWorld`, and compare kept normals through the part's frame (`toWorldOffset`, inv 44; never `board[dim] − u`).
  - Prune candidate pairs by `partBounds` within `TOUCH`, as `dowelJoints` does.
- [ ] **Step 4: Run**, then `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splines): the spline joint holds a mitered part (inv 39 (d), fourth kind)`.

### Task 7: `miterCorners`, `splinePlan` and the store action

**Files:**
- Modify: `src/document/splines.ts`, `src/document/splineText.ts`, `src/store/store.ts` (`splineMiters` and `removeMiterSlot`)
- Test: `src/document/splines.plan.test.ts`, `src/store/store.splines.test.ts`

**Interfaces:**
- Produces in `splines.ts`:
  - `interface MiterCorner { a: string; b: string; endA: CutFrom; endB: CutFrom; run: [number, number] }`: `run` is the shared face's u extent, measured on `a`'s face;
  - `miterCorners(flat: FlatDocument, ids: readonly string[]): MiterCorner[] | string`: a string is a refusal sentence;
  - `interface SplineFields { count: number; kerf: number | null; depth: number | null; stops: [number | null, number | null] }`: `null` means Auto;
  - `interface SplinePlan { parts: Map<string, Board>; corners: number; perCorner: number }`;
  - `splinePlan(doc: SloydDocument, ids: readonly string[], f: SplineFields): SplinePlan | string`;
  - `applySplines(doc, plan): SloydDocument`, through `writeBackParts` (keepWorld).
- Produces in the store:
  - `splineMiters(ids: string[], f: SplineFields): string | null`, on `boxJointCorners`' shape;
  - `removeMiterSlot(boardId: string, slotId: string): void`.

- [ ] **Step 1: Write the failing tests.**
  - **Corner finder:**
    - finds the 4 corners of a 4-part frame and of a 4-sided mitered box;
    - a collinear 45° scarf counts;
    - an end meeting two parts refuses;
    - a frame-type and case-type pair refuses with "…would run their slots different ways".
  - **Auto values**, the spec's measured numbers, exact:
    - 3/4" frame stock at 45°: depth 3/8, stops 1/2 at the long-point end and 1/8 at the other;
    - 30°: stops 3/8 and 1/8;
    - 3/4" case at 45°: depth 3/8;
    - 1/2" case: depth 3/16;
    - metric: 3 mm kerf, whole-mm depth and stops (Review Focus 4);
    - Count 3: each slot is `(run − stopA − stopB) / 5` long.
  - **Every planned pair is a joint by `splineJoints`** (the planner asserts it; the test re-asserts it). Review Focus 5 (narrow rail) is joined and fault-free.
  - **C13:** stored flags are `'min'`, and the list order is sorted.
  - **Refusals, each before `edit()`** (the document object is unchanged, `===`):
    - ratios that differ;
    - a compound miter;
    - a leaning part;
    - an end already slotted (C5);
    - a slot fault;
    - exploded;
    - a corner across a definition boundary (C14);
    - a Shape whose two corners plan different slots;
    - a stale id (returns null).
  - **Store:**
    - one undo entry for 4 corners;
    - undo leaves no `miterSlots` key (Review Focus 3);
    - `removeMiterSlot` removes one slot, and the last removal drops the key.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The Auto values are closed form over the prism's corners: every limit is a plane, linear in depth and stop. Solve depth first, then each stop over BOTH parts, then round.
  - Map the shared face's (u, v) into each part's own canonical (`station`, `inset`) through world points and `fromWorld`, never by hand reflection.
  - Sentences come from `splineText.ts`.
- [ ] **Step 4: Run**, then `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splines): Spline the miters planner, one undo entry, every refusal before edit()`.

### Task 8: The panel and Properties

**Files:**
- Create: `src/panels/SplineMiters.tsx`
- Modify: `src/panels/Properties.tsx` (the multi-selection section beside `DovetailsSection`; the one-part list `MiterSlotsPart`, read-only with Remove, C6)
- Test: `src/panels/SplineMiters.test.tsx`

- [ ] **Step 1: Write the failing tests.**
  - With 4 frame parts selected, the section shows `4 mitered corners` and a `Spline the miters` button.
  - The fields are Count, Kerf, Depth, Stop at each end, each `Auto` until typed, and parse in the document's units.
  - A typed parse error disables the button.
  - Success notes read `Splined 4 corners, 1 slot each`. A refusal shows the store's sentence.
  - The section is absent with no mitered corner.
  - It sits inside `EditLock`, so it is disabled while exploded.
  - On one part, Properties lists each slot as `Spline slot …` with only Remove.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** on `Dovetails.tsx`'s pattern (fields, notes cleared on a field change).
- [ ] **Step 4: Run**, `npm test`, `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splines): Spline the miters section and the slot list`.

### Task 9: Cut list, Buying, weight, Plans key

**Files:**
- Modify:
  - `src/document/cutlist.ts`: a slot line on the part's row; a `splines` block after Hardware; slots in the row identity through `miterSlotValues` as a multiset;
  - `src/document/purchase.ts`: each spline is a piece;
  - `src/panels/CutList.tsx`;
  - `src/panels/planKeys.ts`: a `Spline slot` key row. The joint callouts' `Spline` tag may be deferred to the copy review
    (spec §5); record it if so;
  - `src/document/splineText.ts`.
- Test: `src/document/cutlist.splines.test.ts`, `src/document/purchase.test.ts`, `src/document/weight.test.ts`

- [ ] **Step 1: Write the failing tests.**
  - **Cut list:** a splined 4-corner frame gives one Splines row: `4 × <long> × 3/4 × 1/8, <material>, grain across the joint`. That is exact; the width is `3/8 + 3/8`.
  - Two parts differing only in their slots split into two rows; ids are ignored.
  - **Buying** lists the splines as pieces of the material.
  - **Weight** of the splined frame equals the unsplined frame's, exactly (C7).
  - The Plans key shows `Spline slot` only when slots exist.
  - A slot-free project's cut list, Buying and key are unchanged (`CutList.dovetailIdentity`-style pin).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Splines come from `splineJoints(flatDocument(doc))` and `splineOf`. Hidden parts count (inv 43).
- [ ] **Step 4: Run**, `npm test`, `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splines): the cut list's Splines block, Buying, Plans key`.

### Task 10: Joinery, Refine, Stretch, Generate

**Files:**
- Modify:
  - `src/generate/joints/tapers.ts`: a new `splineRefusal` step after the tenon-or-mortise step, in `joineryRefusal`;
  - `src/document/leanKeep.ts`: `keptWhole` gains `hasMiterSlots`, plus the kept-list words;
  - `src/document/stretchPart.ts`: a spanning slotted part refuses whole.
- Test: `src/generate/joints/tapers.test.ts`, `src/document/leanKeep.test.ts`, `src/document/stretch.test.ts`, `src/generate/prompt.test.ts`

- [ ] **Step 1: Write the failing tests.**
  - **Joinery refusal:** Add joinery on a document with one slotted part returns `Add joinery can't join a part with a splined miter yet: <names>.` Repair and Refine get their variants.
  - **Refine** keeps a slotted part and its assembly whole, and `cornerJointed` is untouched.
  - **Stretch** across a slotted rail refuses; a frame wholly on one side moves.
  - **Generate:** `DESIGN_SCHEMA` is byte-identical (the existing snapshot).
  - Mutate: drop the step and joinery's test goes red.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run**, `npm test`, `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(splines): joinery refuses, Refine keeps whole, Stretch refuses a spanning slotted part`.

### Task 11: Records, browser check, merge

**Files:**
- Modify:
  - `docs/invariants.md`: a new **inv 68**, full text from spec §§3–6, including "the ONE home and ONE decider", "hole-like" and "never by proximity";
  - `CLAUDE.md`: inv 68 condensed; the Where-things-live row; the test count;
  - `docs/module-map.md`: `miterSlots.ts`, `splines.ts`, `splineText.ts`, `hulls.ts`, `SplineMiters.tsx`;
  - `docs/follow-ups.md`: fu 276 narrowed, and the spec §10 list filed as new numbers;
  - `docs/feature-gaps.md`: the "Claude features on angled parts" row's status.
- Create: `docs/browser-verification-splined-miters.md`

- [ ] **Step 1: Run** `npm test` (expect all green) and `npm run build` (expect clean).
- [ ] **Step 2: Browser check** in the user's Chrome on the dev server (`npm run dev -- --port 5199`, claude-in-chrome; ask the user to open the tunnel).
  - Splining:
    - a 4-part picture frame, splined in one action, standing on edge, checks clean;
    - a mitered 4-sided box, the same.
  - Display:
    - slot lines on the miter faces in the viewport, X-ray and section;
    - the Plans sheet key;
    - the cut list's Splines block.
  - Editing:
    - one undo restores everything;
    - a resized rail shows the slot fault.

  Record PASS/FAIL per check, and leave the dev test projects in place. The by-eye list goes to the user.
- [ ] **Step 3: Commit** the records, then `git checkout master && git merge --no-ff splined-miters`. Run `npm test` and `npm run build` on the merged tree, then delete the branch.
