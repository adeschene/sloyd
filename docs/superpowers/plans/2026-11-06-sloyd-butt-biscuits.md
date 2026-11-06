# Butt, edge and T biscuits (fu 832) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A part can carry FACE biscuit slots on any of its six stock faces (schema 43). Two matching slots are a biscuit joint
the checks hold and the hardware count counts. **Biscuit the joints** cuts matching slots across every square butt, edge and T
contact in a selection. It skips and names any joint that takes no biscuit.

**Architecture:**
- **A new stored feature** `Board.biscuitSlots?: BiscuitSlot[]` (spec C1), placed like a mortise. Its home is a new
  `src/document/biscuitSlots.ts`: the field table, copies, mirrors, canonical form, the face frame `stockFace`, prism, lens, hull,
  planes, void and lines. Its ONE decider is a new `src/document/biscuitSlotFaults.ts`.
- **The lens stays ONE reader.** `miterSlots.ts`' `biscuitLens` body moves into an exported face-frame core `lensOn`. The miter
  entry point and the new face entry point both call it, and the miter path stays bit for bit (pinned by a fixture recorded
  BEFORE the refactor).
- **The joint**: `splines.ts` `biscuitJoints` stays THE recogniser. It appends face pairs after the miter pairs, and its pair
  entries gain `kind`.
- **The planner**: `buttBiscuitPlan` / `applyButtBiscuits` in `src/document/biscuits.ts`, over `designCheck.ts` `faceContacts`. It
  reuses `splines.ts`' `stopNeed`, `regionNeed`, `cutStops`, `oneTargetPerGroup`, `outsideDefinition`, `linkSplit` and
  `writePlanned`, generalised where they assume a miter, never copied. Strings go in `src/document/biscuitText.ts`.

**Tech Stack:** TypeScript, Vitest, React, react-three-fiber (the viewport has no unit tests by design, except pure helpers).

**Spec:** `docs/superpowers/specs/2026-11-06-sloyd-butt-biscuits-design.md` (APPROVED by the user 2026-11-06). Its §§ and calls
C1–C11 are cited below.
- Read it whole, plus the biscuits spec it builds on (`docs/superpowers/specs/2026-11-05-sloyd-biscuits-design.md`, §3–§8 and
  BI-R1–R17) and last round's plan (`docs/superpowers/plans/2026-11-05-sloyd-biscuits.md`) for the shape of each step.
- Before touching an area, read invs 68, 55, 33, 38, 39, 40, 44, 45, 46, 48, 51, 56, 61, 62, 63 and 64 in `docs/invariants.md`, and
  `docs/module-map.md`'s per-file rules for every file you modify.

## Global Constraints

- Branch `butt-biscuits` off master (`d46d77a5` or later). Merge locally with `--no-ff` at the end. No PRs.
- **SCHEMA 43.** `CURRENT_VERSION` goes from 42 to 43, and the 42→43 step adds nothing. Its `docs/versioning.md` row reads: "a
  build one version back drops `biscuitSlots` on load (unknown key); the next autosave erases them, the marked type's count falls
  to the miter pairs, and BI-R17's delete protection lapses".
- **Identity (G5):** no `biscuitSlots` key on a part or Shape with none (never `[]`, never `undefined`). Every new branch is
  gated on some part having `biscuitSlots`. Existing pins stay unchanged: `drawingIdentity`, `leanFreeChecks.test.ts`,
  `holesSquare.snapshot.json`, the fault snapshots, `cutlist.splines.test.ts`' weights, `CutList.splineIdentity.test.tsx`, and
  every `biscuits*.test.ts` from last round.
- **The stored shape** (spec §3), fields in this order: `id, face, from, along, alongFrom, station, long, acrossFrom, inset, short,
  depth, biscuit`. `biscuit` is REQUIRED. There is no `through` and no `material`.
- **The numbers are the biscuits round's** (`biscuitModel.ts` `biscuitSpec`, unchanged): `long`, `short` and `depth` are stored in
  inches, the same in imperial and metric projects.
- **Planner constants** (spec §8.2):
  - wall 1/16" (2 mm metric) and allowance 1/8" (3 mm): `splines.ts` `AUTO_IMPERIAL` / `AUTO_METRIC`'s `wall` and `allowance`;
  - spacing: end joints 6" (150 mm), edge joints 8" (200 mm);
  - count cap 24; gap at least 1/4" (6 mm), on the PLANNED gap `run/N − long` (BI-R11);
  - thin panel 1/2" (`THIN_PANEL`, moved to `src/document/geometry.ts`; `generate/joints/sites.ts` imports it from there).
- **Tolerances:** geometry to 1e-9; mouths and faces meet within `TOUCH` (`checkTolerances.ts`, never looser); every decider plane
  at `HOLE_EPS`.
- **No existing fault rule is widened** (inv 68's PROHIBITIONs verbatim). A face slot exempts nothing, and every judged vertex is a
  floor vertex (BI-R5).
- **One id scope per part for miter and face slots** (builder check): an id is unique across `miterSlots` and `biscuitSlots`
  together (inv 33's repair walks both), so the deciders' `o.id !== s.id` self-exclusion never skips another slot.
- **Words:** lengths become text only through `units/length.ts`. Every new sentence goes in `biscuitText.ts` (the spec's drafts).
  A copy review follows the build.
- **Refusals, skips and undo:** whole-action refusals (a leaning part; the link, definition and mirror rules) come before
  `edit()`. A per-joint condition SKIPS that joint and names it (spec §8.1). ONE undo entry per action, the slots and created types
  together. Exploded is a silent no-op.
- **Mutate every refusal, skip, exemption, gate and pairing test** (drop the rule, see red). Record each mutation in the task's
  commit message.
- **Gates:** `npm run build` is the typecheck gate. Run `npm test` alone before each code commit. Timing guards flake under load,
  so re-run that file alone, quietly.

## Review Focus

1. **A face-slotted carcase side in a MIRRORED instance** (a left/right pair from one definition): both joints still pair, the
   count is per copy, and the stored flags lower exactly. Test in Task 1 (flags) and Task 5 (joint and count).
2. **A carcase side turned a quarter turn (`rotation`) before biscuiting:** `stockFace` maps through `axisFrame`, the slots land on
   the touching face and pair. Test in Task 6.
3. **Biscuiting one new shelf in an already biscuited carcase:** the old joints are skipped as already biscuited and named, the
   new one is cut, and the count rises by exactly its biscuits. Test in Task 6.
4. **A Link edit that adds a hole across a face slot on a linked shape-mate:** refused with the biscuit slot's words
   (`slotRefusal`), nothing written. Test in Task 3.
5. **A project saved at 43 with face slots, opened by this build after a Plans print:** nothing in a reader writes the document.
   Load→save round-trips byte for byte. Test in Task 1.

## Site walk (spec §10)

Every non-test site naming `miterSlots`, `slotPrism`, `slotHull`, `slotPlanes`, `slotVoid`, `isBiscuitSlot` or `biscuitJoints` (43
files on `d46d77a5`) is assigned to a task below by file and line. These sites STAY unchanged, for the reasons given. A reviewer
checks that each still holds:
- `weight.ts` (~131): spline fills only, and face slots weigh nothing (spec §6).
- `materials.ts` (~145): a face slot has no material.
- `viewport/Viewport.tsx` (~530): through slots only.
- `holeText.ts`: the miter long-point reading.
- `keyedMiters.ts`, `dowelledMiters.ts`, `splines.ts`' `splinePlan` and the miter `biscuitPlan`: mitered ends only, and §8.1 never
  offers one.
- `miterKeys.ts`, `roundTenons.ts`, `hulls.ts`: comments or miter-face readers.
- `biscuitFixtures.ts`, `dowelledMiterFixtures.ts`: test-only.

A site found later that the walk missed goes in the task that owns its area, recorded in that task's commit.

---

### Task 1: The stored form, load, copies, links, ids, mirrors, schema 43

**Files:**
- Create: `src/document/biscuitSlots.ts`
- Modify:
  - `src/document/types.ts` (`BiscuitSlot`, `Board.biscuitSlots?`; the Shape type carries it as `miterSlots` does);
  - `src/document/document.ts` (`CURRENT_VERSION`, `validateBiscuitSlots` beside `validateMiterSlots` at ~820, called at ~1369,
    inv 33's id repair over both lists);
  - `src/document/links.ts` (`LINK_FIELDS` `biscuitSlots: 'shared'`, copy at ~81 and ~111, the `_sharedPrimitives` exclusion);
  - `src/document/shapes.ts` (~49);
  - `src/document/frames.ts` (~112, mirror);
  - `src/document/treeEdit.ts` (~211 lower, ~427 change test, ~437, ~444);
  - `src/document/treeOps.ts` (~230, ~358);
  - `src/store/store.ts` (~1662 duplicate copy with fresh ids, ~2012 the Link strip list);
  - `docs/versioning.md`.
- Test: `src/document/biscuitSlots.test.ts`, `src/document/document.v43.test.ts`, `src/document/links.biscuitSlots.test.ts`

**Interfaces:**
- Produces in `types.ts`: `export interface BiscuitSlot` exactly as spec §3; `Board.biscuitSlots?: BiscuitSlot[]`.
- Produces in `biscuitSlots.ts`:
  - `BISCUIT_SLOT_FIELDS` (every field but `id`, `satisfies` the type);
  - `biscuitSlotsOf(b): readonly BiscuitSlot[]` and `hasBiscuitSlots(b): boolean`;
  - `copyBiscuitSlot(s)`, `sameBiscuitSlot(a, b)` and `biscuitSlotValues(s): string` (the cut list's key);
  - `withBiscuitSlots<B>(b: B, ss): B` (canonical order per spec §3.1; empty removes the key);
  - `acrossDim(s: Pick<BiscuitSlot,'face'|'along'>): Dimension` (the third dimension);
  - `mirrorBiscuitSlot(s, d)` and `mirrorBiscuitSlots(ss, d)`;
  - `lowerBiscuitSlots(stored, draft, d): { biscuitSlots?: BiscuitSlot[] }` (as `lowerMiterSlots`);
  - `biscuitSlotSignature(b): string` (for viewport memos, as `miterSlotSignature`).

- [ ] **Step 1: Write the failing tests.**
  - Load:
    - a well-formed slot on each `face` round-trips byte for byte, keys in Global Constraints' order;
    - DROPPED: `along === face`, `face: 'depth'`, `from: 'mid'`, `biscuit: '5'`, `biscuit` missing, `station: NaN`, `long: 0`, and
      an extra `through` or `material`;
    - KEPT: `long` shorter than the size's chord (well formed, faulted later in Task 3);
    - two slots with one id, and a miter slot sharing an id with a face slot: the FIRST keeps it and the later is re-minted;
    - a 42 fixture loads to its recorded JSON bytes, with no `biscuitSlots` key; a document at 44 is refused.
  - Copies: `sameBiscuitSlot` and `biscuitSlotValues` differ on each field changed alone (loop over `BISCUIT_SLOT_FIELDS`), and
    `copyBiscuitSlot` is a deep equal, not the same object.
  - Mirrors: on `chiralPart`, for each `d`, mirror then `lowerBiscuitSlots` returns the original exactly. Along `face`'s dimension
    only `from` flips; along `along` only `alongFrom`; along the third only `acrossFrom`.
  - Links: a link of two parts with face slots stores them once on the Shape. A shape-mate's patch never carries `biscuitSlots`.
    An emptied list removes the key on the Shape.
  - Copy sites: Duplicate (fresh ids), Copy in a row, Group/Ungroup, Make a definition, and a Link strip each carry the list.
  - Review Focus 5: load then `serialise` is byte for byte on a face-slotted fixture.
  - Mutation: dropping `along` from `BISCUIT_SLOT_FIELDS` fails `tsc`.
- [ ] **Step 2: Run** `npx vitest run src/document/biscuitSlots.test.ts src/document/document.v43.test.ts src/document/links.biscuitSlots.test.ts`.
  Expected: FAIL.
- [ ] **Step 3: Implement** spec §3 and §3.1. Bump to 43 and add the versioning row.
- [ ] **Step 4: Run** the files, `npm run build`, and the full `npm test` (identity). Expected: PASS.
- [ ] **Step 5: Commit** `feat(butt-biscuits): face biscuit slots stored, loaded, linked and mirrored (schema 43, fu 832)`.

### Task 2: The face frame and the shared lens core

**Files:**
- Modify: `src/document/miterSlots.ts` (`biscuitLens` body → `lensOn`; `slotHull`/`slotPlanes`/`slotVoid`/`biscuitRawLines`'s biscuit
  branches → face-frame cores the miter entry points call), `src/document/biscuitSlots.ts`
- Test: `src/document/biscuitSlots.lens.test.ts`, `src/document/miterSlots.lensIdentity.test.ts`

**Interfaces:**
- Consumes: Task 1's types.
- Produces in `miterSlots.ts` (exported for `biscuitSlots.ts`, never re-implemented there):
  - `lensOn(f: SlotFace, mouth: Quad, long: number, depth: number, kind: 'judged' | 'drawn'): BiscuitLens`;
  - `lensHullOf(l: BiscuitLens): Hull` and `lensPlanesOf(l: BiscuitLens, push?: number): Plane[]` (today's private `lensHull` and
    `lensPlanes`, renamed and exported);
  - `lensLines(l: BiscuitLens, mouth: [V3, V3][]): SlotLines`.
- Produces in `biscuitSlots.ts`:
  - `stockFace(b: Part, face: Dimension, from: CutFrom, along: Dimension): SlotFace`;
  - `faceSlotFace(b, s)`, `faceSlotPrism(b, s): SlotPrism` (mouth and box floor, SIGNS order);
  - `faceBiscuitLens(b, s, kind): BiscuitLens`;
  - `faceSlotHull(b, s): Hull`, `faceSlotPlanes(b, s): Plane[]` (the judged lens) and `faceSlotVoid(b, s)` (the drawn lens);
  - `faceSlotLines(b, s, clean: boolean, regions?: readonly Region[]): SlotLines`.

- [ ] **Step 1: Record the identity fixture FIRST, before touching `miterSlots.ts`.** For every biscuit slot in
  `biscuitFixtures.ts`, both kinds of lens, `slotHull`, `slotPlanes`, `slotVoid` and `miterSlotLines`, serialised with `toBe` on
  every number (bit for bit), in `miterSlots.lensIdentity.test.ts`. Run it green on master's code and commit it alone
  (`test(butt-biscuits): pin the miter lens readers bit for bit`).
- [ ] **Step 2: Write the failing tests.**
  - `stockFace` on each of the six faces and each `along`:
    - `u` is the unit of `along`, `v` the third dimension's, and `n` inward;
    - `o` is at `along` 0 and third 0 on that face; `U`/`V` are the part's extents;
    - every component is exactly 0 or ±1 (`Object.is` against 0, not −0).
  - `faceSlotPrism`: the mouth from `station`/`inset` on a `min` and a `max` flag gives the same quad as the mirrored encoding.
  - `faceBiscuitLens`:
    - the drawn lens passes through the chord's ends (the mouth corners exactly) and reaches `depth` at the middle;
    - the arc radius is 50 mm to 1e-9 for each size;
    - the judged lens contains the drawn one, and the box contains the judged one.
  - On `chiralPart` mirrored: the world lens equals the original's mirrored, point for point.
- [ ] **Step 3: Run** `npx vitest run src/document/biscuitSlots.lens.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement.** Refactor first (the miter entry points become `slotFace` + `stoppedRun` + `lensOn`), and run the
  identity fixture green. Then add the face entry points.
- [ ] **Step 5: Run** both files, every `miterSlots*.test.ts`, `npm run build`, full `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(butt-biscuits): stockFace and face lens over one lens core; miter lens bit for bit`.

### Task 3: The decider, `meets` both ways, and edits that add a fault

**Files:**
- Create: `src/document/biscuitSlotFaults.ts`
- Modify:
  - `src/document/miterSlotFaults.ts` (`meets` also walks face slots' hulls; export what the face decider reuses: `boxOf`,
    `boxTouches`, `bandsMeet`, `floorBreaksBox`, `finiteSlot`'s rule);
  - `src/document/miterKeyFaults.ts` (~81, face slot hulls);
  - `src/store/store.ts` (`slotRefusal` ~888: gated on `hasMiterSlots(after) || hasBiscuitSlots(after)`; a face hit returns
    `biscuitSlotFaultSentence`);
  - `src/document/designCheck.ts` (~999: a faulted face slot reports `slot-fault`);
  - `src/document/biscuitText.ts`.
- Test: `src/document/biscuitSlotFaults.test.ts`, `src/store/store.biscuitSlots.test.ts`

**Interfaces:**
- Produces in `biscuitSlotFaults.ts`:
  - `export type BiscuitSlotFault = 'size' | 'off-face' | 'breaks-out' | 'meets'`;
  - `biscuitSlotFaults(b: Board, s: BiscuitSlot, bandTypes?): BiscuitSlotFault[]`, in that order;
  - `addedBiscuitSlotFaults(before, after, bandTypes?): { id: string; fault: BiscuitSlotFault } | null`;
  - `biscuitSlotInStock(b, s, bandTypes?): boolean` (for clipped lines, as `miterSlotInStock`).
- Produces in `biscuitText.ts`: `biscuitSlotFaultSentence(name, fault, s)` and `biscuitSlotFaultNote(fault)`.

- [ ] **Step 1: Write the failing tests.**
  - Each clause on a 3/4" × 11 1/4" side's end, a top's underside, and an edge. Each case is the clause's least failing case, with
    a passing neighbour 1/64" away. Every clause is mutated.
    - `size`: each biscuit-fit clause (`long ≥ L`, `depth ≥ W/2`, `short ≥ T`) and the minor-arc clause.
    - `off-face`: the mouth past `U` and past `V`, and a negative inset.
    - `breaks-out`: a chord end exactly on the face's edge faults (BI-R5); the judged lens past the far face (`depth` beyond the
      extent) faults; a mouth over a chamfer's removed wood faults.
    - `meets`: a hole row, a mortise, a miter slot on the same part, another face slot, and a band strip on that face.
  - Both ways: a miter slot's `meets` faults against an overlapping face slot, and a kerf's (`miterKeyFaults`) does too.
  - Identity: no face slot means every miter-slot and kerf fault snapshot is unchanged.
  - Store (`slotRefusal`): an angle-cut edit that ADDS a face-slot fault is refused with the biscuit words, and one whose slot was
    already faulted is not. Review Focus 4: a Link edit that adds a hole across a shape-mate's face slot is refused, the document
    object identical.
  - `checkDesign`: a faulted face slot gives one `slot-fault` naming a biscuit slot.
- [ ] **Step 2: Run** `npx vitest run src/document/biscuitSlotFaults.test.ts src/store/store.biscuitSlots.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** spec §3.2. Reuse `miterSlotFaults`' term functions and do not copy them. Where a term reads
  `slotFace(b, s.end)` or exempts `slotMiter`, pass the face frame and no exemption.
- [ ] **Step 4: Run** the files, every `miterSlot*`, `miterKey*` and `store*` test, `npm run build`, full `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(butt-biscuits): the face slot decider; miter slots and kerfs see face slots; edits refused on an added fault`.

### Task 4: Lines, drawings, section caps, snaps, Plans key, part diagram, viewport

**Files:**
- Modify: `src/document/holeDrawing.ts` (~406), `src/document/drawing.ts` (~478), `src/document/section.ts` (~220, ~395, through
  `faceSlotVoid`), `src/document/snapPoints.ts` (~272, the mouth's corners), `src/document/featureKeys.ts` (~227, the `'biscuit'`
  row for either kind), `src/document/diagram.ts` (~761, the HTML note), `src/viewport/BoardMesh.tsx` (~169 the memo key adds
  `biscuitSlotSignature`, ~318 lines via `faceSlotLines`), `src/document/biscuitText.ts`
- Test: `src/document/biscuitSlots.lines.test.ts`, `src/document/section.faceBiscuit.test.ts`, `src/document/featureKeys.test.ts`,
  `src/document/diagram.test.ts`

**Interfaces:**
- Consumes: Task 2's `faceSlotLines`, `faceSlotVoid`, `faceSlotPrism`, and Task 3's `biscuitSlotInStock`.
- Produces in `biscuitText.ts`: `faceBiscuitNote(s, faults, units)` (the diagram note, BI-R16's form, measured to the centre;
  spec §8.4 draft).

- [ ] **Step 1: Write the failing tests.**
  - Lines are the mouth's four edges and the drawn arc on each v-wall, with no floor lines. A faulted slot's lines are clipped to
    the stock.
  - Drawings: a top view of a carcase draws the slots' mouths. `drawingIdentity` is unchanged with no face slot.
  - A section through a slot subtracts the drawn lens, and its cap's outline follows the arc.
  - Snaps: the mouth's corners and nothing on the floor.
  - Plans key: one `Biscuit slot` row when only face slots exist, and still one row with both kinds.
  - The diagram note names the face and the centre's place; a centred slot prints no across place.
- [ ] **Step 2: Run** the four files. Expected: FAIL.
- [ ] **Step 3: Implement** spec §5.
- [ ] **Step 4: Run** them, `npm run build`, full `npm test`. Expected: PASS. The viewport lines are verified in Task 9's browser
  check.
- [ ] **Step 5: Commit** `feat(butt-biscuits): face slots drawn, sectioned, snapped, keyed and noted`.

### Task 5: The joint, support, and the count

**Files:**
- Modify: `src/document/splines.ts` (`biscuitJoints` ~117, `BiscuitJoint` ~110), `src/document/designCheck.ts` (~836: `anySlot`
  also reads `biscuitSlots`; `partners` reads both kinds), `src/document/hardware.ts` (~90 count, ~134 `hardwareUsedBy`'s `has`), and
  every caller of `biscuitJoints` (grep; narrow on `kind`)
- Test: `src/document/biscuits.faceJoints.test.ts`, `src/document/hardware.faceBiscuits.test.ts`

**Interfaces:**
- Produces: `BiscuitJoint { a: string; b: string; pairs: BiscuitPair[] }`, where `BiscuitPair` is
  `{ kind: 'miter'; sa: MiterSlot; sb: MiterSlot; size: BiscuitSize } | { kind: 'face'; sa: BiscuitSlot; sb: BiscuitSlot; size:
  BiscuitSize }`.
- The face pass runs only when some flat board has `biscuitSlots` (G5).

- [ ] **Step 1: Write the failing tests.**
  - Every `biscuits*.test.ts` joint expectation from last round still deep-equals, with `kind: 'miter'` added.
  - Face pairs: a side's end slot and a top's underside slot pair. The pair is refused (each mutated) when:
    - the sizes differ;
    - one slot is faulted;
    - the mouths are offset by 2·TOUCH;
    - the normals are not opposed;
    - both slots are on one part;
    - a miter slot's mouth is placed to coincide (never mixed).
  - Each slot is used once, first match wins.
  - Review Focus 1: a mirrored instance pair still pairs, and the count is per copy.
  - Support: a top held up only by two biscuited sides is supported (inv 39 (d)). The same top with the slots offset is not.
  - Count:
    - the `Biscuit joints` line is the miter pairs plus the face pairs of that size;
    - hidden parts and definition copies count;
    - no marked type means `biscuitJoints` is never called (spy);
    - a face slot alone protects its type from delete (BI-R17).
- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement** spec §6–§7.
- [ ] **Step 4: Run** them, every `biscuits*`, `designCheck*` and `hardware*` test, `npm run build`, full `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(butt-biscuits): face pairs in biscuitJoints, held toward the floor and counted`.

### Task 6: `buttBiscuitPlan`, `applyButtBiscuits`, the store action

**Files:**
- Modify:
  - `src/document/biscuits.ts`;
  - `src/document/splines.ts` (`Side` gains `plain?: true`; `stopNeed` exempts `slotMiter(b, s.end)` only when `!s.plain`; export
    what the face planner needs, with the miter planners' output unchanged);
  - `src/document/geometry.ts` (`THIN_PANEL`, moved) and `src/generate/joints/sites.ts` (import it);
  - `src/document/biscuitText.ts`;
  - `src/store/store.ts` (`biscuitButts(ids, fields)` beside `biscuitMiters` at ~3414, the same gates).
- Test: `src/document/biscuits.butt.test.ts`, `src/store/store.buttBiscuits.test.ts`

**Interfaces:**
- Consumes: `faceContacts`, `axisDimensions`, `bandRegions`, Task 2's `stockFace`, Task 3's `biscuitSlotFaults`, Task 5's
  `biscuitJoints`, `biscuitSpec`, `BiscuitFields` (unchanged), and `finishSlotPlan`'s group, definition and link helpers.
- Produces in `biscuits.ts`:
  - `export type ButtKind = 'end-face' | 'end-edge' | 'edge-edge' | 'edge-face'`;
  - `export interface ButtJoint { a: string; b: string; kind: ButtKind; sides: [Side, Side] }` (`a` is the end or edge part; a
    `Side` with `plain: true`);
  - `buttJoints(flat: FlatDocument, ids: readonly string[]): ButtJoint[] | string` (offered joints, or a whole-action refusal);
  - `export interface ButtPlan { parts: Map<string, Board>; joints: number; sizes: BiscuitSize[]; skipped: { a: string; b: string;
    reason: string }[]; newTypes: HardwareType[] }`;
  - `buttBiscuitPlan(doc, ids, f: BiscuitFields): ButtPlan | string`;
  - `applyButtBiscuits(doc, plan): SloydDocument`.
- Produces in the store: `biscuitButts: (ids: string[], f: BiscuitFields) => { joints: number; skipped: number; note: string } |
  string | null` (`null`: read-only or gesturing, as `biscuitMiters`).
- Produces in `biscuitText.ts`:
  - `buttJointsCount(n)` (`N butt joints`);
  - `buttSkipped(a, b, reason)` and its reasons `buttTooNarrow(size)`, `buttTooThin(size)`, `buttAlreadyBiscuited`,
    `buttAlreadyJoined(face)`, `buttShaped(face)`, `buttTooShortFor(n, size)`;
  - `buttLeaning(name)`;
  - `buttBiscuitedNote(joints, sizes, skipped)`;
  - `faceWord(face, from)` (`length min end`, `width max edge`, `thickness min face`).

- [ ] **Step 1: MEASURE first.** In a throwaway scratchpad script, run the planner's Auto math on the fixtures below. Record the
  class, size, count, stations and stops for each, and whether `biscuitSlotFaults` passes every planned slot. Paste the table into
  this plan under "Measured Auto values" and into the commit message. Every expectation below comes from that table. If a row
  contradicts spec §8.2's "what fits" table (it should not, per the builder check), stop and report.
  - A 3/4" carcase: sides 11 1/4" × 30", top and bottom.
  - A 1/2" divider into a 3/4" top.
  - A 30" glued-up top of three 3/4" × 6" boards, one staggered 2".
  - Face-frame rails 3", 2 1/2" and 2" into 1 1/2" stiles.
  - A face frame (3/4") onto a carcase's front edges.
  - A 1/2" back on the case's back edges (not offered).
  - A banded-ply side (3/4" solid edging on its front edge) into a top.
  - A metric carcase.
  - The 3/4" carcase with one side turned a quarter turn (Review Focus 2).
- [ ] **Step 2: Write the failing tests.**
  - Each measured row: the class, sizes, count and stations exact; every slot fault-free; every joint a face pair of
    `biscuitJoints`, one pair per slot (the assertion).
  - §8.1's classes:
    - end↔end and broad↔broad are not offered;
    - an end not wholly in the contact is not offered for end classes;
    - an edge↔broad contact whose broad-face part is ≤ 1/2" is not offered (mutate `THIN_PANEL`'s comparison).
  - §8.2:
    - centred exactly across, unrounded;
    - the Auto count is `round(run/spacing)` per class, clamped to 1..24, and reduced on the planned gap;
    - Auto size per joint (a carcase plus a 1/2" divider gives #20 and #10 in one action);
    - a typed size or count that does not fit a joint skips it.
  - Band stops (C9): the banded side's slots stop at the strip plus the allowance, and are fault-free.
  - Skips (each named, each mutated): too narrow, too thin, already biscuited inside the contact rectangle, already joined at
    the contact (a dowel bore, a mortise), shaped at the contact (a chamfer). A mortise OUTSIDE the contact skips nothing (C8).
    When every joint is skipped, nothing changes and the note names them all.
  - Whole-action refusals, before `edit()` with the document object identical: a leaning part, a link split, a definition
    boundary.
  - Hardware: the created types (`#20 biscuits` and `#10 biscuits`, pack 100, no price, marked) are made once each and reused on a
    second run, and a type named `#10 biscuits` that is not marked gives `#10 biscuits 2` (BI-R12) [built: `#10 biscuits (1)`, `uniqueName`'s form; BB-R14].
  - Review Focus 3: biscuiting a new shelf in a biscuited carcase skips the old joints by name and the count rises by the new
    biscuits only.
  - Miter planners: every `biscuits.plan.test.ts` and `splines.plan.test.ts` fixture output unchanged (the `plain` guard).
  - Store: one undo entry removes the slots and the created types together. Exploded is a silent no-op.
- [ ] **Step 3: Run** `npx vitest run src/document/biscuits.butt.test.ts src/store/store.buttBiscuits.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** spec §8.1–§8.3:
  - The contact rectangle is rebuilt from the two world boxes' shared spans on the two in-plane axes (`faceContacts` gives no
    rectangle).
  - Station rounding happens in part `a`'s stored frame, and `b`'s slot is written from the same world mouth, so the mouths
    coincide bit for bit.
  - Band strips go to `regionNeed` as regions.
  - The `splines.ts` changes come first, in their own commit, with the miter planners' tests green.
- [ ] **Step 5: Run** the files, every `biscuits*`, `splines*`, `keyedMiters*`, `dowelledMiters*` and `sites*` test, `npm run build`,
  full `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** (two commits) `refactor(splines): plain-face sides for the stop rules` and `feat(butt-biscuits): Biscuit the
  joints plans, skips and names, and makes the types in one undo entry`.

### Task 7: The panel and Properties

**Files:**
- Create: `src/panels/BiscuitJoints.tsx` (the section, beside `BiscuitMiters`: Size Auto/#0/#10/#20, Count Auto/1–24, the
  `N butt joints` line, the button, the note)
- Modify: `src/panels/Properties.tsx` (~569, `{boards.length >= 2 && <BiscuitJoints ids={selectedIds} />}` after `BiscuitMiters`;
  a `Biscuit slots` read-only list with Remove for one selected part), `src/store/store.ts` (`removeBiscuitSlot(partId, slotId)`,
  as the miter slot Remove)
- Test: `src/panels/BiscuitJoints.test.tsx`, `src/panels/Properties.biscuitSlots.test.tsx`

- [ ] **Step 1: Write the failing tests.**
  - The section shows only when `buttJoints` offers at least one joint, with the count line.
  - The button calls `biscuitButts` with the fields, and the note shows the skipped joints.
  - The fields sit inside `EditLock` (disabled when exploded).
  - The Properties rows name the face and the centre's place (spec §8.4), and print the across place only off centre.
  - Remove makes one undo entry and removes the key when the list is emptied.
- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement.** Model it on `BiscuitMiters.tsx` and the miter slot list in `SplineMiters.tsx` (~169).
- [ ] **Step 4: Run** them, `npm run build`, full `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(butt-biscuits): the Biscuit the joints section and the Biscuit slots list`.

### Task 8: Cut list, joinery, Refine, Stretch, dovetails and box joints

**Files:**
- Modify:
  - `src/document/cutlist.ts` (~361 part lines; ~417/~482 the row signature adds `biscuitSlotValues`);
  - `src/generate/joints/tapers.ts` (~201, `joineryRefusal` also refuses a part with face slots, biscuit words);
  - `src/document/leanKeep.ts` (~81 `keptWhole` adds `hasBiscuitSlots`; ~177 the kept words);
  - `src/document/stretchPart.ts` (~63: a spanning part with face slots refuses whole);
  - `src/document/dovetails.ts` (~554) and `src/document/boxJoints.ts` (~295): C10's narrower rule through one shared predicate,
    `faceSlotsAtEnd(b, end): boolean` in `biscuitSlots.ts`;
  - `src/document/biscuitText.ts`.
- Test: `src/document/cutlist.faceBiscuits.test.ts`, `src/document/leanKeep.test.ts`, `src/document/stretch.test.ts`,
  `src/document/dovetails.faceBiscuits.test.ts`, `src/generate/joints/tapers.test.ts`

**Interfaces:**
- Produces: `faceSlotsAtEnd(b: Pick<Board,'biscuitSlots'>, end: CutFrom): boolean`. It is true when a slot has `face === 'length' &&
  from === end`, or `along === 'length' && alongFrom === end`.

- [ ] **Step 1: Write the failing tests.**
  - Cut list:
    - one line per group, e.g. `2 #20 biscuit slots in the length min end, …` (the drafts);
    - slots differing in any field never share a line (inv 18);
    - two parts identical except for face slots never share a row;
    - no face slot means the cut list is byte for byte unchanged.
  - Joinery, Repair and a joined Refine refuse a face-slotted part with biscuit words. Refine keeps it whole.
  - Stretch: a part wholly on one side moves with its slots; a spanning one refuses.
  - Dovetails and box joints (C10), each mutated:
    - a side with face slots on its broad face measured from the far end can be dovetailed at this end;
    - a slot on the jointed end's face, or one measured along `length` from it, refuses with biscuit words.
- [ ] **Step 2: Run** the files. Expected: FAIL.
- [ ] **Step 3: Implement** spec §9.
- [ ] **Step 4: Run** them, `npm run build`, full `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(butt-biscuits): cut list lines, joinery and Refine, stretch, dovetails and box joints read face slots`.

### Task 9: Records, whole-branch review, browser check, merge

**Files:**
- `CLAUDE.md`: Status block, inv 70 condensed, the inv 55 and 39 (d) widenings, the Commands test count, and the ONE-homes table
  row `butt biscuits`.
- `docs/invariants.md`: inv 70 in FULL, and invs 55, 38, 39 and 68 widened, every PROHIBITION verbatim.
- `docs/module-map.md`: `biscuitSlots.ts`, `biscuitSlotFaults.ts`, `BiscuitJoints.tsx`, `THIN_PANEL`'s move.
- `docs/versioning.md`: Task 1's row.
- `docs/rounds.md`: a table row, and the rollback boundary at schema 43.
- `docs/follow-ups.md`: 832's status, spec §11's follow-ups filed from 847, and the copy review entry.
- `docs/feature-gaps.md`, `docs/history.md`, and `docs/browser-verification-butt-biscuits.md`.

- [ ] **Step 1:** An implementer writes the records above. The condensed text in CLAUDE.md must match the full text, and
  CLAUDE.md stays under ~60KB.
- [ ] **Step 2:** The final whole-branch review: a fresh reviewer with the spec and this plan in hand. Findings that conflict
  with the spec go to the user.
- [ ] **Step 3:** The browser check: the controller, in the user's Chrome over the tunnel (`localhost:5199`, claude-in-chrome),
  works through spec §14's list. Outcomes go in the verification file. Test projects are left in place, and localStorage is
  never cleared.
- [ ] **Step 4:** `npm run build`, full `npm test`, perf guards quiet. The merge (`--no-ff` to master, verify the merged tree,
  delete the branch) waits for the user's go-ahead after the by-eye items. Deploying is a separate ask.

## Measured Auto values

(Task 6 Step 1 fills this table through the planner's own math before any planner test is written.)

Measured 2026-11-06 (a throwaway script over the real primitives: `faceContacts`, `stockFace`, `sideOf`/`sharedOn`, `cutStops` with
the band strips, `autoStopNeed` over the JUDGED lens, then `biscuitSlotFaults` and `biscuitJoints` on the written slots). Imperial
lengths in 1/16"; A is the end or edge part, its stations in its own frame (alongFrom min). Every planned slot fault-free, and
every joint a face pair of `biscuitJoints` with one pair per slot, in every row.

| Fixture | Joint | Class | Size | N | Run | Stops | A's stations | Across (y0) |
|---|---|---|---|---|---|---|---|---|
| 3/4" carcase (sides 11 1/4" × 30", top, bottom; 36" wide) | each side – top and – bottom (4) | end-face | #20 | 2 | 180/16 | 2/16, 2/16 | 25/16, 113/16 | centred: (3/4" − 4 mm)/2 |
| + 1/2" divider (end into top and bottom) | Divider – Top, – Bottom | end-face | **#20** | 2 | 180/16 | 2/16, 2/16 | 25/16, 113/16 | (1/2" − 4 mm)/2 |
| + 3/4" shelf, Left to the divider | Shelf – Left | end-face | #20 | 2 | 180/16 | 2/16, 2/16 | 25/16, 113/16 | centred |
|  | Shelf – Divider (the 1/2" part RECEIVES) | end-face | **#10** | 2 | 180/16 | 2/16, 2/16 | 27/16, 115/16 | centred |
| glued-up top, three 3/4" × 6" × 30", the middle one 2" over | Board 1 – Board 2, Board 2 – Board 3 | edge-edge | #20 | 3 | 448/16 (28") | 2/16, 2/16 | 87, 235, 383 /16; 55, 203, 351 /16 | centred |
| 3" rail into a 1 1/2" stile | Top rail – Left stile | end-edge | #20 | 1 | 48/16 | 2/16, 2/16 | 3/16 | centred |
| 2 1/2" rail | same | end-edge | #0 | 1 | 40/16 | 2/16, 2/16 | 3/16 | centred |
| 2" rail | same | end-edge | skipped: too narrow (#0 needs 2.136" in 1.75" left) | – | 32/16 | – | – | – |
| face-frame stiles (3/4" × 1 1/2") on the sides' front edges | side – stile (2) | edge-face | #20 | 4 | 480/16 | 2/16, 2/16 | 41, 160, 279, 398 /16 | centred on the SIDE's 3/4" edge (the stile's own y0 offset where it overhangs) |
| 1/2" back on the back edges | – | edge-face | not offered (THIN_PANEL) | | | | | |
| banded side (3/4" solid edging on its front edge, width max) into the top | Left – Top | end-face | #20 | 2 | 180/16 | 2/16 at the back; **15/16** at the band (raw need 3/4" + 2e-9, `CLEAR`, so 7/8" rounds UP one more step) | 22/16, 104/16 | centred |
| metric carcase (18 mm, 300 deep, 720 tall, 900 wide) | each side – top and – bottom | end-face | #20 | 2 | 300 mm | 3 mm, 3 mm | 44 mm, 191 mm | centred |
| 3/4" carcase, Left side at rotation 270 (Review Focus 2) | as the carcase | end-face | #20 | 2 | 180/16 | 2/16, 2/16 | 25/16, 113/16 | centred; 8 of 8 pairs |

Against spec §8.2: no row contradicts the "what fits" table (3" rail #20, 2 1/2" rail #0, 2" rail nothing; a 1/2" RECEIVING part
takes #10). The brief's "a carcase plus a 1/2" divider gives #20 and #10" holds only where the 1/2" part receives (a shelf into
the divider's face): a 1/2" divider's END into a 3/4" top measures #20 (its extent along its normal is its length). The Auto count
is never reduced by the gap at these spacings (N = round(run/6") ≥ 2 needs run ≥ 9", so run/N ≥ 4.5" > the #20 chord plus 1/4");
only a typed count meets the gap rule.
