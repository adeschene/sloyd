# Browser verification — a leg's turn keeps its world splay (fu 1120 (c))

2026-12-19, dev server (localhost:5199) in the user's Chrome, Claude driving claude-in-chrome, branch `leg-turns-1120c`.
Projects left in the dev profile: "fu 1120 (c) check: leg turns" (imported: the four-legged stool, sockets bored, all four legs
pinned, two distinct pins) and "fu 1106 check: staked stool copy" (a copy of the fu 1106 project; the original untouched).

| # | Step | Expected | Seen | Result |
|---|---|---|---|---|
| 1 | Linked stool: Front right, Turn → 90° | refused, the select snaps back | "Front right shares its lean with Back left (linked): unlink it to turn it alone." under Turn; Turn reads 0° | PASS |
| 2 | Unlink Front right, Turn → 90° | the leg stays put (same rake and splay), still seated and pinned | Turn 90°; Rake 8° toward the front, Splay 12° toward the right (unchanged); the leg drawn where it was; "Pinned." | PASS |
| 3 | Front right, X typed 4-1/8" (from 3-7/8") | the socket and pin follow in the same edit | "Seated in Seat's socket." "Pinned."; the seat's four holes carry no stale note | PASS |
| 4 | Staked stool copy: Leg 1 (rake only, 13°: a seam lean), Turn → 90° | stays put, seated, pinned (an oblique pin) | Rake 13° toward the front unchanged; "Seated in Seat's socket." "Pinned." | PASS |
| 5 | Staked stool copy: Leg 1, Z typed 2-5/8" | followed | "Seated in Seat's socket." "Pinned." | PASS |

5/5 PASS. Owed to the user's eye: the refusal's words (row 1).
