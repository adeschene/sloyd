# Sloyd — a seat edit carries its legs (fu 1119) — design

2026-12-18. Status: APPROVED (the user: "Start fu 1119, write up the short design", then "Design approved, write the plan and build it"). The approach and the three open
questions of fu 1119 are Claude's calls below, each with its reason, for the user to approve or overturn.

## Intent

fu 1118 cut a seat edit's cure from three steps to two (Bore leg sockets again now re-pins). This removes the last one: a
seat's width, thickness or length edit re-bores the sockets it carries and re-pins their pins in the same edit, so a pinned
stool stays seated and pinned through a seat resize with no button pressed.

## The problem (fu 1118's measurement, the staked stool)

A seat section edit unseats the sockets: Bore leg sockets' bores are tilted and enter from the seat's top, so a thickness
edit (the top moves; `position` is the min corner, inv 2) shifts every bore off its leg's axis, and a width or length edit
shifts the bores on the moving edge. Today the stale-socket note says so and the user presses Bore leg sockets again.

The leg follow (`followLegs`, `store.ts`; fu 436 + 448, pins fu 1113) already re-bores sockets "into the same row, by the
BEFORE pairing", re-fits a fitted top tenon and re-pins, but it is keyed on the EDITED LEGS: a seat edit finds no edited leg.

## Approaches

- **(A) Legs stay, sockets follow (Claude's pick).** The seat edit re-bores the sockets where the legs already are: exactly
  what Bore leg sockets again does today, run inside the edit. Reuses `socketDoc` and `followSocketPins` whole; moves no leg,
  so nothing joined to a leg (stretchers, rungs, their pins) is touched.
- **(B) Legs keep their inset from the seat's edges.** A width +1" moves the moving edge's legs 1" with it, then re-bores.
  Closer to "I made the seat bigger, the stool grows", but it MOVES legs: every stretcher between a moved and an unmoved leg
  stops fitting, which is fu 1117's problem (carrying joints through moves) and a much larger round. Rejected for now;
  it can come after 1117.
- **(C) Do nothing more** (the two-step cure stays). Rejected: the stale note already names the cure, so automating it is
  low-risk, and the user asked for it.

## Design

**D1. Where.** `followLegs` widens to a seat edit: one follow, one home (inv 58's one writer for pins, `socketDoc` the one
bore path). For every EDITED world part that, in the BEFORE document, carries a socket of some leg (`isSocketOf(seat, row,
leg)` over every world leg), its group is the BEFORE pairing of ALL its legs (leg id → row id), and it is re-bored through
`socketDoc(doc, seat, diameter, fitted, follow, taper)` exactly as the leg follow's groups are. Then `followSocketPins(before,
doc)` re-pins what the re-bore touched (fu 1118's D2, unchanged). All inside the edit's own `edit()`: one undo step.

**D2. Which edits (fu 1119's question 2: length).** Width, thickness AND length for a seat (Claude's call). Reason: each of
the three moves the seat's faces relative to legs that did not move, and fu 1118 measured length +1" unseating the moving
edge exactly as width does. The leg follow ignores a LEG's length edit (its `changed` test reads width, thickness and
lean only); that rule is unchanged for legs (a leg's length: not this round). `updateBoards`' `follows` gate gains `'length' in patch`; the
`changed` test reads length for a seat group only.

**D3. A fitted through tenon (question 1).** Re-fitted when the seat's thickness changes, by the leg follow's existing rule
(Claude's call, no new rule): a leg whose top tenon is what Tenon the legs would fit in the BEFORE document (`fittedTop`) is
re-fitted with its socket; a hand-typed tenon, or a group that mixes the two, is left alone (it keeps its length; the panels'
notes say if it no longer reaches). Reason: a fitted tenon was the button's, so the button's re-run keeps it the button's;
a typed length was the user's.

**D4. Relation to fu 1117 (question 3).** Separate. This round moves no leg and follows no turn or move, of the seat or of a
leg. A seat MOVE or turn still unseats every socket (fu 1117's ground).

**D5. Refusals.** None new. A group the leg follow would skip is skipped (two socket diameters or tapers on one seat; a
`socketDoc` refusal such as a dovetailed zone): the seat edit is written, the sockets stay stale, the existing stale-socket
note says so. A pin that will not re-pin is skipped by `repinOne` (fu 1118 D5). The edit never refuses for a follow.

**D5a. Amended at build (final review, `31065778`).** The pin follow is limited to the socket rows the seat groups re-bore
(`followSocketPins(before, doc, rows)`): a seat edit is not only a re-bore, and the same edit can misalign another joint (a plumb
drawbore on a part edited with the seat), which fu 1118 D3's "every such joint is staked" does not cover; re-pinned through
`pinOnLeg` it lost its draw. Such a joint is left misaligned, as before this round. Test 8.

**D6. Not followed.** A gesture (gizmo resize, `gesturing`): the leg follow skips gestures today and so does this. The
Stretch tool (`stretchItems`, inv 64): its own planner moves features past the line by `+δ`; untouched.

**D7. Copies and Shapes.** `socketDoc`/`socketPlan` already compare every copy of a seat's storage and write once; a seat's
shape-mates that the edit resizes (`MATE_KEYS`) are edited parts too and land in the same storage group.

## Not changing

No schema change, no new words, no new refusal. Inv 4: an edit that changes nothing follows nothing (`after === before`),
and a follow that changes nothing writes nothing extra. Held points: `updateBoards` already re-judges them after the edit.

## Non-goals

Legs moving with the seat's edge (approach B). Turns and moves (fu 1117). The Stretch tool. Gizmo drags. A free-angle seat
pin (fu 1112).

## Tests (TDD; mutate each)

1. Thickness 1-1/2" → 1-3/4" on the staked stool's seat → every leg seated and both pinned closures read `pinned`, no button;
   each tenon's pin keys unchanged (fu 1118 D4); one undo returns the pre-edit document. Mutate: no seat group → unseated.
2. Width +1" → the moving edge's legs seated; Front right pinned with the side's stop (fu 1118 P4). Length +1" → the same on
   its edge. Mutate: drop `'length'` from the gate → length case unseated.
3. Fitted through tenon, thickness +1/4" → re-fitted (reaches the new top); a hand-typed one keeps its length. Mutate: pass
   `tenonLegs: true` always → the typed one changes.
4. Skips: a seat with two socket diameters → edit written, sockets stale; a gesture → no follow.
5. Inv 4: a seat with no sockets, or a re-typed equal size → the same document as without the follow; a leg's length edit is
   unchanged from today.

## Browser check (dev, a duplicate of the staked stool)

Seat Thickness 1-1/2" → 1-3/4" → no stale-socket note, `Pinned.` on a pinned leg, its pin place unchanged; Width +1" the
same; Undo once → the original seat and sockets.
