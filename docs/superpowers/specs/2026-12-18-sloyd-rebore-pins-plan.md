# Re-boring carries the pins (fu 1118) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bore leg sockets again (`boreLegSockets`) re-pins, in its own `edit()`, every pinned joint its re-bore touched, keeping each pin's place on the leg.

**Architecture:** A pure sibling of `followPins` in `roundPinPlan.ts`, `followSocketPins(before, after)`, picks the joints (D2), builds each one's spec from the stored pin moved onto the tenon's place (D4, `pinOnLeg`), and re-pins through the ONE writer `roundPinPlan` with fu 1113's P4 retry and P5 (A) skip, shared with `followPins` through one extracted helper. `boreLegSockets` calls it on `socketDoc`'s result before `edit()`.

**Tech Stack:** TypeScript, Vitest, Zustand store.

**Spec:** `docs/superpowers/specs/2026-12-18-sloyd-rebore-pins-design.md`

## Global Constraints

- No schema change; no new words; the button never refuses for a pin (D5, "Not changing").
- Every re-pin goes through `roundPinPlan` (inv 58; D6). `followLegs` / `followPins` behaviour unchanged (its tests stay green untouched).
- One undo step for the re-bore and its re-pins (D1). Inv 4: nothing re-pinned → `followSocketPins` returns `after` itself.
- Never import a test file; fixture helpers are copied, as `pinFollow.test.ts` does.

## Review Focus

1. A joint seated and already misaligned before the button keeps its keys (D2 / P2) — test 3a.
2. A pinned joint whose row the re-bore did not touch keeps its keys byte for byte — test 3b.
3. The pin's place on the LEG: the tenon's pin keys byte for byte after thickness + Bore (D4) — test 1 (the mutation "spec from the row's `at`" must go red).
4. A stopped pin the edge moved away from takes the side's stop (P4) — test 2.
5. A Bore with no pins anywhere is exactly `socketDoc`'s document — test 5.

---

### Task 1: `followSocketPins` and `pinOnLeg` (pure), with the store call

**Files:**
- Modify: `src/document/roundPinPlan.ts` (beside `followPins`, ~line 424)
- Modify: `src/store/store.ts` (`boreLegSockets`, ~line 4035)
- Test: `src/document/reborePins.test.ts` (new)

**Interfaces:**
- Produces: `export function followSocketPins(before: SloydDocument, after: SloydDocument): SloydDocument` (`roundPinPlan.ts`).
- Internal: `function pinOnLeg(doc, tenonPartId, tenonId): RoundPinSpec | null` — `currentRoundPin` with `at` moved so the socket pin's place along `out` equals the tenon's `pinAt` (x = (t.pinAt − mouthAlong) / dot(bit, out); `at` = entersAtMouth ? x : reach − x), `draw: 0`; null when the tenon stores no `pinAt`.
- Internal: `function repinOne(doc, legId, tenonId, spec): SloydDocument | null` — fu 1113's P4 + P5 (A) block lifted out of `followPins` unchanged (stored depth; refused and stopped → side's `stoppedLength`; still refused → null).

- [ ] **Step 1: Write the failing tests** in `reborePins.test.ts` (fixture: `pinFollow.test.ts`'s `bore`, `pinnedStool`, `states`, `load`, `pinKeys` copied):
  1. `thickness 1-1/2" → 1-3/4", then Bore leg sockets again: the closure reads pinned, the tenons' pin keys unchanged, one undo returns the post-edit document` — `updateBoard(seat, {thickness: 1.75})`; `states` has no pinned joint (unseated); `boreLegSockets(seat, 1, true)` → null; `states` → `['pinned','pinned']`; `pinKeys(builtTenons(leg)[0])` equal to the pre-edit ones for Front right and Back left; `undo()` → `s().doc` is the post-thickness document.
  2. `width +1": Front right re-pinned at the side's stop (P4)` — `pinned` after Bore; Front right's row `pinDepth` ≠ the typed depth and equals `roundPinView(...).sides` stop for `width/max` (read after).
  3a. `a joint seated and misaligned before the button keeps its keys` — fixture: the pinned stool with Front right's closure misaligned (each closure row's `pinAt` += 1/8 through `mapWorld`), Bore at diameter 7/8 with tenons (rows rewritten); both rows' and tenons' pin keys unchanged, still `misaligned`.
  3b. `a pinned joint the re-bore did not touch keeps its keys` — Bore at the same diameter after a width +1" edit: Back left (row untouched, pinned) byte for byte.
  4. `P5 (A): a re-pin refused on both depths is skipped, the re-bore written` — `followSocketPins` called directly on a pair whose re-pin refuses (fixture found at build; assert `roundPinPlan` refuses both depths first); result's joint keys untouched, sockets re-bored.
  5. `no pins: the result is socketDoc's document` — the bored stool without pins, thickness edit, Bore → `followSocketPins(before, after)` returns `after` (toBe).

- [ ] **Step 2: Run** `npx vitest run src/document/reborePins.test.ts` — expected: 1, 2 FAIL (`misaligned`); 3–5 fail to compile (no export).

- [ ] **Step 3: Implement** `followSocketPins` per D2: iterate `tenonJoints(flatDocument(after))`; candidate when the socket row (by id, in the world) or the tenon differs from `before`'s (missing or not `sameHoleRow`/`sameTenon`), the current reading is `misaligned`, and the BEFORE reading is not a seated non-pinned state (`half`/`misaligned`); spec `pinOnLeg(doc, …)` on the current document; `repinOne`. Refactor `followPins` onto `repinOne`. In `boreLegSockets`: `const next = followSocketPins(get().doc, r.doc)` before `edit()`.

- [ ] **Step 4: Run** the new file and `src/document/pinFollow.test.ts`, `src/document/roundPins*.test.ts`, `src/store/*.test.ts` touching `boreLegSockets` — all PASS.

- [ ] **Step 5: Mutate** (each must go red, then restore): no call in `boreLegSockets` (1, 2); spec from `currentRoundPin` unmoved (1's tenon keys); no P4 retry (2); drop the BEFORE-misaligned skip (3a); drop the row/tenon-changed test (3b); return a fresh object when nothing changed (5).

- [ ] **Step 6: Commit** `fu 1118: re-boring carries the pins`.

### Task 2: Records and the full gate

**Files:** `docs/invariants.md`, `docs/invariants-condensed.md`, `CLAUDE.md` (inv 58 line: `followPins`, `followSocketPins`), `docs/module-map.md` (`roundPinPlan.ts` entry), `docs/follow-ups.md` (fu 1118 BUILT), spec status, `docs/browser-verification-rebore-pins.md`.

- [ ] **Step 1:** `npm run build` clean; full suite in a detached worktree (memory: run the full suite in a worktree) green.
- [ ] **Step 2:** Update the records above; commit `fu 1118: records`.
- [ ] **Step 3:** Browser check on dev (a duplicate of the staked stool): seat Thickness 1-1/2" → 1-3/4" → stale note → Bore leg sockets again → `Pinned.`; the leg's pin place unchanged; Undo once → the stale state. Record in `docs/browser-verification-rebore-pins.md`.
- [ ] **Step 4:** Final review (fresh reviewer, whole branch). Merge and deploy only on the user's word.
