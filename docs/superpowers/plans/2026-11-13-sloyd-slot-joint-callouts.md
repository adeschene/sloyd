# Slot joint callouts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the Plans sheet, a slot or kerf that a recogniser pairs is keyed as its JOINT (`Biscuited miter, 2 rows of 3 #20 biscuits`), one feature per (part, joint), instead of one `Biscuit slot #20` line per slot. Unjoined and faulted slots stay byte for byte as they are.

**Architecture:** A new document-level lookup, `planSlotJoints(doc, container)` (`document/slotJointKeys.ts`), runs `splineJoints`, `biscuitJoints` and `keyJoints` once per document over its world parts. It maps each pair back to the stored slot through `storedGroup`, and answers per (trio part id, slot id). `partFeatures` takes the lookup as an optional argument and groups a part's joined slots into joint features whose `tags` are the slots' EXISTING tags, so `drawing.ts` is untouched. `PlansSheet` memoises one lookup per trio, as it does `planRelations`.

**Tech Stack:** TypeScript, React, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-13-sloyd-slot-joint-callouts-design.md` (approved by the user 2026-11-13). Read it whole; §n below cites it.

**Branch:** `slot-joint-callouts` off `master` (CLAUDE.md: branch, merge locally with `--no-ff`, no PR).

## Global Constraints

- No schema change; `CURRENT_VERSION` stays 44.
- `src/document/drawing.ts` is NOT edited; `drawingIdentity.test` stays green.
- No new tag kinds: a joint feature's tags are `featureTag(part, 'slot' | 'biscuit' | 'key', slotId)`, exactly what `drawView` emits (`drawing.ts:486,489,491`). A miter biscuit slot is `'biscuit'`, not `'slot'`.
- A slot is joined if, and only if, the ONE recogniser pairs it (`splineJoints`, `biscuitJoints`, `keyJoints`). No proximity or shape test anywhere else.
- Words are built only in `splineText.ts`, `biscuitText.ts` and `keyText.ts`; `featureKeys.ts` composes them (inv 19). Lengths go through `formatLength(n, units)` (inv 52).
- Exact copy (spec §4.1), imperial straight `"`:
  - `Splined miter, N slot(s) <long> × <short>, <depth> deep`
  - `Splined miter, through slot <short>, <depth> deep` (and `Splined miter, N through slots …` when N > 1)
  - `Biscuited miter, N #S biscuit(s)` / `Biscuited miter, 2 rows of N #S biscuits`
  - `Biscuit joint, N #S biscuit(s)` / `Biscuit joint, 2 rows of N #S biscuits`
  - `Keyed miter, N key(s) <kerf>, <depth> deep`
- Rows words only when there are exactly two distinct across places (at `rowsKept`'s `TOL`) with equal counts; otherwise the plain total (spec §4.2). `N` in `2 rows of N` is the per-row count.
- Every copy agrees, or no words (spec §3). A joint is the recogniser's entry split by the slot's place (`end`; `(face, from)` for a face slot). The partner's identity is NOT in the key.
- Joint features sit where slot and kerf features sit today in `partFeatures`' output (`...joints, ...slots, ...keys, ...bands`).
- The new `PlanTrio` prop is stable per document (`useMemo([doc])`, fu 263).
- Absent lookup leaves every existing caller byte for byte as before.
- `npm test` does not typecheck; run `npm run build` before claiming a task compiles.
- Mutate each new test once (break the code it guards, see it fail, restore); say in the commit body which mutation was run.

## Review Focus

1. **A shape-linked frame** (rails one Shape, stiles another): each rail must key two corners of N, never one joint of 2N. The test is in Task 3 (lookup) and Task 4 (features).
2. **A doubled joint thinned by hand** (one row short): the line must print the plain total, never `2 rows of 2`. The test is in Task 1 (`printedRows`) and Task 4.
3. **An assembly with two copies, one copy's partner missing**: that stored slot falls back to `Biscuit slot #20`. The test is in Task 3.
4. **Mirrored instance**: a mirrored copy of a biscuited frame keys the same joint line as the unmirrored one (slot ids survive the mirror). The test is in Task 3.
5. **Metric**: every new line in mm (`Splined miter, 2 slots 51 mm × 3 mm, 13 mm deep`-style, whatever `formatLength` yields). The test is in Task 2.

---

### Task 1: One across-place helper and the printed-rows guard

**Files:**
- Modify: `src/document/biscuitRows.ts`
- Modify: `src/document/biscuits.ts:943-944` (`biscuitAgainPlan`), `:978-980` (`buttAgainPlan`)
- Test: `src/document/biscuitRows.test.ts`

**Interfaces:**
- Produces: `acrossPlace(inset: number, from: 'min' | 'max', short: number, V: number): number` returns `from === 'max' ? V - inset - short : inset`.
- Produces: `printedRows(places: readonly number[]): 1 | 2` returns 2 only when the places hold exactly two distinct values (at `TOL`) and each value holds the same number of entries; otherwise 1.

- [ ] **Step 0:** `git switch -c slot-joint-callouts`. In the spec's Status line, replace `draft, awaiting the user's approval` with `approved by the user 2026-11-13`. Commit that alone (`docs: slot joint callouts spec approved`).
- [ ] **Step 1: Write the failing tests** in `biscuitRows.test.ts`:
  - `acrossPlace(0.25, 'min', 0.15, 1.5)` is `0.25`; `acrossPlace(0.25, 'max', 0.15, 1.5)` is `1.5 - 0.25 - 0.15`.
  - `printedRows([0.3, 0.3, 0.3])` is 1; `printedRows([0.3, 0.9, 0.3, 0.9, 0.3, 0.9])` is 2; `printedRows([0.3, 0.9, 0.3, 0.9, 0.3])` is 1 (unequal); `printedRows([0.3, 0.3, 0.3, 0.9])` is 1 (3 + 1); `printedRows([0.1, 0.5, 0.9])` is 1 (three places); `printedRows([0.3, 0.3 + 1e-12, 0.9, 0.9])` is 2 (TOL); `printedRows([])` is 1.
- [ ] **Step 2:** Run `npx vitest run src/document/biscuitRows.test.ts`. It must FAIL (not exported).
- [ ] **Step 3:** Implement both in `biscuitRows.ts` beside `rowsKept`, with doc comments citing spec §4.2–4.3. Replace the two inline expressions in `biscuits.ts` with `acrossPlace(...)`, passing exactly the `V` each computes today (`slotFace(sw.b, sw.end)!.V` in `biscuitAgainPlan`; `j.sides[w]!.b[acrossDim(j.sides[w]!)]` in `buttAgainPlan`).
- [ ] **Step 4:** Run `npx vitest run src/document/biscuitRows.test.ts src/document/biscuits.again.test.ts src/document/biscuits.againRows.test.ts`. All must PASS, with the Again tests unchanged.
- [ ] **Step 5:** Mutate `printedRows`' equal-count check (drop it) and see `[0.3,0.3,0.3,0.9]` fail; restore. Commit: `feat(fu 865): acrossPlace and printedRows (slot joint callouts §4.3)`.

### Task 2: The joint words

**Files:**
- Modify: `src/document/splineText.ts` (beside `miterSlotKeyText`, :249), `src/document/biscuitText.ts` (beside `biscuitSlotKeyText`, :98), `src/document/keyText.ts` (beside `miterKeyKeyText`, :70)
- Test: `src/document/splineText.test.ts`, `src/document/biscuitText.test.ts`, `src/document/keyText.test.ts` (create any that don't exist)

**Interfaces:**
- Produces: `splinedMiterKeyText(slots: readonly MiterSlot[], units: Units): string`. Every slot prints the same `miterSlotKeyText` (the caller guarantees it); through when `isThroughSlot(slots[0])`; the count is `slots.length`.
- Produces: `biscuitJointKeyText(kind: 'miter' | 'face', size: BiscuitSize, count: number, rows: 1 | 2): string`, with `count` the TOTAL. When `rows === 2` it prints `2 rows of ${count / 2}`. The caller passes rows 2 only from `printedRows`, so `count` is even.
- Produces: `keyedMiterKeyText(kerfs: readonly MiterKey[], units: Units): string`. Every kerf prints the same `miterKeyKeyText`.

- [ ] **Step 1: Write the failing tests**, imperial and metric (`{ display: 'metric-mm', precision: 16 }`), with values from real planner defaults or literal slots:
  - spline: 2 stopped slots (long 2, short 0.125, depth 0.5) give `Splined miter, 2 slots 2" × 1/8", 1/2" deep`; 1 gives `Splined miter, 1 slot 2" × 1/8", 1/2" deep`; 1 through slot gives `Splined miter, through slot 1/8", 1/2" deep`; 2 through slots give `Splined miter, 2 through slots 1/8", 1/2" deep`.
  - biscuit: `('miter','20',3,1)` gives `Biscuited miter, 3 #20 biscuits`; `('miter','20',1,1)` gives `Biscuited miter, 1 #20 biscuit`; `('miter','20',6,2)` gives `Biscuited miter, 2 rows of 3 #20 biscuits`; `('face','FF',4,1)` gives `Biscuit joint, 4 FF biscuits`; `('face','10',4,2)` gives `Biscuit joint, 2 rows of 2 #10 biscuits`.
  - key: 3 kerfs (kerf 0.125, depth 0.375) give `Keyed miter, 3 keys 1/8", 3/8" deep`; 1 gives `Keyed miter, 1 key 1/8", 3/8" deep`.
  - metric: assert each line equals its imperial template with `formatLength(n, MM)` substituted, so the expectation is not derived from the helper under test.
- [ ] **Step 2:** Run the three test files. They must FAIL.
- [ ] **Step 3:** Implement the three helpers, reusing `biscuitSizeLabel`, `stoppedRun` and `isThroughSlot`. Each gets a doc comment naming spec §4.1.
- [ ] **Step 4:** Run the tests. They must PASS.
- [ ] **Step 5:** Commit: `feat(fu 778, 807, 837, 853): joint key words (slot joint callouts §4.1)`.

### Task 3: The lookup, `planSlotJoints`

**Files:**
- Modify: `src/document/tree.ts`: export `storedGroup(doc: SloydDocument, c: Container, cId: string, worldId: string): string | null`, moved verbatim from `mortiseJoints.ts:197-213`.
- Modify: `src/document/mortiseJoints.ts`: delete its copy and import from `tree.ts`.
- Create: `src/document/slotJointKeys.ts`
- Test: `src/document/slotJointKeys.test.ts`

**Interfaces:**
- Consumes: `splineJoints`, `biscuitJoints` (`splines.ts`), `keyJoints` (`keyedMiters.ts`), `flatDocument`/`worldParts`, `storedGroup`.
- Produces:
  ```ts
  export type SlotJointKind = 'spline' | 'miter-biscuit' | 'face-biscuit' | 'key';
  /** One part's side of one joint: the STORED slot ids (this part's, in stored order) that pair together at one place. */
  export interface SlotJoint { kind: SlotJointKind; slots: readonly string[] }
  export function planSlotJoints(doc: SloydDocument, container: (Container & { id: string }) | null):
    (partId: string, slotId: string) => SlotJoint | undefined;
  ```
- The algorithm, which the signature does not determine:
  1. Per document (a `WeakMap<SloydDocument, Map<string, SlotJoint | null>>`), take `flat = flatDocument(doc)`. For each recogniser entry and each side (`a`, `b`), take that board's slot ids from the pairs (`sa`/`sb`; `ka`/`kb` for keys). Split them by the slot's place (`end` for miter slots and kerfs; `` `${face}:${from}` `` for face slots, looked up on the board). Order each group by the board's stored slot order. That gives one per-copy `SlotJoint` per group.
  2. The kind: spline pairs give `'spline'`; biscuit pairs with `kind: 'miter'` give `'miter-biscuit'`; `'face'` gives `'face-biscuit'`; key pairs give `'key'`.
  3. For each world board, `g = storedGroup(doc, doc, '', board.id)`. For EVERY slot id on it (miter slots, face slots, kerfs; paired or not), fold into the map at `` `${g}|${slotId}` ``. The first copy sets its `SlotJoint`, or `null` when unpaired. A later copy whose value differs (null, another kind, another slot set) sets `null`.
  4. The returned function maps `(partId, slotId)` through `storedGroup(doc, container ?? doc, container?.id ?? '', partId)` and returns the entry, or `undefined` for null or missing (as `planRelations`).
- [ ] **Step 1: Write the failing tests** with planner output (`splinePlan`+`applySplines` on `frameParts()`/`FRAME`; `biscuitPlan`+`applyBiscuits`; `keyPlan`+`applyKeys`; `buttBiscuitPlan`+`applyButtBiscuits` on a face-frame fixture from `biscuits.faceFrame.test.ts`):
  - spline frame: for each part and each of its slots, `lookup(part, slot)` is `{ kind: 'spline', slots }`, with `slots` that part's slots at that slot's end. A part's two ends give two different `SlotJoint`s.
  - biscuit frame (miter) gives `'miter-biscuit'`; face frame gives `'face-biscuit'`; keyed frame gives `'key'`.
  - an unpaired slot (delete the partner's slots) gives `undefined`; a faulted slot (shrink the part so `miterSlotFaults` is non-empty) gives `undefined`.
  - **shape-linked frame** (`linkByRole` with rails and stiles as two roles): each rail's lookup gives two joints of N slots each, never one of 2N.
  - **assembly**: a definition holding the biscuited frame, two instances: `planSlotJoints(doc, def)` gives the joint. Then a definition holding only the rails, used twice, with stiles outside, where one copy's stiles are deleted: that slot gives `undefined`.
  - **mirrored instance**: the same definition placed once mirrored gives the same `SlotJoint` as unmirrored.
  - `planSlotJoints(doc, null)` on a slot-free document returns `undefined` for every call, and does not call the recognisers more than once per document. Spy on `biscuitJoints` across two lookups built from the same `doc`.
- [ ] **Step 2:** Run `npx vitest run src/document/slotJointKeys.test.ts`. It must FAIL.
- [ ] **Step 3:** Move `storedGroup`, then implement `slotJointKeys.ts`. Run `npx vitest run src/document/mortiseJoints.test.ts src/panels/PlansSheet.test.tsx`, which must still PASS, then the new test, which must PASS.
- [ ] **Step 4:** Mutate twice: key the group by the partner instead of the place, and see the shape-linked test fail; accept the first copy's value without the agreement fold, and see the assembly test fail. Restore both.
- [ ] **Step 5:** Add `slotJointKeys.ts` to `docs/module-map.md` (document layer; no `→ units` edge) and note `storedGroup`'s new home. Commit: `feat(fu 837, 853, 807, 778): planSlotJoints lookup (slot joint callouts §3)`.

### Task 4: Joint features in `partFeatures`

**Files:**
- Modify: `src/document/featureKeys.ts:221-272`
- Test: `src/document/featureKeys.test.ts` (a new `describe('slot joint callouts')`)

**Interfaces:**
- Consumes: `SlotJoint` and the lookup's signature (Task 3); `splinedMiterKeyText`, `biscuitJointKeyText`, `keyedMiterKeyText` (Task 2); `acrossPlace`, `printedRows` (Task 1).
- Produces: `partFeatures(b, units, bandTypes = [], relationOf?, slotJointOf?: (slotId: string) => SlotJoint | undefined)`.
- Grouping rule (spec §3, §4.2, §5). For each slot in today's walk order (`miterSlotsOf`, `biscuitSlotsOf`, `miterKeysOf`), when `slotJointOf(slot.id)` returns a joint, the feature key is `joint.slots.join(',')` plus the slot's TODAY key text (`miterSlotKeyText` / `biscuitSlotKeyText` / `miterKeyKeyText`). The first slot of a group creates the feature at its own position in the list, and later slots add their tags. A slot with no joint keeps today's `jointFeature` call unchanged.
  - Feature `key` = first slot's tag; `tags` = every member's `featureTag(b.id, <today's kind for that slot>, id)`; `trueNormal` = the first slot's (today's computation); never `FAULT_SUFFIX`.
  - Biscuit rows: `printedRows` over the group's `acrossPlace` values. Miter slots use `V = slotFace(b, s.end)!.V` and `s.insetFrom`. Face slots use `V = b[<the slot's across dimension>]` and `s.acrossFrom`; the across dimension is the one dimension not `face` and not `along`.
- [ ] **Step 1: Write the failing tests** (real planner fixtures from Task 3; the lookup built by `planSlotJoints(doc, null)` and passed per part as `(id) => lookup(b.id, id)`):
  - **byte for byte**: on a slot-free part, a part whose slots are all unjoined, and a faulted slot, `partFeatures` with the lookup `toEqual`s `partFeatures` without it.
  - each planned frame: every part keys one feature per corner with the exact line (biscuit frame at Count 3, #20: `Biscuited miter, 3 #20 biscuits`; spline, key and face lines per Task 2's table using the planned numbers via `formatLength`), and the corner's two parts give the same `text`.
  - **tags meet drawn segments**: for each joint feature, every tag appears among `drawView([b], FRONT|SIDE|TOP, …)`'s segment `feature`s in at least one view. Mutation: change the miter biscuit kind to `'slot'`, and it fails.
  - **doubled**: a 1 1/2" mitered frame at Rows 2, Count 3, gives `Biscuited miter, 2 rows of 3 #20 biscuits`; Rows 1 gives none. A 1 3/4" butt glue-up at Rows 2 gives `Biscuit joint, 2 rows of …`.
  - **unequal rows**: delete one slot (and its partner) from a doubled 2 × 3 corner, which gives `5 #20 biscuits`; delete two from one row on both parts, which gives `4 #20 biscuits`.
  - **shape-linked frame**: each rail has two joint features of N, not one of 2N.
  - **mixed sizes**: a corner whose slots are #20 and #10 (hand-set) gives two features, each with its own true count.
  - **letter order**: a part with a hole, a miter and a biscuited miter: the `key` order of `partFeatures` with the lookup equals the order without it, with the biscuit slots' first key in the slots' place.
- [ ] **Step 2:** Run `npx vitest run src/document/featureKeys.test.ts`. The new tests must FAIL.
- [ ] **Step 3:** Implement. The comment over the block cites spec §3–§5.
- [ ] **Step 4:** Run `npx vitest run src/document/featureKeys.test.ts src/document/planKeys.test.ts src/document/drawingIdentity.test.ts`. All must PASS.
- [ ] **Step 5:** Mutate twice: drop the `printedRows` guard and use `rowsKept`, and see unequal rows fail; let a faulted slot take joint words, and see byte for byte fail. Restore both. Commit: `feat(fu 837, 853, 865, 807, 778): slot joints keyed as joints (slot joint callouts §4, §5)`.

### Task 5: Wiring the sheet, and the docs

**Files:**
- Modify: `src/panels/PlansSheet.tsx:32-33,87,93`
- Modify: `src/panels/PlanFigure.tsx:305-339` (`PlanTrio`)
- Test: `src/panels/PlansSheet.test.tsx`
- Modify: `docs/follow-ups.md`, `docs/module-map.md`, `CLAUDE.md` (biscuits / miter keys / splines "Where things live" rows: add `slotJointKeys.ts` `planSlotJoints`)
- Create: `docs/browser-verification-slot-joint-callouts.md` (the spec §8 checks as an unticked list)

**Interfaces:**
- Consumes: `planSlotJoints` (Task 3); `partFeatures`' `slotJointOf` (Task 4).
- Produces: `PlanTrio`'s optional prop `slotJointOf?: (partId: string, slotId: string) => SlotJoint | undefined`, passed into `partFeatures` as `(id) => slotJointOf(b.id, id)` and added to the `features` memo's deps.

- [ ] **Step 1: Write the failing tests** in `PlansSheet.test.tsx`:
  - a biscuited frame's sheet lists `Biscuited miter, 3 #20 biscuits` once in `.plans-key`, and no `Biscuit slot #20`;
  - a frame with one unjoined slot still lists `Biscuit slot #20`;
  - an assembly trio (the Task 3 two-copy fixture) lists the joint line under its own heading;
  - **stability**: moving the Explode slider does not recompute the piece trio's features. Spy on `partFeatures` via `vi.spyOn` on the module, fire the slider change twice, and expect the call count unchanged.
- [ ] **Step 2:** Run `npx vitest run src/panels/PlansSheet.test.tsx`. The new tests must FAIL.
- [ ] **Step 3:** In `PlansSheet`, `const pieceSlotJoints = useMemo(() => planSlotJoints(doc, null), [doc])` and `assemblySlotJoints` keyed like `assemblyRelations`. Pass them to the trios and through `PlanTrio`.
- [ ] **Step 4:** Run `npx vitest run src/panels/PlansSheet.test.tsx src/panels/PlanFigure.test.tsx`, which must PASS, then `npm run build`, which must exit 0.
- [ ] **Step 5:** Run the full suite quietly, `npm test` (re-run alone any timing guard that trips under load). Everything must pass.
- [ ] **Step 6: Docs.** In `docs/follow-ups.md`, give each of 778, 807, 837, 853 and 865 a last `**Status:**` line: `closed 2026-11-13 (slot joint callouts, branch \`slot-joint-callouts\`, not merged).` Add any residue found while building as new numbered entries after 868. Commit: `feat(fu 778, 807, 837, 853, 865): Plans sheet wires slot joint callouts; docs`.

### After Task 5 (the controller, not a subagent)

- Whole-branch review, then the browser check (`docs/browser-verification-slot-joint-callouts.md`) on the dev server in the user's Chrome. Then ask the user to approve the merge, and to deploy per `DEPLOYMENT.local.md` and CLAUDE.md's deployment rule.
