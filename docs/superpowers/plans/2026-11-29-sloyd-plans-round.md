# Plans round (fu 869, 638, 870) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every reader that prints a box joint prints the corner's reading (fu 869), a box-jointed corner gets one tag (fu 638), and every drawn dovetail socket corner is a snap point (fu 870).

**Architecture:** One new world pairing, `fingerCorners(boards)` in `boxJoints.ts`, chooses for each paired end between the part's OWN two readings (pass 1, or the new `peeledSetAt`). A document-level lookup (`fingerCornerKeys.ts`, shaped like `slotJointKeys.ts`) hands the printed set to the Plans key, the drawing's tag zones, the cut list and the part diagrams. The same pairing gives `planKeys` a corner key to merge by. Snap points widen through one socket-outline helper shared with `dovetailViewCurves`.

**Tech Stack:** TypeScript, Vitest 5, React 19 (the Plans sheet only).

**Spec:** read each before its tasks:
- `docs/superpowers/specs/2026-11-01-sloyd-uneven-corners-design.md`, block *Amended 2026-11-29* (PR-1 to PR-7): Tasks 1 to 5.
- `docs/superpowers/specs/2026-10-31-sloyd-joint-callouts-design.md`, block *Amended 2026-11-29* (JC-1 to JC-5): Task 6.
- `docs/superpowers/specs/2026-10-27-sloyd-dovetails-design.md`, block *Amended 2026-11-29* (DC-1 to DC-3): Task 7.

All three blocks were approved by the user 2026-11-29, with decision 1 (a) and decision 2 (a).

## Global Constraints

- No schema change. `CURRENT_VERSION` stays 44. Nothing new is stored.
- **Byte for byte, fu 869 (Tasks 1–5):** every reading printed today is printed exactly as before, except an uneven corner whose plain end is finger-shaped. Every even corner, drawer B (front 1" taller), dovetails, tenons and slot joints are unchanged.
- **Byte for byte, fu 638 (Task 6):** every sheet with no paired box corner keys exactly as before. Every box-jointed corner changes on purpose: one tag, counted once (decision 2 (a)).
- `fingerSetAt` and `fingerSets` keep their exact behaviour. Every presence-only caller is untouched: `cornerJointed`, `fingerClaim`, `recipes.ts`, Refine, Repair, `camJoint.ts`, dovetails' `featureOf`, `stretchPart`, `jointOverlap.ts`, the store.
- **The partner never supplies a number.** A printed set is always one of that part's own two readings (PR-1).
- All tolerances are 1e-9 (`EPS`, `tolerance.ts`). The corner test is the planner's own (`TOUCH`). Phase is compared through `endFacing`, never by subtracting world positions (inv 44).
- **Layer order (`src/layers.test.ts`):** `document` never imports `panels`. The new `fingerCornerKeys.ts` lives in `document` and does not import `units` (it makes no string; CLAUDE.md's `→ units` rule).
- **New exports:** every new export needs a production importer. `src/exports.allow.json` only shrinks.
- **No new copy.** Paired lines reuse `fingerSetLine`'s existing span form (`… over the width from 0" to 5-1/4" (plain wood beyond)`).
- **Gates:** `npm run build` (typecheck, eslint hooks) and `npm test`, both green before each commit. Re-run timing guards quiet if one flakes.
- **Git:** branch `plans-round`, committed task by task. Merge locally with `--no-ff` once the user approves. No PR. Stage explicit paths and never `git stash` (memory).

## Review Focus

1. **A mirrored copy of a drawer definition** (an instance with `mirrored`): its paired reading and corner key must match the unmirrored copy part-locally (PR-4 copy rule), so the stored part prints the paired line. Test in Task 3.
2. **A metric drawer** (whole-mm grid, `k / 25.4` stored): pairing must confirm at 1e-9 on metric numbers. Test in Task 2.
3. **A front taller both above and below the sides:** both plain ends are peeled, and the span sits in the middle of the front's J. Test in Task 2.
4. **Two identical drawers stacked so they touch** (one's bottom on the other's top): no part pairs across drawers, and no tag merges across drawers. Tests in Task 2 (pairing) and Task 6 (tags).
5. **A drawer definition placed twice, read in the piece trio and in the assembly trio:** each drawer gets its own four corner tags in the piece trio, and the assembly trio keys its own four. Test in Task 6.

---

### Task 1: `peeledSetAt`, a part's second reading

**Files:**
- Modify: `src/document/boxJoints.ts` (beside `fingerSetAt`, ~line 162)
- Test: `src/document/boxJoints.uneven.test.ts`

**Interfaces:**
- Produces: `export function peeledSetAt(board: Board, dim: Dimension, end: CutFrom): FingerSet | null`.

- [ ] **Step 1: Write the failing tests** in a `describe('peeledSetAt (fu 869, PR-1)')` on `unevenBoxDrawer({ below: 0, above: 0.5 })` (drawer D) after `applyBoxJoints`:
  - Front `f`, at both its jointed ends: `layout` `{ count: 7, width: 0.75, odd: 0.75, length: 5.25 }`, `span` `[0, 5.25]`, `cutIds` equal to `fingerSetAt`'s.
  - Sides `l`, `r`: `count: 5`, `span` `[0.75, 4.5]` (the misreading Task 2 must reject).
  - Drawer B (`{ below: 0, above: 1 }`): the front's `peeledSetAt` deep-equals its `fingerSetAt`.
  - A plain board, or a set with no wood end segment: `null`.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/document/boxJoints.uneven.test.ts -t peeledSetAt`: FAIL, `peeledSetAt` is not exported.
- [ ] **Step 3: Implement.** Factor `fingerSetAt`'s segment building into a private `segmentsAt(board, dim, end)`, returning `{ segs, depth, cutIds, H } | null`. `fingerSetAt` calls it and keeps its body otherwise byte for byte. `peeledSetAt` runs pass 2's peel on the same segments unconditionally, with the same rule: notches at both ends of the rest, a `span` recorded, null when nothing was peeled.
- [ ] **Step 4: Check the regressions.** Run `npx vitest run src/document/boxJoints*.test.ts`: PASS, the existing 128-case family unchanged.
- [ ] **Step 5: Mutate.** Have `peeledSetAt` return pass 1 when it reads. D's front test goes red. Revert.
- [ ] **Step 6: Commit** `feat(fu 869): peeledSetAt, a part's own second reading (PR-1)`.

### Task 2: `fingerCorners`, the ONE box-joint corner pairing

**Files:**
- Modify: `src/document/cornerPlan.ts`: export `candidate` as `cornerCandidate`, with the kind parameter optional (no lips when absent). `planCorners` calls it unchanged.
- Modify: `src/document/boxJoints.ts`
- Test: `src/document/boxJoints.corners.test.ts` (new)

**Interfaces:**
- Consumes: `peeledSetAt` (Task 1), `fingerSetAt`, `cornerCandidate(a: Board, b: Board, kind?: JointKind<unknown, string>): Corner | null`.
- Produces:
  ```ts
  export interface FingerCornerEnd { part: number; dim: Dimension; end: CutFrom; set: FingerSet; peeled: boolean }
  export interface FingerCorner { ends: [FingerCornerEnd, FingerCornerEnd]; key: string }
  export function fingerCorners(boards: readonly Board[]): FingerCorner[]
  ```
  `part` is the index into `boards`, and `ends[0].part < ends[1].part`. `key` is `` `${i}:${dimI}-${endI}|${j}:${dimJ}-${endJ}` `` with the lower index first.

- [ ] **Step 1: Write the failing tests**, on `flatDocument(applyBoxJoints(...)).boards`:
  - Drawer D: four corners. At the two front corners the front is `peeled: true` with `count: 7` and the side is `peeled: false` with `count: 7`. The back corners are both `peeled: false`.
  - Drawer B and an even drawer (`drawerParts('box')`, as `boxJoints.test.ts` builds it): every end `peeled: false`, and its `set` deep-equals `fingerSetAt`'s.
  - **Review Focus 3:** `unevenBoxDrawer({ below: 0.5, above: 0.5 })` with a width where both plain ends are finger-shaped (choose `w` with `branchOf` giving `'pass 1'`). The front is paired with `peeled: true` and its span is in the middle.
  - **Review Focus 2:** a metric `unevenBoxDrawer({ units: METRIC, … })` with a finger-shaped plain end. It pairs, with the front peeled.
  - **Review Focus 4:** two drawer D copies stacked and touching on Y. Exactly eight corners, none with parts from different drawers.
  - **No pairing:**
    - Two touching parts with hand-cut notches of equal width but the same phase.
    - A depth that differs from the partner's thickness by 1/16".
    - A lone part.
    - An end that confirms with two partners.
  - Each of those yields no corner at that end.
- [ ] **Step 2: Run them and see them fail.** Run `npx vitest run src/document/boxJoints.corners.test.ts`: FAIL.
- [ ] **Step 3: Implement `fingerCorners`.**
  1. For each pair `i < j`, call `cornerCandidate(boards[i], boards[j])`. Each `CornerEnd`'s `k` and `side` name its run dimension and end (`endFacing`).
  2. Read both parts' two readings at those ends.
  3. Try the choices in this order: (pass 1, pass 1); then (peeled, pass 1) and (pass 1, peeled), which must not both confirm; never (peeled, peeled).
  4. **Confirm** means all of these:
     - equal `count`, `width` and `odd` (`EPS`);
     - each `depth` within `EPS` of the other part's `thickness`;
     - world J spans equal (`EPS`), from each set's `span`, or the whole J, placed through the part's position on J;
     - opposite phase: at the shared world J min, one part has a finger and the other a notch. Read it with `endFacing` and `fingerAtMin`, not by comparing positions segment by segment.
  5. Drop every end that ends up in more than one corner.
- [ ] **Step 4: Run them and see them pass.** Then run `npx vitest run src/document/` (the planner's suites are unchanged by the export).
- [ ] **Step 5: Mutate, each red, then revert:**
  - Allow (peeled, peeled), or put peeled first: D's sides print 5.
  - Drop the depth test: the 1/16" fixture pairs.
  - Drop the phase test: the same-phase fixture pairs.
  - Drop the more-than-one-partner rule: the two-partner fixture pairs.
- [ ] **Step 6: Commit** `feat(fu 869): fingerCorners, the ONE box-joint corner pairing (PR-2)`.

### Task 3: The document lookup and PR-4's copy rule

**Files:**
- Create: `src/document/fingerCornerKeys.ts` (modelled on `slotJointKeys.ts`: a `WeakMap` cache per document, `storedGroup`)
- Test: `src/document/fingerCornerKeys.test.ts`

**Interfaces:**
- Consumes: `fingerCorners` (Task 2), `flatDocument`, `storedGroup`.
- Produces:
  ```ts
  export type FingerSetOf = (partId: string, dim: Dimension, end: CutFrom) => FingerSet | undefined;
  export function planFingerSets(doc: SloydDocument, container: (Container & { id: string }) | null): FingerSetOf;
  export function printedFingerSets(boards: readonly Board[]): (FingerSet[] | null)[];
  ```
  - `planFingerSets`: a stored part's printed set at `(dim, end)`, when EVERY world copy of it is paired there to the same reading. The reading is compared part-locally by `layout`, `span` and `cutIds` (sorted). Otherwise `undefined`, meaning the caller prints `fingerSets`.
  - `printedFingerSets`: index-aligned with `boards`. Per board, its sets in `fingerSets` order with each paired end replaced by its paired set, or `null` when no end of that board is paired.

- [ ] **Step 1: Write the failing tests:**
  - Drawer D: `planFingerSets(doc, null)('f', 'length', 'min')` has `count` 7 and the span.
  - An even drawer gives `undefined` everywhere: paired, but the same as `fingerSets`, so the caller's output is byte-identical either way. Assert the readers' output in Task 4, not here.
  - **Review Focus 1:** drawer D as a definition placed twice, one instance `mirrored`. The front prints the paired set.
  - The copy rule: the same definition placed twice, where the second instance's sides are deleted, so that copy is unpaired. The front's lookup is `undefined`.
  - `printedFingerSets` on D's flat boards: the front's entry has count 7, and the sides' entries are `null`, since their pass 1 already prints.
- [ ] **Step 2: Run, then implement, then pass.** Run `npx vitest run src/document/fingerCornerKeys.test.ts`.
- [ ] **Step 3: Mutate.** Drop the every-copy check: the deleted-sides fixture goes red. Revert.
- [ ] **Step 4: Commit** `feat(fu 869): the printed-set lookup, every copy agreeing (PR-4)`.

### Task 4: The Plans key and the drawing's tag zones print the corner

**Files:**
- Modify: `src/document/featureKeys.ts` (`partFeatures`, `jointFeatures`)
- Modify: `src/document/drawing.ts` (`drawView` opts, `jointZones`)
- Modify: `src/panels/PlanFigure.tsx` (`PlanTrio` prop `fingerSetOf`, `trioDrawings`)
- Modify: `src/panels/PlansSheet.tsx` (memo `planFingerSets(doc, null)` and one per assembly, as `pieceSlotJoints` and `assemblySlotJoints`)
- Test: `src/document/featureKeys.test.ts`, `src/document/drawing.test.ts` (or the joint callouts drawing suite), `src/panels/PlanFigure.test.tsx`

**Interfaces:**
- Consumes: `FingerSetOf`, `planFingerSets` (Task 3).
- Produces:
  - `partFeatures(b, units, bandTypes?, relationOf?, slotJointOf?, fingerSetOf?: (dim: Dimension, end: CutFrom) => FingerSet | undefined)`.
  - `drawView(parts, view, offsets?, opts: { …; fingerSetOf?: FingerSetOf })`.
  - `PlanTrio` prop `fingerSetOf?: FingerSetOf`.
  - `trioDrawings(parts, bandTypes, fingerSetOf?)`, cached by `fingerSetOf` as a third `WeakMap` level (functions are stable per document).

- [ ] **Step 1: Write the failing tests:**
  - Drawer D: `partFeatures` with the lookup prints `Box joint, 7 fingers 3/4" wide` for `f`, `l`, `r` and `b`.
  - D's front: every edge of its drawing in `y > 5.25` (world) carries no `:box:` tag. Its edges below do.
  - The even drawer and drawer B: `partFeatures` and `drawView` give the same output, deep-equal with and without the lookup.
  - `PlanFigure.test.tsx`: D's sheet renders ONE key line `A Box joint, 7 fingers 3/4" wide` (the count is Task 6's).
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** In each reader, use `fingerSetOf?.(set.dim, set.end) ?? set` in place of the `fingerSets` set. The tag zone is `fingerSetZone(b, printed)`. Wire the lookup through `PlansSheet` → `PlanTrio` → `partFeatures` and `trioDrawings`.
- [ ] **Step 4: Run them, plus `npx vitest run src/panels src/document/featureKeys* src/document/drawing*`.** PASS.
- [ ] **Step 5: Mutate.** Drop the lookup in `jointZones` only: the `y > 5.25` test goes red. Revert.
- [ ] **Step 6: Commit** `feat(fu 869): the Plans key and tag zones print the corner's reading (PR-3)`.

### Task 5: The cut list and part diagrams, with decision 1 (a)

**Files:**
- Modify: `src/document/cutlist.ts` (`buildCutList`, `setupLines`)
- Modify: `src/document/diagram.ts` (`buildDiagrams`)
- Test: `src/document/cutlist.boxJoints.test.ts` (or the existing box-joint cut-list suite)

**Interfaces:**
- Consumes: `printedFingerSets` (Task 3).
- Produces:
  - `setupLines(board, units, types, vertical, printed?: FingerSet[] | null)`.
  - `buildDiagrams(board, units, bandTypes?, printed?: FingerSet[] | null)`.
  - When `printed` is non-null, those sets replace `fingerSets(board)` for words. Claiming still uses `fingerSets`' `cutIds`, which are identical.

- [ ] **Step 1: Write the failing tests:**
  - Drawer D's cut list: the front's row reads `Box joint — 7 fingers 3/4" wide, …, over the width from 0" to 5-1/4" (plain wood beyond)…`, and its diagram note is the same line.
  - Two D drawers at different heights: one row for both fronts, identical lines.
  - **Decision 1 (a):** a D front plus a free-standing twin with identical cuts and no partner share ONE row, and that row prints today's 8-finger line.
  - The even drawer and drawer B: `buildCutList` deep-equals its output before the change. Capture it from `master` in the test as a literal, or compare against a run with `printed` forced null.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** In `buildCutList`:
  1. `const printed = printedFingerSets(doc.boards)`.
  2. Per row key (as `seenWords` does for vertical words), the set of JSON-serialised `printed[i]` values.
  3. A row passes `printed[i]` only when that set has one member and it is non-null; otherwise `null`.
  4. Rows and their keys are untouched.
- [ ] **Step 4: Run them, plus `npx vitest run src/document/cutlist*`.** PASS.
- [ ] **Step 5: Mutate.** Pass `printed[i]` unconditionally: the decision 1 (a) twin test goes red. Revert.
- [ ] **Step 6: Commit** `feat(fu 869): the cut list and diagrams print the corner's reading; a mixed row keeps today's line (PR-3, PR-4 (a))`.

### Task 6: One tag per box-joint corner (fu 638)

**Files:**
- Modify: `src/document/featureKeys.ts`: `PartFeature` gains `corner?: string`, set only on a paired box feature.
- Modify: `src/panels/planKeys.ts`: group by corner, view, anchor, count.
- Modify: `src/panels/PlanFigure.tsx`: corner keys from `fingerCorners(parts)` (the TRIO's own parts, so drawers placed twice never share a key).
- Test: `src/panels/planKeys.test.ts`, `src/panels/PlanFigure.test.tsx`

**Interfaces:**
- Consumes: `fingerCorners` (Task 2), `partFeatures`' `fingerSetOf` (Task 4).
- Produces:
  - `partFeatures(…, fingerSetOf?, cornerOf?: (dim: Dimension, end: CutFrom) => string | undefined)`, where `corner` is the trio-local `FingerCorner.key`.
  - In `planKeys`, an exported `chooseCornerView(fs: readonly PartFeature[], views: readonly KeyView[])` with `chooseView`'s four steps:
    - "true" when ANY feature is true;
    - "has" when ANY feature owns a segment.

- [ ] **Step 1: Write the failing tests (JC-1 to JC-5):**
  - An even four-corner box drawer: exactly four `A` tags and the line `A Box joint, … (4×)`.
  - Each corner's tag is in the Front view (index 1), and each tag centre lies outside the two parts' combined projected box.
  - Drawer D: four tags and one line, once Task 4 is in.
  - **Review Focus 4 and 5:** two drawers placed from one definition, stacked and touching. Eight tags in the piece trio, four per drawer. The assembly trio has four.
  - A dovetailed drawer: today's tags and count exactly (box joints only).
  - Every sheet with no paired box corner: `planKeys` output deep-equal to before.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.**
  1. In `planKeys`, before the instance loop, group features with the same `corner` and the same `text`. Two features, one instance.
  2. Choose the view with `chooseCornerView`.
  3. The anchor is the owned endpoint farthest from the centre of the union of both parts' projected boxes. Extend `centresOf` into a memoised `boxesOf`, with the centre derived from it. The leader direction is from that centre.
  4. Every other feature goes through today's path, byte for byte.
  5. The count is per instance, so one per corner (decision 2 (a)).
- [ ] **Step 4: Run them, plus `npx vitest run src/panels`.** PASS.
- [ ] **Step 5: Mutate, each red, then revert:**
  - Group by letter only, without the corner key: the stacked drawers merge.
  - Drop the grouping: eight tags.
- [ ] **Step 6: Commit** `feat(fu 638): one tag per box-joint corner, the key counting corners (JC-1–JC-5)`.

### Task 7: Snap points at every drawn dovetail socket corner (fu 870)

**Files:**
- Modify: `src/document/dovetails.ts`: a private `socketOutlines(b, d)` that returns the per-socket points `dovetailViewCurves` draws, read by both functions; `dovetailCorners` widened. Update its doc comment and the comment at `snapPoints.ts` ~400.
- Test: `src/document/dovetailGeometry.test.ts` (or a new `dovetails.snaps.test.ts`)

**Interfaces:**
- Produces: `dovetailCorners(b, d)`, same signature, more points.

- [ ] **Step 1: Write the failing tests (DC-3)** for through tails, through pins, half-blind pins, lipped pins, and lips on the edges. Use the lipped fixture from `dovetailLipped.viewing.test.ts`.
  - **The edges test:** collect every endpoint of `partGeometry(b).edges`. Every `dovetailCorners` point lies within 1e-9 of one of them.
  - Every point is inside or on the part's bodies (`stockProbe` closed, as the lattice uses it).
  - The pinned counts per kind, with `N` = count:
    - through tails: today's `4N`, plus `2·2(N+1)` floor corners;
    - through pins: today's `2·2N`, plus `2·2N` inside-face corners.
    - Derive the lipped and half-blind counts once from the edges and pin them as literals.
  - A dovetail-free board: `snapPoints` deep-equal to before.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** Move `dovetailViewCurves`' socket points into `socketOutlines`. `dovetailCorners` emits:
  - tails: every outline vertex at thickness 0 and `T`;
  - pins: every outline vertex at the end (or shoulder) station and the baseline station.
  - Keep the existing rabbet corner rules and never the air corner (end, inside face).
  - Confirm `dovetailViewCurves`' existing tests pass unchanged (its drawings must be byte for byte).
- [ ] **Step 4: Run them, plus `npx vitest run src/document/dovetail* src/document/snapPoints*`.** PASS.
- [ ] **Step 5: Mutate, each red, then revert:**
  - Drop the inside-face points: the counts go red, and the lipped shoulder-corner probe too.
  - Offset a floor corner by `w`: the edges test.
- [ ] **Step 6: Commit** `feat(fu 870): snap points at every drawn dovetail socket corner (DC-1–DC-3)`.

### Task 8: Records, the full gates, the browser check

**Files:**
- `docs/invariants.md`: inv 61, PR-5's full text verbatim; inv 62's snap sentence (DC-1).
- `CLAUDE.md`: inv 61 condensed (PR-5, verbatim); the Status block once deployed.
- `docs/module-map.md`: `fingerCornerKeys.ts`; `fingerCorners` in the ONE-homes table.
- `docs/follow-ups.md`: 869, 638, 870 statuses; residue.
- `docs/rounds.md`, `docs/history.md`.
- `docs/browser-verification-plans-round.md` (new).

- [ ] **Step 1: Run the gates.** `npm run build` exits 0 (the chunk-size warning only). `npm test` is all green. Record the counts in the follow-up.
- [ ] **Step 2: Write the records** above. Every PROHIBITION stays verbatim in both invariant files (none is new this round).
- [ ] **Step 3: Write `docs/browser-verification-plans-round.md`** with these checks, run in the user's Chrome on `localhost:5199`:
  1. `Uneven Plans check`, drawer D: the Plans key prints one `Box joint, 7 fingers 3/4" wide` line, and the front's plain 1/2" is untagged.
  2. The cut list's front line carries `(plain wood beyond)`.
  3. Every drawer shows one tag per corner, and the key reads `(4×)`.
  4. `Lipped check`: Tape snaps at the pins' shoulders and the tails' socket floors.
  5. The console has no errors.
- [ ] **Step 4: Commit the records.** Then do a whole-branch review. Then run the browser check with the user and ask before the merge and deploy (each needs its own yes).
