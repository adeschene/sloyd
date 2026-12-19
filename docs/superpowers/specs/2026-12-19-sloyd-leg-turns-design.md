# Sloyd — a leg's own turn, move and mirror carry its joint (fu 1120 (c)) — design

2026-12-19. Status: DRAFT for the user. The user ruled before it: a leg's turn **keeps its world splay** ("Keep the world splay;
yes, write the short design"). Every other call below is Claude's, with its reason and its measurement, for the user to approve or
overturn. One question is open (Q1).

## The measurement (fu 1120 (c), 2026-12-19; the four-legged stool through the store, all four legs pinned)

- **A leg's move** (typed, gizmo, Move/align, grouped alone, both linked legs, all four, unlinked): the joint is lost (stale note)
  until Bore leg sockets is pressed; one press puts every pin back exactly. A chore, never wrong.
- **Moved off the seat:** nothing to re-bore into; the press refuses with fu 1123's words, or names the old socket dead (fu 1121).
- **A leg's turn** today turns its splay with it (the lean is stored in the leg's own frame). Unlinked, one press comes out right at
  every angle. Linked (as the stool ships): 180° leaves the pin `misaligned`; 270° reads `pinned` but moves the pin of the
  UNTURNED partner (the press rewrites the Shape's shared tenon pin keys).
- **A leg's own mirror:** one press, every pin unchanged.

And for this design (probe, 2026-12-19): holding a turned leg's WORLD slopes, the leg occupies exactly the same place in the room
(same axis, same eight corners); only which face is which changes, a spin about its own axis. On a square-set lean the spin equals
the turn. On the stool's twisted lean the facing rule (`chooseFace`, `leanTwist`) re-squares the leg to its sightline, so the
spin is the turn only when the stored `face` (width ↔ thickness) is also swapped on a quarter turn: kept, a 90° turn spins 180°
and a 270° turn spins nothing.

## Intent

A leg's turn chooses which face shows; its splay, foot and socket stay where they are. A leg's move or mirror carries its socket
and pin in the same edit, as a seat's already do (fu 1117, 1119, 1120 (b)). No edit ever moves the pin of a leg it did not touch.

## Design

**D1. A leaning part's Turn keeps its world lean.** `updateBoards` with `rotation` on a leaning, UNLINKED part (any leaning part,
not only legs: the rule is the lean's) writes, with the new turn, the slopes re-expressed so `worldSlopes` is unchanged, and on a
quarter turn of a twisted (not square-set) lean the stored `face` swapped, so the leg spins about its axis by exactly the turn
(Claude's call, from the probe: without the swap the Turn select would give only 0° or 180°, and 90° and 270° would differ). The
one home is `lean.ts` (a `turnedLean(b, rotation)`, inv 57's ONE home). An assembly's turn is a rigid turn of everything in it
and is unchanged. A linked leaning part: Q1.

**D2. The leg follow takes a leg's own edits.** `followLegs` today follows a leg only on a lean or section change (fu 1120 (b)'s
`seatsOnly` comment names this gap). It widens to a leg's `position`, `rotation` and reflection (`sideAt`), on the paths a seat's
already take: `updateBoards` (Position fields, Turn), `translateBoards` (Move tool, `moveGroupTo` outside a gesture),
`applyDeltas` (Align, distribute, pitch, space) and `mirrorLinkedPart` (drops `seatsOnly` for a leg). The machinery is
unchanged: re-level a levelled leg (a spin tilts its level cuts, like a lean edit), re-bore by the BEFORE pairing into the SAME row,
re-fit a fitted tenon (`fittedTop`), re-pin. One undo entry. A follow that would refuse is skipped, never refuses the edit (the
stale note says so, as today).

**D3. Which half holds the pin.** A move or mirror: both halves as they were (measured: the press restores them exactly). A turn
(D1, the leg spun in place): the SEAT's half holds it, since the peg showing on the seat is what the user chose and placed; the
tenon's pin keys are re-derived to meet it (`roundPinPlan`, the ONE writer). Claude's call: the alternative, the pin spinning with
the leg, moves a hole in the seat's top for a change of which leg face shows.

**D4. Never move an untouched leg's pin.** In the follow and in Bore leg sockets alike (`followPins`, `followSocketPins`,
`staleLegPins`): a re-pin that would change the pin place or side of any joint whose leg the edit did not touch is skipped, and
the joint is left `misaligned` with its existing note. This closes the measured 270° defect, also for the button.

**D5. Not followed.** A gizmo drag (as the seat's, fu 1119 D6: a drag passes through many places). A leg moved off every seat (nothing
to re-bore into; fu 1121 and 1123 say what is left). An assembly's turn or mirror of a leg grouped alone keeps fu 1120 (b)'s
`seatsOnly` rule unless the build finds it free to include (Claude's lean: include it, measured first).

## Q1 (for the user): a LINKED leaning leg's turn

A linked leg's lean (slopes and face) lives on its Shape, shared with its copies, and its turn is its own. So keeping one copy's
world splay would rewrite the Shape and swing every other copy's splay. The stool's diagonal pairs are built exactly this way: Back
left is Front right's Shape turned 180°, splay and all. Options:
- **(a) Claude's pick: a linked leaning part's Turn keeps today's meaning** (the splay turns with it, as the link requires), followed
  per D2 where the new axis still meets its socket (it rarely will), else stale as today; D4 keeps every other copy's pin put.
- **(b)** Refuse a linked leaning part's Turn (new words: "linked: unlink it to turn it alone").
- **(c)** Turn every copy of the Shape together (one Turn spins them all, each keeping its world splay).

## Not changing

No schema change. No new words under (a). Inv 4 (an edit that changes nothing follows nothing), inv 44 (`axisFrame` the turn
table), inv 46 (every edit through `treeEdit.ts`), inv 57 (`lean.ts` the lean's ONE home; `position` the pre-lean min corner),
inv 58's prohibition (no pin fault judged inside `tenonFaults`, `holeFaults` or `seatedIn`).

## Tests (TDD; mutate each)

1. `turnedLean`: for every start (rotation 0–270 × face × square/twisted) and every turn, `worldSlopes` unchanged, the axis
   unchanged, the eight corners the same set, the spin equal to the turn (sign included).
2. An unlinked pinned leg Turned 90°, 180°, 270°: foot and axis unchanged, seated, `pinned`, the seat's pin place and side
   unchanged, every other leg's `pinView` unchanged, one undo entry; undo restores the document.
3. A leg's move by each path (typed X, Z; `moveGroupTo`; Align): seated and `pinned` with no button, every `pinView` unchanged.
   A gizmo drag: stale, as today.
4. A leg moved off the seat: no follow, nothing else written; the press says fu 1123's words.
5. A linked leg's mirror: seated, every pin unchanged, no button.
6. D4: the measured 270° linked turn (Q1 (a)): Back left's `pinView` unchanged after the edit AND after Bore leg sockets; Front
   right left `misaligned` if it cannot be re-pinned alone.
7. The rigid cases unchanged: an assembly's turn of the whole stool equals the plain op (fu 1120 (b) T2).
8. Browser (dev, the user's Chrome): the three-legged staked stool (oblique pins), a leg Turned and moved; the four-legged stool's
   linked turn.

## Non-goals

A leg's other joints (stretcher sockets, apron mortises, dowels) on a spun leg go stale as they do today after any leg edit; their
own follows are separate follow-ups. A seat edit's existing follow is unchanged.
