# Browser verification: fu 1122 (b), leaves-socket across the whole socket

Date: 2026-12-19. Dev server (`localhost:5199`, branch `pin-leaves-1122b`), the user's Chrome over their tunnel, Claude driving.
Project: "fu 1122 (b) check: pin leaves a tilted socket" (new; left in place).

Two 20 x 1-1/2 x 1-1/2 legs, each with a 3/4" blind socket 1-1/16" deep in the width-min face, tilted 0.3 across toward the
thickness (16.7° off square), pinned across the thickness from min with a 1/4" pin.

| # | Check | Result |
|---|---|---|
| 1 | Leg A, pin 7/8" in: clean on the old axis test, past the floor at the wall. Properties says "The pin's bore would miss the socket — move it toward the socket's middle."; `pinHoles` empty (the pin bore is not drawn) | PASS |
| 2 | Leg B, pin 3/4" in: no check sentence, the pin bore drawn (`pinHoles` 1) | PASS |
| 3 | Read-only sweep of the dev profile (433 projects, 65 pinned socket rows; nothing written): no row flips between the old test and the new | PASS |

3/3 PASS. Copy owed (the user's call, not changed): "would miss the socket" fits the pin past the floor or through the mouth
face less well than the axis case it was written for.
