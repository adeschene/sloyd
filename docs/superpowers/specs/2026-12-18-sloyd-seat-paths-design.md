# Seat paths that skip the follow (fu 1120 (b)) — short design

**Status:** APPROVED 2026-12-18 (the user: "Yes, go ahead, use your best judgement"; fu 1123 filed as proposed). Plan: `docs/superpowers/plans/2026-12-18-sloyd-seat-paths-plan.md`.

## Intent

Since fu 1117 a seat's typed turn or move, and a Move-tool or gizmo move outside a gesture, carry its legs (`followLegs`: each
socket row re-bored at the leg it served BEFORE, its pin kept on that leg). Four other ways to move or reflect a seat do not, nor does a Move of a seat grouped alone (fu 1117's own hole),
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
| `mirrorAssembly`, all four legs pinned, two distinct pins (each linked pair its own) | all four `misaligned` (each row's pin now under the mirror leg); with one pin for all four it reads `pinned`, the pins being alike | — |
| Move (`moveGroupTo`) of the seat grouped alone, the INSTANCE selected | every leg unseated: `followLegs` matches `ids` against world part ids, so an instance id follows nothing (the plain seat's same move follows): a hole in fu 1117 | — |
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
- **(C) Leave the paths and make Bore leg sockets the remedy** (it mends every case today). Rejected: after a mirror every socket
  still sits on a leg, so no stale note points the user to the button (each leg's Round tenons panel does note `half` or
  `misaligned`), and every turn or move costs two steps where the typed edit costs one.

## Design (A)

0. ONE rule at every call site: the edited items' ids are expanded to their WORLD parts (an assembly instance to every part under
   it, every copy's) before `followLegs` reads them. This closes fu 1117's own hole (`translateBoards` from Move and the gizmo,
   the instance selected) as well as the paths below.
1. `applyDeltas` (Align, distribute, pitch, space): `edit((doc) => followLegs(doc, moved, worldIdsOf(ids)))`; these actions are
   already refused mid-gesture.
2. `turnAssembly`, `mirrorAssembly`: `followLegs(doc, next, ids)` with `ids` the instance's world parts (every copy's, when
   the definition is shared). A seat whose legs are in the same instance moves with them, re-bores into the same places, and
   the result must equal the plain edit (no change pushed beyond the turn itself).
3. `mirrorLinkedPart`: the same, `ids` the part's world users.
4. The follow's seat gate (`resized`) adds "its world side changed" (reflected), so a mirror that moves no min corner still follows.
5. A reflected seat's pin keeps its WORLD side: the tenon's pin is on the leg, and the leg did not move, so a socket pin that
   reflected with the seat would not meet it. The follow's pin re-pin already takes the leg as the truth (`followSocketPins`,
   fu 1118; fu 1120 (a)); the plan's first task checks it handles a reflection once the gate admits one, before any
   reflect map (as `turnedSide` is for a turn) is added.

**Not in scope:** posture (a seat set upright or on edge has no legs under it: nothing to follow; the button bores nothing);
a leg's own move or turn (fu 1120 (c)); fu 1121's stray rows (fewer new ones once this ships; its cleanup stays a decision).
Side finding, proposed as its own follow-up (fu 1123, the user's call): when a move leaves a linked leg pair half under the seat,
Bore leg sockets refuses with "Its copies stand over different legs (Front right, Back left)", which reads as about the seat's
copies; it names the leg's.

## Tests and checks

Per path: the measured fixture before and after (every leg seated, the pinned pair `pinned`, each pin's world side unchanged),
one undo entry, the whole-stool group turn a no-op beyond the turn; the all-pinned mirror with distinct pins keeps each leg's
own pin; a Move and an Align of the seat grouped alone (the instance selected) follow. Mutations:
drop each call site, drop the reflection gate, reflect the pin side. Browser (dev): the seat grouped alone and turned 90°, then
mirrored; an Align of the seat. No schema change, no new words.

## Amendment after the final review (2026-12-18)

- **A seat's own mirror (`mirrorLinkedPart`) stays wired, but in practice it is refused.** The measurement behind "it follows" had a
  partner over no legs, and the pin came right only because the pin remap wrote the SHARED rows. A Shape's one row set serves
  every user, so the re-bore is judged over every copy. Both layouts measured were refused: a partner over its own legs, and one
  over none. A refused group now writes nothing, so the result is the plain mirror. Its joints read `misaligned` or `half` in
  each leg's panel note, as before this round. A layout every copy agrees on would follow. No test distinguishes wired from
  unwired; the wiring is kept because it is the approved path and is safe both ways. (Claude's call: unwired in `98645554`,
  re-wired after the advisor's check that it changes no measured result.)
- **A refused seat group has no pins followed** (`followSocketPins` takes only rows of groups whose re-bore was not refused; a
  re-bore with nothing to change still re-pins). Before this, a refused turn of one copy of a shared seat remapped the shared
  rows' pin sides and broke the copy that did not move. This also changes fu 1117's typed seat turn when its re-bore is refused:
  the pin sides are no longer remapped; Bore leg sockets re-plans them from the leg (fu 1120 (a)).
- **The placed-anew gate also asks that a fitted tenon still reach the seat's top.** A move exactly along parallel legs' axis keeps
  every row coaxial and was skipped, leaving the tenon short.
