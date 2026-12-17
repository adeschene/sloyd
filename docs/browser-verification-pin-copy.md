# Browser verification — the round pin words (fu 1111)

Dev server `localhost:5199` (branch `pin-copy-1111`, head `5aae6aa4`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-17. A NEW project `fu 1111 check: pin words` (+ New project, LEFT on dev with its socket pin faulted by
row 4), loaded with the app's own store (`replaceDocument`, the `?t=` module URL). Parts: the pin tests' post and rung (Post 20 × 2 × 2,
a 1" socket 1-1/2" deep in its length max end; Rung 10 × 2 × 2, a 1" × 1-1/4" tenon at its min end, seated). Copy only: no geometry
changed in this round.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Rung's Pin block, Pin → `1/4" (suggested)` through the panel's select (A3) | pinned, note `Pinned.` | pass |
| 2 | The block's labels and Bored from options (A4, A7) | `In from the socket's face` on one line beside `Draw`; options `Width face — min side, 2" through`, `Width face — max side…`, `Thickness face — min side…`, `Thickness face — max side…`; the selected option fits the select's width | pass |
| 3 | Draw typed `3/16` + Enter (D2) | `Can't pin Rung: the draw runs from 0 to 1/8".` at the field, no mm | pass |
| 4 | The socket row's `pinAt` set to 1.45 through the store | Rung's note `The pin's bores don't line up.` (C3); Post's hole line `…bored across for a 1/4" pin 1-7/16" in from the face — check: The pin's bore would miss the socket — move it toward the socket's middle.` (B2 kept, E6), `Remove pin` under it | pass |

Not shown in the browser (the unit tests pin them literally, `roundPins.copy.test.ts`): a length side's option (`Length — max end`,
not offered on this socket, whose own face is its length), D5, D6, E3, E4. The look of rows 2–4: the user's eye.
