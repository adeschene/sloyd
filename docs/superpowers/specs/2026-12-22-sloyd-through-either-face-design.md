# A through mortise entered from either face (fu 1131)

**Shipped:** merged in `d414413c` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

2026-12-22. No schema change (87). Claude's calls throughout (the backlog run, the user 2026-12-21).

## The problem

Legs linked as ONE Shape (Generate's `linkByRole`, or by hand) refuse Add apron's `Through` at Offset 0 (`apronThroughShared`): the
two ends' mortises land in the shared Shape at one place from opposite faces. At the bench that is one hole, square right through each
leg, and it takes a tenon from either side. `seatedInMortise` seats a tenon only at the mortise's stored mouth (`dot(out, axis) > 0`).

## Decisions

- **E1, the seat.** A tenon also seats at the EXIT face of a mortise when the mortise is THROUGH and has no step, and the tenon has no
  haunch. Every other condition is read as at the mouth, the shoulder on the exit face's plane (`mortiseFrame().bottom`). A step is
  cut from the mouth only, so a haunched pair never seats from the exit (inv 67's haunch prohibition stands; nothing in
  `mortiseFaults` changes). A blind mortise is unchanged.
- **E2, one decider.** `seatSide(a, t, b, m, bandTypes)` returns `'mouth' | 'exit' | null`; `seatedInMortise` is `!== null`. No reader
  tests the direction itself.
- **E3, one joint per tenon and per mortise, mouth first.** `mortiseJointsOf` claims every mouth seat as before, then gives the exit
  seats what is left. So a document whose joints were recognised before keeps every one of them, and two tenons entering ONE leg's one
  hole from its two faces are still one joint, the other tenon unseated (they would share the hole).
- **E4, the planner reuses.** Add apron's second linked end finds the first end's mortise seating its tenon and writes nothing. Its
  refusals otherwise stand: `apronTaken` when another part's tenon is in the hole (now also from the far side). `apronThroughShared`
  is left for the cases one hole does not serve: a haunched apron, or two holes that overlap without coinciding. Reworded to fit both.
- **E5, a drawbore pin.** A pin never unseats a joint, so the pin has to be read from the side the tenon enters. The mortise stores
  `pinAt` from its MOUTH (unchanged); from the exit it reads `depth − pinAt` (`pinAtShoulder`, its own inverse; the round pins'
  `entersAtMouth` rule). The draw is `pinAtShoulder − tenon.pinAt`. A spec's `at` is from the TARGET tenon's shoulder. A stagger runs
  along the pin axis from the mouth, so `pinSense` also turns sign at the exit. A stored tenon two joints want pinned at two places
  along itself refuses with `DRAWBORE_TWO_PLACES`.
- **E6, Fit again.** A stale tenon finds a through, step-free mortise from either face (`facing`), its distance measured to the face it
  comes from. A re-planned through mortise is written as entered from the face the stored one is (`enteredFrom`: only the `from` flag
  turns, exact on an untilted, untwisted, step-free through mortise), so its pin's numbers keep their meaning and two members'
  plans of one hole agree.

- **E7, a seat is not a joint.** `seatedInMortise` is geometry; the claim is `mortiseJointsOf`'s. At the mouth two tenons in one mortise
  are two parts in one place; from two faces they are two ordinary aprons on a middle leg. So Mortise to fit answers "already fits" to an
  exit seat only when that tenon holds the joint (else its ordinary refusal), and Fit again refuses (`apronTaken`) when a re-fitted
  apron's tenon seats at an exit in a WORLD mortise another tenon holds, from EITHER apron, naming the other one. One stored mortise used in two linked legs is two world ones.
- **No bump.** An older build of 87 reads the exit end as unseated and reports it; it drops nothing.

## Not done (residue)

- Two tenons meeting inside one hole from the two faces of one leg.
- A tilted or twisted through mortise re-planned from the other face is not re-expressed (it refuses or is re-cut as today).

## Tests

Linked table, front apron through at Offset 0: one stored mortise, both ends seated, checks clean; the back apron too; a middle leg's
second tenon refused; haunched still refused; mouth beats exit whichever is first in world order; blind and stepped never seat from the
exit; proud, flush, short from the exit; a pin on either end drawbores both, with the bores measured in the WORLD; a pair's stagger;
Fit again after both legs move. Each new condition mutated.
