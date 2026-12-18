# Browser verification — re-boring carries the pins (fu 1118)

Dev server `localhost:5199` (branch `rebore-pins-1118`), the user's Chrome over the tunnel, Claude driving claude-in-chrome,
2026-12-18. Worked on a duplicate of `fu 1113 check: pin follow`, renamed `fu 1118 check: rebore pins` (LEFT on dev; its Seat now
16" × 17" × 1-3/4", every leg pinned). The original is untouched.

Before: Leg 1 (5/16" pin, stopped 5-1/16" from the width max side), Legs 2 and 3 (1/4", stopped 5-1/2" from the length ends), each
`Pinned.`, each pin `1/2"` in from the socket's face; the Seat 16" × 16" × 1-1/2".

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Seat Thickness 1-1/2" → 1-3/4" | every leg's socket and tenon stale (six notes, `… — Bore leg sockets again.`) | pass |
| 2 | Bore leg sockets (1", Tenon the legs ticked) | all three `Pinned.` with no re-pick; each leg's pin still `1/2"` in from the socket's face (kept on the leg, D4); the seat's hole lines `1" → 1-1/4" in from the face` (measured from the top, which rose); stops 5-1/16" and 5-1/2" kept | pass |
| 3 | One Undo, then Redo | Undo: Thickness still 1-3/4", the six stale notes back (the re-bore and its re-pins one step); Redo: all `Pinned.` | pass |
| 4 | Seat Width 16" → 17" (Leg 1's pinned edge moves away), then Bore leg sockets | only Leg 1 stale; after the bore Leg 1 `Pinned.` at the side's stop, `Width face — max side, 6-1/16" deep` (P4); Legs 2, 3 untouched | **FAIL, then pass after the fix** |

Row 4's first run (on `5bca6a0d`): Leg 1 `The pin's bores don't line up — choose the pin again to re-bore them.`, its seat row
`… stopped 5-1/16" deep … — check: The stopped pin ends too soon to grip`. Cause (reproduced from the page's saved project, now
a test in `reborePins.test.ts`): Leg 1's pin already sat on the leg's place, so the re-pin spec equalled the stored pin, which is
the writer's NO-OP (`roundPinPlan` returns the same document and judges no fault); `repinOne` took it as re-pinned and never
tried the side's stop. Fixed in `56002e00`: `repinOne` accepts a result only when the joint READS pinned or drawbored (shared
with fu 1113's `followPins`). After a reload (the store module had been edited on disk), row 4 re-run from the stale state: pass.

Seen, not this round's (Bore leg sockets' own re-bore of a re-paired socket): Leg 1's seat row is re-expressed from the width
side (`5-3/8" from the width max side, 7-15/16" in from the length min end … sightline 50.8° from the width`); the same hole.

Not reachable here (unit-tested only): a re-pin refused on both depths (P5 (A), skipped); a joint seated and misaligned before
the button (left alone).
