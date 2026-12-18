# Sloyd — re-boring carries the pins (fu 1118) — design

2026-12-18. Status: APPROVED (the user: "Go with re-boring carries the pins; write the short design", then "Design approved, write the plan and build it").

## Intent

A pinned stool's seat edit should not cost a re-pick of every pin. Today it costs three steps; this makes it two. The
remaining step (the seat edit itself carrying its legs) is fu 1119, not this round.

## The problem (measured 2026-12-18, the staked stool, through the store)

fu 1118 as written ("a seat's thickness edit moves the far walls; a stopped pin faults `stops-short`") is not what happens.
A seat section edit unseats the SOCKET first: Bore leg sockets' bores are tilted and enter from the seat's top, so a thickness
edit shifts every bore off its leg's axis, and a width or length edit shifts the bores on the moving edge.

| Seat edit | right after the edit | after **Bore leg sockets again** (`boreLegSockets`) |
|---|---|---|
| Thickness ±1/4" | all four legs unseated (stale-socket note) | seated; both pinned joints `misaligned` ("choose the pin again") |
| Width +1" | the moving edge's two legs unseated | Front right `misaligned` and its socket pin `stops-short` |
| Width −1", length +1" | the moving edge's legs unseated | pinned again, no re-pick |

The cure today: the stale note → Bore leg sockets again → choose the pin again. `boreLegSockets` keeps the rows' pin keys
(round pins spec R8) but re-pins nothing; the leg follow's `followPins` (fu 1113) runs only for a LEG edit.

## Approaches (the user picked (a))

- **(a) Re-boring carries the pins.** Bore leg sockets (and Tenon the legs, the same action) re-pins, in its own `edit()`,
  every pinned joint its re-bore touched. Small; fu 1113's machinery. Two steps instead of three.
- **(b) A seat edit carries its legs** (sockets re-bored and pins re-pinned inside the seat's width/thickness/length edit). Zero
  steps, but a new "seat follow" with decisions of its own (re-fitting through tenons when the seat thickens; length edits,
  which the leg follow ignores; fu 1117). Recorded as fu 1119; (a) is its building block.

## Design

**D1. Where.** `boreLegSockets` only (`store.ts`), after `socketDoc`, inside the same `edit()`: one undo step for the re-bore
and its re-pins. The leg follow is unchanged (it already re-pins through `followPins`). Fit the stretcher again is not touched
(rung joints: non-goal).

**D2. Which joints.** Every round-tenon joint seated in the AFTER document (`tenonJoints`) that reads misaligned there (both
halves store a pin, and they do not meet). Amended at build (measured by mutation): the planned "whose row the re-bore
rewrote or whose leg it patched" test was redundant (an untouched joint reads as it did, so the two readings skip it) and
could wrongly skip a joint whose leg patch moved no tenon field; it was dropped. Left alone: a joint SEATED in the BEFORE document (pre-button) that already read
misaligned there (fu 1113 P2: the button did not break it); a joint whose row the re-bore did not touch. A joint unseated
before the button (the stale socket) is a candidate: its pin was chosen, and the re-bore is what can mend it.

**D3. Every such joint is staked.** `legsUnder` takes only LEANING legs, so `obliqueJoint` holds for every joint Bore leg
sockets writes: no draw (K8). The spec's draw is 0, as `roundPinView` already shows a staked joint.

**D4. Where the pin sits (Claude's call).** The pin keeps its place on the LEG: the spec's `at` is the tenon's stored pin
place (`pinAt` from the shoulder), measured from the face the tenon enters, not the socket row's `pinAt` (which is measured
from the row's mouth, the seat's top, and so moved with a thickness edit). Reason: the leg is the half neither the seat edit
nor the re-bore moved, so a leg already bored at the bench stays right, and the user's `at` was typed from that face. (Final review's precision: "kept on the leg" is the same distance from the tenon's SHOULDER; a re-bore that re-fits the
tenon and moves its shoulder moves the pin on the leg body with it, which is right for the joint.) Across,
side, diameter, depth and peg wood: the stored pin's (`currentRoundPin`).

**D5. Depth and refusals: fu 1113's, amended at build.** Amended (browser check row 4, `56002e00`): "refused" is read as "does
not leave the joint pinned or drawbored", since a spec equal to the stored pin is the writer's no-op (the same document, no fault
judged) and a pin already on the leg whose stop the edit left short was taken as re-pinned; `repinOne` (shared with `followPins`)
judges the joint's reading. P4: the stored depth first; refused, that side's stop for the stored pin
(`roundPinSides`' `stoppedLength`). P5 (A): still refused → skipped; the joint keeps its keys and reads misaligned, and the
re-bore is written. One closure re-pinned once (a member already pinned is skipped).

**D6. One home.** `followPins` (`roundPinPlan.ts`) gains the socket-keyed entry (or a sibling sharing its body); nothing new
decides a pin: every re-pin goes through `roundPinPlan`.

## Not changing

No schema change, no new words, no new refusal (the button never refuses for a pin). Inv 58 stands (the follow calls the one
writer). Held points: `boreLegSockets` already runs `judgeHeld`.

## Non-goals

The seat edit itself following (fu 1119). Turns and moves (fu 1117). Width −1": a stopped pin left reading pinned runs 1"
deeper past the tenon (no fault; untouched, as today). Rung pins through Fit the stretcher again.

## Tests (TDD; mutate each)

1. Thickness 1-1/2" → 1-3/4", then `boreLegSockets` → the pinned closure reads `pinned`; each tenon's pin keys as before (D4; amended
   at build: `pinAt` exact, `pinTurn`/`pinTilt` to 1e-9, the writer recomputes them); one undo returns the post-edit document. Mutate: no re-pin call → `misaligned`; `at` from the row → the
   tenon's keys change.
2. Width +1", then Bore again → Front right pinned with the side's stop (P4). Mutate: no fallback → misaligned.
3. D2: a joint seated and misaligned before the button keeps its keys; a joint whose row the re-bore did not touch keeps
   its keys.
4. P5 (A): a re-pin refused on both depths is skipped and the re-bore still written (fixture found at build, its refusal
   asserted first).
5. No pins anywhere → the document is exactly socketDoc's (no extra work, `same document` when nothing changed, inv 4).

## Browser check (dev, a duplicate of the staked stool)

Seat Thickness 1-1/2" → 1-3/4" → the stale-socket note → Bore leg sockets again → `Pinned.` with no re-pick; the leg's pin
place unchanged in its Tenons block; Undo once → the stale state.
