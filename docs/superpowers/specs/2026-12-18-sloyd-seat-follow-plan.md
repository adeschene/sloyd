# Seat follow (fu 1119) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (native, the user's fu 1118 pattern). Steps use `- [ ]`.

**Goal:** a seat's width, thickness or length edit re-bores the leg sockets it carried and re-pins their pins, in the edit's one undo step.

**Architecture:** `followLegs` (`src/store/store.ts`) widens: an EDITED part that carried, before the edit, a socket of some leg
(`isSocketOf`) joins the existing per-seat socket groups with ALL its socketed legs; the groups run through `socketDoc` unchanged;
when any seat group ran, `followSocketPins(before, doc)` (fu 1118) re-pins after `followPins`. `updateBoards`' gate adds `length`.

**Tech Stack:** TypeScript, Zustand store, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-sloyd-seat-follow-design.md`

## Global Constraints

- No schema change, no new words, no new refusal (spec "Not changing"). The edit never refuses for a follow (D5).
- One `edit()`: one undo entry for the edit and its follow. Inv 4: a no-op edit pushes nothing; a follow that changes nothing adds nothing.
- Every re-pin through `roundPinPlan` (inv 58), via `followPins`/`followSocketPins`; nothing new decides a pin.
- A LEG's length edit still does not follow (existing `store.legFollow.test.ts` stays green unchanged).
- Gestures do not follow (D6). Stretch tool untouched.

## Review Focus

- A seat AND one of its legs edited together (multi-select, one patch): one group per seat storage, all socketed legs, no double re-bore. Test 6.
- A leg already stale before the seat edit: left stale (the leg follow's rule, "touches only what was socketed before"). Test 7.
- A seat with no sockets (a tabletop): the edit's document exactly the plain patch's. Test 5.
- Linked legs (Front left / Back right share a Shape): socketDoc writes once per storage; covered by the stool fixture in tests 1–2.
- A thinned seat whose pin cannot re-pin on either depth: skipped, rows re-bored (fu 1118 P5, `repinOne`): not re-tested here (fu 1118 test 4 pins `followSocketPins` itself).

---

### Task 1: the seat follow

**Files:**
- Modify: `src/store/store.ts` (`followLegs` ~1568–1625; `updateBoards`' `follows` gate ~2789)
- Test (new): `src/store/store.seatFollow.test.ts` (helpers copied from `src/document/reborePins.test.ts`: `bore`, `pinnedStool`, `states`, `tenonPin`, `FR`, `depthFor`, `load`; never import a test file)

**Interfaces:** consumes `socketDoc`, `followPins`, `followSocketPins(before, after)`, `isSocketOf`, `fittedTop`, `staleSocketOf`. Produces nothing exported.

- [ ] **Step 1: write the failing tests** (`describe('a seat edit carries its legs (fu 1119)')`):
  1. `thickness 1-1/2" → 1-3/4": every leg socketed, both pinned, tenon pin keys kept, one undo` — `pinnedStool()`, `updateBoard(seat, { thickness: 1.75 })` → `states(...)` all `'pinned'` (two), each of the four legs `isSocketOf` some row and `staleSocketOf === null`; tenon pin keys equal to before (numbers to 1e-9, as fu 1118 test 1); `past.length === 1`; `undo()` → `doc` is the pre-edit document.
  2. `width 14" → 15": pinned, Front right at the side's stop` — as fu 1118 test 2's assertions, without pressing the button. `length +1"`: every leg socketed, both pinned.
  3. `a fitted through tenon is re-fitted; a typed one, and its group, left alone` — stool bored with tenons; thickness 1.75 → every leg `fittedTop(...)` true in the after document and a tenon length changed. Second case: one tenon typed 1/8" short first → thickness 1.75 → that tenon's length unchanged, every other leg's tenon length unchanged too (a mixed group is not re-fitted), sockets still re-bored (`isSocketOf`).
  4. `skips`: one socket row's diameter 7/8 (mapWorld) → thickness edit lands, every row `toEqual` its before; `beginGesture`/thickness/`endGesture` → stale (some leg `staleSocketOf !== null`).
  5. `inv 4`: seat re-typed at its own thickness → `past.length === 0`, `doc` same object; an unsocketed stool's seat thickness 1.75 → seat holes `[]` and every leg the same object as before.
  6. `seat and Front right edited together`: `updateBoards([seatId, frId], { thickness: 1.75 })` (a section edit for both: leg follow and seat follow at once) → four legs socketed, the seat's row count still 4, `past.length === 1`.
  7. `a leg stale before the seat edit stays stale`: `updateBoards([FR], { length: 18 })` (stale per existing test), then seat thickness 1.75 → the other three socketed, Front right's row unchanged (`toEqual`).
- [ ] **Step 2: run** `npx vitest run src/store/store.seatFollow.test.ts` — expect 1–3, 6 FAIL (unseated), 4, 5, 7 may pass (they pin no-regression).
- [ ] **Step 3: implement.** In `followLegs`: `seatChanged(b)` = width, thickness or length differs; `seats` = storage mates of every `ids` part that is not leaning, `seatChanged`, and has a row `isSocketOf` some world0 part. In the group loop the candidate legs are `seats.has(seat.id) ? world0 : edited.values()` (dedupe per leg). After the loop: `doc = followPins(before, doc, edited.keys())`; if a seat group ran, `doc = followSocketPins(before, doc)`. Early return `if (edited.size === 0)` becomes `edited.size === 0 && seats.size === 0`. Gate: `'width' in patch || 'thickness' in patch || 'length' in patch`. Doc comment on `followLegs`: fu 1119 sentence.
- [ ] **Step 4: run** the new file, `store.legFollow.test.ts`, `src/document/reborePins.test.ts`, `store.stakedPins.test.ts`, `store.roundPins.test.ts` — all PASS.
- [ ] **Step 5: mutate** (each must go red, then restore): no seat candidates (`edited.values()` only) → 1, 2 red; drop `'length'` from the gate → 2's length case red; drop the `followSocketPins` call → 1 or 2 red (pins misaligned); `fitted` forced `true` → 3 red; seat `changed` ignoring length → 2 red. Record survivors.
- [ ] **Step 6: commit** `src/store/store.ts src/store/store.seatFollow.test.ts`.

### Task 2: records and gates

- [ ] `npm run build` clean; full suite in a detached worktree (memory: run-full-suite-in-a-worktree) green.
- [ ] Docs: inv 58's text in `docs/invariants.md`, `docs/invariants-condensed.md`, CLAUDE.md line (`followSocketPins` "a re-bore too, a seat edit too", fu 1119) — the three in step; `docs/module-map.md` `store.ts`'s leg follow note; fu 1119 Status BUILT; spec Status BUILT with any amendments.
- [ ] Browser check `docs/browser-verification-seat-follow.md` on the dev server, a duplicate of a pinned staked stool (spec's rows: thickness, width, undo, plus length).
- [ ] Final review by a fresh reviewer on the branch; then report and wait for "merge and deploy".
