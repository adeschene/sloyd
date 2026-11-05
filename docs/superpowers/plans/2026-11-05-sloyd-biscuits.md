# Biscuits (fu 769) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A part's mitered end can carry BISCUIT slots (schema 42): stopped miter slots with an arc floor and a size. Two matching
ones are a biscuit joint the checks hold. **Biscuit the miters** cuts N matching slots across every mitered corner of a selection,
and the biscuits are counted as hardware, one per joined pair.

**Architecture:**
- **The feature is a flag on `MiterSlot`** (`biscuit?: BiscuitSize`, C1), so every existing slot site (links, mirrors, ids, load,
  joinery and Refine refusals) carries it. The size table and the pure numbers live in a new `src/document/biscuitModel.ts`
  (imports nothing from the app but `types.ts`).
- **The curved shape** has ONE reader, `biscuitLens` in `src/document/miterSlots.ts`, in two kinds: `'judged'` (circumscribed: every
  fault test, through `slotHull`/`slotPlanes`) and `'drawn'` (inscribed: lines, drawings, section caps).
- **The joint** is `isSplinePair`'s condition 0 plus a filter: `splineJoints` returns spline pairs only, a new `biscuitJoints`
  returns biscuit pairs (both in `src/document/splines.ts`).
- **The planner** `biscuitPlan`/`applyBiscuits` lives in a new `src/document/biscuits.ts`, reusing `splinePlan`'s steps 1–3 and
  5–8 by factoring them out of `splines.ts` (never copied). Strings in a new `src/document/biscuitText.ts`.
- **Counting** is one branch in `hardwareTotals` and `hardwareUsedBy` (`src/document/hardware.ts`), gated on a marked type.

**Tech Stack:** TypeScript, Vitest, React, react-three-fiber (the viewport has no unit tests by design, except pure helpers).

**Spec:** `docs/superpowers/specs/2026-11-05-sloyd-biscuits-design.md` (APPROVED 2026-11-05). Its §§ and calls C1–C13 are cited below.
- Read it whole, plus the splined miters spec (SM-R1–R17), the through splines spec (TS-R1–R16, the `through` flag is the template
  for gating a branch on a flag) and the keyed miters spec (KM-R1–R12).
- Before touching an area read inv 68, 55 (and 33, 38, 39, 40, 44, 45, 46, 51, 56, 63, 64) in `docs/invariants.md`, and
  `docs/module-map.md`'s per-file rules for every file you modify.

## Global Constraints

- Branch `biscuits` off master (`0c9dbbc8` or later). Merge locally with `--no-ff` at the end. No PRs.
- **SCHEMA 42.** `CURRENT_VERSION` 41 → 42. The 41→42 step adds nothing. `docs/versioning.md` row: "a build one version back would
  keep a biscuit slot as a flat-floored stopped slot, join two as a hidden SPLINE (a phantom spline in the Splines block and Buying),
  and drop the hardware type's biscuit marker".
- **Identity (G5):** no `biscuit` key on a slot or a hardware type unless it is a biscuit one (never `undefined`). Every new branch
  is gated on `biscuit` being present (slots) or a marked type existing (hardware). Existing pins stay unchanged: `drawingIdentity`,
  `leanFreeChecks.test.ts`, `holesSquare.snapshot.json`, the fault snapshots, `cutlist.splines.test.ts`' exact weights,
  `CutList.splineIdentity.test.tsx`.
- **The size table (spec §1), stored in inches as `mm / 25.4`, the SAME numbers in imperial and metric projects:**

  | Size | L × W × T (mm) | depth (mm) | long (mm) |
  |---|---|---|---|
  | `'0'`  | 47 × 15 × 4 | 8    | `2·√(2·50·8 − 8²)` |
  | `'10'` | 53 × 19 × 4 | 10   | `2·√(2·50·10 − 10²)` |
  | `'20'` | 56 × 23 × 4 | 12.3 | `2·√(2·50·12.3 − 12.3²)` |

  `short` (the cutter) is 4 mm for every size. `long` is computed from the formula, never typed as a decimal. Blade radius 50 mm.
- **A biscuit slot is STOPPED**: never `through`, never `material`. Field order in a written slot: the stopped slot's, then
  `biscuit` after `depth`.
- **Tolerances:** geometry to 1e-9; where faces and mouths meet, `TOUCH` (`checkTolerances.ts`, never looser); every plane in the
  decider at `HOLE_EPS`.
- **No existing fault rule is widened.** The biscuit branch reads the judged lens instead of the box; a slot without `biscuit` is
  judged byte for byte as before.
- **Words:** lengths become text only through `units/length.ts`. Every new sentence goes in `src/document/biscuitText.ts` (the spec's
  drafts; a copy review follows). An end is `endMiter(name, end)` (`splineText.ts`).
- **Refusals and undo:** every refusal before `edit()`; ONE undo entry per action (slots and a created hardware type together);
  exploded is a silent no-op (SM-R8).
- **Mutate every refusal, exemption and gating test** (drop the rule, see red). Record each mutation in the task's commit message.
- **Gates:** `npm run build` is the typecheck gate. Run `npm test` alone before each code commit; timing guards flake under load,
  so re-run that file alone, quietly.

## Review Focus

1. **A mirrored copy of a biscuited frame, and a mirrored instance:** still joined, the count unchanged, `biscuit` unflipped and the
   station/inset flags lowered. Test in Task 1 (flags) and Task 5 (joint and count).
2. **Saving the Hardware dialog after editing ANOTHER type's price:** the biscuit type keeps its marker and its count. Test in Task 6.
3. **A biscuited box copied three times through an assembly:** the Hardware total is three times one box's, and Buying's packs
   follow it. Test in Task 6.
4. **A slot with `biscuit: '20'` and a spline slot of the same mouth on two mating parts:** no joint of either kind, and the part
   reads unsupported. Test in Task 5.
5. **A metric project:** the slot numbers are the same inches as imperial (only `station`/`inset` snap to whole mm), and the panel
   shows the sizes by name. Test in Task 7.

---

### Task 1: The stored form, the size table, load, copies, the hardware marker, schema 42

**Files:**
- Create: `src/document/biscuitModel.ts`
- Modify: `src/document/types.ts` (`BiscuitSize`, `MiterSlot.biscuit?`, `HardwareType.biscuit?`), `src/document/miterSlots.ts`
  (`MITER_SLOT_FIELDS`, `miterSlotValues`' key lists, `copyMiterSlot`, `sameMiterSlot`, `mirrorMiterSlot`), `src/document/document.ts`
  (`CURRENT_VERSION`, `validateMiterSlots`, `validateHardwareTypes`), `src/document/hardwareModel.ts` (`sameHardwareType`, any type
  copy), `src/panels/hardwareTypesDraft.ts` (`planHardwareTypes`/the row→type rebuild carries `biscuit`), `docs/versioning.md`
- Test: `src/document/biscuitModel.test.ts`, `src/document/document.v42.test.ts`, `src/document/miterSlots.test.ts`,
  `src/panels/hardwareTypesDraft.test.ts`

**Interfaces:**
- Produces in `types.ts`: `export type BiscuitSize = '0' | '10' | '20'`; `MiterSlot.biscuit?: BiscuitSize`;
  `HardwareType.biscuit?: BiscuitSize`.
- Produces in `biscuitModel.ts`:
  - `BISCUIT_SIZES: readonly BiscuitSize[]` = `['20', '10', '0']` (largest first: Auto's order);
  - `biscuitSpec(size): { L: number; W: number; T: number; depth: number; long: number; short: number }`, inches;
  - `BLADE_RADIUS` = `50 / 25.4`;
  - `isBiscuitSlot(s: Pick<MiterSlot,'biscuit'>): boolean`;
  - `biscuitArcRadius(long: number, depth: number): number` = `(long²/4 + depth²)/(2·depth)`.

- [ ] **Step 1: Write the failing tests.**
  - `biscuitSpec`: each row of the size table to 1e-12 in mm (×25.4); `biscuitArcRadius(spec.long, spec.depth)·25.4 === 50` to
    1e-9 for every size; `depth < long/2` and `depth ≥ W/2`, `long ≥ L` for every size.
  - Load: a stopped slot with `biscuit: '10'` round-trips byte for byte (the key after `depth`). DROPPED: `biscuit: '5'`,
    `biscuit: 20` (number), `biscuit: '20'` with `through: true`. A biscuit slot with `material` keeps the slot, drops `material`.
    KEPT: a biscuit slot with `long` shorter than its biscuit (well formed; faulted in Task 3).
  - Hardware types: a type with `biscuit: '20'` round-trips; an unknown marker is dropped (type kept); a SECOND type marking `'20'`
    loses its marker, the first keeps it.
  - A schema-41 fixture loads to the same JSON bytes as before (hard-coded), with no `biscuit` key anywhere; a document at 43 is
    refused.
  - `sameMiterSlot` and `miterSlotValues` differ on two slots differing only in `biscuit`; `copyMiterSlot` keeps it;
    `mirrorMiterSlot` along each dimension keeps `biscuit` (on `chiralPart`, mirror then lower returns the original exactly).
  - `sameHardwareType` differs on a marker change; the hardware draft's Save, after editing ANOTHER row's price, returns the marked
    type with its `biscuit` (Review Focus 2's first half).
  - Field-table mutation: dropping `biscuit` from `MITER_SLOT_FIELDS` fails `tsc`.
- [ ] **Step 2: Run** `npx vitest run src/document/biscuitModel.test.ts src/document/document.v42.test.ts src/document/miterSlots.test.ts src/panels/hardwareTypesDraft.test.ts`.
  Expected: FAIL.
- [ ] **Step 3: Implement** per spec §3.2 and §7's first three bullets; bump to 42; add the versioning row (above).
- [ ] **Step 4: Run** the files, `npm run build`, and the full `npm test` (identity). Expected: PASS.
- [ ] **Step 5: Commit** `feat(biscuits): biscuit slots and the hardware marker stored and loaded (schema 42, fu 769)`.

### Task 2: `biscuitLens`, and `slotHull`/`slotPlanes` reading it

**Files:**
- Modify: `src/document/miterSlots.ts`
- Test: `src/document/miterSlots.biscuit.test.ts`

**Interfaces:**
- Consumes: `slotFace`, `slotPrism`, `stoppedRun` (`miterSlots.ts`), `biscuitModel.ts`, `hulls.ts` (`Hull`, `prismPlanes` pattern,
  `convexPiece`).
- Produces in `miterSlots.ts`:
  - `biscuitLens(b: Part, s: MiterSlot, kind: 'judged' | 'drawn'): { near: V3[]; far: V3[]; mouth: Quad } | null`: part-local,
    the segment polygon at `v = y0` (`near`) and `v = y0 + short` (`far`), each ordered from the chord's first end through the arc
    to its other end; `mouth` is `slotPrism`'s mouth exactly. Null when `s` has no `biscuit` or no prism.
  - `BISCUIT_ARC_STEP`: the angular step, taken from `curves.ts`' arc sampling (name the constant you reuse in the doc comment).
  - `slotHull(b, s)` and `slotPlanes(b, s)`: unchanged for a slot without `biscuit`; for a biscuit slot, the JUDGED lens's hull
    and planes.

- [ ] **Step 1: Write the failing tests** on `splineFixtures`' frame and box parts and hand-built miters at `miterRatio(45)` and
  `miterRatio(30)`, both ends, every station/inset flag, with `biscuit: '10'` slots planned at `biscuitSpec('10')`'s numbers.
  - Drawn: every arc vertex lies on the circle of radius `biscuitArcRadius` about the arc's centre, to 1e-9; the first and last are
    the chord's ends (= mouth corners); the deepest vertex is `depth` from the face plane, to 1e-9.
  - Judged: every arc vertex is at distance ≥ r from the centre; every drawn vertex lies inside the judged polygon; the judged
    polygon's deepest point is ≤ `depth + r·(1/cos(step/2) − 1)`.
  - Both are inside `slotPrism`'s box (to 1e-9).
  - Both encodings (`stationFrom` min/max, `insetFrom` min/max) give the same point sets.
  - `slotHull` of a slot WITHOUT `biscuit` is byte-identical (`toStrictEqual`) to its value before the change (pin one hard-coded).
- [ ] **Step 2: Run** `npx vitest run src/document/miterSlots.biscuit.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Arc centre on the slot's mid-run line at `r − depth` beyond the face (outside the wood); sample the
  arc's angle range at `BISCUIT_ARC_STEP` (at least ⌈range/step⌉ segments, exactly hitting both ends). Judged vertices: the
  intersections of consecutive tangents at the drawn samples, between the two chord ends.
- [ ] **Step 4: Run** the test and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(biscuits): the lens, drawn and judged; slot hulls and planes read it`.

### Task 3: The decider's biscuit branch, and the other deciders seeing the lens

**Files:**
- Modify: `src/document/miterSlotFaults.ts`, `src/document/splineText.ts` (`slotFaultSentence`/`slotFaultNote` name a biscuit slot)
- Test: `src/document/miterSlots.biscuitFaults.test.ts`

**Interfaces:**
- Consumes: `biscuitLens` (Task 2), `biscuitSpec`, `isBiscuitSlot` (Task 1).
- Produces: `miterSlotFaults(b, s, bandTypes)` with spec §3.3's biscuit branch. No new export.

- [ ] **Step 1: Write the failing tests.**
  - `size`: a biscuit slot with `long < L`, with `depth < W/2`, with `short < T`, with `depth ≥ long/2`: each faulted `size`, and
    each passes when that one clause is removed (mutation).
  - `breaks-out` on the judged lens: the builder check's sweep, as a table test. A 3/4" thick frame miter at 45°, 2" wide, a centred
    `'10'` slot: fault-free at a station where the BOX version faults `breaks-out` (name both numbers in the test); the same slot
    moved so an arc vertex is past the long-point end face faults. Zero skin: an arc vertex ON a box face faults (`floorBreaksBox`).
  - `meets`: a bore just clear of the arc but inside the box's floor corner is NOT met by a biscuit slot; the same bore inside the
    judged lens is met. A hole row's own decider (`holeFaults`) sees the biscuit slot through `slotHull` the same way (it reads it
    via the store guard; assert through `addedMiterSlotFaults` as the spline tests do).
  - Gate: every existing `miterSlots.faults.test.ts` case runs unchanged; one hard-coded spline slot's fault list is unchanged.
  - The design check's `slot-fault` message for a faulted biscuit slot names `biscuit slot` (draft words in `biscuitText.ts`, read
    from `splineText.ts`' note function).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** spec §3.3, branching on `isBiscuitSlot(s)` beside the `through` branch: `corners` are the judged
  lens's vertices; FLOOR vertices are every judged vertex that is not a mouth corner.
- [ ] **Step 4: Run** the test, `miterSlots.faults.test.ts`, `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(biscuits): biscuit slots judged on the circumscribed lens (no rule widened)`.

### Task 4: Lines, drawings, section caps, snap points, Plans key, part diagram

**Files:**
- Modify: `src/document/miterSlots.ts` (`miterSlotLines`), `src/document/holeDrawing.ts`, `src/document/section.ts` (both slot sites,
  lines ~217 and ~394), `src/document/snapPoints.ts` (the slot block, ~268), `src/document/featureKeys.ts` (`FeatureKind` gains
  `'biscuit'`), `src/document/splineText.ts` (`miterSlotKeyText`) or `biscuitText.ts`, `src/document/diagram.ts` (the slot bench
  line), `src/viewport/BoardMesh.tsx` (calls `miterSlotLines`, no change expected; confirm)
- Test: `src/document/miterSlots.biscuitLines.test.ts`, `src/document/section.biscuit.test.ts`, `src/document/featureKeys.test.ts`

**Interfaces:**
- Consumes: `biscuitLens(b, s, 'drawn')`.
- Produces: `miterSlotLines` for a biscuit slot: `mouth` the mouth rectangle's four edges, `walls` the two arc polylines (near and
  far), `floor` empty (no facet lines, inv 16). Section caps subtract the DRAWN lens (convex piece from its planes).

- [ ] **Step 1: Write the failing tests.**
  - Lines: a clean biscuit slot's `walls` are the two drawn arcs exactly (vertex for vertex); `floor` is `[]`; a faulted one's
    lines are clipped to the stock (SM-R5's test, copied for a biscuit slot).
  - Section: a cap through a biscuit slot's middle has the arc's outline (its deepest edge at `depth`, ± 1e-9), and a cap through
    a spline slot is unchanged (pinned).
  - Snap: a biscuit slot offers its mouth's corners and centre, no floor point.
  - Plans key: a biscuited part's key has a `'biscuit'` row, text `Biscuit slot #10` (draft); a slot-only part has none.
  - `drawingIdentity` and the existing slot line tests unchanged.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Every site branches on `isBiscuitSlot`; leave a slot without `biscuit` on its current path untouched.
- [ ] **Step 4: Run** the tests, `npm run build`, full `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(biscuits): slot lines, drawings and section caps follow the arc; Plans key row`.

### Task 5: The joint: `isSplinePair` condition 0, `biscuitJoints`, support

**Files:**
- Modify: `src/document/splines.ts` (`isSplinePair`, `splineJoints`, new `biscuitJoints`), `src/document/designCheck.ts` (~837:
  `partners` gains biscuit joints)
- Test: `src/document/biscuits.joints.test.ts`

**Interfaces:**
- Produces in `splines.ts`:
  - `export interface BiscuitJoint { a: number; b: number; pairs: { sa: string; sb: string; size: BiscuitSize }[] }`;
  - `export function biscuitJoints(doc: FlatDocument): BiscuitJoint[]`: the pairs whose slots both carry the same `biscuit`;
  - `splineJoints(doc)`: unchanged signature, returns only pairs without `biscuit`.
  - One internal matcher `slotJoints(doc, wantBiscuit: boolean)` serves both (same order, first match wins, each slot used once).
  - `WorldSlot` gains `biscuit: BiscuitSize | null`; condition 0 compares it.

- [ ] **Step 1: Write the failing tests** on `splineFixtures`' frame and box with Task 1's biscuit slots written by hand (the
  planner arrives in Task 7):
  - A frame with a `'10'` pair per corner: four `biscuitJoints`, zero `splineJoints`; the frame reads held (`designCheck` has no
    `unsupported`). The same frame with the slots' `biscuit` removed: four `splineJoints`, zero `biscuitJoints` (the pre-round
    behaviour).
  - Review Focus 4: `'20'` against a spline slot of the same mouth: no joint of either kind, unsupported. `'10'` against `'20'`
    with equal mouths (hand-written): no joint.
  - Review Focus 1: a mirrored copy and a mirrored instance of the frame: still four joints each copy.
  - A faulted biscuit slot joins nothing.
  - Mutation: drop condition 0's `biscuit` clause and see the Review Focus 4 test go red.
  - `splineFills` and `throughSplineHalves` on the biscuited frame are empty (they read `splineJoints`).
- [ ] **Step 2: Run** `npx vitest run src/document/biscuits.joints.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Gate `biscuitJoints`' work on any slot carrying `biscuit` (an early `[]`).
- [ ] **Step 4: Run** it, `splines.joints.test.ts`, `designCheck` tests, `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(biscuits): the biscuit joint; spline joints never read biscuit slots`.

### Task 6: Counting biscuits in `hardware.ts`; the Hardware dialog

**Files:**
- Modify: `src/document/hardware.ts` (`hardwareTotals`, `hardwareUsedBy`), `src/panels/Hardware.tsx` (the marked type's note),
  `src/document/biscuitText.ts` (create: `BISCUIT_JOINTS_HOLDER = 'Biscuit joints'`, `BISCUIT_TYPE_NOTE = 'Counted from the biscuit
  joints'`)
- Test: `src/document/hardware.biscuits.test.ts`, `src/panels/Hardware.test.tsx`

**Interfaces:**
- Consumes: `biscuitJoints` (Task 5), `flatDocument`.
- Produces: `hardwareTotals(doc)`: for a type with `biscuit`, one extra `HardwareUseLine` `{ holder: BISCUIT_JOINTS_HOLDER, each: N,
  times: 1, fromHoles: 0 }` where N is the count of `biscuitJoints(flatDocument(doc))` pairs of that size, placed after the type's
  stored-holder lines. `hardwareUsedBy(doc, id)` adds 1 for a marked type with N > 0.

- [ ] **Step 1: Write the failing tests.**
  - The biscuited frame (Task 5's) with a `'10'` type: total 4, the line `Biscuit joints: 4`; with typed placements of the same
    type on a part, the total is the sum.
  - Review Focus 3: the frame as a definition placed 3 times: total 12; Buying's packs for pack size 100 is 1, price × 1.
  - Hidden parts count (hide one rail: total unchanged).
  - No marked type: `flatDocument` is never called. Spy on it, or count `biscuitJoints` calls through a module mock. The totals
    are `toStrictEqual` to the pinned pre-round output for `hardware.test.ts`' fixtures.
  - `hardwareUsedBy` of the marked type is 1 while joints exist; the Hardware dialog refuses its deletion with the existing
    `Used by …` sentence; after removing every biscuit slot it deletes.
  - Review Focus 2 (second half): in `Hardware.test.tsx`, edit another row's price and Save; the store's marked type still has
    `biscuit`, and the cut list still counts 4. The marked row shows `Counted from the biscuit joints`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The gate is `doc.hardwareTypes.some((t) => t.biscuit !== undefined)`, checked before any flat build.
- [ ] **Step 4: Run** the tests, every `hardware*.test.ts`, `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(biscuits): biscuits counted from the joints, one per pair, through a marked type (inv 55)`.

### Task 7: `biscuitPlan`, `applyBiscuits`, the store action, refusals both ways

**Files:**
- Create: `src/document/biscuits.ts`
- Modify: `src/document/splines.ts` (factor `splinePlan`'s steps 1–3 and 5–8 into exported helpers both planners call; `splinePlan`'s
  output must not change), `src/document/biscuitText.ts`, `src/document/splineText.ts` + `splines.ts` (Spline refuses a biscuited end
  with biscuit words), `src/document/keyedMiters.ts` + `keyText.ts`, `src/document/dowelledMiters.ts` + `dowelText.ts` (the same),
  `src/store/store.ts` (`biscuitMiters(ids, fields)` beside the spline action at ~3370)
- Test: `src/document/biscuits.plan.test.ts`, `src/store/store.biscuits.test.ts`

**Interfaces:**
- Consumes: `miterCorners`, `depthLimit`/`stopNeed`/`regionNeed` (export them, or move them into the factored helper, so they take
  a list of points: the box corners for splines, the judged lens's vertices for biscuits), `worldSlot0`, `oneTargetPerGroup`,
  `outsideDefinition`, `linkSplit`, `writePlanned`, `biscuitJoints`, `biscuitSpec`.
- Produces in `biscuits.ts`:
  - `export interface BiscuitFields { size: BiscuitSize | null; count: number | null }` (null is Auto);
  - `export interface BiscuitPlan { parts: Map<string, Board>; corners: number; perCorner: number | null; size: BiscuitSize; newType: HardwareType | null }`;
  - `export function biscuitPlan(doc: SloydDocument, ids: readonly string[], f: BiscuitFields): BiscuitPlan | string`;
  - `export function applyBiscuits(doc: SloydDocument, plan: BiscuitPlan): SloydDocument`: the parts through `writePlanned`, and
    `newType` appended to `hardwareTypes`, in one document.
- Produces in `biscuitText.ts`: `biscuitAlready`, `biscuitAlreadySplined`, `biscuitAlreadyKeyed`, `biscuitAlreadyDowelled`,
  `splineAlreadyBiscuited`, `keyAlreadyBiscuited`, `dowelAlreadyBiscuited`, `biscuitTooSmall(a, b, size)`, `biscuitTooShort(a, b, n,
  size)`, `biscuitFault(name, end, f)`, `biscuitedNote(corners, perCorner | null)`, `BISCUIT_COUNT`, `BISCUIT_NO_CORNER`,
  `biscuitTypeName(size)` = `#<size> biscuits`, every draft in spec §8.

- [ ] **Step 1: MEASURE first.** Write a throwaway script (scratchpad, not committed) that runs the factored Auto math on: 3/4"
  frames 1 1/2", 2" and 2 1/2" wide at 45°; mitered boxes of 1/2" and 3/4" stock, 4" and 12" tall, at 45°. Record for each the Auto
  size, the slide (`y0` vs centred), the count and the stations, plus whether `miterSlotFaults` passes each planned slot. Paste
  the table into this plan under "Measured Auto values" and into the commit message. Every expectation below comes from that
  table. If a row contradicts spec §8.2 (for instance, no size fits a 3/4" box even slid), stop and report before writing tests.
- [ ] **Step 2: Write the failing tests.**
  - Each measured row: Auto size, count and stations exact; every slot fault-free; the plan's corners are `biscuitJoints` joints
    (the assertion).
  - Spec §8.2's rules: the Auto count formula (`round(run/4")`, clamped, reduced while `N·long + (N−1)·gap > run`) on a hand-built
    run; the even spacing and nearest-grid rounding in part `a`'s stored frame; the slide is the least that fits and stays a wall
    inside the edge.
  - Refusals (each before `edit()`, each mutated): no corner; a typed size that does not fit (`biscuitTooSmall`); a typed count
    that does not fit (`biscuitTooShort`); an end already biscuited / splined / keyed / dowelled; a leaning part; ratios that differ;
    a planned slot fault. Both ways: Spline, Key and Dowel the miters on a biscuited end each return the biscuit sentence.
  - `splinePlan`'s output on every `splines.plan.test.ts` fixture is unchanged (the refactor's guard).
  - The hardware type: created once (`#10 biscuits`, pack 100, price null, `biscuit: '10'`) when none is marked; a second run on
    other corners reuses it; a user-renamed marked type is reused as it is.
  - Store: one undo entry removes the slots and the created type together; exploded is a silent no-op; a refusal leaves the
    document object identical.
  - Review Focus 5: a metric project gives the same `long`, `depth`, `short` as imperial, `station` and `inset` on whole mm.
- [ ] **Step 3: Run** `npx vitest run src/document/biscuits.plan.test.ts src/store/store.biscuits.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** spec §8.2–§8.3. The refactor comes first, in its own commit, with `splines.plan.test.ts` and
  `through` tests green before any biscuit code.
- [ ] **Step 5: Run** the tests, every `splines*.test.ts`, `keyedMiters`/`dowelledMiters` tests, `npm run build`, full `npm test`.
  Expected: PASS.
- [ ] **Step 6: Commit** (two commits) `refactor(splines): factor the corner planner's shared steps` then `feat(biscuits): Biscuit the
  miters plans, refuses both ways and makes the biscuit type in one undo entry`.

### Task 8: The panel and Properties

**Files:**
- Create: `src/panels/BiscuitMiters.tsx`
- Modify: `src/panels/Properties.tsx` (after `<DowelMiters>` at ~567), `src/panels/SplineMiters.tsx` (`MiterSlotsPart`: a biscuit
  slot's row), `src/document/biscuitText.ts` (`BISCUIT_HEADING`/`BISCUIT_BUTTON` = `Biscuit the miters`, `BISCUIT_FIELD_SIZE` =
  `Size`, `BISCUIT_FIELD_COUNT` = `Count`, size labels `#0`/`#10`/`#20`, `biscuitSlotRow(s, units)` = `#<size> biscuit slot,
  <station> from the width <side> side`)
- Test: `src/panels/BiscuitMiters.test.tsx`, `src/panels/SplineMiters.test.tsx`

**Interfaces:**
- Consumes: the store's `biscuitMiters(ids, fields)`, `miterCorners`, `splineCornersLine`, `AutoField` (`SplineMiters.tsx`).

- [ ] **Step 1: Write the failing tests.** The section shows with `N mitered corners` when corners exist and is absent otherwise;
  Size is a select (Auto, #0, #10, #20), Count an Auto field 1–8; the button applies, and the success note and refusal sentences
  show as for `KeyMiters.test.tsx`; the Properties list shows a biscuit row with Remove, and Remove takes one undo entry.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** on `KeyMiters.tsx`' pattern (inside `EditLock`'s region).
- [ ] **Step 4: Run** the tests, `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(biscuits): Biscuit the miters panel and Properties rows`.

### Task 9: Cut list, Buying, Plans Hardware table, and the words at other readers

**Files:**
- Modify: `src/document/splineText.ts` (`miterSlotLine`: a biscuit slot's part line, draft `N #<size> biscuit slots in the miter at
  the length <end> end`, grouped per size), `src/document/cutlist.ts` (~360: the slot lines; confirm the Splines block, ~702, lists
  no biscuit), `src/document/leanKeep.ts` (the four `splined miters` sites: `biscuited miters` when every slot on the part is a
  biscuit slot, both when mixed), `src/document/stretchText.ts` (`splinedText`), the joinery refusal wording (`joints/tapers.ts`
  `joineryRefusal`'s slot words), `src/document/diagram.ts` if not done in Task 4
- Test: `src/document/cutlist.biscuits.test.ts`, `src/panels/PlansSheet.test.tsx`, `src/document/leanKeep.test.ts`

- [ ] **Step 1: Write the failing tests.** The biscuited frame's cut list: each rail's line `1 #10 biscuit slot in the miter at the
  length min end` (and max); no Splines block; the Hardware section `#10 biscuits` 4 with `Biscuit joints: 4`; the weight equals the
  unbiscuited frame's exactly (C7); Buying lists the type's packs; the Plans Hardware table lists it. Refine's kept-list and the
  joinery refusal on a biscuited part say `biscuited miters`; Stretch's refusal too. A splined part's words unchanged (pinned).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests, `CutList.splineIdentity.test.tsx`, `cutlist.splines.test.ts`, `npm run build`, full `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(biscuits): cut list lines, Hardware row, and biscuit words at Refine, joinery and Stretch`.

### Task 10: Records, whole-branch review, browser check, merge

**Files:** `CLAUDE.md` (Status block, inv 68 and 55 condensed, Commands test count, the ONE-homes table row `biscuits`),
`docs/invariants.md` (inv 68 and 55 in FULL, every PROHIBITION verbatim), `docs/module-map.md` (`biscuitModel.ts`, `biscuits.ts`,
`biscuitText.ts`, `BiscuitMiters.tsx`), `docs/versioning.md` (Task 1's row), `docs/rounds.md` (table row, rollback boundary at
schema 42), `docs/follow-ups.md` (769's status; spec §10's follow-ups filed with new numbers from 831; the copy review entry),
`docs/feature-gaps.md` (the miters row), `docs/history.md` (the narrative), `docs/browser-verification-biscuits.md`

- [ ] **Step 1:** An implementer writes the records above. The condensed inv text in CLAUDE.md must match the full text (CLAUDE.md
  precedence rule); keep CLAUDE.md under ~60KB.
- [ ] **Step 2:** The final whole-branch review (a fresh reviewer, the spec and this plan in hand). Findings that conflict with the
  spec go to the user.
- [ ] **Step 3:** The browser check (the controller, in the user's Chrome over the tunnel, `localhost:5199`, claude-in-chrome):
  spec §12's list, outcomes recorded in `docs/browser-verification-biscuits.md`; test projects left in place; no localStorage clear.
- [ ] **Step 4:** `npm run build`, full `npm test`, perf guards quiet. The merge (`--no-ff` to master, verify the merged tree, delete
  the branch) waits for the user's go-ahead after the by-eye items. Deploy is a separate ask.

## Measured Auto values

The first measurement (spec §8.2's inset rounded in part `a`'s stored frame) made the size depend on world order and gave equal box
corners different fence settings; that led to ruling R9 (the slide rounded as the distance from the edge it slides toward), with R10
(one size per action, the largest that fits every corner) and R11 (the count fits when the PLANNED gap run/N − long is at least 1/4",
6 mm), and fix round 1's R13 (the nearest step that keeps BOTH walls, else the step the other way). Re-measured 2026-11-05 under R9–R13 through the planner itself, EVERY corner; imperial unless marked; 3/4" frames 12" outside
and 12 × 16 boxes, all at 45°.

| Fixture | Auto | Across (every slot's distance from its nearer face edge) | Stations on part `a` | Stops |
|---|---|---|---|---|
| 1 1/2" frame | refused: too small for a #0 (2.14" chord, 2.12" face) | — | — | — |
| 2" frame | #10 × 1 (#20 refused) | centred, 0.2963 | 1/4 | 1/8 + 1/8 |
| 2 1/2" frame | #20 × 1 | centred, 0.2963 | 1/2 | 1/8 + 1/8 |
| 1/2" box, 4" | #10 × 1 (#20 refused) | slid, 1/16 (the edge wall) | 13/16 | 1/8 + 1/8 |
| 1/2" box, 12" | #10 × 3 | slid, 1/16 | 7/8, 4 13/16, 8 3/4 | 1/8 + 1/8 |
| 3/4" box, 4" | #20 × 1 (typed #10: 3/8, R13's other step; #0 centred 0.4516) | slid, 5/16 | 11/16 | 1/8 + 1/8 |
| 3/4" box, 12" | #20 × 3 | slid, 5/16 | 13/16, 4 11/16, 8 5/8 | 1/8 + 1/8 |
| metric 3/4" box, 4" | #20 × 1 (#10: 10 mm) | slid, 7 mm (R13's other step: 8 mm leaves under 2 mm) | 18 mm | 3 + 3 mm |
| mirrored instance of the 3/4" box | #20 × 1 | slid, 5/16, stored min-flagged | 11/16 | 1/8 + 1/8 |

Every planned layout is fault-free (`miterSlotFaults`) and every corner a `biscuitJoints` joint, one pair per slot. R13: no
rounding undoes a wall; the least wall left to a thickness face is 0.0661" (1/2" box, #10), 0.0753" (3/4" box, #20), 0.0951"
(3/4" box, typed #10 at 3/8; its nearest step 7/16 would have left 0.051"), and 2.58 mm metric (#20 at 7 mm; #10 2.08 mm).

Per part, per end (`st` stored stations, `in` stored inset, `edges` the distance from the nearer face edge):
```
frame 1 1/2":
  Auto: REFUSED The miter between Left and Top is too small for a #0 biscuit.
  20: REFUSED The miter between Left and Top is too small for a #20 biscuit.
  10: REFUSED The miter between Left and Top is too small for a #10 biscuit.
  0: REFUSED The miter between Left and Top is too small for a #0 biscuit.
frame 2":
  Auto: #10 N 1 pairs 4 faults 0 minWall n/a L[min: st 0.2500 in 0.2963 (edges 0.2963); max: st 0.2500 in 0.2963 (edges 0.2963)] T[min: st 0.2162 in 0.2963 (edges 0.2963); max: st 0.2500 in 0.2963 (edges 0.2963)] B[min: st 0.2500 in 0.2963 (edges 0.2963); max: st 0.2162 in 0.2963 (edges 0.2963)] R[min: st 0.2500 in 0.2963 (edges 0.2963); max: st 0.2500 in 0.2963 (edges 0.2963)]
  20: REFUSED The miter between Left and Top is too small for a #20 biscuit.
  10: #10 N 1 pairs 4 faults 0 minWall n/a L[min: st 0.2500 in 0.2963 (edges 0.2963); max: st 0.2500 in 0.2963 (edges 0.2963)] T[min: st 0.2162 in 0.2963 (edges 0.2963); max: st 0.2500 in 0.2963 (edges 0.2963)] B[min: st 0.2500 in 0.2963 (edges 0.2963); max: st 0.2162 in 0.2963 (edges 0.2963)] R[min: st 0.2500 in 0.2963 (edges 0.2963); max: st 0.2500 in 0.2963 (edges 0.2963)]
  0: #0 N 1 pairs 4 faults 0 minWall n/a L[min: st 0.3750 in 0.2963 (edges 0.2963); max: st 0.3750 in 0.2963 (edges 0.2963)] T[min: st 0.3173 in 0.2963 (edges 0.2963); max: st 0.3750 in 0.2963 (edges 0.2963)] B[min: st 0.3750 in 0.2963 (edges 0.2963); max: st 0.3173 in 0.2963 (edges 0.2963)] R[min: st 0.3750 in 0.2963 (edges 0.2963); max: st 0.3750 in 0.2963 (edges 0.2963)]
frame 2 1/2":
  Auto: #20 N 1 pairs 4 faults 0 minWall n/a L[min: st 0.5000 in 0.2963 (edges 0.2963); max: st 0.5000 in 0.2963 (edges 0.2963)] T[min: st 0.4494 in 0.2963 (edges 0.2963); max: st 0.5000 in 0.2963 (edges 0.2963)] B[min: st 0.5000 in 0.2963 (edges 0.2963); max: st 0.4494 in 0.2963 (edges 0.2963)] R[min: st 0.5000 in 0.2963 (edges 0.2963); max: st 0.5000 in 0.2963 (edges 0.2963)]
  20: #20 N 1 pairs 4 faults 0 minWall n/a L[min: st 0.5000 in 0.2963 (edges 0.2963); max: st 0.5000 in 0.2963 (edges 0.2963)] T[min: st 0.4494 in 0.2963 (edges 0.2963); max: st 0.5000 in 0.2963 (edges 0.2963)] B[min: st 0.5000 in 0.2963 (edges 0.2963); max: st 0.4494 in 0.2963 (edges 0.2963)] R[min: st 0.5000 in 0.2963 (edges 0.2963); max: st 0.5000 in 0.2963 (edges 0.2963)]
  10: #10 N 1 pairs 4 faults 0 minWall n/a L[min: st 0.5625 in 0.2963 (edges 0.2963); max: st 0.5625 in 0.2963 (edges 0.2963)] T[min: st 0.6108 in 0.2963 (edges 0.2963); max: st 0.5625 in 0.2963 (edges 0.2963)] B[min: st 0.5625 in 0.2963 (edges 0.2963); max: st 0.6108 in 0.2963 (edges 0.2963)] R[min: st 0.5625 in 0.2963 (edges 0.2963); max: st 0.5625 in 0.2963 (edges 0.2963)]
  0: #0 N 1 pairs 4 faults 0 minWall n/a L[min: st 0.6875 in 0.2963 (edges 0.2963); max: st 0.6875 in 0.2963 (edges 0.2963)] T[min: st 0.7119 in 0.2963 (edges 0.2963); max: st 0.6875 in 0.2963 (edges 0.2963)] B[min: st 0.6875 in 0.2963 (edges 0.2963); max: st 0.7119 in 0.2963 (edges 0.2963)] R[min: st 0.6875 in 0.2963 (edges 0.2963); max: st 0.6875 in 0.2963 (edges 0.2963)]
box 1/2" x 4":
  Auto: #10 N 1 pairs 4 faults 0 minWall 0.0661 f[min: st 0.8125 in 0.0625 (edges 0.0625); max: st 0.8125 in 0.0625 (edges 0.0625)] l[min: st 0.8125 in 0.0625 (edges 0.0625); max: st 0.8125 in 0.0625 (edges 0.0625)] r[min: st 0.8125 in 0.4871 (edges 0.0625); max: st 0.8125 in 0.4871 (edges 0.0625)] k[min: st 0.8125 in 0.4871 (edges 0.0625); max: st 0.8125 in 0.4871 (edges 0.0625)]
  20: REFUSED The miter between Front and Side left is too small for a #20 biscuit.
  10: #10 N 1 pairs 4 faults 0 minWall 0.0661 f[min: st 0.8125 in 0.0625 (edges 0.0625); max: st 0.8125 in 0.0625 (edges 0.0625)] l[min: st 0.8125 in 0.0625 (edges 0.0625); max: st 0.8125 in 0.0625 (edges 0.0625)] r[min: st 0.8125 in 0.4871 (edges 0.0625); max: st 0.8125 in 0.4871 (edges 0.0625)] k[min: st 0.8125 in 0.4871 (edges 0.0625); max: st 0.8125 in 0.4871 (edges 0.0625)]
  0: #0 N 1 pairs 4 faults 0 minWall 0.0775 f[min: st 0.9375 in 0.1250 (edges 0.1250); max: st 0.9375 in 0.1250 (edges 0.1250)] l[min: st 0.9375 in 0.1250 (edges 0.1250); max: st 0.9375 in 0.1250 (edges 0.1250)] r[min: st 0.9375 in 0.4246 (edges 0.1250); max: st 0.9375 in 0.4246 (edges 0.1250)] k[min: st 0.9375 in 0.4246 (edges 0.1250); max: st 0.9375 in 0.4246 (edges 0.1250)]
box 1/2" x 12":
  Auto: #10 N 3 pairs 12 faults 0 minWall 0.0661 f[min: st 0.8750/4.8125/8.7500 in 0.0625 (edges 0.0625); max: st 0.8750/4.8125/8.7500 in 0.0625 (edges 0.0625)] l[min: st 0.8750/4.8125/8.7500 in 0.0625 (edges 0.0625); max: st 0.8750/4.8125/8.7500 in 0.0625 (edges 0.0625)] r[min: st 0.8750/4.8125/8.7500 in 0.4871 (edges 0.0625); max: st 0.8750/4.8125/8.7500 in 0.4871 (edges 0.0625)] k[min: st 0.8750/4.8125/8.7500 in 0.4871 (edges 0.0625); max: st 0.8750/4.8125/8.7500 in 0.4871 (edges 0.0625)]
  20: REFUSED The miter between Front and Side left is too small for a #20 biscuit.
  10: #10 N 3 pairs 12 faults 0 minWall 0.0661 f[min: st 0.8750/4.8125/8.7500 in 0.0625 (edges 0.0625); max: st 0.8750/4.8125/8.7500 in 0.0625 (edges 0.0625)] l[min: st 0.8750/4.8125/8.7500 in 0.0625 (edges 0.0625); max: st 0.8750/4.8125/8.7500 in 0.0625 (edges 0.0625)] r[min: st 0.8750/4.8125/8.7500 in 0.4871 (edges 0.0625); max: st 0.8750/4.8125/8.7500 in 0.4871 (edges 0.0625)] k[min: st 0.8750/4.8125/8.7500 in 0.4871 (edges 0.0625); max: st 0.8750/4.8125/8.7500 in 0.4871 (edges 0.0625)]
  0: #0 N 3 pairs 12 faults 0 minWall 0.0775 f[min: st 1.0000/4.9375/8.8750 in 0.1250 (edges 0.1250); max: st 1.0000/4.9375/8.8750 in 0.1250 (edges 0.1250)] l[min: st 1.0000/4.9375/8.8750 in 0.1250 (edges 0.1250); max: st 1.0000/4.9375/8.8750 in 0.1250 (edges 0.1250)] r[min: st 1.0000/4.9375/8.8750 in 0.4246 (edges 0.1250); max: st 1.0000/4.9375/8.8750 in 0.4246 (edges 0.1250)] k[min: st 1.0000/4.9375/8.8750 in 0.4246 (edges 0.1250); max: st 1.0000/4.9375/8.8750 in 0.4246 (edges 0.1250)]
box 3/4" x 4":
  Auto: #20 N 1 pairs 4 faults 0 minWall 0.0753 f[min: st 0.6875 in 0.3125 (edges 0.3125); max: st 0.6875 in 0.3125 (edges 0.3125)] l[min: st 0.6875 in 0.3125 (edges 0.3125); max: st 0.6875 in 0.3125 (edges 0.3125)] r[min: st 0.6875 in 0.5907 (edges 0.3125); max: st 0.6875 in 0.5907 (edges 0.3125)] k[min: st 0.6875 in 0.5907 (edges 0.3125); max: st 0.6875 in 0.5907 (edges 0.3125)]
  20: #20 N 1 pairs 4 faults 0 minWall 0.0753 f[min: st 0.6875 in 0.3125 (edges 0.3125); max: st 0.6875 in 0.3125 (edges 0.3125)] l[min: st 0.6875 in 0.3125 (edges 0.3125); max: st 0.6875 in 0.3125 (edges 0.3125)] r[min: st 0.6875 in 0.5907 (edges 0.3125); max: st 0.6875 in 0.5907 (edges 0.3125)] k[min: st 0.6875 in 0.5907 (edges 0.3125); max: st 0.6875 in 0.5907 (edges 0.3125)]
  10: #10 N 1 pairs 4 faults 0 minWall 0.0951 f[min: st 0.8125 in 0.3750 (edges 0.3750); max: st 0.8125 in 0.3750 (edges 0.3750)] l[min: st 0.8125 in 0.3750 (edges 0.3750); max: st 0.8125 in 0.3750 (edges 0.3750)] r[min: st 0.8125 in 0.5282 (edges 0.3750); max: st 0.8125 in 0.5282 (edges 0.3750)] k[min: st 0.8125 in 0.5282 (edges 0.3750); max: st 0.8125 in 0.5282 (edges 0.3750)]
  0: #0 N 1 pairs 4 faults 0 minWall 0.0966 f[min: st 0.9375 in 0.4516 (edges 0.4516); max: st 0.9375 in 0.4516 (edges 0.4516)] l[min: st 0.9375 in 0.4516 (edges 0.4516); max: st 0.9375 in 0.4516 (edges 0.4516)] r[min: st 0.9375 in 0.4516 (edges 0.4516); max: st 0.9375 in 0.4516 (edges 0.4516)] k[min: st 0.9375 in 0.4516 (edges 0.4516); max: st 0.9375 in 0.4516 (edges 0.4516)]
box 3/4" x 12":
  Auto: #20 N 3 pairs 12 faults 0 minWall 0.0753 f[min: st 0.8125/4.6875/8.6250 in 0.3125 (edges 0.3125); max: st 0.8125/4.6875/8.6250 in 0.3125 (edges 0.3125)] l[min: st 0.8125/4.6875/8.6250 in 0.3125 (edges 0.3125); max: st 0.8125/4.6875/8.6250 in 0.3125 (edges 0.3125)] r[min: st 0.8125/4.6875/8.6250 in 0.5907 (edges 0.3125); max: st 0.8125/4.6875/8.6250 in 0.5907 (edges 0.3125)] k[min: st 0.8125/4.6875/8.6250 in 0.5907 (edges 0.3125); max: st 0.8125/4.6875/8.6250 in 0.5907 (edges 0.3125)]
  20: #20 N 3 pairs 12 faults 0 minWall 0.0753 f[min: st 0.8125/4.6875/8.6250 in 0.3125 (edges 0.3125); max: st 0.8125/4.6875/8.6250 in 0.3125 (edges 0.3125)] l[min: st 0.8125/4.6875/8.6250 in 0.3125 (edges 0.3125); max: st 0.8125/4.6875/8.6250 in 0.3125 (edges 0.3125)] r[min: st 0.8125/4.6875/8.6250 in 0.5907 (edges 0.3125); max: st 0.8125/4.6875/8.6250 in 0.5907 (edges 0.3125)] k[min: st 0.8125/4.6875/8.6250 in 0.5907 (edges 0.3125); max: st 0.8125/4.6875/8.6250 in 0.5907 (edges 0.3125)]
  10: #10 N 3 pairs 12 faults 0 minWall 0.0951 f[min: st 0.8750/4.8125/8.7500 in 0.3750 (edges 0.3750); max: st 0.8750/4.8125/8.7500 in 0.3750 (edges 0.3750)] l[min: st 0.8750/4.8125/8.7500 in 0.3750 (edges 0.3750); max: st 0.8750/4.8125/8.7500 in 0.3750 (edges 0.3750)] r[min: st 0.8750/4.8125/8.7500 in 0.5282 (edges 0.3750); max: st 0.8750/4.8125/8.7500 in 0.5282 (edges 0.3750)] k[min: st 0.8750/4.8125/8.7500 in 0.5282 (edges 0.3750); max: st 0.8750/4.8125/8.7500 in 0.5282 (edges 0.3750)]
  0: #0 N 3 pairs 12 faults 0 minWall 0.0966 f[min: st 1.0000/4.9375/8.8750 in 0.4516 (edges 0.4516); max: st 1.0000/4.9375/8.8750 in 0.4516 (edges 0.4516)] l[min: st 1.0000/4.9375/8.8750 in 0.4516 (edges 0.4516); max: st 1.0000/4.9375/8.8750 in 0.4516 (edges 0.4516)] r[min: st 1.0000/4.9375/8.8750 in 0.4516 (edges 0.4516); max: st 1.0000/4.9375/8.8750 in 0.4516 (edges 0.4516)] k[min: st 1.0000/4.9375/8.8750 in 0.4516 (edges 0.4516); max: st 1.0000/4.9375/8.8750 in 0.4516 (edges 0.4516)]
metric box 3/4" x 4":
  Auto: #20 N 1 pairs 4 faults 0 minWall 0.1014 f[min: st 0.7087 in 0.2756 (edges 0.2756); max: st 0.7087 in 0.2756 (edges 0.2756)] l[min: st 0.7087 in 0.2756 (edges 0.2756); max: st 0.7087 in 0.2756 (edges 0.2756)] r[min: st 0.7087 in 0.6276 (edges 0.2756); max: st 0.7087 in 0.6276 (edges 0.2756)] k[min: st 0.7087 in 0.6276 (edges 0.2756); max: st 0.7087 in 0.6276 (edges 0.2756)]
  20: #20 N 1 pairs 4 faults 0 minWall 0.1014 f[min: st 0.7087 in 0.2756 (edges 0.2756); max: st 0.7087 in 0.2756 (edges 0.2756)] l[min: st 0.7087 in 0.2756 (edges 0.2756); max: st 0.7087 in 0.2756 (edges 0.2756)] r[min: st 0.7087 in 0.6276 (edges 0.2756); max: st 0.7087 in 0.6276 (edges 0.2756)] k[min: st 0.7087 in 0.6276 (edges 0.2756); max: st 0.7087 in 0.6276 (edges 0.2756)]
  10: #10 N 1 pairs 4 faults 0 minWall 0.0819 f[min: st 0.8268 in 0.3937 (edges 0.3937); max: st 0.8268 in 0.3937 (edges 0.3937)] l[min: st 0.8268 in 0.3937 (edges 0.3937); max: st 0.8268 in 0.3937 (edges 0.3937)] r[min: st 0.8268 in 0.5095 (edges 0.3937); max: st 0.8268 in 0.5095 (edges 0.3937)] k[min: st 0.8268 in 0.5095 (edges 0.3937); max: st 0.8268 in 0.5095 (edges 0.3937)]
  0: #0 N 1 pairs 4 faults 0 minWall 0.0966 f[min: st 0.9449 in 0.4516 (edges 0.4516); max: st 0.9449 in 0.4516 (edges 0.4516)] l[min: st 0.9449 in 0.4516 (edges 0.4516); max: st 0.9449 in 0.4516 (edges 0.4516)] r[min: st 0.9449 in 0.4516 (edges 0.4516); max: st 0.9449 in 0.4516 (edges 0.4516)] k[min: st 0.9449 in 0.4516 (edges 0.4516); max: st 0.9449 in 0.4516 (edges 0.4516)]
mirrored instance of the 3/4" x 4" box:
  Auto: #20 N 1 pairs 4 faults 0 minWall 0.0753 f[min: st 0.6875 in 0.3125 (edges 0.3125); max: st 0.6875 in 0.3125 (edges 0.3125)] l[min: st 0.6875 in 0.3125 (edges 0.3125); max: st 0.6875 in 0.3125 (edges 0.3125)] r[min: st 0.6875 in 0.5907 (edges 0.3125); max: st 0.6875 in 0.5907 (edges 0.3125)] k[min: st 0.6875 in 0.5907 (edges 0.3125); max: st 0.6875 in 0.5907 (edges 0.3125)]
  20: #20 N 1 pairs 4 faults 0 minWall 0.0753 f[min: st 0.6875 in 0.3125 (edges 0.3125); max: st 0.6875 in 0.3125 (edges 0.3125)] l[min: st 0.6875 in 0.3125 (edges 0.3125); max: st 0.6875 in 0.3125 (edges 0.3125)] r[min: st 0.6875 in 0.5907 (edges 0.3125); max: st 0.6875 in 0.5907 (edges 0.3125)] k[min: st 0.6875 in 0.5907 (edges 0.3125); max: st 0.6875 in 0.5907 (edges 0.3125)]
  10: #10 N 1 pairs 4 faults 0 minWall 0.0951 f[min: st 0.8125 in 0.3750 (edges 0.3750); max: st 0.8125 in 0.3750 (edges 0.3750)] l[min: st 0.8125 in 0.3750 (edges 0.3750); max: st 0.8125 in 0.3750 (edges 0.3750)] r[min: st 0.8125 in 0.5282 (edges 0.3750); max: st 0.8125 in 0.5282 (edges 0.3750)] k[min: st 0.8125 in 0.5282 (edges 0.3750); max: st 0.8125 in 0.5282 (edges 0.3750)]
  0: #0 N 1 pairs 4 faults 0 minWall 0.0966 f[min: st 0.9375 in 0.4516 (edges 0.4516); max: st 0.9375 in 0.4516 (edges 0.4516)] l[min: st 0.9375 in 0.4516 (edges 0.4516); max: st 0.9375 in 0.4516 (edges 0.4516)] r[min: st 0.9375 in 0.4516 (edges 0.4516); max: st 0.9375 in 0.4516 (edges 0.4516)] k[min: st 0.9375 in 0.4516 (edges 0.4516); max: st 0.9375 in 0.4516 (edges 0.4516)]
```
