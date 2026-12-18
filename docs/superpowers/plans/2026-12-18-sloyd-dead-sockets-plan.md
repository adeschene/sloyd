# Dead sockets (fu 1121) Implementation Plan

> Native execution (the user's standing choice for diagnosed rounds). Steps use checkbox syntax.

**Goal:** a seat's angled through bore that no leg stands in carries a note in Holes, and Bore leg sockets' result counts them.

**Architecture:** one predicate `deadSockets(seat, world): Set<string>` in `legSockets.ts` (beside `orphanSockets`), read by the
Holes panel (a note on each such row) and by the store's `boreLegSockets` (a sentence appended to its `{ note }`). Nothing deletes.

**Spec:** `docs/superpowers/specs/2026-12-18-sloyd-dead-sockets-design.md`

## Global Constraints

- Copy (draft, the user's eye in the browser check): row note `No leg stands in this socket. Delete it if the build no longer needs it.`;
  press note `1 old socket serves no leg: see its note in Holes.` / `N old sockets serve no leg: see their notes in Holes.`
- A row is dead when ALL hold: the shape `socketRow` writes (single, headless, THROUGH, entering at `rowEntry`, `isTilted`); no leaning
  part in the world is seated along it (`isSocketOf`); no leg under the seat is waiting to re-bore into it (`staleSocketOf`, `orphanSockets`).
- A leaning seat has none. Store, panel and test layers as `CLAUDE.md` (layers test, exports test).

## Review Focus

1. A stale or orphaned leg's row (the per-leg note already speaks; the button replaces it) must NOT also get the dead note.
2. A row the press is about to replace: the count is read on the document AFTER the press, never before.
3. A refused press (a string) says only the refusal.
4. A seat in an assembly or turned: the predicate reads world parts (`worldParts`), as the panel's `board` is.
5. A blind or straight bore along no leg: never dead.

### Task 1: the predicate and its copy

**Files:** `src/document/legSockets.ts` (`deadSockets`, `SOCKET_DEAD`, `socketsDeadNote`), `src/document/document.ts` (re-export),
test `src/document/legSockets.dead.test.ts`.

- [ ] Tests: a bored stool: none; a leg deleted: exactly its row; a leg moved +20" in x: its row; a leg moved 3" (orphan, waiting): none;
  a hand-added tilted through row along no leg: dead; the same row blind: not; a straight through row: not; a leaning seat: none;
  `socketsDeadNote(1)`, `(3)` verbatim.
- [ ] Run: red (not exported). Implement. Run: green. Mutate: drop the waiting exclusion; drop the shape test; read `legsUnder` instead of every leaning part.

### Task 2: the panel note and the press's count

**Files:** `src/panels/Holes.tsx` (`HoleRowView` takes `dead`), `src/store/store.ts` (`boreLegSockets` appends `socketsDeadNote`),
tests `src/panels/Holes.deadSockets.test.tsx`, `src/store/store.deadSockets.test.ts`; restage `store.staleTurnPins.test.ts` T3 (its
second press now returns the count).

- [ ] Store tests: the three-legged stool, a stale turn, press: `{ note: '3 old sockets serve no leg: see their notes in Holes.' }`; a
  leg deleted, press: the 1-form; a freshly bored stool, press: null; a refused press: the refusal string alone.
- [ ] Panel test: a leg deleted, the seat's Holes shows the row note exactly once, on that row's block; the ✕ removes it and the note goes.
- [ ] Mutate: the count read before the press; the note on every socket-shaped row.

### Task 3: records and browser

- [x] Records: `docs/module-map.md` (`deadSockets`, the store test). No invariant: the predicate is a read-only note, no new ONE home
  beside `legSockets.ts`'s existing pairing; the review asked for none.
- [ ] Browser (dev :5199, a NEW duplicate of the three-legged stool): delete a leg, read the note, press Bore leg sockets, read the count,
  delete the row with its ✕. Record `docs/browser-verification-dead-sockets.md`. The user judges the wording.
- [ ] Full suite in a worktree; final review (opus); fu 1121 BUILT status in its entry.
