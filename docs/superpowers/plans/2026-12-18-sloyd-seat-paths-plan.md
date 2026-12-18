# Seat paths that skip the follow (fu 1120 (b)) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** every edit that moves, turns or reflects a seat while its legs stay put carries the legs (`followLegs`) in that edit's one undo entry.

**Architecture:** one store helper expands edited item ids (assembly instances included) to world part ids; each skipping path (`applyDeltas`, `translateBoards`, `turnAssembly`, `mirrorAssembly`, `mirrorLinkedPart`) calls `followLegs` through it; `followLegs`' seat gate also fires on a reflection (`sideAt` changed). The pin re-pin (`followSocketPins` → `turnedSide`) is measured on a reflection first and extended only if it fails.

**Tech Stack:** TypeScript, Zustand store, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-sloyd-seat-paths-design.md` (APPROVED 2026-12-18).

## Global Constraints

- No schema change; no new user-facing words.
- Inv 4: an edit that changes nothing pushes nothing; the follow adds no undo entry of its own (it runs inside the edit's `edit()`).
- Inv 34 / gestures: no follow inside a gesture (`get().gesturing`), as `translateBoards` today.
- Inv 46: every edit goes back through `treeEdit.ts`; the follow is pure and returns a document.
- Inv 58: the pin follow names (`followPins`, `followSocketPins`, `staleLegPins`) stay the ONE homes; no pin fault judged in `tenonFaults`/`holeFaults`/`seatedIn`.
- Inv 27/42: `selectionPatch` stays the one selection writer; nothing here touches selection.

## Review Focus

1. A whole stool grouped and turned or mirrored (seat and legs move together): the result equals the plain edit, byte for byte (no re-bore churn).
2. A shared definition placed twice, its seat grouped alone, one copy turned: the other copy's seat moved too (shared), and its legs follow as well, or the follow skips cleanly (copies disagree), never a half-written document.
3. A gizmo drag of a grouped seat (`gesturing`) still runs no follow; the commit after it does not follow either (today's rule for a gesture).
4. Align of the whole stool (seat and legs by different deltas) never throws and never pushes two entries; a follow that cannot plan is skipped.
5. A reflected seat with all four legs pinned by distinct pins: each leg keeps its own pin and its pin's world side.

---

### Task 1: the reflection gate and the assembly and link paths

**Files:**
- Modify: `src/store/store.ts` (`followLegs`' `resized`; new `worldIdsUnder(doc, ids)`; `turnAssembly`, `mirrorAssembly`, `mirrorLinkedPart`)
- Maybe modify: `src/document/roundPinPlan.ts` (`turnedSide`), only if Step 2 shows a reflected seat's pin on the wrong world side
- Test: `src/store/store.seatPaths.test.ts` (new; helpers copied from `store.seatTurns.test.ts`, never imported)

**Interfaces:**
- Produces: `worldIdsUnder(doc: SloydDocument, ids: Iterable<string>): string[]` (module-level in `store.ts`): the world part ids `isCovered` by any of `ids` (a part id covers itself, an instance path every part under it), in `worldParts` order.

- [ ] **Step 1: tests (red).** On `pinnedStool()` (fitted tenons, Front right + Back left pinned), and a `distinctPins()` variant (Front left + Back right pinned at `at: 0.6`):
  - T1 `turnAssembly` of the seat grouped alone, 90° and 270°: every leg `socketed`; `byState` = Front right, Back left `pinned`; each pin's `pinWorldSide` equal to before; `past.length` grew by exactly 1.
  - T2 the whole stool grouped, `turnAssembly` 90° and `mirrorAssembly`: `s().doc` deep-equals the plain op's result (`turnInstance` / `setMirrored` applied to the same doc).
  - T3 `mirrorAssembly` of the seat grouped alone: as T1 (pinned, sides kept); the distinct-pins variant: all four `pinned`, each leg's row `pinAt` equal to its own before.
  - T4 `mirrorLinkedPart` of the seat linked to an added board: as T3.
  - T5 `mirrorAssembly` unticked again (back to unmirrored): as before the first mirror.
- [ ] **Step 2: run, expect red** (`npx vitest run src/store/store.seatPaths.test.ts`): T1, T3, T4 fail as measured; T2 passes today (record it).
- [ ] **Step 3: implement.** `worldIdsUnder`; `resized` also true when `sideAt(before, b.id) !== sideAt(after, b.id)`; `turnAssembly` and `mirrorAssembly` edit `(doc) => followLegs(doc, op(doc), worldIdsUnder(doc, [path]))`; `mirrorLinkedPart` likewise over `[path]`. Run; if T3/T4 still fail only on the pin's world side, extend `turnedSide` to read a side flip (it maps by `axisFrame`, which may not carry the mirror) and add a unit test for it beside its existing ones.
- [ ] **Step 4: green**, then the existing `store.seatTurns`, `store.seatFollow`, `store.staleTurnPins`, `store.assemblies*` and `roundPinPlan*` tests.
- [ ] **Step 5: mutate** (each must go red): drop the reflection clause; drop each of the three call sites; `worldIdsUnder` returning `ids` unexpanded; (if touched) `turnedSide`'s flip.
- [ ] **Step 6: commit.**

### Task 2: the move paths (Move, gizmo commit, Align, distribute, pitch, space)

**Files:**
- Modify: `src/store/store.ts` (`translateBoards`, `applyDeltas`)
- Test: `src/store/store.seatPaths.test.ts`

**Interfaces:**
- Consumes: `worldIdsUnder` (Task 1).

- [ ] **Step 1: tests (red).**
  - T6 `moveGroupTo([instanceId], +1" x)` of the seat grouped alone: every leg `socketed`, both pinned, one undo entry (today: none seated).
  - T7 `commitSnapMove` of the grouped seat (the Move tool's commit, instance selected): as T6.
  - T8 `alignItems(0, 'min')` with an added board first and the seat (plain, then grouped) second, a 1/4" move: as T6.
  - T9 `distributeItems`, `pitchItems`, `spaceItems` each moving the seat: as T6 (one case each).
  - T10 Align of the whole stool (every part, `alignItems(1, 'min')`): no throw, one undo entry, `s().doc` equal to the plain `translateItems` fold when the follow cannot plan (record what it does).
  - T11 a gesture: `beginGesture`, `moveGroupTo` of the grouped seat: no follow (unseated), as today for a plain seat.
- [ ] **Step 2: run, expect red** (T6–T9).
- [ ] **Step 3: implement.** `translateBoards`: `followLegs(doc, moved, worldIdsUnder(doc, ids))`; `applyDeltas`: `edit((doc) => { const moved = fold; return followLegs(doc, moved, worldIdsUnder(doc, ids)); })`.
- [ ] **Step 4: green**, then `store.align*`, `store.move*`, `store.gizmo*`, `store.seatTurns` and the stretch tests.
- [ ] **Step 5: mutate:** `applyDeltas` without the follow; `translateBoards` with unexpanded ids; the gesture guard dropped (T11 red).
- [ ] **Step 6: commit.**

### Task 3: records, suite, browser, review

- [ ] Inv 58 (full in `docs/invariants.md`, condensed, the CLAUDE.md line): "a seat edit, fu 1119, or its turn or move, fu 1117" gains "or its mirror, an assembly's turn or mirror, Align and spacing, fu 1120 (b)". Module map: `followLegs`' entry and `worldIdsUnder`.
- [ ] `npm run build`; full suite in a detached worktree.
- [ ] Browser (dev :5199, a NEW duplicate of an existing pinned stool project; nothing cleared): the seat grouped alone, turned 90°, then mirrored; an Align of the seat; each read in the leg's Round tenons note (pinned) and the 3D view. Record `docs/browser-verification-seat-paths.md`.
- [ ] Final review by a fresh subagent on the most capable model; fix; fu 1120 (b) Status BUILT; report. Merge and deploy only on the user's word.
