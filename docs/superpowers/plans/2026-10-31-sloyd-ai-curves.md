# AI Curves (fu 363) Implementation Plan

**Status:** COMPLETE — all 13 tasks built and reviewed, final review's fix wave in; merged and DEPLOYED 2026-10-31 (`63354e04`, `index-u1WGoxcq.js`). Rulings made while executing are the spec's Amended (build) A1–A17 (approved).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The design checks measure curved parts on their real wood, and Generate and Refine read and write arches, bows and rounded corners in world words. An untouched curve comes back exactly.

**Architecture:** Chunk 1 (Tasks 1–4) routes a curved part through `designCheck.ts`' existing real-bodies path (`realBodied`), adding a curve step to `contactRegions` and widening the floor test. Chunk 2 (Tasks 5–12) adds three curve kinds to the design form's `angles` item. A new converter, `curveWorld.ts`, does the conversion, modelled on `profileWorld.ts`. Refine decides once what is carried (`carriedFeatures`) and hands that decision to every reader that sees only the result. Both chunks deploy together (spec B7).

**Tech Stack:** TypeScript, Vitest, the Anthropic structured-output API (live grammar compile).

**Spec:** `docs/superpowers/specs/2026-10-31-sloyd-ai-curves-design.md`. Read §B first: B1–B11 win over §1–§10.

## Global Constraints

- No document schema change: `CURRENT_VERSION` stays 33, and `docs/versioning.md` is untouched.
- A curve-free document's `checkDesign` result is byte for byte as before. A curve-free and tenon-free document builds no `stands` (B3).
- Contact regions never over-claim: no curved face and no air is a contact (inv 38).
- One new item in the design schema: none. Curves are kinds `arch`, `bow`, `corner` of the existing `angles` item. `kind` enum order: `taper, miter, bevel, chamfer, arch, bow, corner`.
- Counts: `arch` dirs 2, values 3 (`[start, end, rise]`); `bow` dirs 2, values 1 (`[rise]`); `corner` dirs 2, values 1 (`[radius]`). `toward` is ignored on all three and written as `dirs[0]`. An arch's or bow's `dirs[1]` (the through axis) is written with `+`.
- Model-facing numbers are decimal inches (no `→ units` edge in `curveWorld.ts`, inv 52). Change-list lengths use the document's units.
- Numbers snap to the hole grid (`holeSnap`) unless in the exact set. An arch's stored `start` is measured from the NEARER end (ties `min`).
- The shape faults are exactly `validateCurveCut`'s drop rules, plus: `edge` and through on one axis; a corner's two faces on one axis; an arch with `end ≤ start`.
- `RejectedPart.reason` gains `'curve'`, `ViolationKind` gains `'curve-fault'` and `ChangeKind` gains `'curves'`.
- Paid runs: at most 10 for this feature without asking (the user's ruling, 2026-10-22). The API key never goes into chat or a committed file. All live work is on the DEV server; nothing is exercised against production.
- Commit to `master` (no PRs). Every commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Mutate every new test that is justified by a refusal, an ordering or a "cannot exceed" property, and confirm it fails (CLAUDE.md).

## Review Focus

1. **A metric project refined with an arch.** The model gets decimal inches, and the change list reads mm (`len` from the document). Owned by Task 10.
2. **An arched part inside an assembly** (a Definition used twice). Refine round-trips it exactly, and both copies keep one Shape. Owned by Task 7.
3. **Four rounded corners on one top.** Restored in the original's order when all four are untouched, and canonical when one changes. Owned by Task 7.
4. **An original whose arch already `runs-off`** (left by a resize). An echo is not blamed on the model (it is in `preexisting`) and it comes back exactly. Owned by Task 8.
5. **A notch with a metric start** (38 mm). `archCurve` holds its rise to half the STORED chord, so design → stored → design stays a notch, and exact. Owned by Task 6.

---

## Chunk 1: the checks read curved bodies

### Task 1: A curved part is `realBodied`; contact loses each curve's waste box

**Files:**
- Modify: `src/document/designCheck.ts` (`realBodied` ~line 368; `contactRegions` ~388, the new step after the angle-cut loop and before `dovetailContacts`)
- Possibly modify: `src/document/curves.ts` (export a `wasteBounds` helper if none exists)
- Test: `src/document/designCheck.curves.test.ts` (new)

**Interfaces:**
- Produces: `realBodied(b)` is true for `b.curves.length > 0`. `wasteBounds(board, c): { lo: [number, number]; hi: [number, number] }` (curves.ts): the waste's stored-(u, v) bounding rectangle over the TRUE arcs (an arc's outward extreme counts), clipped to the face.

- [ ] **Step 1: Write the failing tests** in `designCheck.curves.test.ts`. Fixture: an apron 30 × 5 × ¾ standing on edge (length x, width y, thickness z), arched on its lower edge with `archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1.5 })`, standing on two legs. Bounds come from the fixture's numbers, never from the code under test (inv 23).
  - `a block inside the arch's air overlaps nothing`: a 2 × 1 × ¾ block centred under the arch's crown, its top 0.25 below the crown, gives no `overlap`.
  - `the same block pushed into the arched wood still overlaps`.
  - `a block resting on the crown is not held by the apron`: it `hangs`.
  - `a block resting on the flat foot beside the arch is held`: its x span is inside [0, 3].
  - `a top's rounded corner square is not a contact`: a top with `cornerCurve` r = 2 at one corner, and a 1 × 1 post touching only inside that r × r square. The post does not hold the top.
  - `partMass of an arched apron`: v = 30·5·0.75 − segmentArea(span 24, rise 1.5)·0.75, where segmentArea = R²·acos((R−h)/R) − (R−h)·√(2Rh−h²) and R = (s²/4 + h²)/(2h). Tolerance: the chord polygon's area error at `CURVE_TOLERANCE`, bounded by 24 · (2/3)·chordLen·sagitta_per_chord. Write that bound inline from the arc's numbers.
  - `a curve-free document is byte for byte unchanged`: `checkDesign` on the existing shaker table fixture (`shakerTableFixture.ts`) deep-equals a snapshot taken from HEAD before this task. Take the snapshot in Step 0.
- [ ] **Step 0 (before Step 1's last test):** on unmodified code, write the shaker fixture's `checkDesign` result to `src/document/__snapshots__/` through `toMatchSnapshot()` and commit it alone (`test: pin the shaker table's checks before curves join them`).
- [ ] **Step 2:** Run `npx vitest run src/document/designCheck.curves.test.ts`. Expected: overlap, hangs, corner and mass FAIL; the snapshot PASSES.
- [ ] **Step 3:** In `realBodied`, add `|| b.curves.length > 0`. In `contactRegions`, for each curve: take `wasteBounds`, map stored (u, v) to board-local ranges through `uvDims(c.through)` and `uFrom`/`vFrom` (from `max` → `dim − c`), span `through` fully, and split it out of every region with `splitRegion` (B8: its one-sided trim is exact for wastes reaching the edge, and safe for the rest). If `splitRegion`'s `c` parameter cannot express the box, write a sibling `splitOut(cell: Region, t: Region): Region[]` beside it in `angleCuts.ts` (a plain box subtraction into at most 6 boxes). Update the `contactRegions` and file-header doc comments (inv 38's wording, spec §8).
- [ ] **Step 4:** Run the file. Expected: all PASS. Run `npx vitest run src/document/designCheck` (every designCheck test file). Expected: all PASS, unedited.
- [ ] **Step 5:** Mutate: drop the `realBodied` clause, and then the curve step, and confirm the overlap, hangs and corner tests fail. Restore both.
- [ ] **Step 6:** Commit: `feat(checks): a curved part is measured on its real bodies; its contacts lose each curve's waste box (fu 363)`.

### Task 2: The floor test reads a curved part's flat wood (B3)

**Files:**
- Modify: `src/document/designCheck.ts` (the `stands` line ~761; the `tipsMessage` footprint lambda ~810 already reads `touching` for `tapered[i]`)
- Test: `src/document/designCheck.curves.test.ts`

**Interfaces:**
- Consumes: Task 1's `realBodied` and the `contactRegions` curve step.

- [ ] **Step 1: Write the failing tests.**
  - `a bowed bottom edge is not on the floor`: a rail on the floor with `bowCurve({ through: 'thickness', along: 'length', side: 'min', span: L, rise: 0.5 })` on its lower edge is `unsupported` (nothing else holds it).
  - `a plinth with a bracket-foot cut-out stands on its feet`: an arch from 3 to L−3 on its lower edge. It is grounded, and a part resting on its top is held.
  - `a full-length arch's part is not on the floor`: start 0, end L.
  - `a curve-free, tenon-free document builds no stands`: spy on nothing. Assert the Task 1 snapshot still matches.
- [ ] **Step 2:** Run them. Expected: the bow and full-length cases FAIL (the box touches the floor).
- [ ] **Step 3:** Build `stands` when `anyTenon || anyCurve` (`anyCurve = doc.boards.some((b) => b.curves.length > 0)`). A part with built tenons OR curves stands where `touching[k]` reaches `TOUCH`, and every other part by its box, as today. Update the T7f comment.
- [ ] **Step 4:** Run the file and every designCheck test. Expected: PASS.
- [ ] **Step 5:** Mutate `anyCurve` to `false` and confirm the bow test fails. Restore.
- [ ] **Step 6:** Commit: `feat(checks): a curved part stands only where its flat wood meets the floor (fu 363, spec B3)`.

### Task 3: A leaning curved part never rests on an arc chord (B5)

**Files:**
- Modify: `src/document/designCheck.ts` (`checkedLevelFaces` ~582)
- Test: `src/document/designCheck.curves.test.ts`

**Interfaces:**
- Consumes: `BodyFace.curve?: string` (bodies.ts:38), `worldBodyFaces` (leanContacts.ts).

**Scope ruling (the plan's, for the Amended block):** B5 names `levelFaces` too. `levelFaces` also finds legs for Bore leg sockets (`legsUnder`, `staleSocketOf`), so changing it would move a feature this round does not own. Only `checkedLevelFaces`, which is local to the checks, skips curve faces. Record it in the spec's Amended block.

- [ ] **Step 1: Write the failing test** `a leaning leg does not rest on its rounded foot's chord`. Find a leaning leg fixture in `src/document/lean*.test.ts` and give the leg a `cornerCurve` through its width at its foot whose arc chord comes out level (pick the lean and radius so one chord's normal is within `LEVEL_EPS` of −Y, and assert that premise in the test). The leg is not grounded through that chord.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** In `checkedLevelFaces`, when `b.curves.length > 0`, take the body path (as for tenons) and skip any face with `f.curve !== undefined`. A curve-free part keeps `levelFaces(b)` unchanged.
- [ ] **Step 4:** Run it, then every lean and designCheck test. Expected: PASS.
- [ ] **Step 5:** Mutate the skip away and confirm the test fails. Commit: `feat(checks): a leaning curved part never rests on an arc chord (fu 363, spec B5)`.

### Task 4: Perf guard for curved checks

**Files:**
- Create: `src/document/designCheckPerf.test.ts`
- Create: `src/document/hallTableFixture.ts` (test-only; add it to `docs/module-map.md`'s test-only list in Task 12)

- [ ] **Step 1: Build the fixture** `hallTable(): FlatDocument`: four 1¾ legs 29 high, four ¾ aprons 4½ wide arched on their lower edges (start 3, span L−6, rise 1.5), and a ¾ top with four r = 2 corners. Its back apron and a side apron are boxes that meet at a leg.
- [ ] **Step 2: Measure.** Time `checkDesign(hallTable(), …)`, MINIMUM of 9 runs, on HEAD~3 (before Task 1, the curves ignored) and on HEAD. Record both numbers in the test's doc comment.
- [ ] **Step 3: Write the guard** at ⌈after-minimum × 1.25⌉ ms, never below 40 ms (the `curvesPerf.test.ts` house style). If the after-minimum exceeds 200 ms, STOP and report the numbers to the controller. Do not add a speed fix unasked; the spec calls any remedy a hypothesis.
- [ ] **Step 4:** Run it quiet twice. Expected: PASS. Commit: `test(checks): perf guard for a curved table's checks (fu 363)`.

## Chunk 2: Generate and Refine author curves

### Task 5: The schema form, the parse split, and the live compile probe

**Files:**
- Modify: `src/document/generated.ts` (`ANGLE_KINDS`, `WorldAngle`, `ANGLE_COUNTS`, `angleFaultOf`, `isTaperFault`'s caller in `convertPart`, `RejectedPart`, `GeneratedPart`, `partOf`, `wirePart`)
- Modify: `src/document/fixtures/design-schema-builtin.json` (re-captured in Step 6)
- Test: `src/document/generated.test.ts` (or the file holding the `angles` parse tests; grep `angleFaults`)

**Interfaces:**
- Produces: `export interface WorldCurve { kind: 'arch' | 'bow' | 'corner'; dirs: Dir[]; values: number[] }` (generated.ts). `GeneratedPart.curves?: WorldCurve[]`, split from `angles` in array order. `RejectedPart['reason']` gains `'curve'`.

- [ ] **Step 1: Write the failing tests.**
  - `angles splits curves in order`: an `angles` array holding a taper, an arch, a corner and a bow parses to `tapers: [1]` and `curves: [arch, corner, bow]`.
  - `toWireDesign writes curves after the angle kinds, toward = dirs[0]`, and `parseDesign(toWireDesign(d))` gives `d`'s curves back.
  - The count rule, each kind: `has an arch with 1 direction; an arch takes 2`, `has a bow with 3 values; a bow takes 1`, `has a corner with 2 values; a corner takes 1`. Use "an" before `arch`. The existing kinds' texts are unchanged.
  - `a curve count fault rejects the part with reason 'curve'`, and a taper fault in the same part still decides `'taper'` first.
  - The schema pin: `kind`'s enum is exactly `['taper','miter','bevel','chamfer','arch','bow','corner']`, and the rest of the schema is unchanged (diff it against the fixture with only that enum edited).
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement.** Widen `WorldAngle.kind` and `ANGLE_KINDS`. Add the counts from Global Constraints. The article is `an` for `arch`. Reason order: taper fault, else curve fault (`isCurveFault`: the text starts with `has an arch `, `has a bow ` or `has a corner `) → `'curve'`, else `'angle'`. `partOf` pushes `{ kind, dirs: [...a.dirs], values: [...a.values] }` to `curves`. `wirePart` appends `(p.curves ?? []).map((c) => ({ kind: c.kind, dirs: [...c.dirs], toward: c.dirs[0]!, values: [...c.values] }))` after the chamfers. Update the `toWireDesign` doc comment.
- [ ] **Step 4:** Run the tests. Expected: PASS. Run `npx vitest run src/document src/generate`. Expected: only the schema-fixture pin fails. Leave it for Step 6.
- [ ] **Step 5: Live compile probes (PAID, 2 of the 10).** Follow `docs/browser-verification-ai-profiles.md`' probe method: on the dev server in the user's Chrome (claude-in-chrome, `localhost:5199`), build `designSchema(catalog, bandTypes)` in the page, and send `max_tokens: 16` with the user's stored key. Probe (a): the Refine form with 2 custom materials (one solid) and 1 custom band type. Probe (b): 6 custom materials and 4 custom band types. Record HTTP status, schema character count and request id for each. **If either is refused: STOP, revert nothing, and report to the controller (spec §3.3, no fallback).**
- [ ] **Step 6:** Re-capture `design-schema-builtin.json` the way its test documents. Run the suite. Expected: PASS.
- [ ] **Step 7:** Commit: `feat(generate): curves join the angles item — arch, bow, corner (fu 363); compiled live (<ids>)`.

### Task 6: `curveWorld.ts`, the ONE converter

**Files:**
- Create: `src/document/curveWorld.ts`
- Test: `src/document/curveWorld.test.ts`

**Interfaces:**
- Consumes: `WorldCurve` (Task 5); `archCurve`, `bowCurve`, `cornerCurve`, `archFields`, `bowFields`, `cornerFields`, `deriveCurveKind`, `uvDims`, `curveValues`, `sameCurve` (curves.ts); `dirToLocal`, `localToDir`, `DIRS` (taperWorld.ts); `holeSnap` (holeWorld.ts); `fromWorldOffset`, `toWorldOffset`, `endFacing` (geometry.ts), as `profileWorld.ts` uses them.
- Produces:
  - `curvesFor(b: Board, entries: readonly WorldCurve[], exact?: ReadonlySet<number>, known?: readonly number[]): { curves: Omit<CurveCut, 'id'>[] } | { fault: string }`. The fault is a phrase the caller prefixes with the part name. The output is sorted by `sortCurves`.
  - `worldCurves(b: Board): WorldCurve[] | null`: canonical order (kind arch, bow, corner; then `DIRS` index of `dirs[0]`, `dirs[1]`; then values). Null when any curve has no world form (`deriveCurveKind` null, or a bow whose stored span `!== b[along]`).
  - `sortCurves<T extends Omit<CurveCut, 'id'>>(cs: readonly T[]): T[]`: stored canonical order by `curveValues`.
  - `sameWorldCurve(a: Omit<CurveCut,'id'>, c: Omit<CurveCut,'id'>, board: Board, aBoard: Board = board): boolean`: `a`'s world form on `aBoard` equals `c`'s on `board`, with stations compared within 1e-9.
  - `curvesCarried(b: Pick<Board, Dimension | 'curves' | 'posture' | 'rotation'>): boolean` = `b.curves.length > 0 && worldCurves(b) === null`.

- [ ] **Step 1: Write the failing tests.**
  - **Round trips, every posture × all four turns**, on `chiralCurved(posture)` (turnFixtures.ts) and on its variants: arch along u, arch along v, through each of the three dimensions; a notch; a bow along u and along v; a corner at each of the four (uFrom, vFrom) corners. For each, `curvesFor(t, worldCurves(t)!, exactOf(t), knownOf(t))` equals `sortCurves(t.curves)` minus ids, exactly.
  - **The spec's worked example**: the 30 × 5 × ¾ apron along x, on edge, `{ kind: 'arch', dirs: ['-y', '+z'], values: [3, 27, 1.5] }` stores `archCurve({ through: 'thickness', along: 'length', side: 'min', from: 'min', start: 3, span: 24, rise: 1.5 })`.
  - **Nearer end**: values `[20, 27, 1]` on a 30" part store `from: 'max', start: 3`.
  - **A metric notch** (Review Focus 5): start 38/25.4, span 2, rise 1 stores a notch (`curveKindChoice === 'notch'`) and round-trips exactly.
  - **The bow follows the length**: `worldCurves` of a bow on a 30" part is `[rise]`. Converted onto a 34" part, it stores `span: 34`.
  - **Carried**: a hand-built L-notch (`curvesPerf.test.ts`' `notchL`) gives `worldCurves === null`. So does a bow whose span is 28 on a 30" part. `curvesCarried` is true for both.
  - **Every shape fault** (each a separate `it`, each asserting the fault text): a non-finite value; `rise ≤ 0`; arch rise over half its span (`has an arch whose rise 4 is more than half its span 6`); `radius ≤ 0`; a zero span; `end ≤ start`; `edge` and through on one axis; a corner's two faces on one axis; a direction that is not in `DIRS`.
  - **A strict fault is not a shape fault**: an arch running past the part's end stores (`curveFaults` reports `runs-off` on it).
- [ ] **Step 2:** Run them. Expected: FAIL (no module).
- [ ] **Step 3: Implement `curveWorld.ts`.** Mirror `profilesFor`'s `snap`/`dist`/`known` helpers. Mapping:
  - `edge` → `dirToLocal(b, edge)` gives (dim, side), the curve's `side`.
  - through: `dirToLocal(b, dirs[1]).dim`.
  - `along` is the third dim.
  - The world `start`/`end` (from the part's `at` along that world axis) go to local stations through `fromWorldOffset`. The stored `start` is measured from the nearer end of `along`, and `span = |end − start|` in local terms.
  - The world form back is through `localToDir` and `toWorldOffset`.
  - Corner: `uFrom`/`vFrom` come from the two faces' sides, ordered by `uvDims(through)`.
  - Module doc comment: the ONE place curves cross between design and stored form (inv 53); model-facing text only.
- [ ] **Step 4:** Run them. Expected: PASS. Mutate the nearer-end rule (always `min`) and confirm the nearer-end test fails.
- [ ] **Step 5:** Commit: `feat(document): curveWorld.ts — curves in world words, the ONE converter (fu 363)`.

### Task 7: Refine carries only what it must; convertPart authors curves

**Files:**
- Modify: `src/document/featureCarry.ts`, `src/document/generated.ts` (`PartCarry`, `convertPart`, the `carriesCurves`/`profilesCarried` predicates, `keptFrame`, a new `restoreCurves`), `src/document/refineDesign.ts` (`box`, `designValues`)
- Test: `src/document/featureCarry.test.ts`, `src/document/refine.test.ts`, `src/generate/refine.test.ts` (wherever `ARCH` refine tests live: `grep -rln "ARCH" src --include=*.test.ts`)

**Interfaces:**
- Consumes: Task 6's `worldCurves`, `curvesFor`, `sameWorldCurve`, `sortCurves`, `curvesCarried`.
- Produces:
  - `PartCarry` gains `hadCurves: boolean` and `originalCurves: CurveCut[]`. `curves` now holds only CARRIED curves (`curvesCarried(b)`), else `[]`.
  - `twoSideRun(b: Pick<Board, 'profiles'>): boolean` (featureCarry.ts) = `b.profiles.some((p) => !('loop' in p.run) && !oneSide(p.run))`. `carriesProfiles(b)` becomes `b.curves.length > 0 || twoSideRun(b)` and is documented as "an ORIGINAL board only (B10)".
  - `export interface CarriedFeatures { curves: ReadonlySet<string>; profiles: ReadonlySet<string>; bands: ReadonlySet<string> }` and `export const NONE_CARRIED: CarriedFeatures` (three empty sets).
  - `carriedFeatures(original: SloydDocument): CarriedFeatures`: flat names whose curves are carried (`curvesCarried`), whose profiles are carried (`carriesProfiles`), and whose bands are carried (`b.curves.length > 0 && b.bands.length > 0`).
  - `carriedKinds(b)`: `curves` only when `curvesCarried(b)`. Profiles and bands are unchanged (they read the original's curves).

- [ ] **Step 1: Write the failing tests.**
  - `an untouched arch measured from its max end comes back with its stored fields and id` (Refine echo of the design).
  - `an echoed arch on a resized part stays measured from its stored end`: 30 → 34 long, `from: 'min', start: 3` is unchanged.
  - `a bow on a lengthened part follows the length` (B6: the original-part match is skipped for bows).
  - `four untouched rounded corners come back in the original's order`; `one changed corner re-sorts canonically` (Review Focus 3).
  - `an arched apron in an assembly used twice round-trips exactly and keeps one Shape` (Review Focus 2).
  - `a carried non-preset curve stands, its part keeps its frame, and returned curves for it are ignored`.
  - `an arched-only part turned in plan is oriented like its plain twin` (`keptFrame` follows the rank rule).
  - `an arched part with carried bands keeps its frame`: mutate the new `carry.bands` clause and it fails (B2).
  - `rounding a banded top's corners keeps its edging authored`: the original has no curves and a band; the model adds four corners and echoes the band, and both are stored (B1).
  - `an original with curves and a band: removing every arch keeps the band carried`.
  - `designValues holds every curve number`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **`carryOf`:** `curves: curvesCarried(b) ? copies : []`, `originalCurves: copies of all`, `hadCurves: b.curves.length > 0`. Profiles and bands keep their rules (they read the original).
  - **Predicates in generated.ts:** bands carried ⇔ `p.carry?.hadCurves === true`. `profilesCarried(p)` ⇔ `p.carry !== undefined && (p.carry.hadCurves || twoSideRun({ profiles: p.carry.originalProfiles }))`.
  - **`keptFrame`:** keep when `carry.curves.length > 0 || carry.profiles.length > 0 || carry.bands.length > 0`. Rewrite its doc comment.
  - **`convertPart` curves:** if `c && c.curves.length > 0`, copy the carried curves. Else `curvesFor({ ...board, angleCuts }, p.curves ?? [], exact, known)`, where `known` is the original's stored arch distances when the frame is kept. A fault rejects with reason `'curve'`. Otherwise `restoreCurves(board', made, frame ? c!.originalCurves : [], frame ? originalBoard : undefined)`.
  - **`restoreCurves`:** `restoreProfiles`' shape. A bow matches only on the new part (B6). It keeps the original order when everything is restored, else `sortCurves`.
  - **`refineDesign.box`:** `curves: worldCurves(b) ?? []`. Bands and profiles are unchanged (`b.curves.length > 0 ? []`: the original, B10).
  - **`designValues`:** add every `values` entry of every curve.
- [ ] **Step 4:** Run the new tests, then `npx vitest run src/document src/generate`. Existing `ARCH` tests in `refine.test.ts`, `run.test.ts`, `repair.test.ts` and `carryText.test.ts` may change. Re-pin each only where the spec says the behaviour changed (B9), and state the reason per test in the commit body. Any other failure is a bug.
- [ ] **Step 5:** Mutate the exact-entry map away, and the B6 bow exception away, and confirm the matching tests fail. Commit: `feat(refine): curves authored in world words, carried only when no world form fits (fu 363, spec §4–§5, B1, B2, B6)`.

### Task 8: Curve faults fed back; B10's carried set reaches every result-side reader

**Files:**
- Create: `src/document/curveDesignFaults.ts`
- Modify: `src/document/profileDesignFaults.ts:45`, `src/document/bandDesignFaults.ts:24`, `src/document/designCheck.ts` (`ViolationKind`), `src/generate/run.ts` (`EvaluateOpts`, lines ~211 and ~302–303, the Refine `evaluate` at ~313), `src/document/carryText.ts` (`faultKeys`, `carriedSummary`), and `collapseViolations` (`grep -rn "function collapseViolations" src`, `assemblyChecks.ts`)
- Test: `src/document/curveDesignFaults.test.ts`, `src/document/carryText.test.ts`, `src/generate/run.test.ts`

**Interfaces:**
- Consumes: `CarriedFeatures`, `NONE_CARRIED`, `carriedFeatures` (Task 7).
- Produces:
  - `curveDesignFaults(flat: FlatDocument, display: Units, carried: CarriedFeatures = NONE_CARRIED): Violation[]`: one `'curve-fault'` per (part, curve, fault kind). `message`: `${name}'s ${kindWord} on ${edge in world dirs} ${curveFaultText(f)}.` (model). `shown`: the same with bench edge words (`edgeName`). Parts in `carried.curves` are skipped.
  - `profileDesignFaults(flat, display, carried = NONE_CARRIED)` skips `carried.profiles.has(b.name) || twoSideRun(b)`.
  - `bandDesignFaults(flat, display, carried = NONE_CARRIED)` skips `carried.bands.has(b.name)`.
  - `EvaluateOpts.carried?: CarriedFeatures`.

- [ ] **Step 1: Write the failing tests.**
  - `an arch that runs off is kept and reported as curve-fault`. Mutate it into a rejection (in `curvesFor`) and the test fails.
  - `a carried curve's fault never reaches the model` (anti-goal). Mutate the skip and it fails.
  - `a part the model just arched keeps an authored band and profile that are judged and fed back` (B10). Mutate the band/profile skips back to `b.curves.length > 0` and it fails.
  - `an original whose arch already runs off: the echo is not blamed` (Review Focus 4): the `curve-fault` is in `preexisting` and the stored arch is unchanged.
  - `two faulted curves of one assembly part stay two violations` (`collapseViolations` keys `'curve-fault'` by message).
  - `carriedSummary judges by the ORIGINAL's carried kinds`: an authored arch on a resized part makes no "check" line; a carried L-notch does.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **`run.ts`:** `evaluateDesign` passes `opts.carried ?? NONE_CARRIED` to all three design-fault functions and adds `curveDesignFaults` to `raw`. Refine's `preexisting` computes `const carried0 = carriedFeatures(base.plain)`, passes it to the three, and adds `curveDesignFaults(plainFlat0, plainFlat0.units, carried0)`. Refine's `evaluate` opts gain `carried: carried0`.
  - **`carryText`:** `faultKeys(b, doc, kinds: FeatureKind[])` adds curve keys only when `kinds` includes `'curves'`, profile keys only when it includes `'profiles'`, and band keys only when it includes `'bands'`. `carriedSummary` passes `carriedKinds(o)` for both `o` and `r`, and gates the `check` line on `carriedKinds(o)`.
- [ ] **Step 4:** Run the tests, then `npx vitest run src/document src/generate`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(refine): curve faults fed back; carried features decided once on the original (fu 363, spec §4.1, B10)`.

### Task 9: Linking: curve ids re-keyed; an arched-only part turns (B4, B11)

**Files:**
- Modify: `src/document/roleLinks.ts` (`turnCandidates` ~39, `alignedTo` ~125, `mirrorCandidates`' doc comment)
- Test: `src/document/roleLinks.test.ts` (or the turned-links test file; grep `turnCandidates`)

**Interfaces:**
- Consumes: `worldCurves`, `curvesFor`, `sortCurves` (Task 6), `twoSideRun` (Task 7), `sameCurve` (curves.ts).

- [ ] **Step 1: Write the failing tests.**
  - `two equal arched aprons link`: the two parts' ids differ. Mutate the curve re-key and they don't link.
  - `linked aprons at turns 0 and 180 stay linked once both are arched` (B11). Mutate the curve re-store in `turnCandidates` and they split.
  - `a part with a carried curve takes no turn`, and `a part with curves and a band takes no turn`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **`turnCandidates`:** replace the `carriesProfiles(b)` guard with `twoSideRun(b) || (b.curves.length > 0 && (worldCurves(b) === null || b.profiles.length > 0 || b.bands.length > 0))`. Re-store curves with `curvesFor(t, shownCurves, curveExact, curveKnown)`. The exact set holds every value, and `known` holds each stored arch `start` and `dim − start`. Ids go by index from `sortCurves(b.curves)`. No candidate at a turn whose curves fault.
  - **`alignedTo`:** add `b.curves.length === 0` to the plain-path condition, return null unless the curves match index-wise by `sameCurve`, and re-key `curves: b.curves.map((c, i) => ({ ...c, id: rep.curves[i]!.id }))`.
  - Update both doc comments.
- [ ] **Step 4:** Run them, then every `roleLinks`/`links` test. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(links): arched parts link and turn through their world curves (fu 363, spec B4, B11)`.

### Task 10: The change list's curve lines

**Files:**
- Modify: `src/document/designDiff.ts` (`ChangeKind` line 28, `diffDesigns` ~70–131, `shownProfiles` ~185)
- Test: `src/document/designDiff.test.ts`

**Interfaces:**
- Consumes: `worldCurves` (Task 6), `carriedFeatures` (Task 7).
- Produces: `ChangeKind` gains `'curves'`. A private `curveChangeLines(before: readonly WorldCurve[], after: readonly WorldCurve[], len: (n: number) => string): string[]`.

**Copy (exact):** the edge is named by `endWord(dirs[0])`; a corner by its two faces, vertical first, then front/back, then left/right (`front left`, `top front`).
- Arch added: `arch added on the <edge> edge (<span> span, <rise> rise)`; a notch (rise = span/2 within 1e-9): `half-round notch added on the <edge> edge (<span> wide)`.
- Bow added: `bow added on the <edge> edge (<rise> rise)`.
- Corner added: `<r> rounded corner added at the <corner>`.
- Removed: `<arch|half-round notch|bow> on the <edge> edge removed`; `rounded corner at the <corner> removed`.
- Changed (every displayed difference, joined by `, `): `<kind> on the <edge> edge now <rise> rise` / `now from <a> to <b>`; `<corner> corner now <r> radius`.
- Matching: by kind and raw `dirs` (several on one edge pair in order). An arch whose STORED ends are unchanged on a resized part prints no span line (AI-profiles Ruling 14). The `stored` key is the stored `from`/`start`/span, as `storedEnds` does for profiles.

- [ ] **Step 1: Write the failing tests:** one per copy line above, the Ruling 14 silence, and a metric project's arch line in mm (Review Focus 1: `arch added on the bottom edge (610 mm span, 38 mm rise)`).
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement.** In `diffDesigns`, compute `carried = carriedFeatures(before)`. Push curve lines (kind `'curves'`) for a part whose flat name is not in `carried.curves` and whose `worldCurves` is non-null on both sides. Gate the band lines on `!carried.bands.has(n)`, and `shownProfiles` on `carried.profiles.has(n)` (replacing `carriesProfiles(b)`). An added part gets no feature lines, as today.
- [ ] **Step 4:** Run them and every designDiff test. Expected: PASS. Mutate the Ruling 14 key and confirm the silence test fails.
- [ ] **Step 5:** Commit: `feat(refine): curve lines in the change list (fu 363, spec §5.1)`.

### Task 11: The prompt and KEEP_LINE

**Files:**
- Modify: `src/generate/prompt.ts` (after the chamfer/angle lines ~70–77), `src/generate/refine.ts:33`
- Test: `src/generate/prompt.test.ts`, the KEEP_LINE pin

**Copy (exact, added after the "Never cut an angle where a part joins another" line):**
```
- Three more kinds in "angles" cut a curve clean through a part. Use them only when the request asks for curves (arched aprons, rounded corners, a bow front, bracket feet, a cut-out base) or the named style plainly has them.
- "arch": "dirs" is [the edge face the arch is cut into, the axis it cuts through], "values" is [start, end, rise]: where it starts and ends along the edge, measured from the part's "at", and how far it reaches into the part. A half-round notch is an arch whose rise is half its width. Example, an apron's lower edge: { "kind": "arch", "dirs": ["-y", "+z"], "toward": "-y", "values": [3, 27, 1.5] }.
- "bow": the whole edge curves: its middle stays and its ends come in by "rise". "dirs" as an arch, "values" is [rise]. Example: { "kind": "bow", "dirs": ["+z", "+y"], "toward": "+z", "values": [0.75] }.
- "corner": a rounded corner. "dirs" names the two faces that meet there, "values" is [radius]. Example, a top's front right corner: { "kind": "corner", "dirs": ["+x", "-z"], "toward": "+x", "values": [2] }.
- Keep curves clear of joints: start an apron's arch at least 2in from each end, and never curve an edge or corner another part rests on or meets. Keep edging and edge profiles off curved edges. When you change a part's size, re-place its arches; a bow always runs the whole edge.
```
Change "Use \"angles\": [] for every part without tapers, miters, bevels or chamfers." to "…without tapers, miters, bevels, chamfers or curves." In `KEEP_LINE`, replace `chamfers, holes` with `chamfers, curves, holes`.

- [ ] **Step 1:** Update the prompt and KEEP_LINE pins to the copy above, and run them. Expected: FAIL.
- [ ] **Step 2:** Make the edits. Run `npx vitest run src/generate`. Expected: PASS.
- [ ] **Step 3:** Run `npm run build`. Expected: exit 0 (the typecheck gate).
- [ ] **Step 4:** Commit: `feat(generate): the prompt describes arches, bows and rounded corners (fu 363, spec §6)`.

### Task 12: Records

**Files:** `docs/invariants.md` (38, 48, 53, 56), `CLAUDE.md` (the same, condensed; the "Where things live" curves row gains `curveWorld.ts`, `curveDesignFaults.ts`; the test count), `docs/module-map.md` (`curveWorld.ts`, `curveDesignFaults.ts`, `hallTableFixture.ts` in the test-only list), `docs/follow-ups.md`, `docs/feature-gaps.md` (Curves row), the spec's Amended block.

- [ ] **Step 1:** Write the invariant text from spec §8, as amended by B1/B10 (inv 53: "a part that already had curves keeps its profiles and bands carried, decided once on the ORIGINAL (`carriedFeatures`)"). Rewrite inv 56's PROHIBITION verbatim in both files: "do not `orient` a part with carried curves, carried profiles or carried bands, nor a part whose only frame features are holes, authored curves and/or authored profiles and bands whose returned box keeps every world extent's rank against the original's (ties allowed both ways) AND still has a smallest extent on the original's thickness axis unless that thickness was not the original's smallest (the ONE decision is `keptFrame` in `convertPart`), and do not move the carry after `migrateDocument` or `linkByRole`."
- [ ] **Step 2: Follow-ups.**
  - Close 363 with a status line.
  - Append fu 322's compiled-form status (Task 5's numbers and ids).
  - Add new entries numbered from 630: an exact contact cover for curved parts (§2.2); profiles and bands shown on already-curved parts (B1); carried non-preset curves can still raise check faults the model cannot see (B7); `levelFaces` (Bore leg sockets) still reads arc chords (the Task 3 scope ruling); a curved part with profiles or bands takes no turn (B4).
  - Add them to CLAUDE.md's open list.
- [ ] **Step 3:** Run `wc -c CLAUDE.md`. Expected: under ~60KB. If over, move detail out, not rules.
- [ ] **Step 4:** Commit: `docs: AI curves — invariants 38, 48, 53, 56; module map; follow-ups 630+ (fu 363)`.

### Task 13: Live checks, then the one deploy

**Files:** create `docs/browser-verification-ai-curves.md`. Modify `docs/rounds.md` and CLAUDE.md's Status block afterwards.

- [ ] **Step 1: Paid live runs on the DEV server** (≤ 8 left after the two probes), in the user's Chrome with a stored-curve readout (`useStore.getState().doc` curves per part):
  1. Generate "a hall table with arched aprons";
  2. Generate "a coffee table with rounded corners";
  3. Refine "round the top's corners to 2 inches" on a plain banded table (the edging survives, B1);
  4. Refine "make it 4 inches longer" on run 1's project (arches exact or re-placed, never lost);
  5. Refine "add a bracket-foot cut-out to the base" on a case;
  6. Generate "a Shaker side table" (tapers and chamfers unchanged; the enum grew).
  Record each prompt, the stored curves, the change list and any faults in the doc. A regression in run 6 STOPS the round; report it.
- [ ] **Step 2:** `npm test` (quiet; re-run any timing guard that fails under load before calling it a regression) and `npm run build`. Expected: all PASS, exit 0.
- [ ] **Step 3: Deploy per `DEPLOYMENT.local.md`.** Confirm the bundle hash at the edge and in-network, and the CSP header. Load production only (the deployment rule), and confirm `localStorage` is cleared in the verifying browser afterwards.
- [ ] **Step 4:** Update CLAUDE.md's Status (production line; rollback: no schema change, so the nearest refusing boundary is unchanged) and `docs/rounds.md` (a row and a Status log entry). Commit: `docs: deployed <hash> (<bundle>) — AI curves (fu 363), no schema change`.
