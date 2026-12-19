# fu 1120 (c) residue: an assembly's turn or mirror carries its legs' joints — plan

Spec: docs/superpowers/specs/2026-12-19-sloyd-assembly-legs-design.md (APPROVED 2026-12-19, Q1 (a): the button unchanged).
Branch: `assembly-legs-1120c`. No schema change, no new words. Native (no subagents for the build; a fresh reviewer at the end).

## Task 1 — tests first (src/store/store.assemblyLegs.test.ts)
- Fixtures from store.legTurns.test.ts (distinctPins, unlinkedPins, pinView, byStateAll, socketed); the legs grouped by the store.
- T1 mirror (front pair, all four; linked, unlinked): seated, all pinned, pinView as before, boxes equal the plain op's, one undo entry.
- T2 turn of all four 90°/270°: seated, pinned with no button; pin places and world sides equal "shipped op then press".
- T3 180° shared diagonal pins: no pin field changes against the plain op.
- T4 180° with Back left's pin replaced (distinct diagonals): pinned.
- T5 a lone leg, every turn and the mirror: only the op written (seat rows and tenons equal the plain op's).
- T6 the whole stool turned and mirrored: equals the plain op.
- T7 linked front pair mirrored: Back left's and Back right's tenons, rows and pinView unchanged.
- Run: every new row red except T3, T5, T6 (guards).

## Task 2 — the gate (store.ts followLegs)
- With `seatsOnly` (turnAssembly, mirrorAssembly): a leaning world part whose BEFORE pairing broke (`holds` false on a row that was
  its socket) joins `moved`, whatever its lean or position did; never `edited` (no re-level).
- Collect the rows those legs' groups re-bore into a `lineRows` set (assembly ops only).

## Task 3 — the pin (roundPinPlan.ts followSocketPins)
- New optional `lineRows`: a joint on such a row takes `staleSpec` (the side along the tenon pin's world line, the row's own side
  when on it; depth and peg the row's) instead of `pinOnLeg`; everything else unchanged (`repinOne`, `keepsPinned`).
- One home: `staleSpec` called, not copied.

## Task 4 — restage and records
- fu 1120 (c) T4 "an assembly's turn of a leg grouped alone stays unfollowed": the leg is off the seat; still stale, seat untouched.
- Inv 58 (full, condensed, CLAUDE.md line): the re-pin paths gain an assembly's turn or mirror of legs.
- module map if a file's role line names `seatsOnly`; follow-ups fu 1120 status.

## Task 5 — verify
- Mutations (each must go red): gate off; legs put in `edited`; `lineRows` ignored; `pinOnLeg` for line rows; keepsPinned off (T7).
- Full suite in a detached worktree; `npm run build`.
- Final review: fresh subagent on the branch diff.
- Browser (dev, the user's Chrome, a duplicate of the four-legged stool): legs grouped, mirrored, then turned 90°; pins read pinned.
- Then stop: merge and deploy only on the user's word.
