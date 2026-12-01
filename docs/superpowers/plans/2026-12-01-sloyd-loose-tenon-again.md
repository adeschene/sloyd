# Loose tenon the joints again, and Remove loose tenons — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two actions in the Loose tenons panel: re-plan the selection's loose-tenoned joints, and remove their mortises, one undo entry each (fu 901).

**Architecture:** A contact-based reader of a joint's old loose mortises in `looseTenons.ts`; `looseTenonPlan` gains an optional
restriction (`only`, `thicknessFor`); a new `looseAgain.ts` holds `looseAgainPlan` (biscuits' fixed point) and `removeLoosePlan`
(biscuits' `removeDrop` walk); two store actions; two panel buttons. Biscuits' per-storage-group strip and cover assertion are
exported and reused, not copied.

**Tech Stack:** TypeScript, React 19, Zustand, Vitest 5.

**Spec:** `docs/superpowers/specs/2026-12-01-sloyd-loose-tenon-again-design.md` (approved 2026-12-01). Read it, then
`docs/superpowers/specs/2026-11-10-sloyd-biscuit-again-design.md` §3–§5, and in `src/document/biscuits.ts`: `buttAgainPlan`,
`removeDrop`, `removeBiscuitsPlan`, `withoutSlots`, `assertCovers`, `sharedOutsideSelection`. CLAUDE.md invs 45, 46, 47, 67, 71.

## Global Constraints

- No schema change (44). A document nobody uses these on is byte for byte as before; `looseTenonPlan` without its new argument is
  byte for byte as before.
- Never touch a mortise `mortiseJoints` claims, nor any mortise of a joint whose either part carries a STORED rect tenon on its
  contacting end (C6), built, faulted or seated alike.
- Again: Thickness Auto KEEPS the joint's old thickness (`min(long, short)`, largest if mixed); Width, Count and Depth Auto
  re-derive as a fresh plan; typed fields are used as typed.
- Again: a skipped joint keeps its old mortises (fixed point, as `buttAgainPlan`); one old mortise in two joints refuses the whole
  action; shared storage outside the selection refuses.
- Remove: the union of recognised pairs touching the selection (both halves) and contact candidates on the selected parts when
  `buttJoints` does not refuse; a finder refusal drops only the contact half.
- Every write through `withMortises` per STORAGE group; ONE `edit()` per action; refused when exploded (inv 47) or gesturing.
- Copy (drafts, `looseTenonText.ts`, to a copy review follow-up):
  `LOOSE_AGAIN_BUTTON = 'Loose tenon the joints again'`, `LOOSE_REMOVE_BUTTON = 'Remove loose tenons'`,
  `LOOSE_AGAIN_NOTHING = 'Nothing to loose-tenon again: none of these joints has loose-tenon mortises.'`,
  `LOOSE_REMOVE_NOTHING = 'Nothing to remove: none of these parts has loose-tenon mortises.'`,
  `LOOSE_AGAIN_KEPT = 'its old loose tenons are kept'` (a kept joint's skip reason becomes `<reason> — its old loose tenons are kept`),
  `looseAgainShared(holder, a, b)` = `` `${holder}'s mortise is in two joints (with ${a} and with ${b}) — loose-tenon them again one at a time.` ``,
  `looseAgainLinked(part, other)` = `` `${part} shares its mortises with ${other}, which is not selected — select both to change them.` ``,
  `looseAgainNote(joints, skipped)` = `Loose-tenoned N joint(s) again.` then `looseTenonedNote`'s skip sentences,
  `looseRemovedNote(mortises, joints)` = `` `Removed ${m} loose-tenon mortise(s) from ${j} joint(s).` ``.
- Commit on a branch `loose-tenon-again`; never `git stash`; stage explicit paths.

## Review Focus

1. A mixed selection of a loose-tenoned frame and a tenoned apron (cut tenons): the apron's mortises byte for byte after both actions.
2. A cut tenon made FAULTED (too long, so it seats nothing): its mortise still untouched (C6).
3. Again pressed twice on a corner joint the corner rule shortened: the same depths both times.
4. A linked pair (Shape users) with one user unselected: both actions refuse with `looseAgainLinked`; all selected: works, users agree.
5. Remove with a leaning part in the selection: the recognised pairs are still removed.

---

### Task 1: The old mortises of a joint

**Files:** Modify `src/document/looseTenons.ts`. Test: `src/document/looseTenons.again.test.ts` (new).

**Interfaces:**
- Produces: `claimedMortises(flat: FlatDocument): Set<string>` (keys `${partId}\u0000${mortiseId}`, from `mortiseJoints`, run only when
  some part has a built rect tenon); `looseOldMortises(j: ButtJoint, claimed: ReadonlySet<string>): [Mortise[], Mortise[]]` — per
  side, the mortises on that side's face (`face`, `from`), blind and step-free, unclaimed, whose mouth (`mortiseFrame(b, m).mouth`
  in `s.f`'s `u`,`v`) overlaps `s.r` × `s.q` by more than `EPS` (`faceSlotsInContact`'s test); `[[], []]` when either side's part has a
  stored rect tenon with `end === s.from` on a `length` face side (C6).

- [ ] **Step 1: Failing tests** (fixtures `looseTenonFixtures.ts`, `apronTenonsFixture.ts`):
  - door frame planned at Auto (`looseTenonPlan(plainDoorFrame(), all, AUTO)` applied): for each of the 4 `buttJoints`, each side holds
    exactly its one mortise id (`rb-…` style ids from the plan; assert by the recogniser's pairs).
  - a pair broken by moving the rail mortise 0.1" along: still found on both sides (contact, not recogniser).
  - `tenonStoolDocument()`: every apron–leg joint `[[], []]` (claimed); the same with one apron's rect tenon made `length: 5` (faulted,
    seats nothing): still `[[], []]` (C6).
  - a through mortise or a stepped one in the contact: not listed.
- [ ] **Step 2: Run** `npx vitest run src/document/looseTenons.again.test.ts` — Expected: FAIL (not exported).
- [ ] **Step 3: Implement** both functions; `looseTenons.ts` may import `ButtJoint`/`FaceSide` TYPES from `biscuits.ts` (type-only; it must
  not gain a runtime import of a planner, LT-R3).
- [ ] **Step 4: Mutate**: drop the C6 clause → the faulted-tenon test FAILS; drop the `claimed` check → the stool test still passes via C6
  (record it; then mutate both and see the stool test FAIL). Run — Expected: PASS.
- [ ] **Step 5: Commit** `feat(fu 901): a joint's old loose mortises, by contact`.

### Task 2: The planner restricted

**Files:** Modify `src/document/looseTenonPlan.ts`. Test: `src/document/looseTenons.plan.test.ts` (append).

**Interfaces:**
- Produces: `looseTenonPlan(doc, ids, f, opts?: { only?: (j: ButtJoint) => boolean; thicknessFor?: (j: ButtJoint) => number | null })`.
  `only` filters `found` right after the finder (before the `already` check); `thicknessFor(j)` supplies `T` when `f.thickness` is null
  (a null return: Auto). Export `type LoosePlan` (Task 3 returns it).

- [ ] **Step 1: Failing tests:** on `plainDoorFrame()`, `only` keeping the two bottom joints plans exactly those (2 joints, the top rail
  untouched); `thicknessFor` returning 5/16 gives 5/16" mortises while a typed Thickness 3/8 wins over it; without `opts` every
  existing test passes unchanged (the suite is the check).
- [ ] **Step 2: Run** `npx vitest run src/document/looseTenons.plan.test.ts` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** — Expected: PASS. **Step 5: Commit** `feat(fu 901): looseTenonPlan takes only and thicknessFor`.

### Task 3: Loose tenon the joints again

**Files:** Create `src/document/looseAgain.ts`; modify `src/document/biscuits.ts` (export `stripPerGroup` and `assertCovers`),
`src/document/looseTenonText.ts` (the copy above). Test: `src/document/looseAgain.test.ts` (new).

**Interfaces:**
- Consumes: Task 1, Task 2; `sharedOutsideSelection`.
- Produces: `looseAgainPlan(doc: SloydDocument, ids: readonly string[], f: LooseFields): LoosePlan | string` (applied with
  `applyLooseTenons`); in `biscuits.ts`, `stripPerGroup(doc, drop: ReadonlyMap<string, ReadonlySet<string>>, strip: (b: Board, off:
  ReadonlySet<string>) => Board): { trial: SloydDocument; parts: Map<string, Board> }` (`withoutSlots` becomes a call to it, byte for
  byte) and `assertCovers` exported unchanged.

- [ ] **Step 1: Failing tests:**
  - unchanged planned door frame: Again at Auto → `joints 4`, every new mortise equal to its old one but `id` (Again is idempotent).
  - a rail made 1" wider (its `width`, and the stiles' contact grows): Again re-centres the row on the new contact and the 4 pairs are
    recognised; thickness the old 1/4".
  - `looseCarcase({ divider: true })` planned, then Again twice: the depths after the first and second Again are equal.
  - a typed Count 9 on a 2 1/2" rail joint: that joint skipped, its old mortises present byte for byte, the note names it with
    `— its old loose tenons are kept`; the others re-planned.
  - nothing loose in the selection → `LOOSE_AGAIN_NOTHING`; a frame + tenoned stool selection: the stool's mortises byte for byte.
  - one hand-placed stile mortise overlapping two rails' contacts (two rails edge to edge on one stile face, the mortise spanning the
    seam) → `looseAgainShared(...)`.
  - a linked frame (`linkByRole`) with one stile user unselected → `looseAgainLinked(...)`; all selected → works, users' lists equal.
- [ ] **Step 2: Run** `npx vitest run src/document/looseAgain.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `looseAgainPlan` as `buttAgainPlan` (spec §4): finder (`buttJoints`; its lean refusal in `looseLeaning`
  words, as `looseTenonPlan` re-says it); J = joints with any old mortise; none → NOTHING; a mortise (part + id) in two joints of J →
  `looseAgainShared(holder, otherA, otherB)`; shared storage over J's parts → `looseAgainLinked`; fixed point over
  `stripPerGroup(doc, oldOf(J), (b, off) => withMortises(b, mortisesOf(b).filter((m) => !off.has(m.id))))` and
  `looseTenonPlan(trial, ids, f, { only: in J, thicknessFor: kept })`; skipped K (by `skippedIds`) leave J; repeat until none;
  `assertCovers`; skip reasons suffixed with `LOOSE_AGAIN_KEPT`. Note via `looseAgainNote`.
- [ ] **Step 4: Mutate**: drop the fixed point (plan once) → the Count 9 test FAILS; keep the old depth instead of re-deriving → the
  carcase test FAILS. Run — Expected: PASS.
- [ ] **Step 5: Commit** `feat(fu 901): Loose tenon the joints again`.

### Task 4: Remove loose tenons

**Files:** Modify `src/document/looseAgain.ts`, `looseTenonText.ts`. Test: `src/document/looseAgain.test.ts` (append).

**Interfaces:**
- Produces: `removeLoosePlan(doc, ids): { parts: Map<string, Board>; mortises: number; joints: number } | string` (applied by
  `writePlanned` when non-empty, as `applyRemoveBiscuits`); `looseJointsInSelection(doc, ids): number` (the joints Remove would count,
  0 on any refusal; the panel's visibility test).

- [ ] **Step 1: Failing tests:** planned door frame, all selected → 8 mortises, 4 joints, every part's `mortises` key gone (no `[]`);
  only one rail selected → its 2 pairs removed on both sides (the stiles' halves too); a leaning stile in the selection (`lean`) → the
  pairs still removed; a lone half (one side removed by hand) in a contact → removed; the accepted limit (C7): a rail moved 3" along its
  stiles with its old mortises → the rail's halves removed, the stiles' kept, and `looseLockedMortises` on a stile is empty; stool
  selected with the frame → stool byte for byte; `looseJointsInSelection` 4, 2, 0 for those selections.
- [ ] **Step 2: Run** — Expected: FAIL. **Step 3: Implement** (spec §5; the linked refusal as Task 3). **Step 4: Mutate**: drop the
  recognised-pair half → the leaning test FAILS. Run — PASS. **Step 5: Commit** `feat(fu 901): Remove loose tenons`.

### Task 5: Store and panel

**Files:** Modify `src/store/store.ts`, `src/panels/LooseTenons.tsx`. Test: `src/store/looseAgain.store.test.ts`,
`src/panels/LooseTenonsAgain.test.tsx` (new).

**Interfaces:**
- Produces: store `looseTenonAgain(ids: string[], f: LooseFields): { joints; skipped; note } | string | null` (as `biscuitButtsAgain`:
  no `edit()` when every joint is kept) and `removeLooseTenons(ids: string[]): { mortises; joints; note } | string | null` (as
  `removeBiscuits`); both `judgeHeld()` after the edit.

- [ ] **Step 1: Failing tests:** store: each action makes ONE undo entry (`past.length` +1, one undo restores the document by
  reference); exploded or gesturing → `null`, document unchanged; a stale id → `null`. Panel: with a plain frame selected neither button
  renders; after Loose tenon the joints both render; Again passes the panel's fields; Remove shows `looseRemovedNote` and the buttons
  disappear; one Ctrl-free undo (`useStore.getState().undo()`) brings them back.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** (buttons below `LOOSE_BUTTON`, disabled while a field has a parse error, sharing the
  section's error and note lines). **Step 4: Run** `npm test` and `npm run build` — PASS, build clean. **Step 5: Commit**
  `feat(fu 901): Again and Remove in the Loose tenons panel`.

### Task 6: Docs and browser check

**Files:** `docs/invariants.md` + `CLAUDE.md` (inv 71: Again and Remove, C6's rule, in full and condensed), `docs/module-map.md`
(`looseAgain.ts`, the new exports), `docs/follow-ups.md` (901 BUILT; a copy review entry for the new strings; C7's limit recorded),
`docs/browser-verification-loose-tenon-again.md` (new).

- [ ] **Step 1:** Write the docs. **Step 2:** Browser check list (the user's Chrome, dev server, projects made with the app's planners
  and opened from the Project menu, left in place): (1) door frame, Again unchanged → note `Loose-tenoned 4 joints again.`, Plans key
  unchanged; (2) widen a rail, Again → re-centred, Plans and viewport agree; (3) Remove → all mortises gone, one undo restores; (4)
  frame + tenoned stool selected: the stool unchanged by both; (5) the buttons hidden on a plain frame. **Step 3:** Run it with the user;
  record results. **Step 4: Commit** `docs(fu 901): invariant 71, module map, follow-ups, browser check`.
