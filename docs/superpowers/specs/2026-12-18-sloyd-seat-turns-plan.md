# Seat turns and moves follow (fu 1117, narrowed) Implementation Plan

> Native (superpowers:executing-plans). Spec: `docs/superpowers/specs/2026-12-18-sloyd-seat-turns-design.md`.

**Goal:** a seat's turn or move (typed, or a non-gesture move) re-bores its sockets by the BEFORE pairing and re-pins, in one undo step.

**Architecture:** fu 1119's `followLegs` seat test widens from "a size changed" to "a size, the world position, `rotation` or
`mirrored` changed"; `updateBoards`' gate adds `position`, `rotation`, `mirrored`; `translateBoards` calls `followLegs` outside a gesture.

## Global constraints
- No schema change, no new words, no refusal. Inv 4. Gestures do not follow. A leg's move or turn does not follow.

## Review focus
- Whole stool moved together: the same rows (translated), nothing re-pinned (test 4).
- A seat moved off its legs: the edit lands, sockets stale (test 6).
- A moved assembly holding the stool: `translateBoards`' ids are item ids; nothing breaks (covered by test 4's reasoning; record).

### Task 1 (store.ts, new `src/store/store.seatTurns.test.ts`, helpers copied from `store.seatFollow.test.ts`)
- [ ] Tests (spec 1–5, plus 6: seat moved 20" sideways → edit lands, sockets stale, no throw). Run: red for 1–3.
- [ ] `followLegs`: `resized(b)` also true when the world `position` (any axis), `rotation` or `mirrored` differs.
- [ ] `updateBoards`: `follows` gate adds `'position' in patch || 'rotation' in patch || 'mirrored' in patch`.
- [ ] `translateBoards`: `edit((doc) => { const t = translateItems(doc, [...ids], delta); return get().gesturing ? t : followLegs(doc, t, ids); })`.
- [ ] Run new file + `store.seatFollow`, `store.legFollow`, `reborePins`, `store.stakedPins` green; mutate (no rotation in gate; no follow in translateBoards; seat test without position; a leg's move followed); commit.

### Task 2: records and gates
- [ ] Build; full suite in a worktree; inv 58 (three places) and module map; fu 1117 status, new fu 1120 (the button's own scramble, record-only); browser check; fresh final review; wait for "merge and deploy".
