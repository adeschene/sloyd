# Browser verification — pin crossings (fu 1122)

Dev server `localhost:5199`, the user's Chrome (claude-in-chrome), 2026-12-18, branch `pin-crossings-1122` (hot-reloaded at
`9592293d`). No localStorage cleared; the dev projects were left in place.

| Row | What | Result |
|---|---|---|
| 1 | "fu 1120 check: stale turn pins" stool: Top, orthographic, zoomed into the seat's empty old sockets | PASS: each socket's wall shows a dark window where its pin enters, the pin's bore visible beyond; no pin trough across the socket's air (the user's report) |
| 2 | Section Top at 16-1/2" through the seat's pins | PASS (coarse): each pin's bore cut as a channel from the seat's edge to its socket and on past it; no channel across a socket |
| 3 | X-ray, the Seat selected | PASS: each pin's void ends at its socket's wall and resumes past it; no rod through a socket's void |
| 4 | A drawbore mortise in the browser | NOT RUN: no dev project with a pinned mortise to hand; covered by `pinCrossingMesh.test.ts` (nine mortise cases, sampled areas, watertight) |

Close-up camera work: scroll ticks barely move this camera; wheel events dispatched to the canvas zoom it.
