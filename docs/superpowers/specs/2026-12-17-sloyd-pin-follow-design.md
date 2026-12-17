# Sloyd — pins follow the leg (fu 1113) — design

2026-12-17. Status: APPROVED with P5 (A), skip (the user: "write the fu 1113 design", then "Design approved with skip; write the plan and build it").

## The problem (measured, not assumed)

A staked joint's pin is stored on both halves: the seat row's `pinAt`/`pinAcross`/`pinFrom`/`pinDepth` and the leg tenon's
`pinAt`/`pinAcross`/`pinTurn`/`pinTilt` (inv 58, fu 1106). A **lean edit** (or a **section edit**, width or thickness) already
runs the LEG FOLLOW in the same `edit()` (`followLegs`, `store.ts`; fu 436 + 448, `2026-12-09-sloyd-leg-follow-design.md`):
a levelled leg is re-levelled at its old top, and every socket it had is re-bored into the same row. The re-bore keeps the
pin keys (round pins spec R8, `roundPins.carry.test.ts`), but nothing recomputes them, so the two halves' bores no longer meet.

Reached in the browser (fu 1115 check, row 3): Leg 1's Rake 12° → 13° on the staked stool → `The pin's bores don't line up —
choose the pin again to re-bore them.`; choosing the pin again → `Pinned.` That re-pick is the whole cure; fu 1113 makes it part
of the edit.

## Scope: where the leg follow runs, and nowhere else

**P1. When.** At the end of `followLegs`, after the levels and the socket re-bores, and only there: a lean edit (`setLean`,
never Clear: Clear does not follow today) and a section edit outside a gesture (`updateBoard` with `width`/`thickness`). One
`edit()`, one undo step, exactly as the follow.

Not turns or moves: neither runs the follow today, so their sockets are not re-bored either; a moved or turned leg's joint is
unseated or misaligned as a whole, and a pin re-pick could not mend it. Not edits of the SEAT (its thickness moves the far
walls; a `stops-short`/`breaks-out` fault then names it, as today). Both recorded as non-goals (follow-ups at build time).

**P2. Which joints.** Every round-tenon joint (`tenonJoints`) whose tenon part is one of the follow's edited legs (with its
storage mates, as the follow walks them) and which read **pinned or drawbored** in the BEFORE document (`roundPin`). A joint
already misaligned before the edit is left alone: the edit did not break it, and re-pinning it would rewrite a pin the user has
not looked at. A rect drawbore needs nothing: a rect-tenoned part refuses a lean (apron tenons spec §6).

**P3. How.** Per such joint, ONE call of the existing writer, `roundPinPlan(after, legId, tenonId, spec)`, with `spec` the
BEFORE pin as the panel shows it (`currentRoundPin` on the before document: diameter, `at` from the face the tenon enters,
draw, side, peg wood, depth). The writer already does the closure (linked twins), the oblique decomposition (K3), the per-row
depths (K6) and every refusal; nothing new decides a pin. Joints are taken in `tenonJoints` order; a closure already re-pinned
by an earlier joint is skipped (its members read pinned).

**P4. The depth on a stopped pin (Claude's call).** The stored `depth` is tried first (the user's number). If the writer
refuses it (the new rake moved the far wall past it: `stops-short`, or left too little skin: `breaks-out`), the writer is
tried once more with that side's stop for the stored pin (`roundPinSides`' `stoppedLength`, fu 1116 (b); through when the side
has no room to stop). Reason: a changed rake is exactly what moves the far wall, and a stop the user never typed is K10's
default, which they accepted when they pinned.

**P5. A re-pin that is still refused — the one decision for the user.**
- **(A) Skip it (recommended).** The edit is written; that joint keeps its old pin keys and reads `The pin's bores don't line
  up — choose the pin again to re-bore them.` as today. This is the leg follow's own rule ("a follow that would refuse is
  SKIPPED, never refuses the edit; the panels' stale notes say it") and costs nothing new: no sentence, no refusal path.
- **(B) Refuse the whole edit** with the writer's sentence (`Can't pin Seat: …`). Stricter, but a rake that cannot carry its
  pin could then not be typed at all without first removing the pin.

## What does not change

No schema change (no stored key is added; the pins are rewritten through their existing writer). No new words (P5 (A)).
`followLegs` stays pure and never refuses. Inv 58 stands (the pin's ONE writer is `setRoundPin`'s plan; the follow calls it).
The Pin block, the Cut list and Plans read the re-pinned keys as they read any pin. Held points: the follow already re-judges
(inv 24); the pin bores are not snap targets that move independently of the parts.

## Tests (TDD; mutate each)

1. The stool, staked and pinned (stopped, `depthFor`): a rake 12° → 13° on Front right through `setLean` → every joint of its
   closure reads `pinned`; the tenon's `pinTilt` changed; one undo restores the before document exactly. Mutate: drop the call
   in `followLegs` → `misaligned`.
2. P4: a typed depth the new rake leaves `stops-short` → the side's stop for the stored pin is stored, still pinned. Mutate:
   no fallback → the joint stays misaligned.
3. **Amended at build (measured):** no rake up to 44° makes the stool's re-pin refuse (a level pin from the seat edge crosses
   any rake under the lean bound at 45° or more, and every stop fits), so (A) is tested by calling `followPins` on a follow
   result that unseats the tenon. P5 (A): a lean whose re-pin refuses on both depths (the fixture is found at build time and its refusal asserted first, so
   the test cannot pass for the wrong reason) → the lean is written, the joint reads misaligned, its pin keys untouched.
4. P2: a joint misaligned BEFORE the edit stays as it was (keys byte for byte).
5. A section edit (the leg's width, outside a gesture) on a pinned straight post (not staked) → re-pinned, through, `at` kept.
   **Amended at build (measured):** a plumb post gets no sockets from Tenon the legs, and a hand-placed straight rung's width
   edit moves its tenon off the hole (no joint left to re-pin), so the section case is the staked leg's: Front right's width
   1-1/2" → 1-3/4" keeps the closure pinned, `at` and the typed depth kept.
6. A section drag (a gesture) → no re-pin (the follow does not run), as today.
7. Clear → no re-pin (Clear does not follow), as today.

## Browser check (dev, a duplicate of the staked stool)

Rake typed on a pinned leg → `Pinned.` at once (no re-pick); Undo → the old rake and pin in one step; a typed stop the new rake
cannot hold → the side's stop shown in `Bored from`; the Cut list's `bored N.N° off square` follows the new rake.
