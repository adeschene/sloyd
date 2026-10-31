# Joint callouts on the Plans sheet: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** round tenons, dovetails and recognised box joints get lettered tags and key lines in the Plans sheet's trios, the way hole rows, angle cuts, curves and bands already do.

**Architecture:** three new `FeatureKind`s in `document/featureKeys.ts`, each with a key line and a true direction. `document/drawing.ts` tags each joint's own segments inside the one hidden-line pass. `panels/planKeys.ts` and `PlanFigure.tsx` are kind-blind and should need no change. No schema change.

**Tech Stack:** TypeScript, Vitest, React (PlansSheet), the existing `drawView` pipeline.

**Spec:** `docs/superpowers/specs/2026-10-31-sloyd-joint-callouts-design.md` (approved 2026-10-31). Base commit: the commit that adds this plan.

**Status (close-out, 2026-10-31):** executed inline (Native); all four tasks done; MERGED `c96a1985` and DEPLOYED (`index-DzHegPcG.js`).
Where the build departed from this plan (the spec's Amended (build) A1–A3, approved): dovetails are tagged by ZONE (`dovetailZone`), not by
a `dovetailOfViewCurve` id, which is not built; the shoulder test covers the RING only (A2); the Task 1 hole-row test was replaced by groove
tests after the final review (a rectangular cut's edges in a joint's zone stay the cut's); Task 3's buried tenon gained a rung-along-Z twin, and
its joint-free key-plan literal was skipped (covered by the hash-pinned drawings). Deferred minors: fu 637. Read it, and the callouts spec it extends (`2026-10-16-sloyd-feature-callouts-design.md`), before Task 1.

## Global Constraints

- Feature identities, verbatim: `<part>:tenon:<tenon id>`, `<part>:dovetail:<dovetail id>`, `<part>:box:<dim>-<end>` (e.g. `l:box:length-max`).
- Key lines, verbatim (spec §4):
  - `Round tenon <d> dia × <L> long`. `<d>` is `holeLengthText(t.diameter, units, 'diameter')` and `<L>` is `formatLength(t.length, units)`.
  - `Through dovetails, <N> <tail|tails>, 1:<s>`
  - `Half-blind dovetails, <N> <tail|tails>, 1:<s>, <lap> lap`
  - `Box joint, <N> fingers <w> wide`, plus ` (one odd finger <x>)` when the set's `oddEnd !== null`.
- A faulted tenon (`tenonFaults`) or dovetail (`dovetailFaults`) appends `FAULT_SUFFIX` (` — check the cut list`).
- Key lines carry no positions and no role words (tails/pins, finger/notch, end, edge, shoulder, from).
- A recognised finger set's numbers are only ever printed, never compared (inv 61).
- `fingerSets`, `tenonFaults` and `dovetailFaults` read the STORED part. In `partFeatures` they run before `b = geometryBoard(b)`, as `bandFeatures` does.
- Tagging never changes a segment, its order or the visible/hidden split. `drawingIdentity.test.ts` stays green unedited.
- A joint-free document's drawings, features and sheet are byte for byte as before, tags included.
- Ruling T6a stands: a mitered tenon tip's ring keeps its MITER's tag.
- Lengths only through `units/length.ts` with the document's units (inv 52). Every string is built in `featureKeys.ts` (inv 19).
- The `→ units` edge rule: `featureKeys.ts` already imports `units`. `drawing.ts`, `roundTenons.ts` and `dovetails.ts` must not gain a `units` import for this round.
- House rule: every new test is mutated and seen to fail (fu 155). The mutation each test must catch is named beside it.

## Review Focus

1. **A dovetailed corner reads as one letter.** The two parts' entries print equal strings, so they share a letter and coincident marks merge. Pinned in Task 2 (equal strings) and Task 3 (one letter per drawer corner in `planKeys`).
2. **A tenon hidden inside another part is still keyed**, on dashed lines in a side-on view. Pinned in Task 3 (the buried tenon).
3. **A box-jointed part's other features are left alone.** A hole or dado outside the finger zone keeps its own tag or none, never the box tag. Pinned in Task 1 (a hole row on a box-jointed side keeps `:hole:` tags).
4. **Metric projects.** Every key line is pinned in metric as well as imperial in Task 2.
5. **Faulted joints.** A faulted tenon or dovetail builds nothing, so it appears in `notShown` with the suffix, not as a stray tag. Pinned in Task 3.

---

### Task 1: Tag each joint's segments in `drawView`

**Files:**
- Create: `src/document/jointCalloutFixtures.ts` (TEST-ONLY; never import a test module)
- Modify: `src/document/roundTenons.ts` (two exports beside `tenonViewCurves` / `onTenonSurface`)
- Modify: `src/document/dovetails.ts` (one export beside `dovetailViewCurves`)
- Modify: `src/document/drawing.ts` (`tenonUntagged`/`tenonEdgeTag` region ~249–276, `partSegments` ~278–315, the segment list ~406–419)
- Modify: `src/document/featureKeys.ts` (the `FeatureKind` type ONLY)
- Test: `src/document/drawing.test.ts` (REWRITE the describe at ~765, *"a round tenon adds no tags…"*; spec §5 supersedes round tenons spec §8)
- Create test: `src/document/drawingJoints.test.ts`

**Interfaces:**
- Produces, in `roundTenons.ts`:
  - `tenonOfViewCurve(id: string): string | null`. It returns the tenon id of a `tenon/<id>/a|b` view curve, else null. This is the ONE reader of that id format.
  - `tenonHolding(b: Board, p: readonly number[], q: readonly number[]): RoundTenon | null`. It returns the BUILT tenon whose round surface holds both board-local ends, else null. Same test as `onTenonSurface`, per tenon. `onTenonSurface` may be re-expressed through it.
- Produces, in `dovetails.ts`: `dovetailOfViewCurve(id: string): string | null`. It returns the dovetail id of a `dovetail/<id>/<k>` view curve, else null. This is the ONE reader of that format.
- Produces, in `jointCalloutFixtures.ts`:
  - `dovetailedDrawer(opts?: Partial<DovetailOptions>): SloydDocument`. It is the dovetails planner fixture's butt drawer (`dovetailPlan.test.ts` `drawerParts`, defaults h 6, tS 0.5, tFB 0.75, inside 12 × 16, ids `f b l r`) run through `dovetailPlan` + `applyDovetails` with `{ slope: 8, count: 3, swap: false, ...opts }`. It throws on a refusal.
  - `boxJointedDrawer(h?: number): SloydDocument`. It is the box-joint planner fixture's butt drawer (`boxJoints.test.ts` `drawerParts('butt', { h })`, t 0.5, default h 4) run through `boxJointPlan` + `applyBoxJoints` with `{ width: 0.5, swap: false }`. It throws on a refusal.
  - `tenonedLeg(o?: { mitered?: boolean; diameter?: number }): Board`. It is the drawing.test leg: id `L`, upright 2 × 2 × 20 at the origin, tenon `{ id: 't', end: 'max', diameter: 1, length: 3 }`. With `mitered`, both ends carry the existing test's `miter('min')`/`miter('max')`.
- Produces, in `featureKeys.ts`: `FeatureKind = 'hole' | 'angle' | 'curve' | 'band' | 'tenon' | 'dovetail' | 'box'`. This task owns the widening; `featureTag` is then called with the new kinds, cast-free.

- [ ] **Step 1: Write the fixtures module.** Copy the two drawer builders without editing the originals (no existing test is edited for a fixture). Add the module's name to the test-only list in `docs/module-map.md` in this task's commit.

- [ ] **Step 2: Rewrite the tenon describe in `drawing.test.ts` as failing tests.** Keep the miter helper, `plain`, `leg`, `onTipPlane` and the hash test (`'a tenon-free scene is byte for byte master's, TAGS INCLUDED'`) exactly as they are. The hash test must pass unchanged at every step of this round. Replace the other four tests with:
  - `'%s: no curve tag; the tip ring takes the tip miter's tag; the foot miter keeps its own'` (4 views): unchanged body, plus `expect(all(d).some((s) => s.feature === 'L:tenon:t')).toBe(true)`.
  - `'front: the tip ring (in the miter plane) is the miter's; every other tenon segment, silhouettes included, is the tenon's'`: same `segs`/`ring` split. `ring` is all `'L:angle:mmax'`, and every `rest` segment has `feature === 'L:tenon:t'`. *Mutant:* let the tenon tag win over `tenonEdgeTag`. The ring assertion fails.
  - `'%s: the shoulder ring is the tenon's'` (front, side): every `at(16.5)` segment is `'L:tenon:t'`.
  - `'%s: a SQUARE tip's ring is the tenon's'` (4 views): every segment's feature is in `[undefined, 'L:angle:mmin', 'L:tenon:t']`. In front/side, every `above(17)` segment is `'L:tenon:t'`.

- [ ] **Step 3: Write `drawingJoints.test.ts`, failing.**
  - `'a dovetailed drawer: every dovetail view-curve edge carries its dovetail's tag, none a curve tag'`. For FRONT, SIDE, TOP and ISO of `worldParts(dovetailedDrawer())`:
    - no segment's feature matches `/:curve:dovetail\//`;
    - for each part id in `f b l r`, and each of that part's stored dovetail ids `D` (`dovetailsOf`), at least one segment in some view has feature `` `${id}:dovetail:${D}` ``.
    - *Mutant:* drop the dovetail branch. The curve tag reappears.
  - Same test with `{ joint: 'half-blind', lap: 0.25 }`.
  - `'a box-jointed drawer: the in-zone edges carry the set's tag, a long edge crossing the zone none'`. In FRONT, take side `l`'s `fingerSets` (read off the stored world part) and its zone's projected x/y range (the slab's corners through `toWorld`, then `FRONT`'s projection):
    - every segment tagged `` `l:box:${dim}-${end}` `` lies inside that range within 1e-9, and there is at least one;
    - at least one segment of part `l` with an endpoint outside every zone has no `feature` key.
    - *Mutant:* tag every edge of a part with a set. The second assertion fails.
  - `'a hole row on a box-jointed side keeps its hole tags'`. Add `{ id: 'r1', ...defaultShelfPinRow(l) }` to side `l` of `boxJointedDrawer(6)`. In SIDE, some segment has feature `'l:hole:r1'` and none of those segments is retagged `:box:`.
  - The joint-free guarantee is the existing hash test, kept unedited. Do not duplicate it.

- [ ] **Step 4: Run both files; they fail.**
  Run: `npx vitest run src/document/drawing.test.ts src/document/drawingJoints.test.ts`
  Expected: the new/rewritten tests FAIL. The hash test PASSES.

- [ ] **Step 5: Implement the three exports and the tagging in `drawing.ts`.**
  - Shaped path (`curveDrawEdges`), per edge, in this order:
    1. `tenonEdgeTag` (T6a) when `tenonUntagged` holds;
    2. otherwise, when `tenonUntagged` holds, the tag of `tenonHolding(b, e.p, e.q)`;
    3. otherwise, when `e.curve` has a `dovetailOfViewCurve` hit, `` `${b.id}:dovetail:${id}` ``;
    4. otherwise today's curve → angle → band chain;
    5. then box (below).
  - Silhouettes: a curve id with a `tenonOfViewCurve` hit takes that tenon's tag, one with a `dovetailOfViewCurve` hit takes the dovetail's, and others stay as today. The `views` set and its strip go away.
  - Box: compute `fingerSets` once per part on the STORED board, before `partSegments`' `geometryBoard` reassignment. An edge with NO tag from the chain above whose two board-local ends both lie in one set's zone takes that set's tag. The zone is `dim ∈ [end === 'max' ? b[dim] − depth : 0, end === 'max' ? b[dim] : depth]` within `DRAW_EPS`, with any other coordinates. Apply it on both the box path and the shaped path. A part with no set skips this step, and a part with no stored `cuts` skips `fingerSets` altogether, so a plain cabinet's cost is unchanged. The perf guards run in Task 3's `npm test`.
  - Update `tenonUntagged`'s doc comment: it now marks "the tenon's own edges", and the spec §5 reference replaces "adds no tags".

- [ ] **Step 6: Run both files, then the drawing family; all pass.**
  Run: `npx vitest run src/document/drawing src/document/curveDrawing.test.ts src/document/holeDrawing.test.ts src/document/sweepDrawing.test.ts src/document/profileDrawing.test.ts`
  Expected: PASS, with `drawingIdentity.test.ts` among them, unedited.

- [ ] **Step 7: Mutate each named mutant and confirm its test fails; restore.**

- [ ] **Step 8: Commit.**
  ```bash
  git add src/document/jointCalloutFixtures.ts src/document/roundTenons.ts src/document/dovetails.ts src/document/drawing.ts src/document/featureKeys.ts src/document/drawing.test.ts src/document/drawingJoints.test.ts docs/module-map.md
  git commit -m "feat: drawView tags round tenons, dovetails and box joints as their own features (joint callouts §5)"
  ```

### Task 2: The joints' key lines and true directions

**Files:**
- Modify: `src/document/featureKeys.ts`
- Test: `src/document/featureKeys.test.ts` (new describe at the end; no existing test edited)

**Interfaces:**
- Consumes: Task 1's fixtures, plus `tenonFaults`, `builtTenons` (`roundTenons.ts`), `dovetailFaults`, `dovetailsOf`, `tailWord`, `slopeText`, `fingerSets`, `holeLengthText`.
- Consumes: Task 1's widened `FeatureKind`.
- Produces: `partFeatures` emits, after the curve entries and before bands, in this order:
  1. one entry per stored tenon (order of `b.tenons`);
  2. one per stored dovetail (`dovetailsOf` order);
  3. one per finger set (`fingerSets` order).
  Each entry has `tags: [key]`. The true directions are:
  - tenon: `trueAxis: null`, `trueNormal: axisOf(stored b, 'length')`;
  - tails dovetail and box: `trueAxis: axisOf(b, 'thickness')`, `trueNormal: null`;
  - pins dovetail: `trueAxis: axisOf(b, d.dim)`.

- [ ] **Step 1: Write the failing tests** (`MM` is the file's own metric units).
  - `'round tenon key lines (joint callouts §4)'`. `texts(tenonedLeg())` contains `'Round tenon 1" dia × 3" long'`, and in `MM` it contains `'Round tenon 25.4 mm dia × 76 mm long'`.
  - `'a faulted tenon keys with the suffix'`. Use the leg with `diameter: 3`, which is wider than the 2" leg, so the tenon is faulted. Assert the faults are non-empty first, so the test fails for the right reason. The tenon entry's text ends `FAULT_SUFFIX`.
  - `'dovetail key lines; a corner's two parts print one string'`. For `dovetailedDrawer()`, every dovetail entry's text on parts `f b l r` is `'Through dovetails, 3 tails, 1:8'`. For `{ joint: 'half-blind', lap: 0.25 }` it is `'Half-blind dovetails, 3 tails, 1:8, 1/4" lap'`, and in `MM` `'Half-blind dovetails, 3 tails, 1:8, 6 mm lap'`. Use `count: 1` once for the singular `1 tail`. *Mutant:* append the role. The equality fails.
  - `'a faulted dovetail keys with the suffix'`. In `dovetailedDrawer()`, set part `f`'s first stored dovetail to `count: 100` (too many tails for a 6" joint: the `narrow` fault). Assert `dovetailFaults` is non-empty, then check that entry's text ends `FAULT_SUFFIX`.
  - `'box joint key lines'`. `boxJointedDrawer(4)` gives `'Box joint, 8 fingers 1/2" wide'` on every set of every part, and `boxJointedDrawer(4.25)` gives `'Box joint, 9 fingers 1/2" wide (one odd finger 1/4")'`. These values were checked against `fingerLayout(4, 0.5)` → 8 × 0.5 and `fingerLayout(4.25, 0.5)` → 9, odd 0.25. *Mutant:* always print the parenthesis. The 8-finger line fails.
  - `'joint keys: identities, order, true directions'`:
    - the tenon key is `'L:tenon:t'` with `trueNormal` deep-close to `[0, 1, 0]` (an upright leg's length is Y) and `trueAxis` null;
    - on `f` the box keys are `` `f:box:${dim}-${end}` `` in `fingerSets` order;
    - a tails dovetail's `trueAxis` is the part's thickness world axis and a pins dovetail's is its `dim` world axis.
  - `'no key line names a position or a role'`. Over every joint text above, none matches `/\b(end|edge|shoulder|from|tails? on|pins on|finger at|notch)\b/`. Note that `tails` as the count word is allowed.
  - `'a joint-free part's features are unchanged'`. Deep-equal `partFeatures` for the existing file's `side`, the `ARCH` apron and `squareStoolLegs()[0]` before/after. The expected values are literals captured at this round's base commit (as Task 3's joint-free test does).

- [ ] **Step 2: Run; they fail.**
  Run: `npx vitest run src/document/featureKeys.test.ts`
  Expected: the new tests FAIL. Existing ones PASS.

- [ ] **Step 3: Implement.** Add three helpers beside `bandFeatures`, one per kind, each taking the STORED board and `units` and returning `PartFeature[]`. Call them at the top of `partFeatures` with `bandFeatures`, before the `geometryBoard` reassignment, and push them in the order above.

- [ ] **Step 4: Run featureKeys, planKeys and PlansSheet.**
  Run: `npx vitest run src/document/featureKeys.test.ts src/panels/planKeys.test.ts src/panels/PlansSheet.test.tsx`
  Expected: featureKeys passes. `planKeys.test.ts`'s *"a tenoned leg with a mitered tip … the tenon has no key"* FAILS, as intended (spec §1 supersedes it). Rewrite that test now:
  - the keys are `['L:angle:mmin', 'L:angle:mmax', 'L:tenon:t']`;
  - every feature still has a chosen view;
  - `notShown` is still `[]`.
  Rerun and all three files pass.

- [ ] **Step 5: Mutate each named mutant; restore.**

- [ ] **Step 6: Commit.**
  ```bash
  git add src/document/featureKeys.ts src/document/featureKeys.test.ts src/panels/planKeys.test.ts
  git commit -m "feat: key lines and true directions for round tenons, dovetails and box joints (joint callouts §4, §6)"
  ```

### Task 3: The sheet: one letter per corner, hidden tenons, faulted joints

**Files:**
- Test: `src/panels/planKeys.test.ts` (new describe), `src/panels/PlansSheet.test.tsx` (new describe)
- Modify: `src/panels/planKeys.ts` / `PlanFigure.tsx` ONLY if a test exposes a kind-specific branch. Report it before widening it (spec §7).

**Interfaces:**
- Consumes: Task 1's fixtures and tags, Task 2's features, `trioDrawings`, `planKeys`, `chooseView`, the file's `views` helper.

- [ ] **Step 1: Write the failing-or-pinning tests.**
  - `planKeys.test`: `'a dovetailed drawer keys one letter for its dovetails'`. Use the drawer's world parts through `trioDrawings` and `planKeys`. Every dovetail feature's mark letter is the same single letter, and there are at most 4 placed dovetail tags after merging, one per corner. *Mutant:* make the key line role-dependent. Two letters appear.
  - Same test for `boxJointedDrawer()`: one letter for every box feature.
  - `'a tenon buried in a seat is keyed on hidden lines, in FRONT'`. Build it by hand:
    - `leg = tenonedLeg()` (tenon y 17–20);
    - `seat = createBoard({ id: 'S', name: 'Seat', length: 14, width: 14, thickness: 4, posture: 'flat', position: [-6, 17, -6] })` (top at y 21, so the tenon is hidden in EVERY view, the tip included).

    No socket hole: `socketRow` needs a leaning leg and bores through, and a hole row keying separately is already pinned by the callouts round.

    Assertions:
    - the seat really covers the tenon: no VISIBLE segment in any trio view carries `'L:tenon:t'`;
    - `'L:tenon:t'`'s chosen view is exactly FRONT (callouts §2.3 step 3: true and hidden, ties Front first);
    - its mark's anchor is an endpoint of a hidden segment.

    *Mutant:* set the tenon's `trueNormal` to null. There is then no true view, so it lands in `notShown` and the test fails.
  - `'a faulted tenon is listed as not shown, with the suffix'`. Use `tenonedLeg({ diameter: 3 })`: `planKeys(...).notShown` (a `string[]` of key-line texts, `planKeys.ts:80`) contains `'Round tenon 3" dia × 3" long — check the cut list'`.
  - `'a joint-free trio's key plan is unchanged'`. Deep-equal the key plan of `topCorners` and a shelf-pin side against a literal captured at this round's base commit. Use `git worktree add $CLAUDE_JOB_DIR/tmp/base <base>`, run the same expression there, and paste the JSON in. Remove the worktree afterwards.
  - `PlansSheet.test`: `'a dovetailed drawer keys its dovetails under its trio'`. With `replaceDocument(dovetailedDrawer())`, the `Drawer` section's key list contains exactly one line starting with a letter and `' Through dovetails, 3 tails, 1:8'`. The exploded view has no `.plans-key-mark`.

- [ ] **Step 2: Run.**
  Run: `npx vitest run src/panels/planKeys.test.ts src/panels/PlansSheet.test.tsx`
  Expected: PASS. Each test was written to the behaviour Tasks 1–2 built, so mutate each named mutant and see it fail. A test that passes before its mutant is applied and still passes after is rewritten.

- [ ] **Step 3: Full gate.**
  Run: `npm test` (expect 11215 + the new tests, 2 todo; re-run quiet if a timing guard trips) and `npm run build` (the typecheck gate).
  Expected: both clean.

- [ ] **Step 4: Commit.**
  ```bash
  git add src/panels/planKeys.test.ts src/panels/PlansSheet.test.tsx
  git commit -m "test: joint callouts on the sheet — one letter per corner, hidden tenons, faulted joints (joint callouts §9)"
  ```

### Task 4: Docs, the live pass, close-out

**Files:**
- Modify: `docs/module-map.md` (the `featureKeys.ts` and `drawing.ts` entries, and the feature-callouts per-file rule: joints are tagged too, T6a kept)
- Modify: `docs/invariants.md`. Two passages say the opposite of this round, so rewrite both in full:
  - inv 58 (~line 1484): "only the segments that are the tenon's alone (the sides, silhouettes, the shoulder ring) carry no feature tag … No Plans feature callout for a tenon (fu 457)" becomes: they carry the tenon's tag `<part>:tenon:<id>`, the mitered tip KEEPS the miter's (T6a), and the tenon is keyed on the Plans sheet (joint callouts spec).
  - inv 62 (~line 1849): "the drawings tag no dovetail segment as a curve" becomes: every dovetail view-curve segment carries `<part>:dovetail:<id>` (`dovetailOfViewCurve`), never a curve tag. Add that a recognised finger set's in-zone edges carry `<part>:box:<dim>-<end>` to inv 61's full text.
  - CLAUDE.md's condensed invs 58, 61 and 62 say nothing about tags, so they stay as they are. Re-read them to confirm.
- Modify: `CLAUDE.md` (the test count under Commands)
- Modify: `docs/follow-ups.md` (457 and 502: a dated `**Status:**` line; residue as 637+)
- Create: `docs/browser-verification-joint-callouts.md`

- [ ] **Step 1: Update the docs above and commit them.** This lands before the live pass so the record exists if the session drops.

- [ ] **Step 2: Live pass on the dev server** (the deployment rule: the user's Chrome over the tunnel, `localhost:5199`, claude-in-chrome; leave test projects in place; no paid runs). Build and print-preview the Plans sheet for:
  1. a through-dovetailed drawer;
  2. a half-blind one;
  3. a box-jointed tray;
  4. a stool after Bore leg sockets;
  5. a joint-free project, to confirm it is unchanged.
  Take screenshots of tag crowding at corners for the user's eye. Record each check PASS/FAIL in the verification doc.

- [ ] **Step 3: Commit the verification record.** Report to the user with the by-eye items, then stop. The merge to master and the deploy are the user's call per round.
