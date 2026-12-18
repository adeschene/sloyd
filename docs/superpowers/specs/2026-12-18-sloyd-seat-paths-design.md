# Seat paths that skip the follow (fu 1120 (b)) — short design

**Status:** DRAFT 2026-12-18 (the user: "Yes, go ahead": measure fu 1120 (b)'s four paths, then a short design). Awaiting review.

## Intent

Since fu 1117 a seat's typed turn or move, and a Move-tool or gizmo move outside a gesture, carry its legs (`followLegs`: each
socket row re-bored at the leg it served BEFORE, its pin kept on that leg). Four other ways to move or reflect a seat do not,
and they are the reachable way in to fu 1120 (a)'s scramble and fu 1121's stray sockets. The goal: every edit that moves or
reflects a seat while its legs stay put carries the legs the same way, in the edit's one undo entry.

## Measured (2026-12-18; scratch test on `stoolDocument`, bored with fitted tenons, Front right + Back left pinned; kept outside the repo)

| Path | After the edit | Bore leg sockets after |
|---|---|---|
| Typed seat turn 90° (control, fu 1117) | all seated, both pinned | — |
| `turnAssembly`, the seat grouped alone, 90° / 270° | every leg unseated (stale note) | mends (fu 1120 (a)): two steps |
| `turnAssembly` 180° | all seated, both pinned (the diagonal closure's symmetry) | — |
| `turnAssembly`, the whole stool grouped | all seated, both pinned (rigid) | — |
| `mirrorAssembly`, the seat grouped alone | all seated, ALL FOUR joints `half` (each row's pin now under the mirror leg); no stale note (every socket is still on a leg) | mends |
| `mirrorAssembly`, all four legs pinned | all read `pinned`, each leg now holding its mirror neighbour's row pin: silent | — |
| `mirrorLinkedPart` on a linked seat | as `mirrorAssembly`: all four `half` | mends |
| Align (seat to another part, 1/4") | every leg unseated (the typed 1/4" move follows) | mends |
| Align, distribute, pitch, space (`applyDeltas` → `translateItems`) | the same: no follow at all | — |
| Posture (upright, on edge) | every leg unseated | nothing to bore |

fu 1117's record that a linked seat's mirror "comes out right" held for its diagonal case only; a single-axis mirror scrambles
every pin.

## Approaches

- **(A) Each path calls `followLegs` in its own edit (recommended).** `applyDeltas` as `translateBoards` does; `turnAssembly`
  and `mirrorAssembly` over the instance's world parts; `mirrorLinkedPart` over the part's storage users. The follow already
  skips what it cannot do and pushes nothing for no change. Its gate gains a REFLECTION test (the part's world side, `sideAt`,
  changed), which fu 1117 dropped because no control reached it; two do now.
- **(B) Fold the follow into `edit()` itself** (every edit compares seats before and after). Rejected: it would run inside
  gestures and Undo paths that must not follow, and inv 4's no-op identity becomes every edit's cost.
- **(C) Leave the paths and make Bore leg sockets the remedy** (it mends every case today). Rejected: the mirror cases leave no
  stale note, so nothing tells the user to press it, and the all-pinned mirror reads right while being wrong.

## Design (A)

1. `applyDeltas` (Align, distribute, pitch, space): `edit((doc) => followLegs(doc, moved, ids))`; these actions are already
   refused mid-gesture.
2. `turnAssembly`, `mirrorAssembly`: `followLegs(doc, next, ids)` with `ids` the instance's world parts (every copy's, when
   the definition is shared). A seat whose legs are in the same instance moves with them, re-bores into the same places, and
   the result must equal the plain edit (no change pushed beyond the turn itself).
3. `mirrorLinkedPart`: the same, `ids` the part's world users.
4. The follow's seat gate (`resized`) adds "its world side changed" (reflected), so a mirror that moves no min corner still follows.
5. A reflected seat's pin keeps its WORLD side (the legs did not move), mapped as `turnedSide` does for a turn: a mirror flips
   `pinFrom` on the reflected axis. Claude's call, for review: the alternative (the pin reflects with the seat) would put each
   pin on the far face from where the user placed it.

**Not in scope:** posture (a seat set upright or on edge has no legs under it: nothing to follow; the button bores nothing);
a leg's own move or turn (fu 1120 (c)); fu 1121's stray rows (fewer new ones once this ships; its cleanup stays a decision).
Side note, record-only: when a move leaves a linked leg pair half under the seat, Bore leg sockets refuses with "Its copies stand
over different legs (Front right, Back left)", which reads as about the seat's copies; it names the leg's.

## Tests and checks

Per path: the measured fixture before and after (every leg seated, the pinned pair `pinned`, each pin's world side unchanged),
one undo entry, the whole-stool group turn a no-op beyond the turn; the all-pinned mirror keeps each leg's own pin. Mutations:
drop each call site, drop the reflection gate, reflect the pin side. Browser (dev): the seat grouped alone and turned 90°, then
mirrored; an Align of the seat. No schema change, no new words.
