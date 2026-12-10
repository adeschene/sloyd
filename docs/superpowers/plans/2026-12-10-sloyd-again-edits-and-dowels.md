# Again edits (As now) and Dowel again / Remove dowels — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let Spline again and Key again change a joint's kind and wood through an explicit `As now` option; add Dowel again and Remove dowels; close fu 810 with a pin; stabilise four timing flakes.

**Architecture:** Pure planners in `src/document/` decide everything before one `edit()` (the `miterAgain.ts` pattern: finder → kept values → C9 → `stripPerGroup` trial → planner restricted by a scope → `assertCovers`). The store adds thin actions and the panels add buttons and options. There is no schema change.

**Tech Stack:** TypeScript, React, Zustand, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-10-sloyd-again-edits-and-dowels-design.md` (APPROVED 2026-12-10; fu 810 ruled (a)).

## Global Constraints

- No schema change; `CURRENT_VERSION` stays 54.
- Every refusal is decided before any mutation, and each action is ONE undo entry.
- Every user-facing sentence lives in its `*Text.ts` module (`splineText.ts`, `keyText.ts`, `dowelText.ts`) as DRAFT copy, listed for a copy review (new fu 1016).
- Inv 68 PROHIBITIONS: never store a through slot's run (`station`, `long`), and never pair a through slot with a stopped one (C3). `material` is on both slots of a pair or on neither.
- Inv 50: perf guards are the MINIMUM of 9, lowered only, never raised.
- `npm run build` (tsc + eslint + vite) must be clean; `npm test` does not typecheck.
- Mutate each new test once and record that it fails (the CLAUDE.md working agreement).
- Commit to branch `followups-2026-12-10h` only, staging explicit paths. Never `git stash`.

## Review Focus

1. **A mixed selection** (one corner stopped, one through) with Slots `Through`: both come back through, each pair converted as a whole. Pin it in Task 1.
2. **`As now` with a picked material that left the catalog:** the panel's stale-material reset must land on `As now`, not on `Same as the part`. Pin it in Task 2.
3. **Dowel again on a corner whose end holds a single dowel row** (a pivot, count 1 < `DOWEL_COUNT_MIN`): the kept count falls back to Auto rather than refusing on the user's blank field. Pin it in Task 3.
4. **Remove dowels next to a shelf-pin row** (count > 1) and a lone single face bore: neither is taken. Pin it in Task 4.
5. **Dowel again on a linked pair or a definition copy** (C9 / `oneTargetPerGroup`): refuses with the linked sentence and writes nothing. Pin it in Task 3.

---

### Task 1: `As now` in the Spline/Key again planners (fu 792, 793) and the fu 810 pin

**Files:**
- Modify: `src/document/miterAgain.ts` (`SplineAgainFields`, `splineAgainPlan`, `keyAgainPlan`)
- Modify: `src/document/keyedMiters.ts` only if a `KeyAgainFields` type is placed there; otherwise define it in `miterAgain.ts`
- Test: `src/document/miterAgain.test.ts`

**Interfaces:**
- Produces: `export const KEEP: unique symbol` (or `'keep'` literal: the builder's call; it must not collide with a material id; a `unique symbol` is preferred) in `miterAgain.ts`;
  `export type SplineAgainFields = Omit<SplineFields, 'count' | 'through' | 'material'> & { count: number | null; through: boolean | null; material: string | null | typeof KEEP }`;
  `export type KeyAgainFields = Omit<KeyFields, 'material'> & { material: string | null | typeof KEEP }`;
  `keyAgainPlan(doc, ids, f: KeyAgainFields)`.
- Semantics: `through === null` puts `kept.through` = the corner's own kind (today's behaviour); a boolean sets NO `kept.through`, and the planner gets `through: f.through`. When the kind changes and Count is Auto: through → stopped gives count 1, stopped → through gives count 1. `material === KEEP` puts the old material in `kept`; `null` or an id sets NO `kept.material`, and the planner gets that value. `splinePlan`/`keyPlan` get `through: f.through ?? false` and `material: f.material === KEEP ? null : f.material` as their field values (kept wins per corner).

- [ ] **Step 1: Write the failing tests** in `miterAgain.test.ts` (use the file's existing `AGAIN`, `KEY`, `splined`, `keyed`, `slots`, `kerfs`, `docOf`, `boxParts`, `frameParts`):
  - `'As now (through null, material KEEP) is byte for byte today\'s Auto'`: on a splined box, `splineAgainPlan(doc, BOX, { ...AGAIN, through: null, material: KEEP })` writes the same slot values as the pre-change Auto result (compare values, not ids).
  - `'Slots Through converts a stopped corner, and Stopped converts back'`: stopped box → `through: true` → every end's slots are one through slot (`isThroughSlot`), with no `station`/`long` keys, and `splineJoints(flat).length === 4`; then `through: false` with count null → one stopped slot per end, and the joints are still recognised.
  - `'a mixed selection with Slots Through comes back all through'`: one corner made through first (Spline the miters on two parts), the rest stopped; Again with `through: true` on all → every slot is through.
  - `'Material: Same as the part removes a picked material; an id sets it on both halves'`: walnut splines → `material: null` → no slot has a `material` key; then `'cherry'` → both halves of every pair `material === 'cherry'`. The same for keys with `keyAgainPlan`.
  - Rewrite the existing pin `'A kept STOPPED corner reads the stops even when the Slots field says Through'` to use `through: null` (As now), and keep its assertion.
  - fu 810: `'Key again with a typed kerf, depth and count edits in place'`: keyed box (count 2, kerf 1/8, depth 1/4) → `keyAgainPlan(doc, BOX, { count: 2, kerf: 3/16, depth: 5/16, material: KEEP })` → each end still has 2 kerfs, all with `kerf === 3/16` and `depth === 5/16` on both halves, `keyJoints(...).length === 4`.

- [ ] **Step 2: Run** `npx vitest run src/document/miterAgain.test.ts` and expect FAIL (`KEEP` is not exported; the conversions keep the old kind).

- [ ] **Step 3: Implement** the types and the kept/convert branches above in `splineAgainPlan` and `keyAgainPlan`. Update the call sites' types (the store's `splineMitersAgain`/`keyMitersAgain` signatures in `src/store/store.ts:870-872`, and the panels, which still pass booleans and nulls) so `npm run build` stays clean. The panels pass `through`/`material` as they do today until Task 2.

- [ ] **Step 4: Run** the test file, then `npx vitest run src/document src/store -t "again|Again"`; expect PASS. Mutate: (a) always set `kept.through`, and the conversion test fails; (b) treat `null` as KEEP, and the material test fails. Restore.

- [ ] **Step 5: Commit** `feat: As now in Spline/Key again; Slots and Material convert (fu 792, 793); fu 810 pinned`.

### Task 2: the panels' `As now` option

**Files:**
- Modify: `src/panels/SplineMiters.tsx`, `src/panels/KeyMiters.tsx`
- Modify: `src/document/splineText.ts`, `src/document/keyText.ts` (new `SPLINE_AS_NOW = 'As now'`, `KEY_AS_NOW = 'As now'`, both draft)
- Test: `src/panels/SplineMiters.test.tsx`, `src/panels/KeyMiters.test.tsx`

**Interfaces:**
- Consumes: `KEEP`, `SplineAgainFields`, `KeyAgainFields` (Task 1).
- Panel state: `through: boolean | null`, `material: string | null | typeof KEEP`. When Again is offered (the existing "a selected part holds a spline slot / kerf" read), the Slots and Material selects show a first `<option value="__keep">As now</option>`, and the draft defaults to it. When Again stops being offered, a draft equal to `null`/`KEEP` resets to `false`/`null` during render (the existing stale-material pattern). A stale material resets to `KEEP` when Again is offered, else to `null`. Spline the miters (`run`) maps `through ?? false` and `material === KEEP ? null : material`. With Slots `As now`, Count and the stops render as for Stopped.

- [ ] **Step 1: Write failing tests** (Testing Library, following the files' existing helpers):
  - Spline panel on a splined selection: the Slots select's value is `__keep` and lists `As now`, `Stopped`, `Through`; pick `Through`, click Again → the store's slots are through. With Material `Same as the part` on walnut splines, Again removes the material.
  - On an unsplined selection there is no `As now` option, and Spline the miters works as before.
  - Review Focus 2: a picked custom material deleted from the catalog while Again is offered → the select shows `As now`.
  - Key panel: the Material select has `As now` first when Again is offered; `Same as the part` + Again removes a key material.
- [ ] **Step 2: Run** `npx vitest run src/panels/SplineMiters.test.tsx src/panels/KeyMiters.test.tsx` and expect FAIL.
- [ ] **Step 3: Implement** as specified in the Interfaces above.
- [ ] **Step 4: Run** the two files and expect PASS. Mutate: always show `As now`, and the unsplined test fails. Restore.
- [ ] **Step 5: Commit** `feat: As now option on the Spline and Key panels (fu 792, 793)`.

### Task 3: Dowel again (fu 818)

**Files:**
- Create: `src/document/dowelAgain.ts` (its own module, as `looseAgain.ts`, to keep `miterAgain.ts` free of the dowel imports; the builder may merge it if no cycle results)
- Modify: `src/document/dowelledMiters.ts` (`dowelPlan` gains `scope?: DowelScope`)
- Modify: `src/document/dowelText.ts` (`DOWEL_AGAIN_BUTTON = 'Dowel again'`, `DOWEL_AGAIN_NOTHING`, `dowelAgainLinked(part, other)`, all draft; mirror `SPLINE_AGAIN_NOTHING`/`splineAgainLinked` wording)
- Test: `src/document/dowelAgain.test.ts` (fixtures from `dowelledMiterFixtures.ts`)

**Interfaces:**
- Produces in `dowelledMiters.ts`: `export interface DowelKept { count?: number; diameter?: number; depth?: number }` and `interface DowelScope { only: (sides: readonly string[]) => boolean; kept?: (sides: readonly string[]) => DowelKept | null }`, with `sides` = `[c.a, c.b]`. `only` applies right after `dowelCorners`, BEFORE the "already" checks. Per corner, `dowelLayout` receives `{ ...f, ...kept }`, where a kept key wins only where the caller supplied it. A kept depth goes through the TYPED-depth path (C11: the decider judges it, and the Auto too-thin rule does not apply). No scope: byte for byte as before.
- Produces in `dowelAgain.ts`: `export function dowelEndRows(b: Board, end: CutFrom): HoleRow[]` (rows with `dowelRow(b, r) && r.face === 'length' && r.from === end && entryWoodDepth(b, r) !== undefined`); `export function dowelAgainPlan(doc: SloydDocument, ids: readonly string[], f: DowelFields): DowelPlan | string`.
- Kept per corner where a field is null, read from the first side holding rows: `diameter = rows[0].diameter`, `depth = entryWoodDepth(b, rows[0])`, `count = rows.length`, but ONLY when `DOWEL_COUNT_MIN ≤ rows.length ≤ DOWEL_COUNT_MAX` (otherwise left Auto; Review Focus 3).
- The order: `dowelCorners` (string refusal returned) → the dowelled corners (either end has `dowelEndRows`), none → `DOWEL_AGAIN_NOTHING` → `sharedOutsideSelection` (C9) → `dowelAgainLinked` → `stripPerGroup` removing those rows on both ends → `dowelPlan(trial, ids, f, { only, kept })` → `assertCovers(stripped, plan.parts, 'dowelAgainPlan')`.

- [ ] **Step 1: Write failing tests:**
  - `'Auto on an unchanged dowelled frame re-plans the same rows'` (row values without ids, per part, equal).
  - `'a lengthened rail re-plans along the new run, keeping count, diameter and depth'`.
  - `'typed fields apply'` (count 3, diameter 3/8 → 3 rows per end, `diameter === 3/8`, and the new Dowel type added once).
  - `'refusals'`: nothing dowelled → `DOWEL_AGAIN_NOTHING`; two placements with one selected → `dowelAgainLinked(...)` (Review Focus 5); a headed entering bore on the end → `dowelAlready(...)`, and nothing written.
  - Review Focus 3: an end with ONE dowel row, Count blank → it plans with Auto's count and does not refuse.
  - The recogniser: `dowelJoints(flatDocument(applyDowels(doc, plan)))` covers every corner.
- [ ] **Step 2: Run** `npx vitest run src/document/dowelAgain.test.ts` and expect FAIL.
- [ ] **Step 3: Implement** the scope in `dowelPlan` and `dowelAgainPlan`. The existing `dowels.*.test.ts` must still pass unchanged (scope-free is byte for byte as before).
- [ ] **Step 4: Run** `npx vitest run src/document/dowel` and expect PASS. Mutate: (a) drop the count range check, and Review Focus 3 fails; (b) apply `only` after the "already" checks, and Auto re-plan refuses. Restore.
- [ ] **Step 5: Commit** `feat: Dowel again (fu 818)`.

### Task 4: Remove dowels (fu 818)

**Files:**
- Modify: `src/document/dowelAgain.ts`, `src/document/dowelText.ts` (`DOWEL_REMOVE_BUTTON = 'Remove dowels'`, `DOWEL_REMOVE_NOTHING`, `dowelsRemovedNote(n)`, draft, mirroring the spline ones)
- Test: `src/document/dowelAgain.test.ts`, plus one apron case in `src/document/aprons.test.ts` or the new file

**Interfaces:**
- Produces: `export function removeDowelsPlan(doc, ids): RemovePlan | string` and `export function removableDowelCount(doc, ids): number | null` (`RemovePlan` from `biscuits.ts`), both over ONE walk, `removeMiterPlan`'s pattern. Taken: every row in a `dowelPairings(flat)` pair where either row's part is selected (both rows), plus each `dowelEndRows` row on a selected part (both ends) that is in no pair. Never taken: anything else. The C9 refusal covers every written part. Write through `stripPerGroup` with `b.holes` filtered.

- [ ] **Step 1: Write failing tests:**
  - `'takes both halves of every joint touching the selection; the count agrees'` (select one part of a dowelled frame; `removableDowelCount === plan.slots`; the partner's rows at that corner are gone, its other corner's rows stay).
  - `'takes a lone half entering through an end cut'` (delete one part of a dowelled pair first).
  - Review Focus 4: a shelf-pin row (count 4) and a single blind face bore on the selected part stay; a cam pair stays.
  - `'nothing to remove'` → `DOWEL_REMOVE_NOTHING`; C9 → `dowelAgainLinked`.
  - Apron: `addApron` (dowel joint) on the existing apron fixture, then Remove dowels with the apron selected, then `fitApron`: pin what Fit returns (re-dowels, refuses, or reads the kind) with an exact assertion, and record the observed behaviour in the test's name.
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** and expect PASS. Mutate: take every single blind bore, and the shelf-pin/face-bore test fails. Restore.
- [ ] **Step 5: Commit** `feat: Remove dowels (fu 818)`.

### Task 5: store actions and the Dowel panel

**Files:**
- Modify: `src/store/store.ts` (`dowelMitersAgain(ids, f: DowelFields)` returns `{ corners, perCorner, d, depth } | string | null`, as `dowelMiters`; `removeDowels(ids)` returns `{ slots: number } | string | null`, as `removeSplines`; each refuses at entry through `readOnly()` and is ONE `edit()`)
- Modify: `src/panels/DowelMiters.tsx` (Again and Remove buttons with `removableDowelCount` beside them, offered while a selected part holds a `dowelEndRows` row, following `SplineMiters.tsx`'s `row` exactly, including where it renders when the finder finds no corner)
- Test: `src/store/store.dowels.test.ts` (create, or extend the existing dowel store test), `src/panels/DowelMiters.test.tsx`

- [ ] **Step 1: Write failing tests:** the store actions each make one undo entry (undo restores the rows; assert an undo ENTRY, inv 34) and refuse while exploded; the panel shows `Dowel again` / `Remove dowels (n)` only when a selected part holds dowel rows; the success notes show; a refusal shows verbatim.
- [ ] **Step 2: Run** and expect FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the two files and expect PASS, then `npm run build` and expect it clean.
- [ ] **Step 5: Commit** `feat: Dowel again and Remove dowels in the Dowel panel (fu 818)`.

### Task 6: timing flakes (fu 1015 (b))

**Files:** `src/document/keysPerf.test.ts`, `src/document/curvesPerf.test.ts`, `src/store/store.miterSlots.test.ts` (the `addCamJoint` case), `src/document/looseTenons.linkedCornerStagger.test.ts` (paths per `git ls-files`)

- [ ] **Step 1: Measure.** Run each file alone 3×, then under load (`npm test` once, or 4 of them in parallel with `--pool=forks`). Record the wall times and failures.
- [ ] **Step 2: Fix by cause.** For a perf guard: warm-ups, or the minimum of 9 / a median bound, as `dovetailMisfitPerf`'s guard (fu 984) does; NEVER a larger budget (inv 50). For a functional test hitting Vitest's 5 s timeout: find what it spends the time on. If that is legitimate work, set a per-test timeout with a one-line comment giving the measured time; if it is a needless rebuild, fix the fixture.
- [ ] **Step 3: Verify** with the full `npm test` twice: these four pass both times.
- [ ] **Step 4: Commit** `test: timing flakes under load (fu 1015 (b))`.

### Task 7: docs

**Files:** `docs/invariants.md` (inv 66 and 68 in full), `CLAUDE.md` (inv 66 and 68 condensed; the test count in Commands), `docs/module-map.md` (`dowelAgain.ts`, the new functions), `docs/follow-ups.md` (Status lines IN their entries, fu 792, 793, 810 (narrowed by ruling (a), closed with the pin), 818, 1015 (b); a new fu 1016 copy review listing every draft string; residue if any), `docs/history.md` (the round's narrative). `docs/rounds.md` changes only at deploy.

- [ ] **Step 1:** Inv 66 gains: "`dowelAgainPlan` and `removeDowelsPlan` (`dowelAgain.ts`) the ONE Again/Remove homes; Dowel again keeps each corner's diameter, depth and count on Auto; Remove takes recognised pairs whole and a lone half entering an end cut, never an unpaired face bore". Inv 68 gains: "Spline again converts a corner's kind and material only on an explicit choice; `As now` keeps them (fu 792, 793)". Write both in full and condensed.
- [ ] **Step 2:** `npm run build` and `npm test`, both green; record the count in CLAUDE.md.
- [ ] **Step 3: Commit** `docs: follow-ups 2026-12-10h (fu 792, 793, 810, 818, 1015 (b))`.
