# Sloyd — a seat's turn or move carries its legs (fu 1117, narrowed) — design

2026-12-18. Status: APPROVED (the user: "Yes, go ahead, use your best judgement" to measuring fu 1117 first, then "Yes, go ahead" to the design). Every call below is
Claude's, recorded with its reason and its measurement, for the user to approve or overturn.

## The measurement (2026-12-18, the staked stool through the store, after fu 1118 and fu 1119 shipped)

fu 1117 said a turn or move of a pinned leg unseats the joint "and a re-pin alone cannot mend it". Since fu 1118, Bore leg
sockets again re-pins what it re-bores, so the premise was re-measured. Front right + Back left pinned (one closure), 1" sockets
with fitted tenons:

| Edit | right after | after **Bore leg sockets again** |
|---|---|---|
| Leg moved 1/2" (Position field, or the gizmo) | that leg stale | all pinned |
| Leg turned 90° (Turn) | that leg stale | socketed; Front right `misaligned`: its stored side (width, max) now meets another bore (refused); the length max side works |
| Seat moved 1/2" sideways, or 1/2" up | all four stale | all pinned |
| Seat turned 180°, or mirrored | all four stale | all pinned (by luck: the pinned closure is diagonal, so the swap lands on the same pair) |
| **Seat turned 90° or 270°** | all four stale | **all four `half`**: the button re-pairs rows to legs by place, and the seat rows' pin keys stay on their ROW, which turned with the seat to another leg: Front right's pinned row now serves Back right. Two pins sit on legs never pinned, and the pinned legs' new rows carry none |
| Whole stool moved together | nothing breaks | (nothing to do) |

So moves already take two steps (the note, the button), a leg turn takes a real choice, and a seat turn of 90° or 270° is a
DEFECT, older than fu 1118 (since fu 1106's R8, the button keeps a row's pin keys): the pins land on the wrong legs, and the
cure is to choose the pin again on both pinned legs and remove two stray pins.

## Intent

The seat's sockets and pins belong to the LEGS: when the seat turns or moves, its sockets follow the legs (which did not move),
each keeping its row (and so its pin) with the leg it served before the edit. This fixes the 90° scramble and removes the button
for a seat move, through fu 1119's seat follow, which already re-bores "by the BEFORE pairing".

## Approaches

- **(A) The seat follow widens to a seat's turn and move (Claude's pick).** fu 1119's `followLegs` seat group is keyed on the
  BEFORE pairing (leg → row id), which is exactly what the button lacks after a turn. Widening its trigger from "a size changed"
  to "a size, the place or the turn changed" re-bores each row at its own leg and re-pins, in the edit's undo step.
- **(B) Bore leg sockets pairs by pin.** Make the button carry pin keys by leg when it re-pairs. Rejected: after the turn the
  button has no record of which row served which leg (`staleSocketOf` names a different row for every leg at 90°); the
  pairing exists only in the edit that broke it.
- **(C) Refuse a turn on a pinned seat.** Rejected: a turn is a legitimate edit (the seat's grain), and the follow can carry it.

## Design

**D1. Trigger.** A seat (fu 1119's test: not leaning, carried a socket of some leg before the edit) is followed when its world
size, position, `rotation` or `mirrored` changed. Legs are unchanged: a leg's move or turn still does not follow (D4).

**D1a. Amended at build (final review).** `mirrored` is dropped from the trigger: it reaches `updateBoards` from no control (the
Mirrored checkbox is `mirrorLinkedPart`, a linked part's own path) and does nothing on a plain part, so the planned mirror test
passed with nothing changed. A linked seat's mirror is not followed (fu 1120). Found at build: `followPlan` judged each re-bore
against the rows still in their OLD places, so after a 90° turn every re-bore met a row about to move and all were skipped; it
now judges each against the other followed rows' new places, dropping one faulting re-bore at a time (final review: one, not
every faulting one, so two that meet only each other lose one), `socketed` kept in `legsUnder` order. Also found at build: a
turned seat's rows store their pin side in the seat's OWN frame, so the kept side faced another way in the room (refused at 270°,
silently a quarter turn off at 90°); `followSocketPins` maps it to the face now facing the same world way (`turnedSide`).
Found in the browser check (row 5, `a66704c1`): the remap must cover every re-bored pin row of the turned part BEFORE any re-pin;
one at a time, a closure of linked legs (one pin) was planned from a remapped row and an old one and refused ("the pin in two
places"), so a half turn left the three-legged stool's linked legs misaligned.

**D2. Paths.** `updateBoards` (the Position fields, the Turn select; its `follows` gate gains `position`, `rotation`,
`mirrored`) and `translateBoards` (the Move tool's commit, `moveGroupTo` outside a gesture) call `followLegs` in their own
`edit()`; a gesture (a gizmo drag) does not follow, as fu 1119 D6. `translateBoards` passes its item ids; a moved ASSEMBLY's
parts are not followed one by one (its parts all move together, so nothing breaks; a seat moved alone inside an assembly is
reached by selecting it).

**D3. Unchanged machinery.** The seat group, `socketDoc` with the BEFORE `follow` map, fitted tenons re-fitted by `fittedTop`,
`followSocketPins` limited to the re-bored rows (fu 1119 D5a), skips as before (a seat moved off its legs: the plan refuses or
re-bores nothing, the sockets stay stale and the note says so). A whole stool moved together re-bores nothing (inv 4: the same
document).

**D4. Not followed (Claude's calls).** A leg's move: the note and the button already cure it in two steps, and a leg is often
moved on its way somewhere else (a follow would re-bore at every stop). A leg's turn: it changes the leg's splay direction, so
the pin's side may have to change (measured: the stored side meets another bore); that is the user's choice, and the button
leaves the joint `misaligned`, which says so. Both recorded under fu 1117 as record-only.

**D5. The button's own scramble stays reachable** for a seat turned inside a gesture or before this round (a project saved
turned and stale): recorded as a new follow-up (record-only), since this round's follow removes the common path.

## Not changing

No schema change, no new words, no new refusal. Inv 4. Held points: both paths already run `judgeHeld`.

## Tests (TDD; mutate each)

1. Seat Turn 90° → every leg socketed, Front right and Back left `pinned`, Front left and Back right carry no pin key on either
   half; each pinned leg's row id is the row it had before. Same for 270°. One undo returns the pre-edit document.
2. Seat moved 1/2" (Position field) and 1/2" up → all socketed and pinned, no button.
3. Seat moved through `moveGroupTo` (not gesturing) → all socketed; inside a gesture → stale.
4. The whole stool moved together → the follow changes nothing beyond the move (each row equal to before, translated).
5. Leg moved, leg turned → stale as today (D4).
Mutate: no `rotation` in the gate → 1 red; no follow in `translateBoards` → 3 red; a leg's move followed → 5 red.

## Browser check (dev, a duplicate of the pinned stool)

Seat Turn 0° → 90° → no note, both pinned legs `Pinned.`, the other two show no pin; Undo; Seat Position X +1/2" → no note.
