# Browser verification — sockets no leg stands in (fu 1121)

Dev server `localhost:5199` (branch `dead-sockets-1121`, `8d56b446`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-18. Worked on a DUPLICATE (the project list's ⧉ on `fu 1113 check: pin follow`, the three-legged staked
stool, every leg pinned), renamed `fu 1121 check: dead sockets` and LEFT on dev (Leg 1 deleted and its socket row removed; Leg 2 deleted, its socket row kept with its note, for the user's eye). The original
is untouched; nothing cleared. Controls used through the page (the part's Delete, Bore leg sockets, the row's own ✕ found from the note's
block, one row); read from the page's text.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | The seat, freshly copied (3 sockets, 3 legs) | no "No leg stands in this socket" note | pass (0 notes, 3 rows) |
| 2 | Leg 1 deleted (Properties' Delete), the seat selected | one note, on the row Leg 1 stood in: "No leg stands in this socket. Delete it if the build no longer needs it."; still 3 rows | pass |
| 3 | Bore leg sockets pressed | the note "1 old socket serves no leg: see its note in Holes."; no alert; nothing removed (3 rows, 1 dead note) | pass |
| 4 | That row's own ✕ (`Remove hole row (Hole 1" dia × through … bored across for a 5/16" pin …)`) | the row gone (2 rows), the note gone, no stale-socket note; the hole gone from the 3D seat | pass |
| 5 | After the final review's fixes (`77813081`, the page reloaded): the seat dragged up by its gizmo's Y arrow (a gesture, no follow) from 16" to 19-1/4", clear of both legs (Bore leg sockets hidden: no leg under it) | no "No leg stands" note on either live socket (before the fix every socket was named); Ctrl+Z puts it back at 16" | pass |
| 6 | On the final code (`48a04c81`, the page reloaded): row 5 again (dragged to 19-1/4", no note; Ctrl+Z back to 16"); then Leg 2 deleted and Bore leg sockets pressed, LEFT so for the user's eye (the seat selected, its Holes note in view) | one row note; the press note "1 old socket serves no leg: see its note in Holes."; 2 rows | pass |

Observed: after row 4 the press's outcome note ("1 old socket serves no leg …") stays shown until another action, as every Bore leg
sockets outcome note does (fu 452: retired on another part or a lean change). Left as is.

Wording: drafts, for the user's eye.
