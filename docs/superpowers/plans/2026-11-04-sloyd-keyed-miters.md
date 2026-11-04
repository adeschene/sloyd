# Keyed Miters (fu 768) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A part's mitered end can carry KEY KERFS (schema 41). Two matching kerfs are a key joint the checks hold, and **Key the miters** saws N matching kerfs across every mitered corner of a selection. The keys are drawn as wood, listed in the cut list, bought and weighed.

**Architecture:**
- **The feature:** a new hole-like stored feature, `Board.miterKeys?: MiterKey[]`, a sibling of `MiterSlot` (never a flag on it, C1). Its ONE home is `src/document/miterKeys.ts` (table, copy, canonical writer, mirrors, `keyPrism`, lines). Its ONE decider is `src/document/miterKeyFaults.ts` (SM-R1's split, which avoids the import cycle). It is never in the bodies.
- **The joint, the corners and the planner:** `src/document/keyedMiters.ts` holds `keyJoints`, `keyCorners`, `keyPlan`, `applyKeys`, the key shape, `keyHalves` and `keyFills`. Its strings live in `src/document/keyText.ts`.
- **Everything else is a reader branch**, each gated on `miterKeys` being present, so a key-free project is byte for byte as before. The slot code is the template for every site: wherever `miterSlots` is read, decide whether kerfs need the same branch.

**Tech Stack:** TypeScript, Vitest, React, react-three-fiber (the viewport has no unit tests by design, except pure helpers).

**Spec:** `docs/superpowers/specs/2026-11-04-sloyd-keyed-miters-design.md` (APPROVED 2026-11-04). Its §§ and calls C1–C13 are cited below.
- Read it whole, plus the splined miters and through splines specs it names, including their Amended lists SM-R1–R17 and TS-R1–R16.
- Before touching an area, read inv 68 (and invs 33, 38, 39, 40, 44, 45, 46, 49, 51, 56, 63, 64) in `docs/invariants.md`, and `docs/module-map.md`'s per-file rules for every file you modify.

## Global Constraints

- Branch `keyed-miters` off master (`70140950` or later). Merge locally with `--no-ff` at the end. No PRs.
- **SCHEMA 41.** `CURRENT_VERSION` goes 40 → 41. The 40→41 step adds nothing; absent means no kerfs. `docs/versioning.md` gets the row: "a build one version back would drop every miter key on load and on save".
- **Identity (G5):** a key-free part has NO `miterKeys` key (never `[]`, never `undefined`). Every reader branch is gated on presence. Existing snapshots and sha pins stay unchanged:
  - `drawingIdentity`;
  - `leanFreeChecks.test.ts`;
  - `holesSquare.snapshot.json`;
  - the fault snapshots;
  - `cutlist.splines.test.ts`' exact weights.
- **`MiterKey` is exactly spec §3's interface:** `id, end, line, from, at, kerf, depth, material?`. `depth` is measured ON the miter face, square to the corner's edge.
- **Canonical writes:** only through `withMiterKeys`, with `from: 'min'`, the list sorted by `end` (min first), then `at`. `material` is present only when picked, and is equal on both kerfs of a pair.
- **Tolerances:** geometry agreement to 1e-9. Where faces and kerfs meet, use `TOUCH` (`checkTolerances.ts`, never looser). Every plane in the decider is tested at `HOLE_EPS`.
- **No zero-skin rule for kerfs (C11):** `breaks-out` is plain containment (the box and every angle cut's kept side at `HOLE_EPS`). Never call `floorBreaksBox` for a kerf.
- **Auto defaults (spec §7.2):** imperial, with the metric value in brackets.
  - Count: `floor(L / 1.5")` (38 mm), clamped to 1..8.
  - Kerf: 1/8" (3 mm).
  - Depth: the deepest that leaves 1/8" (3 mm) of face beyond the bottom (`R − depth` over both parts), capped at 3/4" (19 mm), clear of rectangular cut regions, rounded DOWN to 1/16" (1 mm).
  - Spacing: centres at `L·(2i+1)/(2N)`, each `at` rounded to the NEAREST grid step, once, in the corner's frame.
  - Too short: refuse when `L < 2N·kerf` (C13).
- **Words:** lengths become text only through `units/length.ts`. Every new sentence goes in `src/document/keyText.ts` (drafts from the spec; the copy review follows the build). An end is named `the miter at <Part>'s length <end> end` (SM-R17's form, `splineText.ts`' `endMiter`).
- **Refusals and undo:** every refusal is decided before `edit()`. One undo entry per action. Exploded makes the action a silent no-op (SM-R8).
- **Mutate every refusal, exemption and gating test** (drop the rule and see red). Record each mutation in the task's commit message.
- **Gates:** `npm run build` is the typecheck gate. Run `npm test` alone before each code commit. Timing guards flake under load, so re-run that file on its own, quietly.

## Review Focus

1. **A mitered box standing in its normal orientation** (case miters, the corner's edge vertical): the kerfs are level and spaced up the corner, and the walls read held. Test in Task 6 (`keyJoints` on `splineFixtures`' box) and Task 7 (the plan's kerfs are level in the world: every kerf's world `line` direction is ±Y).
2. **A mirrored copy of a keyed frame, and a mirrored instance:** still joined, with the stored `end`/`from` lowered, not world-hand. Test in Task 2 (flags) and Task 6 (joint).
3. **A picked key material that's custom, then the material deleted** (`pruneMaterials` keeps it while a kerf names it). After the kerfs are removed it is pruned. Test in Task 2.
4. **Resizing a keyed part's thickness or width** so the edge run shrinks below a kerf: the fault is KEPT and noted (`off-face`), the joint drops, and the part reads unsupported. Test in Task 6.
5. **A metric project:** kerf 3 mm, depth whole mm, `at` on whole mm, and the panel shows mm. Test in Task 7.

---

### Task 1: The stored form, loader, field table, ids, schema 41

**Files:**
- Create: `src/document/miterKeys.ts`
- Modify: `src/document/types.ts`, `src/document/document.ts` (`CURRENT_VERSION`, `validateBoard`'s return list, the id repair), `src/document/featureKeys.ts` (wherever `miterSlots` is listed), `docs/versioning.md`
- Test: `src/document/miterKeys.test.ts`, `src/document/document.v41.test.ts`

**Interfaces:**
- Produces in `types.ts`: `MiterKey` (spec §3, verbatim) and `Board.miterKeys?: MiterKey[]`. Also add it on `Shape`, wherever `miterSlots` is.
- Produces in `miterKeys.ts`:
  - `MITER_KEY_FIELDS` (`satisfies Record<Exclude<keyof MiterKey,'id'>, true>`; present keys compared by name, as `MITER_SLOT_FIELDS`);
  - `miterKeyValues(k): string`, `sameMiterKey(a, b): boolean`, `copyMiterKey(k): MiterKey`;
  - `miterKeysOf(b): readonly MiterKey[]`, `hasMiterKeys(b): boolean`;
  - `withMiterKeys<B extends Pick<Board,'miterKeys'>>(b: B, ks: readonly MiterKey[]): B`: empty removes the key; sorts canonically.
- Produces in `document.ts`: `validateMiterKeys(raw, materialIds): MiterKey[] | undefined`.

- [ ] **Step 1: Write the failing tests.**
  - The loader round-trips a kerf, with and without `material`.
  - It DROPS each of: a non-object; `end: 'top'`; `line: 'length'`; `from: 'mid'`; `kerf: 0`; `depth: -1`; `at: NaN`; `at: -0.1`.
  - It KEEPS `at: 0`, and a well-formed kerf whose `depth` exceeds the face (faulted, kept).
  - An unknown `material` drops only that field.
  - A duplicate kerf id on one board is re-minted for the LATER kerf only. The same id on two boards is kept. A kerf id equal to a slot id on the same board: follow the scope rule inv 33's full text gives slots and tenons, and pin it.
  - A schema-40 fixture loads to the same JSON bytes as before (hard-coded), with no `miterKeys` key.
  - A document at 42 is refused.
  - The field-table mutation: dropping any key from `MITER_KEY_FIELDS` fails `tsc`, and `sameMiterKey` changes on a kerf differing only there.
- [ ] **Step 2: Run** `npx vitest run src/document/miterKeys.test.ts src/document/document.v41.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** per spec §3's Load paragraph. Bump to 41 and add the versioning row.
- [ ] **Step 4: Run** both files and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(keys): miter key kerfs stored, loaded and repaired (schema 41, fu 768)`.

### Task 2: Mirrors, links, tree write-back, Group/Ungroup, `materialUses`

**Files:**
- Modify:
  - `src/document/miterKeys.ts`: `mirrorMiterKeys`, `lowerMiterKeys`;
  - `src/document/links.ts`: `LINK_FIELDS` `miterKeys: 'shared'`, `sharedOf`, `sharedPatch`, `sameShared`, and the `_shape…`/`_shared…` tables;
  - `src/document/shapes.ts`: a `resolveBoard` skip line;
  - `src/document/treeEdit.ts`: `valueOf`, `changedKeys`, `withShapeFeatures`, `lowerOwnMirror`, `storedValue`, `groupSignature`, the deep copy;
  - `src/document/treeOps.ts`: Group and Ungroup copies;
  - `src/document/frames.ts`: the mirrored-instance step;
  - `src/store/store.ts`: the shape-mate patch exclusion list;
  - `src/document/materials.ts`: `materialUses`.
- Test: `src/document/miterKeys.mirror.test.ts`, `src/document/treeEdit.miterKeys.test.ts`, `src/document/links.test.ts`, `src/document/materials.test.ts`

**Interfaces:**
- Produces in `miterKeys.ts`:
  - `mirrorMiterKeys(ks: MiterKey[], d: Dimension): MiterKey[]`: along `length` flip `end`; along `k.line` flip `from`; otherwise unchanged; then re-sort.
  - `lowerMiterKeys(stored, draft, d): { miterKeys?: MiterKey[] }`: the exact inverse, on `lowerMiterSlots`' pattern.

- [ ] **Step 1: Write the failing tests.** These mirror `treeEdit.miterSlots.test.ts` and `miterSlots.mirror.test.ts` site for site, with a kerf in place of a slot.
  - **Mirrors:** on `chiralPart` with a frame miter (line `thickness`) and with a case miter (line `width`), mirroring along each dimension and then lowering returns the original exactly.
  - **The most dangerous site:** a kerf written through `writeBackParts` on a mirrored instance's part is stored with LOWERED flags. Assert `end` and `from` against hand-worked values.
  - **Links:**
    - Link carries the kerfs;
    - `resolveBoard` on a key-free shaped part has no key;
    - `sameShared` compares by value;
    - `sharedPatch([])` removes the key;
    - a shape-mate's patch never carries `miterKeys`.
  - **Group/Ungroup:** the resulting arrays are not shared (`!==`).
  - **Review Focus 3:** `materialUses` counts a kerf's `material` on a part, on a Shape and inside a definition; `pruneMaterials` keeps a custom material used only by a kerf, and prunes it once the kerf is gone.
- [ ] **Step 2: Run** the files. Expected: FAIL.
- [ ] **Step 3: Implement** every site in spec §9's list. Then `grep -rn "miterSlots" src --include=*.ts --include=*.tsx` (excluding tests), and for each non-test hit outside the slot modules, either add the kerf branch or note in the commit message why it is not needed.
- [ ] **Step 4: Run** the files, `npm run build`, and the full `npm test` (identity). Expected: PASS.
- [ ] **Step 5: Commit** `feat(keys): kerfs mirror by flag flips, link SHARED, write back lowered, count their material`.

### Task 3: The kerf's frame and prism

**Files:**
- Modify: `src/document/miterKeys.ts`
- Test: `src/document/miterKeys.frame.test.ts`

**Interfaces:**
- Consumes: `slotMiter`, `slotFace` (`miterSlots.ts`), `keptHalfSpace`/`depthAt` (`angleCuts.ts`), `hulls.ts`.
- Produces in `miterKeys.ts`:
  - `keyEdge(b: Part, end: CutFrom): { line: 'width'|'thickness'; p0: V3; l: V3; e: V3; w: V3; theta: number; R: number; L: number } | null`. This is the corner's edge.
    - `p0` is the edge's point at `line` coordinate 0; `l` is the unit +`line` axis.
    - `e` and `w` are spec §3's unit directions.
    - `R` is the face run along `e` (`U` on a frame miter, `V` on a case miter); `L` is `b[line]`.
    - Null without a usable miter.
  - `keyPrism(b: Part, k: MiterKey): { near: [V3, V3, V3]; far: [V3, V3, V3] } | null`: the triangle `[P, P + depth·e, P + (depth/cos θ)·w]` at `a0` and at `a0 + kerf`. Null when `keyEdge` is null or `k.line !== edge.line`.
  - `keyHull(b, k): Hull | null`, `keyPlanes(b, k): Plane[] | null` (`prismPlanes`' push-out form, for the section).
  - `keyVolume(b, k): number`: `½·depth²·tan θ·kerf`.

- [ ] **Step 1: Write the failing tests.** Use `splineFixtures`' frame and box parts plus hand-built miters at `miterRatio(45)` and `miterRatio(30)`, both ends.
  - **θ:** 45° and 60° (= 90° − 30°), to 1e-12.
  - **R:** `R = U` on the frame miter (2.1213… on the fixture) and `R = V` on the case miter (0.7071… on a 1/2" box).
  - **On the faces:** `P` and `P + depth·e` lie on the miter plane to 1e-12. `P + (depth/cos θ)·w` lies on the outside box face exactly. `e·l = w·l = 0` to 1e-15.
  - **Both encodings agree:** `from: 'min'` with `at` equals `from: 'max'` with `L − at − kerf`, as point sets.
  - **The world joint:** on every corner of `splineFixtures`' frame and box, the two parts' triangles (through `toWorld`) coincide to 1e-9, and the union's apex angle is 90° (the builder check measured this).
  - **Null cases:** a compound miter, an offset miter, a square end, a taper, and a `line` that disagrees.
  - **Volume:** `keyVolume` equals the triangle's area from the vertices times `kerf`, to 1e-12.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Derive `e`'s sign from the long point: the long point is the `c.along` side where `depthAt` is 0, and `e` points from it into the face. Take `e` from `slotFace`'s `u` (frame) or `v` (case), signed.
- [ ] **Step 4: Run** the test and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(keys): the kerf's edge frame and triangular prism`.

### Task 4: `miterKeyFaults`, the slot side seeing kerfs, the guards

**Files:**
- Create: `src/document/miterKeyFaults.ts`, `src/document/keyText.ts`
- Modify:
  - `src/document/miterSlotFaults.ts`: `meets` gains a kerf term, gated (C12);
  - `src/document/splines.ts`: `splinePlan` refuses an already-keyed end;
  - `src/store/store.ts`: every action guarded by `addedMiterSlotFaults` today also takes `addedMiterKeyFaults` (SM-R4's list);
  - `src/document/boxJoints.ts`, `src/document/dovetails.ts`: `featureOf` refuses a keyed part's other end (C15 there);
  - `src/document/mortises.ts` / `holeFaults.ts` and the other `meets` searches that see slots: kerfs too, gated (spec §4's last paragraph).
- Test: `src/document/miterKeys.faults.test.ts`, `src/store/store.miterKeys.test.ts`

**Interfaces:**
- Produces in `miterKeys.ts`: `type MiterKeyFault = 'size' | 'no-miter' | 'off-face' | 'breaks-out' | 'meets'`.
- Produces in `miterKeyFaults.ts`:
  - `miterKeyFaults(b: Board, k: MiterKey, bandTypes?): MiterKeyFault[]`;
  - `addedMiterKeyFaults(before, after, bandTypes?): { id: string; fault: MiterKeyFault } | null`;
  - `miterKeyInStock(b, k, bandTypes?): boolean`.
- Produces in `keyText.ts`: `keyFaultSentence(name, f)`, `keyFaultNote(name, b, k, f)`, `keyAlready(name, end)`, and the slot-side `splineAlreadyKeyed(name, end)`.

- [ ] **Step 1: Write the failing tests.** Each kind fires on a minimal case and is absent on its neighbour:
  - `size`: `kerf` NaN.
  - `no-miter`: the miter removed, and separately `line` flipped. Stop there.
  - `off-face`: `at + kerf > L`; `depth = R`.
  - `breaks-out`: a chamfer along the corner's edge (P on its removed side); a 45° kerf whose outside vertex runs past a short part's far end.
  - **C11:** a planner-style kerf at `end: 'max'` is fault-free. Mutate every plane test to strict (no `HOLE_EPS`) and it faults (P lies on the end face to rounding).
  - `meets`, one case each: a bore, a mortise, a miter slot, another kerf, a rectangular cut, a finger zone, a dovetail zone, a round tenon zone, a profile, a band. Touching counts.
  - **C12:**
    - a slot whose prism meets a kerf faults `meets` (the slot decider);
    - the same slot on a key-free part is judged byte for byte as before (the existing slot fault tests run green);
    - Spline the miters on a keyed end refuses with `splineAlreadyKeyed`.
  - **Guards:**
    - `addHoleRows` with a bore into a kerf is refused;
    - a resize that faults a kerf is not refused, and the fault is kept;
    - box joint and dovetail on a keyed part's other end refuse.
  - Mutate each gate and guard: red.
- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement** spec §4's order and rules on `miterSlotFaults`' structure. `meets` uses the same feature list and hull/box tests the slot decider uses, with `keyHull` and the kerf's bounding box.
- [ ] **Step 4: Run** the files, the full `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(keys): miterKeyFaults, the ONE decider; slots and edits see kerfs (C11, C12)`.

### Task 5: Lines, drawings, section, snap points, diagram note

**Files:**
- Modify:
  - `src/document/miterKeys.ts`: `miterKeyLines(b, k, clean): [V3, V3][]`;
  - `src/document/holeDrawing.ts`: kerf segments beside `miterSlotDrawingSegments`. Views without hidden lines draw the kerf's outside-face edges;
  - `src/document/section.ts`: subtract `keyPlanes`;
  - `src/document/snapPoints.ts`: the outside-face and edge vertices, never the miter-face bottom;
  - `src/viewport/BoardMesh.tsx`: kerf lines in the feature-line set (SM-R16's split, so X-ray's on-top rule covers them);
  - `src/document/diagram.ts`: the HTML note;
  - `src/document/keyText.ts`: `miterKeyLine(b, k, units)` (the bench line, spec §6's draft).
- Test: `src/document/miterKeys.lines.test.ts`, `src/document/drawingIdentity.test.ts` (unchanged, green), `src/document/section.test.ts`

- [ ] **Step 1: Write the failing tests.**
  - A clean kerf has 9 segments: two triangles and three edges along `line`, each endpoint at a `keyPrism` vertex.
  - A faulted kerf (chamfered edge) draws only segments clipped to the stock, with no endpoint outside it.
  - `holeDrawingSegments` includes kerf segments, and is unchanged on a key-free part.
  - A section through a keyed box corner has the kerf's void in its cap.
  - The snap points include the outside-face vertices and exclude `P + depth·e`.
  - The diagram note's line equals `miterKeyLine`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The viewport is checked in Task 10's browser pass.
- [ ] **Step 4: Run** the tests, `npm test` and `npm run build`. Expected: PASS, with `drawingIdentity` unchanged.
- [ ] **Step 5: Commit** `feat(keys): kerf lines in the viewport, drawings, section and snaps`.

### Task 6: `keyJoints`, the key, and the checks

**Files:**
- Create: `src/document/keyedMiters.ts`
- Modify: `src/document/designCheck.ts` (`partners` gains key joints, toward the floor only; a `key-fault` `ViolationKind` beside `slot-fault`, SM-R6's placement)
- Test: `src/document/keys.joints.test.ts`, `src/document/taperChecks.test.ts`

**Interfaces:**
- Produces in `keyedMiters.ts`:
  - `interface KeyJoint { a: number; b: number; pairs: { ka: string; kb: string }[] }`;
  - `keyJoints(doc: FlatDocument): KeyJoint[]`, on `splineJoints`' structure (bounds pruning, first match, each kerf once);
  - `interface Key { base: number; height: number; kerf: number; material: MaterialId }` (the blank, rounded UP to the grid);
  - `keyOf(doc: FlatDocument, j: KeyJoint, k: number): Key`.
- The grid comes from the planner's `AutoRules.per` (`splines.ts`), the same helper the through blank uses.

- [ ] **Step 1: Write the failing tests.** Build fixtures with hand-placed canonical kerfs, not the planner.
  - **The upright frame** of `taperChecks.test.ts`, keyed with one kerf per corner on both parts, checks clean. The unkeyed test stays as it is, still reporting.
  - **Mutate each condition** and the joint disappears:
    - a faulted kerf;
    - normals not opposite (one rail mitered at 40°);
    - planes `2·TOUCH` apart;
    - one kerf's `at` off by `2·TOUCH`;
    - `depth` off by `2·TOUCH`.
  - **Review Focus 1:** `splineFixtures`' box keyed level at two heights per corner reads every wall held.
  - **Review Focus 2:** a mirrored instance of the keyed frame is still joined.
  - A corner across two assemblies is joined. A mixed frame-type/case-type corner (C9) is joined.
  - **Review Focus 4:** a thickness resize faults the kerf (kept, `key-fault` listed), and the rail reads unsupported.
  - **`keyOf`:** at 45°, depth 1/2", kerf 1/8": base 1, height 1/2, kerf 1/8, the part material. With a stored `material`, that material wins. A 0.53" depth rounds base and height UP to 1/16".
  - A key-free document's `checkDesign` is unchanged.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** spec §6, conditions 1–3. Compare the four miter-face vertices (`P`, `P+depth·e` at both ends of the run) as world sets, both ways round.
- [ ] **Step 4: Run**, then `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(keys): the key joint holds a mitered part (inv 39 (d), fifth kind)`.

### Task 7: `keyCorners`, `keyPlan` and the store actions

**Files:**
- Modify: `src/document/keyedMiters.ts`, `src/document/keyText.ts`, `src/document/splines.ts` (export the candidate test `miterCorners` uses, so both share it), `src/store/store.ts` (`keyMiters`, `removeMiterKey`)
- Test: `src/document/keys.plan.test.ts`, `src/store/store.keys.test.ts`

**Interfaces:**
- Produces in `keyedMiters.ts`:
  - `interface KeyCorner { a: string; b: string; endA: CutFrom; endB: CutFrom; run: [number, number] }`: `run` is along `a`'s `line`;
  - `keyCorners(flat, ids): KeyCorner[] | string`;
  - `interface KeyFields { count: number | null; kerf: number | null; depth: number | null; material: MaterialId | null }`: `null` means Auto, or `Same as the part`;
  - `interface KeyPlan { parts: Map<string, Board>; corners: number; perCorner: number }`;
  - `keyPlan(doc, ids, f): KeyPlan | string`;
  - `applyKeys(doc, plan): SloydDocument` (`writeBackParts`, keepWorld).
- Produces in the store: `keyMiters(ids: string[], f: KeyFields): { corners: number; perCorner: number } | string | null` and `removeMiterKey(boardId, keyId): void`.

- [ ] **Step 1: Write the failing tests.**
  - **Corners:**
    - the 4 corners of a frame and of a box;
    - a mixed frame/case corner is accepted (C9);
    - a collinear scarf refuses with the §7.1 sentence;
    - an end meeting two parts refuses.
  - **Auto values, exact:**
    - 1/2" box at 45°: depth 9/16;
    - 3/4" box and 2" frame: depth 3/4;
    - 3/4" frame: count 1;
    - 4" box: count 2;
    - 6" box: count 4;
    - kerf 1/8;
    - Review Focus 5 (metric): 3 mm kerf, whole-mm depth, every `at` a whole mm.
  - **Spacing:** centres at `L(2i+1)/(2N)` before rounding; every `at` is on the grid; four equal corners write bitwise-equal kerfs.
  - **Every planned pair is a joint by `keyJoints`** (asserted in the planner; re-asserted here).
  - **Review Focus 1:** on the box, every kerf's world line direction is ±Y.
  - **Canonical:** `from: 'min'` and the sorted order. A picked `material` is written on both kerfs; `Same as the part` writes none.
  - **Refusals, each before `edit()`** (the document is unchanged, `===`):
    - ratios that differ;
    - a compound or offset miter;
    - a leaning part;
    - a scarf;
    - already keyed;
    - already splined;
    - `L < 2N·kerf` (C13);
    - a kerf fault;
    - an unknown material;
    - a partner outside a definition;
    - a Shape whose corners plan different kerfs;
    - exploded (returns null).
  - **Store:**
    - one undo entry for 4 corners, and undo leaves no `miterKeys` key;
    - `removeMiterKey` removes one kerf, and the last removal drops the key.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `keyCorners` reuses `miterCorners`' candidate filter without the u-parallel refusal, and adds the edge-coincidence test (the two edges collinear within `TOUCH`). The run is the overlap of the two edges along the line. It is computed afresh, not from `MiterCorner.run`, which is along u (the builder check).
  - Auto depth is closed form, never a search over the decider. Map each kerf into a part's own canonical `at` through world points and `fromWorld`, never by hand reflection. Links, copies and C14 go through `splinePlan`'s helpers (reuse them; don't copy them).
- [ ] **Step 4: Run**, then `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(keys): Key the miters planner, one undo entry, every refusal before edit()`.

### Task 8: The panel and Properties

**Files:**
- Create: `src/panels/KeyMiters.tsx`
- Modify: `src/panels/Properties.tsx` (the multi-selection section directly below `SplineMiters`; a one-part `MiterKeysPart` list, read-only with Remove)
- Test: `src/panels/KeyMiters.test.tsx`

- [ ] **Step 1: Write the failing tests.**
  - With 4 frame parts selected, the section shows `4 mitered corners` and a `Key the miters` button.
  - The fields are Count, Kerf, Depth (each `Auto` until typed, in the document's units) and `Key material` (`Same as the part`, then the catalog).
  - A parse error disables the button.
  - Success reads `Keyed 4 corners, 1 key each`. A refusal shows the store's sentence.
  - The section is absent with no corner, and disabled while exploded (`EditLock`).
  - On one part, Properties lists each kerf with only Remove.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** on `SplineMiters.tsx`'s pattern.
- [ ] **Step 4: Run**, `npm test`, `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(keys): Key the miters section and the kerf list`.

### Task 9: Cut list, Buying, weight, Plans key

**Files:**
- Modify:
  - `src/document/cutlist.ts`: the kerf line on the part's row; a `keys` block after Splines; kerfs in the row identity through `miterKeyValues` as a multiset;
  - `src/document/purchase.ts`: key blanks as pieces, a key-only material bought (TS's C14 path);
  - `src/document/weight.ts`: `keyFills` beside `splineFills`;
  - `src/panels/CutList.tsx`;
  - `src/panels/planKeys.ts`: a `Miter key` row;
  - `src/document/keyText.ts`.
- Test: `src/document/cutlist.keys.test.ts`, `src/document/purchase.test.ts`, `src/document/weight.test.ts`

**Interfaces:**
- Produces in `keyedMiters.ts`: `keyFills(flat: FlatDocument): Map<string, { volume: number; material: string }[]>`, only for joined kerfs with a stored `material` (C7).

- [ ] **Step 1: Write the failing tests.**
  - **Cut list:** a 4-corner frame keyed once per corner (depth 1/2", kerf 1/8") gives one Keys row: `4 × 1 × 1/2 × 1/8, <material>, cut to a triangle, trim flush`.
  - Two parts differing only in their kerfs are two rows.
  - **Buying** lists the blanks. Walnut keys in a maple box buy walnut.
  - **Weight:**
    - with no material, the keyed frame weighs exactly as the unkeyed one;
    - with walnut keys, each part changes by `keyVolume · (ρ_walnut − ρ_part)` exactly, and the total is the sum of the groups;
    - a no-density key material makes the total partial and names it.
  - The Plans key row appears only with kerfs.
  - A key-free project's cut list, Buying, weight and key are unchanged.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** from `keyJoints(flatDocument(doc))` and `keyOf`. Hidden parts count (inv 43).
- [ ] **Step 4: Run**, `npm test`, `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(keys): the cut list's Keys block, Buying, weight, Plans key`.

### Task 10: The key drawn as wood; joinery, Refine, Stretch

**Files:**
- Modify:
  - `src/document/keyedMiters.ts`: `keyHalves(flat): Map<string, { pieces: ConvexPiece[]; material: string }[]>` (`throughSplineHalves`' keying);
  - `src/viewport/BoardMesh.tsx`, `src/viewport/Viewport.tsx`: draw the halves exactly as through-spline halves are drawn;
  - `src/generate/joints/tapers.ts`: a `joineryRefusal` step for kerfs;
  - `src/document/leanKeep.ts`: `keptWhole` gains `hasMiterKeys`, plus the kept-list words;
  - `src/document/stretchPart.ts`: a spanning keyed part refuses.
- Test: `src/document/keys.halves.test.ts`, `src/generate/joints/tapers.test.ts`, `src/document/leanKeep.test.ts`, `src/document/stretch.test.ts`, `src/generate/prompt.test.ts`

- [ ] **Step 1: Write the failing tests.**
  - **`keyHalves`:**
    - joined pairs only, both halves present;
    - each piece's vertices equal `keyPrism`'s;
    - keyed right across assemblies and a mirrored instance;
    - nothing for a faulted or unpaired kerf.
  - **Joinery** on a keyed document refuses with `Add joinery can't join a part with a keyed miter yet: <names>.` (draft). Repair and Refine get their variants.
  - **Refine** keeps a keyed part and its assembly whole.
  - **Stretch:** across a keyed rail it refuses; wholly on one side, the part moves.
  - **Generate:** `DESIGN_SCHEMA` is byte-identical.
  - Mutate each step: red.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run**, `npm test`, `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(keys): keys drawn as wood; joinery refuses, Refine keeps whole, Stretch refuses a spanning keyed part`.

### Task 11: Records, browser check, merge

**Files:**
- Modify:
  - `docs/invariants.md`: a new **inv 69**, full text (spec §9's last paragraph, plus C11's "no zero-skin rule"), and inv 68's text gains the gated kerf term (C12);
  - `CLAUDE.md`: inv 69 condensed, inv 68's line, the Where-things-live row, the test count, the Status block;
  - `docs/module-map.md`: `miterKeys.ts`, `miterKeyFaults.ts`, `keyedMiters.ts`, `keyText.ts`, `KeyMiters.tsx`;
  - `docs/follow-ups.md`: fu 768 closed, and spec §10's list filed as new numbers;
  - `docs/feature-gaps.md`: the row's status;
  - `docs/rounds.md`: the table row and the rollback row (schema 41: `6cf976fc` refuses);
  - `docs/history.md`: the narrative.
- Create: `docs/browser-verification-keyed-miters.md`

- [ ] **Step 1: Run** `npm test` (all green) and `npm run build` (clean).
- [ ] **Step 2: Browser check** in the user's Chrome on the dev server (`npm run dev -- --port 5199`, claude-in-chrome; ask the user to open the tunnel).
  - Keying:
    - a picture frame keyed with one walnut key per corner, standing on edge, checks clean;
    - a maple box keyed with three per corner.
  - Display:
    - the keys drawn as wood (the shade by eye);
    - X-ray, explode, and the section (void);
    - the Plans sheet;
    - the cut list's Keys block and Buying.
  - Editing:
    - one undo;
    - a resized rail shows the kerf fault.

  Record PASS/FAIL per check. Leave the dev test projects in place. The by-eye list goes to the user.
- [ ] **Step 3: Commit** the records, `git checkout master && git merge --no-ff keyed-miters`, run `npm test` and `npm run build` on the merged tree, then delete the branch. Deploy waits for the user.
