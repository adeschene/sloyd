# Dowelled Miters Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dowels bored square to a miter face, recognised as entering bores and as inv 66's dowel joint, planned by a new Dowel the miters action.

**Architecture:** `cutEntry` (holeFaults.ts) gains a TILTED branch with its own recogniser shape. Every hole fault rule and every reader judges a tilted entering bore on its wood piece `P` (crossing curve `E` plus bottom disc `D`). A new pure planner, `dowelledMiters.ts` (`dowelCorners`, `dowelPlan`, `applyDowels`), writes ordinary tilted single-hole rows through `writePlanned`, mirroring `keyedMiters.ts`. The joint is `dowelJoints`, unchanged, and is asserted by the planner. No schema change.

**Tech Stack:** TypeScript, Vitest, React, Zustand (the existing app).

**Spec:** `docs/superpowers/specs/2026-11-04-sloyd-dowelled-miters-design.md` (APPROVED). Read it whole, together with `CLAUDE.md` invariants 44, 46, 50, 66 and `docs/invariants.md`'s full inv 50.

## Global Constraints

- Branch `dowelled-miters` off `master`; merge locally with `git merge --no-ff`. No pull requests.
- **G4 identity:** the SQUARE branch of every touched function stays byte for byte as is. New code is a separate `tiltedHole(h)` branch. An identity test over the existing apron, leg-socket and angled-hole fixtures must pass unchanged.
- Fault rules are exact or CONSERVATIVE, never under-reported (inv 50). Tolerance `HOLE_EPS`. The joint's tolerances are inv 66's (1e-9, `TOUCH`).
- The spread uses the norm form `r·‖n − (n·b̂)·b̂‖ / (n·bit)`, never `√(1 − (n·b̂)²)`.
- `bit` is `holeInstances`' unnormalised bit (face component ±1); `run` and `reach` are AXIAL; depth along the bit is `axial·‖bit‖`.
- Planned rows: `face 'length'`, `from` the end, `along 'width'`, `across 'thickness'`, `count 1`, `pitch 0`, `alongFrom`/`acrossFrom` chosen so `station`, `inset` ≥ 0.
- Auto rules, imperial (metric): count `floor(L / 2")` (50 mm) clamped to 2..6; typed count 2..8; diameter: the largest of 1/4", 5/16", 3/8", 1/2" (6, 8, 10, 12 mm) ≤ thinner thickness / 3, else the smallest; skin 1/8" (3 mm); depth cap 1" (25 mm); grid 1/16" (1 mm); packed pitch `2·d`.
- Refusals before any mutation; ONE undo entry; exploded, a silent no-op.
- All user-facing strings live in `src/document/dowelText.ts` (drafts from the spec; copy review after the build).
- `npm test` does not typecheck: run `npm run build` before claiming a task compiles.
- Mutate every test justified by a refusal, an ordering or a bound (CLAUDE.md working agreement): each task's report names the mutation and that it failed.

## Review Focus

1. **A dowelled frame saved, reloaded, mirrored and reloaded again keeps every row.** A negative station or inset is dropped silently by `validateHoleRows`. Pinned in Task 6: plan → `JSON.stringify` → `migrateDocument` → the same rows, on a 3/4" box at the min end AND under a mirrored instance.
2. **A chamfered picture frame (chamfer on the sight edge) dowels and joins.** Pinned in Task 1 (entry found) and Task 6 (plan succeeds, joint asserted).
3. **Undo after Dowel the miters restores the exact prior document, in one step.** Pinned in Task 7's store test.
4. **A metric 19 mm box with Auto settings keeps the 3 mm skin.** Pinned in Task 5: the v rounding goes toward the inside, so every planned `E` stays ≥ 3 mm − 1e-9 from each face.
5. **Linked rails (one Shape, four users) dowel once per storage target, never splitting the link.** Pinned in Task 6 with the link post-condition test.

---

### Task 1: The tilted entering bore (`cutEntry`)

**Files:**
- Create: `src/document/dowelledMiterFixtures.ts` (test-only; add it to `docs/module-map.md`'s test-only list in Task 8)
- Modify: `src/document/holeFaults.ts` (`entryOf`, `entryCandidate`, `cutEntry`, `cutMouthT`)
- Test: `src/document/holeFaults.tiltedEntry.test.ts`

**Interfaces:**
- Produces: `cutEntry(board, h): CutEntry | null`, same signature and shape, now non-null for a tilted bore by spec §3.1. `cutMouthT` unchanged in signature.
- Produces (fixtures): `frameMiterPart(opts: { width: number; thickness: number; ratio: number; end: CutFrom; chamferSight?: boolean }): Board`, `caseMiterPart(opts: { width: number; thickness: number; ratio: number; end: CutFrom }): Board`, `squareToMiterRow(b: Board, end: CutFrom, at: { u: number; v: number }, diameter: number, woodDepth: number): HoleRow`. The row is computed from `slotFace(b, end)` (`o + u·at.u + v·at.v` on the face, bit `n`), back-projected to the end plane, with flags chosen so `station`, `inset` ≥ 0. `ratio` is `miterCut`'s ratio (1 = 45°, `tan 30°`, `tan 22.5°`).

- [ ] **Step 1: Write the failing tests**

```ts
describe('cutEntry, tilted (spec §3.1)', () => {
  for (const [name, mk] of [['frame', frameMiterPart], ['case', caseMiterPart]] as const)
    for (const ratio of [1, Math.tan(Math.PI / 6), Math.tan(Math.PI / 8)])
      for (const end of ['min', 'max'] as const)
        it(`${name} miter, ratio ${ratio}, ${end} end: a dowel square to the face enters`, () => {
          const b = mk({ width: 2.5, thickness: 0.75, ratio, end });
          const r = squareToMiterRow(b, end, { u: 0.6 * slotFace(b, end)!.U, v: 0.5 * slotFace(b, end)!.V }, 0.25, 0.5);
          const board = { ...b, holes: [r] };
          const e = cutEntry(board, holeInstances(board, r)[0]!);
          expect(e?.cut).toBe(b.angleCuts[0]!.id);
          // the mouth on the plane, axial run: centre + run·bit lies on n·x + d = 0
          const h = holeInstances(board, r)[0]!;
          const m = [0, 1, 2].map((i) => h.centre[i]! + e!.run * h.bit[i]!);
          expect(Math.abs(e!.n[0] * m[0]! + e!.n[1] * m[1]! + e!.n[2] * m[2]! + e!.d)).toBeLessThan(1e-12);
        });
  it('a dowel square to the face: the spread is below HOLE_EPS (norm form)', ...);   // pins the norm form; mutate to √(1−(n·b̂)²) → FAIL
  it('an off-face stored mouth (u past the middle of a 45° frame miter) still enters', ...);
  it('a chamfer on the sight edge the wood clears does not block entry (C10)', ...);   // frameMiterPart({ chamferSight: true })
  it('refuses: through, headed, two-hole row, bit leaving the wood, a generator crossing at or past reach − HOLE_EPS', ...); // one it per condition, each mutated
  it('a tilted bore not at the mitered end, or on a width face, does not enter', ...);
  it('square bores: every existing apron/leg-socket/angled-hole fixture gives the same cutEntry as before', ...); // snapshot of cutEntry over each fixture's rows, recorded on master BEFORE the change
});
```

- [ ] **Step 2: Run** `npx vitest run src/document/holeFaults.tiltedEntry.test.ts`. Expected: the tilted cases FAIL (null), and the square identity passes.
- [ ] **Step 3: Implement** in `holeFaults.ts`: `entryCandidate` admits a tilted, headless, blind bore on `length`. For a tilted bore, `entryOf` takes the end miter at the bore's end (`kind 'miter'`, `face 'length'`, `from` matching) directly, with no reached count. It requires `n·bit > HOLE_EPS` and the §3.1 crossing condition over `reach`, and returns `{ cut, n, d, run }` with `run = −f0/(n·bit)`. The square branch is untouched.
- [ ] **Step 4: Run** the test file and `npx vitest run src/document/holeFaults src/document/aprons src/document/dowelJoints src/document/legSockets`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(holes): tilted entering bore through an end miter (fu 680, spec §3)`.

### Task 2: Fault rules on the wood piece (spec §4)

**Files:**
- Modify: `src/document/holeFaults.ts` (`breaksOut`, `offFlat`/`pieceOffFlat`, `intoCurve`, `meets`/capsule, `tooShallow`, `holeFaults`, `holeInStock`), and `src/document/holes.ts` only if a helper for `P`'s box belongs there.
- Test: `src/document/holeFaults.woodPiece.test.ts`

**Interfaces:**
- Consumes: Task 1's `cutEntry` and fixtures.
- Produces: internal `woodPiece(board, h, e: CutEntry): { ec: V3; extent(g: V3): number; box: Region; capsule: [V3, V3] }`. Here `extent(g)` is `E`'s half-extent along `g` (spec §4's formula), `box` is `E ∪ D`'s box, and `capsule` runs from axial `run − spread` to the far end. `holeFaults`' public signature is unchanged.

- [ ] **Step 1: Write the failing tests.** One `it` per spec §4 row, each with a hand-computed bound, never derived from the code under test (inv 23):
  - **breaks-out:** a planned dowel on the 2 1/2" frame is clean although its stored mouth is off the face (today: breaks-out). The same dowel moved to u = r − 0.01 from the long point is breaks-out. The same moved to put `D` past the outside edge is breaks-out.
  - **off-flat:** a second angle cut (a chamfer) that `E` reaches is off-flat. One only the air run reaches is clean. A rabbet whose region `P`'s box touches is off-flat.
  - **meets-hole:** two dowels whose wood pieces meet are faulted. Two whose AIR runs alone would meet are clean.
  - **too-shallow:** not reported for an entering bore. **too-deep:** unchanged.
  - **`holeInStock`:** false for an entering tilted bore.
  - **Mutations to run and record:** drop `extent`'s `(h·b̂)b̂` term; flip the sign of `n·(g·b̂)/(n·b̂)`; read the stored mouth instead of `E`. Each must turn a test red.
- [ ] **Step 2: Run** `npx vitest run src/document/holeFaults.woodPiece.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the tilted-entering branch in each rule: compute `cutEntry` once in `holeFaults` (as the `skip` is today) and pass it down. The square and non-entering tilted paths stay as is.
- [ ] **Step 4: Run** `npx vitest run src/document/hole src/document/aprons src/document/legSockets src/document/angledHoles` (and every `*holes*` test). Expected: PASS. Run `npm run build`.
- [ ] **Step 5: Commit** `feat(holes): a tilted entering bore is judged on its wood (spec §4)`.

### Task 3: Readers (spec §5)

**Files:**
- Modify: `src/document/holeFaults.ts` (`slideToCut`, `cutHoleRims`), `src/document/holeDrawing.ts`, `src/document/diagram.ts`, `src/document/snapPoints.ts:237`, `src/document/holeText.ts:186-195`, `src/document/aprons.ts:1373`; `src/viewport/BoardMesh.tsx` and the hole-wall path only if the browser shows the wall in the waste.
- Test: `src/document/tiltedEntryReaders.test.ts`

**Interfaces:**
- Produces: `slideToCut(e, h, p): V3`, same signature, sliding along `h.bit` for a tilted `h`. `entryWoodDepth(board, r): number | undefined`, exported from `holeText.ts` and used by `aprons.ts`: `(reach − run)·‖bit‖`.

- [ ] **Step 1: Write the failing tests:**
  - `cutHoleRims` on a planned frame dowel: every mouth-ring point satisfies `|n·p + d| < 1e-12`.
  - `holeDrawingSegments`: no segment endpoint on the waste side (`n·p + d < −1e-9`).
  - The part diagram's slid points are the same.
  - `snapPoints`: the dowel's mouth snap equals `c + run·bit`.
  - `holeText`: the depth from the miter face equals `woodDepth`, 1e-12.
  - `dowelMouth` equals the plane point.
  - Square identity: the existing aprons, holeDrawing and holeText snapshots are unchanged. The square `slideToCut` must still produce `q[a] += dir·s`, so assert the bytes of one square ring with `Object.is` on each component.
- [ ] **Step 2: Run** `npx vitest run src/document/tiltedEntryReaders.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** each reader's tilted branch.
- [ ] **Step 4: Run** the file, then `npx vitest run src/document src/viewport`. Expected: PASS. Run `npm run build`.
- [ ] **Step 5: Commit** `feat(holes): readers follow a tilted entering bore onto the miter face (spec §5)`.

### Task 4: The words and the corner finder

**Files:**
- Create: `src/document/dowelText.ts`, `src/document/dowelledMiters.ts`
- Test: `src/document/dowels.corners.test.ts`

**Interfaces:**
- Consumes: `cornerCandidates`, `CornerWords`, `CornerSide`, `clampRange` (splines.ts); `keyEdge` (miterKeys.ts) for the scarf test, as `findKeyCorners` does.
- Produces: `export interface DowelCorner { a: string; b: string; endA: CutFrom; endB: CutFrom; run: [number, number] }` and `export function dowelCorners(flat: FlatDocument, ids: readonly string[]): DowelCorner[] | string`. In `dowelText.ts`: the `CornerWords` set (`dowelLeaning`, `dowelCompound`, `dowelOffset`, `dowelRatios`, `dowelTwoParts`), `dowelScarf(a, b)`, `dowelSteep(name)`, `dowelAlready(name, end)`, `dowelAlreadySplined(name, end)`, `dowelAlreadyKeyed(name, end)`, `dowelTooThin(a, b, d)`, `dowelTooMany(a, b)`, `dowelFault(name, end, kind)`, `DOWEL_COUNT`, `DOWEL_SIZE_POSITIVE`, `DOWEL_NO_CORNER`, `dowelDone(corners, perCorner, d, length)`, with the spec's drafts as the text.

- [ ] **Step 1: Write the failing tests:**
  - The `splineFixtures` frame gives 4 corners and the box 4.
  - A mixed frame/case corner is one corner.
  - A collinear scarf gives `dowelScarf`.
  - Leaning, compound, offset and differing ratios each give their sentence.
  - A ratio steeper than 45° (`tan 60°`) gives `dowelSteep` (the finder refuses it, spec §3.3).
- [ ] **Step 2: Run** `npx vitest run src/document/dowels.corners.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `dowelCorners` as `findKeyCorners` with dowel words, plus the steep refusal (`miterFields(...).ratio > 1 + 1e-9`).
- [ ] **Step 4: Run** the file. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dowels): Dowel the miters' corner finder and words`.

### Task 5: The layout and Auto rules (spec §7.2, §7.3)

**Files:**
- Modify: `src/document/dowelledMiters.ts`
- Test: `src/document/dowels.layout.test.ts`

**Interfaces:**
- Produces: `export interface DowelFields { count: number | null; diameter: number | null; depth: number | null }` and `export interface DowelLayout { d: number; depth: number; at: { u: number; v: number }[]; packed: boolean }`, in side `a`'s face coordinates. Also `export function dowelLayout(flat: FlatDocument, c: DowelCorner, f: DowelFields, units: SloydDocument['units']): DowelLayout | string`, and the internal `depthLimit(side, at, d, skin): number` (closed form: per stock face plane and per other angle-cut plane, the bottom disc's extent along that normal, linear in depth).

- [ ] **Step 1: Write the failing tests,** with every expected number computed by hand in the test comment from the spec's geometry (inv 23):
  - **2 1/2" × 3/4" frame, 1/4", Auto:** even, count 2, positions at L/4 and 3L/4 rounded to nearest 1/16", depth 9/16".
  - **1 1/2" × 3/4" frame:** packed, pitch 1/2", the last `E` 1/8" from the short end, depth 1" (cap). This is the `taperChecks.test.ts` frame's size.
  - **3/4" box at 45°, 1/4":** never packed; v off the middle on the range's edge, rounded inward; depth 7/16".
  - **19 mm metric box, Auto 6 mm:** every `E` ≥ 3 mm − 1e-9 from each face (Review Focus 4). **5/16" on 3/4":** the same with 1/8".
  - **Auto depth below d** → `dowelTooThin`; a typed depth below `d` with no fault is accepted (C11).
  - **Typed count:** 1 and 9 → `DOWEL_COUNT`; a count whose gaps are < d → `dowelTooMany`.
  - **Mutations:** the packed switch (always even refuses the 1 1/2" frame; always packed moves the 2 1/2" one); round v to nearest (the metric box test goes red).
- [ ] **Step 2: Run** `npx vitest run src/document/dowels.layout.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The v position is a 1D max-min of linear functions over the `E`-skin range. Evaluate at the range ends and at each pairwise intersection, and take the best, with ties to the middle. Even spacing is tried first; pack only if its depth < `d`, and only on a frame miter (`slotMiter(...).along === 'width'`).
- [ ] **Step 4: Run** the file. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dowels): the layout, Auto rules and the packed row (spec §7.2–7.3)`.

### Task 6: The plan, the assertion and the cross-refusals (spec §7.4, §9)

**Files:**
- Modify: `src/document/dowelledMiters.ts`, `src/document/splines.ts` (`splinePlan` refusal), `src/document/keyedMiters.ts` (`keyPlan` refusal)
- Test: `src/document/dowels.plan.test.ts`

**Interfaces:**
- Consumes: Task 5's `dowelLayout`; `writePlanned`, `linkSplit`, `oneTargetPerGroup` and `outsideDefinition` as `keyPlan` uses them; `holeFaults(…, { camPairs: false })`; `dowelJoints`.
- Produces: `export interface DowelPlan { parts: Map<string, Board>; corners: number; perCorner: number | null; d: number; depth: number | null }`, `export function dowelPlan(doc: SloydDocument, ids: readonly string[], f: DowelFields): DowelPlan | string`, `export function applyDowels(doc: SloydDocument, plan: DowelPlan): SloydDocument`. Plus `hasEnteringBore(b: Board, end: CutFrom): boolean`, exported for the spline and key refusals.

- [ ] **Step 1: Write the failing tests:**
  - **Plan the frame:** `dowelJoints(flatDocument(applyDowels(doc, plan)))` has 4 joints with 2 pairs each. The rows have `count 1` and `face 'length'`, with station and inset ≥ 0.
  - **Reload** (Review Focus 1): serialize, `migrateDocument`, deep-equal rows. Covers the box min end and a mirrored instance.
  - **Chamfered frame** (Review Focus 2): plans and joins.
  - **Linked rails** (Review Focus 5): one row set per storage target, the link not split.
  - **Refusals before mutation, one `it` each, `doc` unchanged (`===`):** already dowelled, splined or keyed; a planned fault (a rabbet in the way); a corner across a definition's boundary.
  - **Cross-refusals:** `splinePlan` and `keyPlan` on a dowelled end return the `dowelAlready…`-style sentence from their own words files (`splineAlreadyDowelled`, `keyAlreadyDowelled`).
  - **Assertion:** with `isDowelPair` mutated (mouths 1e-3 apart), `dowelPlan` throws.
  - **Checks:** the `taperChecks.test.ts` upright frame, dowelled, `reports` is `[]`; undowelled, it still reports.
- [ ] **Step 2: Run** `npx vitest run src/document/dowels.plan.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `dowelPlan` in `keyPlan`'s order: field checks, finder, already-checks, layout per corner, rows per side via `sideAt`'s flips with the ≥ 0 flag rule, faults, storage targets, definition boundary, written trial, link post-condition, recogniser assertion. Also add the two cross-refusals.
- [ ] **Step 4: Run** `npx vitest run src/document`. Expected: PASS. Run `npm run build`.
- [ ] **Step 5: Commit** `feat(dowels): dowelPlan, applyDowels, the joint asserted (spec §7.4)`.

### Task 7: The store action and the panel

**Files:**
- Modify: `src/store/store.ts` (add `dowelMiters(ids: string[], f: DowelFields): string`, beside `keyMiters`, same gate and return contract), `src/panels/Properties.tsx:564` (render `<DowelMiters ids={selectedIds} />` right after `KeyMiters` when `boards.length >= 2`)
- Create: `src/panels/DowelMiters.tsx`
- Test: `src/store/dowelMiters.test.ts`, `src/panels/DowelMiters.test.tsx`

**Interfaces:**
- Consumes: `dowelCorners`, `dowelPlan`, `applyDowels`, `dowelText.ts`.
- Produces: the section, titled `Dowel the miters`. It shows `N mitered corners`, three Auto-or-typed fields (`Count`, `Diameter`, `Depth`, using KeyMiters' field component and `holeLengthText` for diameters), and a button. It shows the refusal or success note as KeyMiters does, inside `EditLock`.

- [ ] **Step 1: Write the failing tests:**
  - **Store:** one undo entry; undo restores the prior `doc` deep-equal (Review Focus 3); exploded is a no-op with no entry; a refusal makes no entry.
  - **Panel:** hidden with fewer than 2 parts or no corners; shows the corner count; typing a count of 9 shows `DOWEL_COUNT` and writes nothing; the button applies and shows `dowelDone`.
- [ ] **Step 2: Run** `npx vitest run src/store/dowelMiters.test.ts src/panels/DowelMiters.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** both, copying KeyMiters' structure without the material select.
- [ ] **Step 4: Run** both, then the full suite `npm test` and `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(dowels): Dowel the miters on the multi-selection panel`.

### Task 8: Records and the browser check

**Files:**
- Modify: `docs/invariants.md` (inv 50 full: the tilted entry and the wood-piece rule; inv 66: `dowelPlan`), `CLAUDE.md` (inv 50 and 66 condensed; the Where-things-live row `dowelled miters | dowelledMiters.ts, dowelText.ts; panels/DowelMiters.tsx (inv 50, 66)`; the test count), `docs/module-map.md` (new files; `dowelledMiterFixtures.ts` in the test-only list), `docs/follow-ups.md` (close fu 680 for square-to-face dowelled miters; file spec §10's follow-ups, numbered from 814), `docs/feature-gaps.md` (the angled-parts row), `docs/rounds.md` (a no-schema row)
- Create: `docs/browser-verification-dowelled-miters.md`

- [ ] **Step 1:** Write the records. Every PROHIBITION is verbatim in both places, and CLAUDE.md stays under ~60 KB (`wc -c CLAUDE.md`).
- [ ] **Step 2:** Run the browser check from spec §12 in the user's Chrome via claude-in-chrome on the dev server (`npm run dev -- --port 5199`), the user watching. Cover a 1 1/2" face frame (packed), a 2 1/2" picture frame, and a 3/4" box. Check the bores drawn only in wood (rims on the miter face, X-ray, explode, section), Plans and part diagrams, the cut list's hole lines, the design check clean on a standing frame, and one undo. Leave the test projects in place. Record PASS/FAIL per item.
- [ ] **Step 3:** `npm test` (re-run timing guards quiet) and `npm run build`. Expected: PASS. Commit `docs: dowelled miters records (fu 680)`.
