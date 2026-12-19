# Sloyd — a leg's own turn, move and mirror carry its joint (fu 1120 (c)) — design

2026-12-19. Status: APPROVED by the user with Q1 ruled (b) ("Refuse linked turns; design approved, write the plan and build it"); BUILT
2026-12-19 on `leg-turns-1120c`, DEPLOYED 2026-12-19 (merge `4aa910fc`, `index-TnGADqCH.js`) (fu 1120's status line has what changed at build: the refusal's words, `seatsOnly` kept for
assembly ops, `seamFree` dropped as unreachable). Was: DRAFT for the user (amended after the advisor's review: Q1 first, D1 marked a rule change, D2 the reversal of
fu 1117 D4, the linked turn's pin rule, the square-section limit of the probe). The user ruled before it: a leg's turn **keeps its world splay** ("Keep the world splay;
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

And for this design (probe, 2026-12-19, the stool's 1-1/2" square legs): holding a turned leg's WORLD slopes keeps its axis exactly
where it was, and the leg spins about that axis: for these square legs the eight corners are the same set, so only which face is
which changes. A rectangular section spun a quarter turn changes its footprint (the axis still unchanged); not probed. On a square-set lean the spin equals
the turn. On the stool's twisted lean the facing rule (`chooseFace`, `leanTwist`) re-squares the leg to its sightline, so the
spin is the turn only when the stored `face` (width ↔ thickness) is also swapped on a quarter turn: kept, a 90° turn spins 180°
and a 270° turn spins nothing.

## Q1 (for the user, first): the stool's legs are all LINKED

A linked leg's lean (slopes and face) is a SHARED field on its Shape (inv 57: `LINK_FIELDS.lean = 'shared'`), and its turn is its
own. On the four-legged stool every leg is linked: Back left is Front right's Shape at 180°, Back right is Front left's. So one copy
cannot keep its world splay without rewriting the Shape, which swings its twin's splay. What each option does on this stool:
- **(a) A linked leaning part's Turn keeps today's meaning** (the splay turns with the leg). Then NO stool leg keeps its world splay
  when turned (only unlinked legs get the ruling), and the measured 180° linked turn is still left `misaligned` (D4 stops the 270°
  one moving the twin's pin, so it is left `misaligned` too). The pin on a linked turn: fu 1120 (a)'s rule, the tenon holds it and
  the seat row's side moves onto its line (measured right at 90° today, the twin untouched).
- **(b) Refuse a linked leaning part's Turn**, with new words (for your eye), e.g. "Front right is linked to Back left, which leans
  the same way: unlink it to turn it alone." You unlink a leg before turning it; then D1 applies.
- **(c) A Turn spins every copy of the Shape together**, each keeping its world splay (one Shape write, D1 for each copy). Turning
  Front right also spins Back left. This breaks the link's own rule that a turn is per copy (Properties: "every edit but name,
  position, turn …").

Claude's lean: (b). It keeps your ruling true wherever it applies and says plainly why it cannot here; (a) leaves the stool exactly
where the measurement found it, and (c) makes one leg's Turn move another. Your call.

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

**D1 changes a rule.** Inv 57 and the splayed-legs spec §3.1 say the facing dimension is "chosen when a lean is first set … and
kept by later edits", and that the slopes are in the part's turn-0 frame, "so the lean turns and mirrors with the part". D1 makes a
Turn of an unlinked part re-express the slopes and, on a quarter turn of a twisted lean, swap the face. At build: inv 57 rewritten in
FULL in `docs/invariants.md`, CONDENSED in `docs/invariants-condensed.md`, and its line in `CLAUDE.md`; the spec §3.1 gets an
Amended note. Nothing stored changes form (no schema change): only what a Turn writes.

**D2. The leg follow takes a leg's own edits (reverses fu 1117 D4).** fu 1117 declined a leg's move because a follow "would
re-bore at every stop". Measured since (fu 1120 (c)): the press after a move always restores every joint and pin exactly, so the
follow is that press done in the same edit, and the stops that matter (a gizmo drag) stay unfollowed (D5). `followLegs` today follows a leg only on a lean or section change (fu 1120 (b)'s
`seatsOnly` comment names this gap). It widens to a leg's `position`, `rotation` and reflection (`sideAt`), on the paths a seat's
already take: `updateBoards` (Position fields, Turn), `translateBoards` (Move tool, `moveGroupTo` outside a gesture),
`applyDeltas` (Align, distribute, pitch, space) and `mirrorLinkedPart` (drops `seatsOnly` for a leg). The machinery is
unchanged: re-level a levelled leg (a spin tilts its level cuts, like a lean edit), re-bore by the BEFORE pairing into the SAME row (measured: at every turn angle and every move the press re-bored into the same row),
re-fit a fitted tenon (`fittedTop`), re-pin. One undo entry. A follow that would refuse is skipped, never refuses the edit (the
stale note says so, as today).

**D3. Which half holds the pin.** A move or mirror: both halves as they were (measured: the press restores them exactly). A linked
leg's turn under Q1 (a): fu 1120 (a)'s rule (the tenon holds it, the row's side moves; never the Shape's keys). An unlinked turn
(D1, the leg spun in place): the SEAT's half holds it, since the peg showing on the seat is what the user chose and placed; the
tenon's pin keys are re-derived to meet it (`roundPinPlan`, the ONE writer). Claude's call: the alternative, the pin spinning with
the leg, moves a hole in the seat's top for a change of which leg face shows.

**D4. Never move an untouched leg's pin.** In the follow and in Bore leg sockets alike (`followPins`, `followSocketPins`,
`staleLegPins`): a re-pin that would change the pin place or side of any joint whose leg the edit did not touch is skipped, and
the joint is left `misaligned` with its existing note. This closes the measured 270° defect, also for the button.

**D5. Not followed.** A gizmo drag (as the seat's, fu 1119 D6: a drag passes through many places). A leg moved off every seat (nothing
to re-bore into; fu 1121 and 1123 say what is left). An assembly's turn or mirror of a leg grouped alone keeps fu 1120 (b)'s
`seatsOnly` rule unless the build finds it free to include (Claude's lean: include it, measured first).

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
6. D4: the measured 270° linked turn: Back left's `pinView` unchanged after the edit AND after Bore leg sockets; Front right left
   `misaligned` if it cannot be re-pinned alone. Under Q1 (a), also the 90° linked turn: `pinned`, Back left's `pinView`
   unchanged (a regression guard on today's right answer); the 180° linked turn stays `misaligned` (residue, recorded). Under (b):
   the refusal, nothing written. Under (c): both copies spun, both `pinned`, every pin's seat side unchanged.
6a. A rectangular-section leaning part (e.g. 1-1/2" × 3"): D1's axis unchanged and spin equal to the turn; its footprint stated.
7. The rigid cases unchanged: an assembly's turn of the whole stool equals the plain op (fu 1120 (b) T2).
8. Browser (dev, the user's Chrome): the three-legged staked stool (oblique pins), a leg Turned and moved; the four-legged stool's
   linked turn.

## Non-goals

A leg's other joints (stretcher sockets, apron mortises, dowels) on a spun leg go stale as they do today after any leg edit; their
own follows are separate follow-ups. A seat edit's existing follow is unchanged.
