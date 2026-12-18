# Sloyd — re-boring a stale-turned seat keeps each pin with its leg (fu 1120 (a)) — design

2026-12-18. Status: APPROVED (the user: "Start fu 1120 (a), write up the short design", then "Design approved with widening
for Q1; write the plan and build it"): D4, D5 as drafted; Q1 (b). fu 1121 still a proposal only.

## Intent

Bore leg sockets again, pressed on a seat whose sockets went stale by a TURN, should leave every pin where the legs say it
is: on the same leg, along the same line in the room. Today it hands each pin to whichever leg the button re-pairs its row to.

## The problem (measured 2026-12-18, through the store; record in fu 1120's Status)

A seat turned without the follow: rotation written raw (a save from before fu 1117), or today through the UI by grouping the
seat alone and turning the assembly (`turnAssembly`, fu 1120 (b)). Then **Bore leg sockets again** (`boreLegSockets`, tenoning):

| Stool, pins | 90° / 270° | 180° |
|---|---|---|
| `stoolDocument`, one diagonal closure pinned (Front right + Back left) | each leg re-bored into a NEIGHBOUR's row, with its pin keys: all four joints `half` (two pinned tenons over bare rows, two pinned rows under bare tenons) | pinned, by the closure's symmetry only |
| the same, all four legs pinned | all four read `pinned`, but EVERY tenon's pin keys changed: fu 1118's re-pin took the neighbour row's side, so each pin moved on its leg (silent; the leg may be bored already) | pinned, tenons unchanged |
| fu 1118's three-legged stool, all pinned | 90°, 180° and 270°: no old row pairs (`orphanSockets` needs a parallel axis), three NEW bare rows are added beside the three old pinned ones (3 → 6 holes): all three `half` | (same) |
| `stoolDocument`, legs UNLINKED, Front right alone pinned | Front right and its new row's leg `half` | every leg still SEATED (no stale note): Front right and Back left `half` before the button and after it (the button re-bores nothing): Q1 |

The cause: a seat already stale has no BEFORE pairing, so the button pairs rows to legs by place (`staleSocketOf`,
`orphanSockets`), and the pin's halves are stored apart: the tenon's on the leg (`pinDiameter`, `pinAt` from the shoulder, the
line as `pinAcross`/`pinTurn`/`pinTilt`), the socket's on the row (`pinAcross`/`pinFrom` in the SEAT's frame, `pinAt`,
`pinDepth`, `pegMaterial`). A row's half goes with the row (round pins spec R8). On a symmetric stool a stale 90° seat is
geometrically the same as a right one pinned on the other diagonal: only the legs' tenons tell them apart.

## Design

**D1. The leg is the truth.** The leg did not move; its tenon's pin line, in the room, is where the pin was. For every joint
the re-bore SEATED that was not seated before the button (its socket stale or orphaned), the pin is planned from the LEG.

**D2. Where.** fu 1118's `followSocketPins` (`roundPinPlan.ts`), which `boreLegSockets` already runs on its re-bore inside the
same `edit()`; one undo step. Its gate widens for these joints only (seated now, not seated in `before`); a joint seated before
keeps fu 1118's rules unchanged (D2 there: left alone unless the button broke it). The seat follow (fu 1119, 1117) passes
`rows` and its own BEFORE pairing: unchanged.

**D3. Which joints, and what happens.** Among the joints D2 names:
- **Tenon pinned** (any row reading: `half` over a bare or new row, `misaligned`, or `pinned` with a row whose side is not on the
  tenon's line): re-pinned from the leg (D4) through `repinOne` (fu 1113 P4, P5 (A): refused twice → skipped, the joint keeps
  what it has).
- **Tenon bare, row pinned**: the row's half is CLEARED (`roundPinPlan(…, null)` on that joint, the ONE writer). It was another
  leg's pin. Read into the carry pool (D5) first.
- Neither pinned: nothing.

ORDER: the pool is read from `before`, then every clear, then every re-pin. Re-pinning before clearing would judge each new
pin against pins about to go (`roundPinPlan` refuses a pinned feature that GAINS a fault): fu 1117's trap with rows about to move.

**D4. The spec from the leg (Claude's calls).** `diameter`: the tenon's `pinDiameter`. `at`: kept on the leg (`pinOnLeg`'s
conversion, from the tenon's `pinAt`), no draw (every joint Bore leg sockets bores is staked, fu 1118 D3). **Side**: the
socket side whose world direction lies along the tenon's pin line (`tenonPinDir` through the leg's frame; a staked pin is level,
along a seat dimension). The row's own stored side when it is on that line (so fu 1118's case, a correct stale row, plans
exactly as today); else, of the two faces on that line, the first `roundPinSides` lists (the order the default pin uses).
No side on the line (a leg turned too: fu 1120 (c)) → skipped.
The ENTRY FACE is inferred, not stored: the tenon keeps a line (`foldPin`), and a stale seat's row side turned with it.
`roundPinSides` lists a staked joint's sides by their stop, shortest first, so "first on the line" is the NEAREST edge along the
pin's line, which is where "straight in from the edge" puts a staked pin. Measured (scratch harness): on the diagonal stool
(Front right, Back left) and the three-legged stool (Legs 1–3), at 90°, 180° and 270°, the nearest face on the line is the
face the pin entered from before the turn, every time. A pin a person deliberately entered from the FAR edge would move to the
near one: the pin's line and its place on the leg are kept, its entry face may change.

**D5. Depth and peg wood.** From the row when its own side was kept (today's behaviour). Else carried from the POOL: the pin
keys of every row that held a socket pin in `before` and that no PINNED tenon was seated in there (the pins this button
displaces; amended at build, final review: "no leg seated in" would miss Q1 (b)'s pinned row, which sits under a bare tenon). If
the pool agrees: a through pool → through; a stopped pool → that side's own stop for the pin (`roundPinSides`' `stoppedLength`,
fu 1116 (b); a depth typed from another face is not carried to this one); its `pegMaterial` if all agree. A pool that disagrees
(two closures pinned differently) → through if any is through, else the side's stop; no peg wood (the part's, as an unpicked
peg reads). Claude's call: a peg wood is a choice per seat in practice; a depth is a face's.

**Q1 (the user's call). The 180° stale turn with an uneven pin set.** With unlinked legs and one leg pinned, a 180° turn leaves
every leg SEATED, in the diagonal leg's row: no stale note, and the button re-bores nothing. Two joints read `half` (a pinned
tenon over a bare row, a pinned row under a bare tenon) and stay so. D2 as drafted does not reach them: fu 1118's approved D2
leaves a joint seated before the button and not pinned there alone. Options: (a) leave it (the Pin block shows `half`; a
re-pick fixes the leg's joint, the stray row half stays until its own Pin is set to None); (b) widen D2 for this signature
only: within one seat's leg sockets, a pinned tenon over a bare row AND a pinned row under a bare tenon, both before the
button. Claude recommends (b), gated by that signature (`roundPinPlan` writes both halves; whether any other path leaves one half alone is to be
checked at plan time, and if one does, the gate narrows), with the
caveat that the button is not what a person would press there (nothing reads stale): the fix only helps if they press it.

**D7. Scope (final review, Important 1, fixed at build).** The pass takes the pressed seat's id: candidates only in that seat
and in a copy of it whose rows the re-bore rewrote; the Q1 (b) signature only on that seat. Found: a press on one stool rewrote
another stool's signed pins, and a press that should do nothing wrote an undo entry (inv 4). Test: two stools in one document.

**Q1 (b)'s gate, checked at build (by reading, not measured).** Other ways a seat can carry both halves of the signature: a leg's tenon removed and added
again (its row keeps the pin, the new tenon is bare) beside a leg whose socket row was deleted and bored again (the tenon keeps
its pin over a bare row). Both are pins already broken (`half`); the pass makes each leg's pin whole from its tenon and clears
the orphaned row half, which is the leg-is-truth rule, so the gate is not narrowed. A leg's own move or turn (fu 1120 (c)) does
not make the signature: a moved leg is unseated (a candidate by D2 anyway), a turned one reads `misaligned`.

**D6. One home.** Nothing new decides a pin: every write is `roundPinPlan` (inv 58). The side-from-line helper sits beside
`turnedSide` and `sideDirection` in `roundPinPlan.ts` (it is `turnedSide`'s question asked of the tenon, not of a turn).

## Not changing

No schema change, no new words, no new refusal (the button never refuses for a pin). The pairing itself (`staleSocketOf`,
`orphanSockets`, `copyPlan`) is untouched: which row a leg gets does not matter once the pin follows the leg. Held points:
`judgeHeld` as today.

## Non-goals (recorded)

- The three-legged stool's OLD rows, left in the seat beside the new ones (3 → 6 holes, still carrying their pins): the button
  never deletes a row, and an unpaired stale socket is older than pins. Proposed as a new follow-up (fu 1121); D3 does not
  clear their pins (no leg is seated in them).
- Preventing the stale turn: `turnAssembly`, the linked mirror, Align and space evenly following the seat (fu 1120 (b)).
- A leg's own move or turn (fu 1120 (c)).

## Tests (TDD; mutate each)

1. `stoolDocument`, the diagonal closure pinned, seat turned raw 90° and 270°, then `boreLegSockets` → Front right and Back
   left `pinned`, Front left and Back right carry no pin on either half; every tenon's pin keys exactly as before; each
   socket pin enters from the same world side as before (`pinWorldSide`); one undo returns the stale document. Mutate: no
   widened gate → `half`; no clearing → Front left and Back right `half`.
2. All four pinned, 90° and 270° → all `pinned`, every tenon's pin keys unchanged (today: all changed). Mutate: side from the
   row (today's `pinOnLeg`) → tenons change.
3. The three-legged stool, 90°, 180°, 270° → all three `pinned` on the NEW rows, tenons unchanged, the old rows untouched
   (non-goal). Measured in the scratch harness before the build: a re-pin from each leg's line, nearest face, side's stop, is
   accepted with the old pinned rows still in the seat, and leaves every tenon's keys exactly as before. Mutate: no pool → the
   stopped depth lost (through).
4. fu 1118's own tests unchanged and green (a correct stale row keeps its side: D4's first branch). Mutate: always the
   `roundPinSides` order → a fu 1118 test whose pin enters from the second face goes red (found or built at plan time).
5. The turnAssembly route (Group the seat, turn 90°, Bore again) → as test 1. (180° on the diagonal fixture passes today and
   cannot fail: not a test.) Only if Q1 (b): unlinked legs, Front right alone pinned, 180°, Bore again → Front right `pinned`,
   Back left no pin. Mutate: no signature gate → a pre-existing `half` elsewhere is rewritten.
6. A seat with no pins → the document is exactly `socketDoc`'s (inv 4).

## Browser check (dev, a duplicate of the staked stool)

Group the seat alone, turn the assembly 90° → the stale-socket note → Bore leg sockets again → `Pinned.` on Front right and
Back left, no Pin on Front left and Back right, each leg's Tenons block pin unchanged; Undo once → the stale state.
