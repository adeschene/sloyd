# Browser verification — joinery tolerates round tenons (fu 460)

Date: 2026-12-20. Dev server (localhost:5199) in the user's Chrome, Claude driving; the main tree detached at the branch head.
Paid runs: 2 of the 10 approved (Add joinery ≈ $0.02, a joined Refine ≈ $0.06).

Project: `fu 460 check: round tenons and joinery` (left on the dev profile, with an identical second copy the first scripted
create wrote late): two plumb posts with Add stretcher's rung (5/8" round tenons seated in bored sockets), a rail between the
posts' tops, a slat standing on the rung; beside them the peg rail (P with an unseated 2" round tenon at its max end; Q butting
P's face inside the tenon's zone, R clear of it). Built from `roundTenonJoineryFixtures.ts`.

| # | Check | Result |
|---|---|---|
| 1 | Claude → Add joinery opens with no refusal (before: "Add joinery can't join a part with a round tenon yet") and lists all five meetings | PASS |
| 2 | Add joinery: `4 joints: 4 mortise and tenon` (Rail → both posts, Slat → Stretcher, R → P); `Q → P: left as a butt — P's round tenons are in the way of every joint.` | PASS |
| 3 | The joined project (read from the store): both seats intact (`tenonJoints`: Stretcher in Post a and Post b), the Stretcher's and P's tenons byte-identical and fault-free; the Stretcher 20" (unchanged) with one pocket (the slat's mortise), P one pocket (R's), Q none | PASS |
| 4 | Claude → Refine on the JOINED project opens with no refusal; "Make the slat 4in wide …" → `4 joints kept · 0 chosen · 0 dropped`, `Kept exactly as is: Stretcher (round tenon), P (round tenon)`, 0 new issues; the refined project's seats, tenons and sizes as in row 3, the slat 4" wide | PASS |

Owed to the user: a look at the two new sentences (copy review): `<part> has a round tenon, so joinery leaves its size and place
alone` and `<part>'s round tenons are in the way`.
