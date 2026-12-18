# Browser verification — a seat edit carries its legs (fu 1119)

Dev server `localhost:5199` (branch `seat-follow-1119`, `bf21b21d`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-18. Worked on a duplicate of `fu 1113 check: pin follow`, renamed `fu 1119 check: seat follow` (LEFT on
dev; its Seat now 17" × 17" × 1-3/4", every leg pinned). The original is untouched. Edits were typed into the Seat's Size fields
(real clicks and keys; Undo and Redo by Ctrl+Z / Ctrl+Shift+Z); states were read from the page's store with the app's own
recogniser (`roundPin`, `isSocketOf`, `staleSocketOf`) and the panel text.

Before: Seat 16" × 16" × 1-1/2"; Leg 1 (5/16" pin, stopped 5-1/16"), Legs 2 and 3 (1/4", stopped 5-1/2"), each socketed and pinned;
fitted tenons 1-3/4" (Leg 1) and 1-23/32" (Legs 2, 3).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Seat Thickness 1-1/2" → 1-3/4" | one undo entry; no stale-socket note (`… again`); every leg socketed and `pinned`; each tenon's `pinAt` unchanged (0.75", 0.703125"); the fitted tenons re-fitted 1/4" longer (2", 1-31/32"); Leg 1's panel `Pinned.` | pass |
| 2 | Undo once, then Redo | Undo: the stool exactly as before (1-1/2", tenons 1-3/4" / 1-23/32", all pinned); Redo: row 1's state | pass |
| 3 | Seat Width 16" → 17" (Leg 1's pinned edge moves away) | Leg 1 pinned at the side's stop, 6-1/16" (the figure fu 1118's button reached); Legs 2, 3 unchanged; no note | pass |
| 4 | Seat Length 16" → 17" (Leg 3's end moves away) | Leg 3 pinned at its side's stop, 5-1/2" → 6-1/2"; Legs 1, 2 unchanged; no note | pass |
| 5 | After the final review's fix (`31065778`) and a reload: Seat Thickness 1-3/4" → 2" | one undo entry; all three socketed and `pinned`, tenons re-fitted 1/4" longer, pin places and stops unchanged; no note | pass |

Seen, as in fu 1118's check (Bore leg sockets' own re-expression of a re-paired socket): Leg 1's seat row reads from the width side
(`5-3/8" from the width max side, 7-15/16" in from the length min end … 50.8° sightline`), the same hole.

Not reachable here (unit-tested only, `store.seatFollow.test.ts`): a typed tenon and its mixed group left alone; two socket
diameters (skipped); a gesture (no follow); a leg stale before the edit (left stale); the seat and a leg edited together.
