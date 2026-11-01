# Joints on featured parts (fu 486, fu 498) Implementation Plan

Status: EXECUTED subagent-driven 2026-11-01 (Tasks 1–8, every code task reviewed; commits `614fb5ec..d5998780` and the records), then the final whole-branch review's ONE fix wave (`f37f6e10..0923a11d`: fu 663's order tests, which found the planner's stale-view under-refusal, fixed `3fedfe06`; JF-SD14 presets), Task 9 (the browser check, 16/16, `docs/browser-verification-featured-joints.md`); MERGED `1fd271ac`; DEPLOYED 2026-11-01 as `index-CpLvMCxk.js`. Build rulings: the spec's *Amended (build)* block (JF-SD1–SD14, JF-R1–R10; approved by the user 2026-11-01).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Box joint the corners and Dovetail the corners accept a part whose angle cuts, curves, edge profiles and edge bands
are clear of the joint. A half-blind or lipped front's show-face slab counts as clear. A corner-jointed part accepts those
features when they are clear, in either order.

**Architecture:**
- **ONE predicate, in a new leaf module `src/document/jointClear.ts`.** It is pure over regions and imports
  `featureRegions.ts` (`shapedFeatures`, `featureMeetsBox`, `bandRegions`) and `angleCuts.ts` (`touchedRegion`). It never
  imports `dovetails.ts`, `boxJoints.ts` or `cornerPlan.ts`. Callers hand it the zones:
  - `dovetailJointZones` (in `dovetails.ts`);
  - `fingerJointZones` (in `boxJoints.ts`);
  - the planner's corner regions plus a kind-supplied slab (`cornerPlan.ts`).
- **The planner's step 4/4b and every store add/edit path call the same predicate.**
- **Geometry needs no new code unless Task 1 goes red.** Task 1 measured on HEAD (§ "Plan difference" below) that the
  bodies already equal the two-way intersection for the admitted pairings tried.

**Tech Stack:** TypeScript, React, Zustand, Vitest (`npx vitest run <file>`), `npm run build` (the typecheck gate).

**Spec:** `docs/superpowers/specs/2026-11-01-sloyd-joints-on-featured-parts-design.md`, approved by the user 2026-11-01. Read it
first. It wins over this plan, and any difference is reported.
- Background, read in full: invs 38, 48, 53, 54, 61 and 62 in `docs/invariants.md`; dovetails spec §3.6 and its *Amended
  (build)* SD6, SD11 and SD14; `src/document/featureRegions.ts`'s header.
- Work on branch `featured-joints` from `master`. Merge locally with `--no-ff` (no PRs). One deploy, after Task 9, only when
  the user says to.

**Plan difference from the spec (reported; measured on HEAD `f551c5b8` with a throwaway test, now deleted).** Spec §3.4 says
"a swept profile anywhere on a dovetailed part would be built along the TAILS' outline", and REQUIRES that joint view curves
never enter an outline a feature follows.

What the measurement showed:
- `outlineCurves(geometryBoard(b))` does include `dovetail/<id>/<k>` for a tails part.
- But the swept construction builds its kept wood from that same face outline, so the tails are carved by the sweep itself.
  The kept volume equals `vol(joint) + vol(feature) − vol(plain)` to 3e-14 for:
  - a tails part with `stopOnArch`'s swept profile;
  - a half-blind pins part (lap 0.3) with a show-face `loop('p1', 0.25)`.

  For a pins part, the sockets are not in the outline at all.

So the plan does NOT change the outline rule. Task 1 pins the spec's definition, the two-way intersection oracle, across
every admitted pairing. Only a red case there earns geometry code (CLAUDE.md: "a remedy a follow-up names is a
hypothesis; measure before adopting").

## Global Constraints

- **No schema change.** `CURRENT_VERSION` stays **35**. No new stored field.
- **Byte for byte (G5):** any document where no part carries both a corner joint (a stored dovetail or a recognised finger
  set) and an angle cut, curve, edge profile or edge band is unchanged in every reader. Every existing test passes
  UNCHANGED, except the tests whose assertions ARE the old refusals. List each edited test and why in the task report:
  - `dovetailRemoveFirst` on angle cuts, curves, profiles and bands;
  - the plain-stock sentence for those four kinds;
  - `dovetailMoveClear`'s old words.
- **Still refused, wording unchanged:** a lean or a round tenon on a corner-jointed part (both orders: `boxPlainStock` /
  `dovetailPlainStock` at planning; `dovetailRemoveFirst` / new `boxRemoveFirst` at the store), and a box joint with a
  dovetail on one part (the plain-stock sentences).
- **The ONE predicate** (`jointClear.ts`, Task 2) decides "clear" everywhere: the planner, the store and the kept-overlap
  note. Nobody re-derives a zone test.
- **"Meets":** more than 1e-9 overlap on every dimension (the existing `meetsRegion` / `dovetailZoneRefusal` rule). Two
  exceptions:
  - a swept profile is judged by `sweptWasteMeetsBox`, which is CLOSED and conservative (touching meets);
  - a curve or straight/stopped profile view curve is judged by `featureMeetsBox`, which is OPEN.

  So at the slab boundary (profile depth exactly `lap`), a swept profile REFUSES and a view-curve profile PASSES. Pin both
  (Task 2).
- **Slab:** for a pins entry with `lap` (half-blind or lipped), the slab is `[thickness − lap, thickness]` when `outside ===
  'max'`, else `[0, lap]`, on thickness. Every other entry has none, and box joints have none.
  - A zone's EFFECTIVE box is the zone with that slab removed from its thickness range. It is null when nothing is left.
  - A lipped part's J strips take their lipped entry's slab.
  - Two slabbed entries on one part disagree only if their laps differ, which is already the `lip` fault. Where they do,
    each zone uses its own entry's slab (this is conservative per zone; it matches spec §3.2's intersection rule because
    each zone has one entry).
- **Copy** (drafts; copy review owed at the end). Words for a feature: `an angle cut`, `a curve`, `an edge profile`,
  `edge banding`. Capitalised for the note: `An angle cut`, `A curve`, `An edge profile`, `Edge banding`.
  - `boxJointText.ts`: `boxFeatureInTheWay(part, f)` = `` `${part} has ${w} where the fingers go — move or remove it first.` ``
  - `dovetailText.ts`: `dovetailFeatureInTheWay(part, f)` = `` `${part} has ${w} where the dovetails go — move or remove it first.` ``
  - `dovetailMoveClear(part)` becomes `` `${part} has dovetails at that end — keep other features clear of the joint.` ``
  - `boxJointText.ts` new: `boxMoveClear(part)` = `` `${part} has box joints at that end — keep other features clear of the joint.` ``
    and `boxRemoveFirst(part)` = `` `${part} has box joints — remove them first.` ``
  - Kept-overlap notes: `` `${W} reaches the dovetails at the ${dim} ${end} end.` `` and
    `` `${W} reaches the box joints at the ${dim} ${end} end.` ``. For a J strip, `dim`/`end` are its lipped entry's.
- **Every refusal is decided before `edit()`**, and a refused call pushes no undo entry (inv 4).
- **The "only ADDED" rule for edits:** an edit refuses only when the after-state has a not-clear feature (by `kind` + `id`)
  that the before-state did not.
- **Tests:** mutate every test justified by a refusal, an ordering or a boundary (CLAUDE.md). Test-only modules go in
  `docs/module-map.md`'s list.

## Review Focus

1. **A turned or mirrored front.** The slab's `outside` is part-local, so a front at rotation 90/180/270 or mirrored (own
   flag or a mirrored linked user) must get the slab on its real show face. A wrong sign silently admits a profile on the
   INSIDE face, which cuts into the sockets. Owner: Task 3 (planner, turned front) and Task 4 (store, mirrored linked pair).
2. **A Shape-linked part.** A feature added through user A lands on the Shape and so on user B. The edit is judged on A's
   world part. B's zones are A's through the flag flips, so this is equivalent, but pin it: a curve added via A that reaches
   B's jointed end refuses. Owner: Task 4.
3. **A faulted swept profile.** `shapedFeatures` reads `builtSwept`, which DROPS a faulted swept profile, so a faulted
   profile in the zone would be judged clear and then build into the joint once fixed. The predicate must judge every
   STORED swept profile (spec §3.1); where `sweptWasteMeetsBox` cannot judge a faulted one, treat it as meeting. Owner:
   Task 2.
4. **A refused edit in a live panel.** AngleCuts, Curves and Profiles call `update*` per field commit. Today those return
   `void`, so a refusal must reach the panel's alert, and the field must show the stored value after (inv 5). Owner:
   Task 4 (one component test per panel).
5. **Order independence under an end move.** Feature-then-joint moves the end (`resizeEnd`'s rebase). Joint-then-feature
   adds the feature to the already-moved part. A feature near the moved end must give the same document both ways, or
   both refuse. Owner: Task 4's order test, a curve whose rebased place is 1e-6 inside versus outside the zone.

---

### Task 1: The geometry oracle (tests first; code only if red)

**Files:**
- Create: `src/document/featuredJointFixtures.ts` (TEST-ONLY module; add it to `docs/module-map.md`'s test-only list)
- Create: `src/document/featuredJoints.geometry.test.ts`
- Create: `src/viewport/featuredJointsPerf.test.ts`

**Interfaces:**
- Produces (test-only, used by Tasks 3–7):
  - `featuredCases(): { name: string; plain: Board; joint: Board; feature: Board; both: Board }[]`, the admitted pairings
    (below), each built BY HAND (`withDovetails` / explicit finger cuts), never by the planner (inv 23);
  - `expectIntersection(c)`.

- [ ] **Step 1: Write the cases and the oracle.**
  - Cases (each a 20–30" part, 0.75" thick, unless noted):
    1. half-blind pins, `outside: 'max'`, lap 0.3, + `loop('p1', 0.25)` on face max;
    2. lipped pins (lap 0.25, lip 0.375, `lipEdges` `'ends-top'`) + `loop('p1', 3/16, 'thumbnail')`;
    3. tails at length max + `stopOnArch`'s arch and swept profile;
    4. tails at both ends + an `ARCH` curve centred;
    5. tails at length max + an end miter at length min;
    6. box joint fingers (five, cut by hand as `boxJoints.test.ts`' hand-cut fixtures do) at length max + the `ARCH` curve;
    7. case 1 turned to rotation 90;
    8. case 3 mirrored along J (`mirrorPart`).

  - `expectIntersection(c)` asserts three things:
    - `vol(both)` = `vol(joint) + vol(feature) − vol(plain)`, to 1e-9 relative (volumes are sums of `bodyVolume` over
      `boardBodies`);
    - on a 9×9×9 grid of part-local points (skip any within 1e-6 of a face of any of the four parts' bodies), `inside(both,
      p) === (inside(joint, p) && inside(feature, p))`, where `inside` is point-in-any-convex-body;
    - `partMesh(both)` is watertight (reuse `curvesWatertight.test.ts`' edge-pairing check; lift it into the fixture module
      if it is local, without editing the old test).

- [ ] **Step 2: Run** `npx vitest run src/document/featuredJoints.geometry.test.ts`. Expected: PASS for all eight. Then
  mutate: in `geometryBoard` (`profiles.ts`), temporarily drop the dovetail view curves when `profiles.length > 0`. Cases
  1–5, 7 and 8 must FAIL. Revert. Record both runs in the report.
- [ ] **Step 3: Edges** (inv 16). A test per case:
  - every `boardEdges(both)` segment lies on the surface of `boardBodies(both)` (each endpoint within 1e-9 of a face plane
    of a body it bounds);
  - no segment of `boardEdges(both)` lies strictly inside the zone box AND off every joint-only edge
    (`boardEdges(joint)`): the feature draws nothing into the joint.
- [ ] **Step 4: If any case is red,** STOP and report the case, the measured volumes and the failing points before writing
  geometry code. The fix route (spec §3.4: compute the feature's derived geometry on `profileView`, apply the joint last)
  is decided in review, not here.
- [ ] **Step 5: Perf guard.** `featuredJointsPerf.test.ts`: case 2 with an ogee (`loop('p1', 0.375, 'ogee')`) in place of
  the thumbnail. Time `partGeometry` and `partMesh`, the minimum of 9 (inv 50), on fresh boards each run (no memo hits).
  The bound is 3 × the median measured quiet, written into the test with the measured number in a comment (the
  `dovetailsPerf.test.ts` precedent).
- [ ] **Step 6: Commit.** `test(featured-joints): the two-way intersection oracle for every admitted pairing; perf guard`

### Task 2: `jointClear.ts`, the ONE predicate, and the zone providers

**Files:**
- Create: `src/document/jointClear.ts`, `src/document/jointClear.test.ts`
- Modify: `src/document/dovetails.ts` (add `dovetailJointZones`), `src/document/boxJoints.ts` (add `fingerJointZones`)

**Interfaces:**
- Produces:
  ```ts
  export type ClearKind = 'angle cut' | 'curve' | 'edge profile' | 'edge banding';
  export interface JointZone { region: Region; slab: [number, number] | null; dim: Dimension; end: CutFrom }
  export interface NotClear { kind: ClearKind; id: string; zone: JointZone }   // a band's id: `band:${across}:${from}`
  /** Every feature of `b` not clear of `zones`, in order: angle cuts, curves, profiles (view-curve then swept, stored order),
   *  bands; each feature once, with the FIRST zone it meets. */
  export function notClear(b: Board, zones: readonly JointZone[], bandTypes: readonly BandType[]): NotClear[];
  /** The zone less its slab on thickness; null when nothing is left. */
  export function effectiveZone(z: JointZone, thickness: number): Region | null;
  export const CLEAR_WORDS: Record<ClearKind, string>;   // 'an angle cut', 'a curve', 'an edge profile', 'edge banding'
  ```
  - `dovetails.ts`: `export function dovetailJointZones(b: Board): JointZone[]`: one per `dovetailZones(b)` region, in that
    order. Each entry's own `dim`/`end`. `slab` per the Global Constraints. The J strips take the first `carriesJLips`
    entry's dim, end and slab.
  - `boxJoints.ts`: `export function fingerJointZones(b: Board): JointZone[]`: per `fingerSets(b)`,
    `fingerSetZone(b, { ...set, span: undefined })` (whole J: spec §3.1 / inv 62's refusal zone), `slab: null`.

- [ ] **Step 1: Failing tests** in `jointClear.test.ts`:
  - `a chamfer along the top edge meets a tails zone` → `[{ kind: 'angle cut', … }]`;
  - `an end miter at the far end is clear` → `[]`;
  - `a centred arch is clear of both ends`;
  - `a show-face loop at depth 0.25 is clear of a half-blind pins zone with lap 0.3`;
  - **the same loop on a THROUGH pins zone meets** (no slab);
  - the slab boundary:
    - `a swept loop exactly lap deep meets (closed)`;
    - `a straight stopped profile exactly lap deep is clear (open)`;
    - `1e-6 deeper, both meet`;
  - `a band on the far end's edge is clear; a band on a long edge meets`;
  - `a zero-thickness tape band is never judged` (`bandRegions`' null region);
  - **`a FAULTED swept profile in the zone meets`** (Review Focus 3: build one faulted per `builtSwept`'s test fixtures);
  - `dovetailJointZones` on a lipped part with `lipEdges`: J strips carry the slab and the entry's `dim`/`end`;
  - `fingerJointZones` on an uneven set spans whole J.
- [ ] **Step 2: Run, expect FAIL** (module missing).
- [ ] **Step 3: Implement** `notClear`:
  - angle cuts: by `touchedRegion` against each `effectiveZone` (meets > 1e-9 every dim);
  - curves and profile view curves: by `shapedFeatures(b)` + `featureMeetsBox(view, f, eff)`. The kind is `'curve'` when
    `f.word === 'curve'`, else `'edge profile'`. The id is the view curve's or the swept profile's id;
  - swept profiles: judge every stored swept profile in `profileView(b).profiles`, not only `builtSwept`'s; a faulted one
    that `sweptWasteMeetsBox` cannot judge counts as meeting;
  - bands: by `bandRegions(b, bandTypes)`.
- [ ] **Step 4: Run, expect PASS; mutate** (`> 1e-9` → `>= 0`; drop the slab removal; read only `builtSwept`). Each must
  turn a test red. `npm run build` passes.
- [ ] **Step 5: Commit.** `feat(featured-joints): jointClear — the ONE clear-of-the-joint predicate, dovetail and finger zone providers`

### Task 3: The planner — features on a part being jointed

**Files:**
- Modify: `src/document/cornerPlan.ts` (step 4, step 4b; `JointKind` gains `slab?`; `CornerCopy` gains `featureInTheWay`)
- Modify: `src/document/boxJoints.ts`, `src/document/dovetails.ts` (`featureOf` narrows; copy entries; dovetails' `slab`)
- Modify: `src/document/boxJointText.ts`, `src/document/dovetailText.ts` (copy from Global Constraints)
- Test: `src/document/cornerPlanFeatured.test.ts`

**Interfaces:**
- Consumes: `notClear`, `JointZone` (Task 2).
- Produces:
  - `JointKind.slab?(c: Corner, side: 0 | 1, doc: SloydDocument, nameOf: (b: Board) => string): { lap: number; outside: 'min' | 'max' } | null`.
    Dovetails return it for the PINS side of a half-blind or lipped corner (from `dovetailCornerStyle`, and the same
    outside-face rule `planCorner` uses; reuse that helper, never a second derivation). Otherwise null.
  - `CornerCopy.featureInTheWay(part: string, f: ClearKind): string`.
  - `BoxFeature` and `DovetailFeature` shrink to `'lean' | 'round tenon' | 'dovetails'` and `'lean' | 'round tenon' | 'box joints'`.

- [ ] **Step 1: Failing tests** (through the store's `dovetailCorners` / `boxJointCorners` on small docs, as
  `dovetailPlan.test.ts` and `boxJoints.test.ts` build theirs). Each refusal test asserts the doc object is unchanged
  (`toBe`) and no undo entry exists.
  - half-blind front + show-face loop roundover (`Joint: Half-blind`) → succeeds; the front's `profiles` are deep-equal to
    before; `expectIntersection`-style volume check on the result;
  - same, rotation 90 (Review Focus 1);
  - lipped front + thumbnail, `Ends and top` → succeeds (J strips + slab);
  - the same front, `Through` → refuses `dovetailFeatureInTheWay('Front', 'edge profile')`;
  - box-jointed: the same front → refuses `boxFeatureInTheWay('Front', 'edge profile')`;
  - chest sides with a centred `ARCH` → both kinds succeed; the arch keeps its world place;
  - a chamfer along a side's top edge → refuses `…'an angle cut'…`;
  - a band on the far end's edge → succeeds; on a long edge → refuses `…'edge banding'…`;
  - a lean → `dovetailPlainStock(…, 'lean')`; a round tenon and a dovetail+box joint → their plain-stock sentences
    (unchanged);
  - feature-in-the-way is judged AFTER the end move: a curve whose world place sits 0.01" outside the zone's final inner
    face succeeds; 0.01" inside refuses;
  - uneven corner: a show-face profile on the taller front's plain margins is clear (slab), and a curve in the plain
    margin's zone refuses (whole J).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
  - Step 4, after the existing cut and hole judgement per end: `notClear(clone, [zone], doc.bandTypes)`. `zone` is
    `{ region: cornerRegion(clone, op), slab, dim: op.d, end: op.end }`; `slab` comes from `kind.slab?.(corner, side, …)`
    as a thickness range per the Global Constraints. The first entry refuses with `copy.featureInTheWay(name, kind)`.
  - Step 4b: each `jStrips` region is judged the same way, with that end's slab.
  - Order (spec §4.1): cut, hole, then angle cut, curve, profile, band (`notClear`'s order).
- [ ] **Step 4: Run, expect PASS.** Run `boxJoints*.test.ts`, `dovetail*.test.ts`, `cornerPlan*`. The only edited
  assertions are the old plain-stock ones for the four kinds; list them. Mutate: drop the slab (the lipped and half-blind
  successes go red), and judge before the move (the 0.01" pair goes red).
- [ ] **Step 5: Commit.** `feat(featured-joints): the corner planner judges angle cuts, curves, profiles and bands by jointClear`

### Task 4: The store — features on a dovetailed part, both orders

**Files:**
- Modify: `src/store/store.ts`:
  - `addAngleCuts`, `updateAngleCut`, `addCurves`, `updateCurve`, `addProfiles`, `updateProfile`, `setBands`;
  - the `StoreState` types: `updateAngleCut`, `updateCurve` and `updateProfile` → `string | null`.
- Modify: `src/panels/AngleCuts.tsx`, `src/panels/Curves.tsx`, `src/panels/Profiles.tsx` (show an update refusal as each
  already shows its add refusal)
- Test: `src/store/featuredJoints.store.test.ts`, plus one case in each panel's existing `*.test.tsx`

**Interfaces:**
- Consumes: `notClear`, `dovetailJointZones`, `CLEAR_WORDS`.
- Produces: in `store.ts`, `function jointClearRefusal(doc: SloydDocument, before: Board, after: Board): string | null`.
  - It returns `dovetailMoveClear(name)` when `notClear(after, dovetailJointZones(after), doc.bandTypes)` holds an entry
    (`kind` + `id`) that `notClear(before, …)` does not; else null.
  - Task 5 extends it to finger zones. The ONE store helper; `cutZoneRefusal` and `holesZoneRefusal` stay for cuts and
    holes.

- [ ] **Step 1: Failing tests.**
  - On a half-blind dovetailed front:
    - `addProfiles` of a show-face loop → null, stored;
    - the same on the inside face → `dovetailMoveClear('Front')`, doc unchanged, no undo entry;
    - `updateProfile` moving a clear stopped profile into the zone → refused;
    - `updateProfile` of a profile ALREADY in the zone (kept overlap, made by a resize) changing only its size → allowed
      (only ADDED).
  - `setBands` on a dovetailed side's long edge → refused; on its far end's edge → allowed.
  - `addAngleCuts` with a far-end miter → allowed; a top-edge chamfer → refused.
  - Lean and tenon adds → still `dovetailRemoveFirst`.
  - **Order (G3, Review Focus 5):** for each of Task 1's cases 1, 3, 4 and 5 run on a two-part doc, feature-then-joint and
    joint-then-feature give stored documents equal after id normalisation, or both refuse naming the same part. Add the
    1e-6 inside/outside curve pair.
  - **Review Focus 2:** two linked sides, the second mirrored along J. A curve added via the first that reaches the
    second's jointed end refuses.
  - Panels: a refused `updateCurve`, `updateProfile` and `updateAngleCut` shows the sentence in the section's alert, and the
    field shows the stored value after blur.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
  - Replace the four `dovetailRemoveFirst` guards with `jointClearRefusal(doc, board, after)`, `after` the world part with
    the change applied. In `setBands`, for each id (first refusal wins).
  - `update*` return the refusal or null. The no-op guards stay first.
  - Widen `dovetailMoveClear`'s text (Global Constraints).
- [ ] **Step 4: Run, expect PASS.** Run the full store and panel suites. The edited tests are the old
  `dovetailRemoveFirst` assertions for the four kinds and the `dovetailMoveClear` text; list them. Mutate the "only ADDED"
  rule to "any" (the kept-overlap edit test goes red). `npm run build`.
- [ ] **Step 5: Commit.** `feat(featured-joints): a dovetailed part takes angle cuts, curves, profiles and bands clear of its joint`

### Task 5: Box-jointed parts gain the protection (the latent gap)

**Files:**
- Modify: `src/store/store.ts`: `jointClearRefusal` also reads `fingerJointZones` → `boxMoveClear`; `cutZoneRefusal` and
  `holesZoneRefusal` also judge finger zones; the `setLean` and `addTenon` guards gain `boxRemoveFirst`
- Modify: `src/document/boxJointText.ts` (`boxMoveClear`, `boxRemoveFirst`)
- Test: `src/store/boxJointProtection.test.ts`

**Interfaces:**
- Consumes: `fingerJointZones`, `fingerSets` (`cutIds`), `cutRunsThrough`.

- [ ] **Step 1: The probe first.** Test `a stray rabbet across a fingered end on HEAD`: box-joint two parts, then `addCut`
  plus `updateCut` to make a rabbet across the fingered end. Record `fingerSets(b).length` and `cornerJointed(b)` after. Run
  it before any change, and write the result (red or green, and what changed) in the report and as the test's comment.
  Then turn it into the refusal test.
- [ ] **Step 2: Failing tests.**
  - On a box-jointed side:
    - the stray rabbet → `boxMoveClear('Side')`;
    - a through groove along the run → allowed (`cutRunsThrough`);
    - `updateCut` on one of the set's own `cutIds` → behaves exactly as on HEAD (assert the HEAD outcome, from Step 1's
      run);
    - a hole row in the zone → `boxMoveClear`;
    - a curve, profile, angle cut or band in the zone → `boxMoveClear`; clear ones → allowed;
    - lean and tenon → `boxRemoveFirst('Side')`.
  - Stretcher and leg-socket paths that call `holesZoneRefusal` refuse a socket in a finger zone (one test).
  - Joinery is unchanged: an existing box-joint joinery test still passes untouched.
- [ ] **Step 3: Run, expect FAIL.** **Step 4: Implement** (the set's own `cutIds` are exempt in `cutZoneRefusal`'s finger
  branch). **Step 5: Run, PASS; mutate** (drop the `cutIds` exemption → the own-cut test goes red; drop `cutRunsThrough` →
  the groove test goes red). `npm run build`.
- [ ] **Step 6: Commit.** `fix(featured-joints): box-jointed ends refuse features and cuts in the finger zone, as dovetailed ones`

### Task 6: Kept overlaps — the note, and the readers on them

**Files:**
- Modify: `src/document/jointClear.ts` (add `jointOverlapNotes`)
- Modify: `src/document/dovetailText.ts`, `boxJointText.ts` (note sentences)
- Modify: `src/panels/Dovetails.tsx` (single-part section). For box joints, the note goes in the single-part Cuts section
  above its list, since `BoxJoints.tsx` has no single-part view.
- Test: `src/document/jointOverlap.test.ts`, the panels' tests

**Interfaces:**
- Produces: `export function jointOverlapNotes(b: Board, bandTypes: readonly BandType[]): { dovetails: string[]; box: string[] }`.
  It gives one line per `notClear` entry against `dovetailJointZones` / `fingerJointZones`, worded by the Global
  Constraints.

- [ ] **Step 1: Failing tests.**
  - A dovetailed side with a clear arch, resized in Properties so the arch reaches the zone: the arch is KEPT (stored
    unchanged), and the note reads `A curve reaches the dovetails at the length max end.`
  - A stretch (inv 64) carrying a profile into a zone: same.
  - A clear part has no note.
- [ ] **Step 2: The readers on a kept overlap** (spec §4.2's STOP rule). Run `expectIntersection` and Task 1's edge test on
  the resized side above, and on a lipped front whose show-face profile is made deeper than `lap` by a Properties edit of
  the front's thickness. **If either goes red, STOP and report**: no clamp, no drop, and no rule change without the user.
- [ ] **Step 3: Implement; run, PASS; mutate** (the note reading `notClear` against the wrong zones). **Step 4: Commit.**
  `feat(featured-joints): a feature a later edit brings into a joint is kept and noted`

### Task 7: The readers — checks, weight, sections, cut list, Refine

**Files:**
- Test: `src/document/featuredJoints.readers.test.ts`; check fixtures beside the existing `designCheck` dovetail fixtures
- Modify (only if a test is red): `src/document/designCheck.ts` `contactRegions`

- [ ] **Step 1: Tests.**
  - **Chest (dovetailed):** front and back tails, sides pins, each side with a centred arch foot cutout, on the floor.
    - Every check passes.
    - The sides' contacts with the floor are only the two feet: no `contactSolids` box under the arch's span (assert its
      length range).
    - The front and back are held through the dovetails' inscribed boxes.
  - **The same chest box-jointed** (planned through the store): the same assertions.
  - **Weight** of a dovetailed arched side = its `expectIntersection` volume × the material's density (inv 63).
  - **Section caps:** `sectionCaps` of the lipped thumbnail front, cut through the joint, equal the caps of the joint-only
    front intersected with the caps of the profile-only front (area, to 1e-9).
  - **Cut list:** a carcase side dovetailed at its top end and banded only on its bottom end's edge. Its row prints the
    band line and the dovetail line, and the strip length is the edge's (as a plain part's).
  - **Refine** on a project with the lipped profiled front keeps the front byte-for-byte (dovetails and profiles), and the
    model sees it as fixed (the existing kept-part assertions, `keepsExactly`).
- [ ] **Step 2: Run.** If the chest's contacts claim wood under the arch, fix `contactRegions` so the curve's waste trims
  every dovetail inscribed box too, and run again. **If the fix would change what grants support, STOP and bring it to
  the user** (an inv 39 change).
- [ ] **Step 3: Commit.** `test(featured-joints): checks, weight, section caps, cut list and Refine on jointed featured parts`

### Task 8: Rollback round trip, and the records

**Files:**
- No new file for the round trip: its result goes in `docs/versioning.md`'s notes.
- Modify: `docs/invariants.md` (61, 62 full), `CLAUDE.md` (61, 62 condensed, every PROHIBITION verbatim in both; the test
  count), `docs/module-map.md` (`jointClear.ts`, the test-only fixture), `docs/versioning.md`, `docs/follow-ups.md`
  (486/498 narrowed; new 656 through-corner, 657 plain margins, 658 editing a finger set's own cut, plus build findings
  from 659), `docs/feature-gaps.md` (the Dovetails/box joints row), the spec's `## Amended (build)` (the plan difference
  above, and every build ruling with its cost if wrong).

- [ ] **Step 1: The round trip.**
  1. `git worktree add $CLAUDE_JOB_DIR/tmp/b35 74269856`, then `npm ci` there.
  2. Export Task 1's case 2 and case 3 as a two-part project JSON from this branch.
  3. In the worktree, run a vitest file written to its `src/` (not committed) that does `migrateDocument` →
     `JSON.stringify` → `migrateDocument` → `JSON.stringify`.
  4. Assert both strings equal each other AND equal this branch's own migrated output.
  5. Record the result. Remove the worktree.
  6. **If anything is dropped, STOP**: the no-bump argument (spec §8) fails and the user decides.
- [ ] **Step 2: Records** as listed. Inv 62's "a dovetailed part refuses … every other feature's ADD" becomes the spec §10
  sentence. Inv 61 gains the box-jointed protection. Both gain: "the joint's kept wood intersects the features' kept
  wood; a feature is judged by `jointClear`, the ONE predicate". Run `npm test` (record the count) and `npm run build`.
- [ ] **Step 3: Commit.** `docs(featured-joints): invariants 61/62, records, round trip in the 35 build`

### Task 9: Browser verification (the user's Chrome, the dev server)

**Files:** Create `docs/browser-verification-featured-joints.md`.

- [ ] **Step 1:** Per the deployment rule:
  - the dev server on `localhost:5199` through the user's tunnel, Claude driving claude-in-chrome;
  - test projects LEFT in place;
  - the dev profile never cleared.
- [ ] **Step 2: Checks**, each PASS/FAIL with what was seen:
  1. a lipped front with a thumbnail on its show face, dovetailed to two sides (viewport, X-ray, a section through the
     joint);
  2. a chest with arched feet, dovetailed, then box-jointed;
  3. one refusal of each feature kind in each order, the sentence shown;
  4. the kept-overlap note after a resize;
  5. the cut list rows of 1 and 2;
  6. the Plans sheet of 2, owed to the user by eye.
- [ ] **Step 3: Commit** the record. Then the final whole-branch review, the merge (`--no-ff`), and ask the user before
  deploying.
