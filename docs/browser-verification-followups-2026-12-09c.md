# Browser verification — follow-ups branch `followups-2026-12-09c` (fu 453, 463, 467)

**Status: NOT RUN.** To run on the dev server (`localhost:5199`, branch `followups-2026-12-09c`) in the user's own Chrome over the
MobaXterm tunnel, Claude driving claude-in-chrome. Fixtures from `stoolFixture.ts`, imported from the dev server. Test projects are
LEFT in place. No paid run.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (fu 463) | The stool in an IMPERIAL project. Select the Seat; Bore leg sockets with Tenon the legs on. Switch the project to mm. Select the Seat again, then Front right. | After the switch the Seat's Holes section still shows Socket diameter and Bore leg sockets, with no stale socket or tenon note; Front right's Lean section shows no `Ends were levelled for a different lean` note. Pressing Bore leg sockets again changes nothing or only re-rounds the legs to the mm grid, and nothing is refused. | |
| 2 (fu 463) | The same project: set Front right's rake to 10° (not re-levelled). Undo. Then shorten Front right by 1/2" in Properties. | After the rake edit the Lean note appears on Front right, and the Seat's Holes section stops counting it under the seat (three legs). After the resize (its foot lifts off the floor) the Lean note appears again. | |
| 3 (fu 453) | The stool. Seat: type 3/4 in Socket diameter, Bore leg sockets (Tenon the legs on). Select a leg, then the Seat again. | The field reads `3/4"`, not `1"`. Pressing Bore leg sockets again adds no undo entry. | |
| 4 (fu 453) | The same seat: type 1, Bore leg sockets. | The four socket rows keep their places, now 1" each. The legs' top tenons are 1" and seated (no stale note), all in one undo entry. | |
| 5 (fu 453) | A stool whose seat is 12.45" long (the right sockets fit at 3/4" and break out at 1"): bore at 3/4", then press at 1". | A dim status note names Front right and Back right (their sockets would run past the length max end). The left sockets become 1" and the right ones stay 3/4". | |
| 6 (fu 467, by the user's eye) | An upright 28 × 1-3/4 × 1-3/4 leg with a 1/8" roundover end to end on one long arris. Properties: Round tenons. | `Add round tenon` is offered at the top end, not withheld with `The tenon would run into a profile`. Added, the tenon draws: the shoulder shows the rounded corner, and no profile line runs past the shoulder onto the tenon. Orbit close for cracks or flicker at the shoulder. Toggle the section through the tenon, then just below the shoulder: both caps close, and the one through the tenon is its polygon. | |
