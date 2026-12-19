# Browser verification — Stretch carries the legs (fu 1126 residue), with fu 1127

2026-12-19, dev server (localhost:5199) in the user's Chrome over the tunnel, Claude driving claude-in-chrome (the user not
watching), branch `repin-depths-1127` (`719fd820`, stacked on `stretch-legs-1126r`). Project left in the dev profile:
"fu 1126 residue check: stretch legs" (a new project, built in the page from the app's own modules: the test suite's
`distinctPins()` stool, linked legs, sockets bored with fitted tenons, both diagonal closures pinned; a "Block" board added under
the floor for row 3). Selections and the Stretch fields by real clicks and typing; results read from the app's own store.

| # | Step | Expected | Seen | Result |
|---|---|---|---|---|
| 1 | Seat selected, Stretch Depth (Z) 14" → 16" at the middle, Stretch | the seat 16" deep; its sockets follow the legs that stayed; every leg seated and pinned (linked: the fu 1127 re-pin); one undo entry | seat 14 × 16; four legs seated; four joints pinned; undo 1; the seat's sockets drawn over the legs | PASS |
| 2 | Undo; the four legs selected (shift-click), Width (X) 18-15/16" → 19-3/16", Stretch | the right pair moves past the line and is re-bored with the seat | right legs moved on X; four seated, four pinned; undo 1 | PASS |
| 3 | Undo; Block (under the floor) + Front right (linked), Height (Y) 20-1/2" → 20-5/8", Stretch at 2" | the PREVIEW refuses before any press: fu 1125's sentence; Stretch disabled; nothing written | "Front right shares its fitted ends with Back left (linked): unlink it to move it alone." in the section's status; Stretch disabled; undo stack unchanged | PASS |
| 4 | The legs unlinked (store), the same armed stretch | the preview offers it; pressed, Front right moves up and is re-fitted to the seat | preview "20-1/2" → 20-5/8": grows nothing · moves 1 · 1 stay"; pressed: Front right's min corner y −0.8042 → −0.8003 (up 1/8", slid back along its axis by the re-fit); four seated, four pinned | PASS |

4/4 PASS. Not by eye: nothing in this round changes a drawing; the sentence is fu 1125's, already approved.
