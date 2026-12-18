# Browser verification — round pin minors (fu 1110 (a)–(g))

Dev server `localhost:5199` (branch `round-pins-minors-1110`, head `ba9cc10d`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-17. A NEW project `fu 1110 check: pin minors` (+ New project, LEFT on dev), loaded with the app's own
store (`replaceDocument`, the `?t=` module URL). Parts (the pin tests' post/rung: Post 20 × 2 × 2, a 1" socket 1-1/2" deep in
its length max end; Rung 10 × 2 × 2, a 1" × 1-1/4" tenon at its min end): A seated, the tenon alone pinned; B a 3"-long post
socketed through, Rung B and Rung B2 seated from both ends; C an unseated rung with a pinned tenon; D a post alone whose
socket row is pinned; E seated, pinned through `setRoundPin`.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | (b) `setRoundPin` on Rung B | `Can't pin Rung B: its socket also seats Rung B2's tenon — one pin can cross only one of them.` | pass |
| 2 | (g) `setRoundPin` on Rung E with draw 0.2 | `… the draw runs from 0 to 1/8" (3.175 mm).` | pass |
| 3 | (e) Rung A's Pin block | Pin `1/4" (suggested)` selected (value 0.25), `Pinned on one side only.` | pass |
| 4 | (e) Pin → None (the real select) | Rung A's tenon has no pin keys | pass |
| 5 | (d) Rung C (unseated) | no Pin block; one `Remove pin`; clicked: no pin keys, no alert, the button gone | pass |
| 6 | (d) Post D's Holes row | `Remove pin` under the bench line; clicked: the row exactly as before the pin (no pin keys) | pass |
| 7 | (a) Plans, Rung E | every pin line's ends on the tenon's round surface (radius 0.500000 in front, side and top views, 192–194 lines), read in the page | pass (the look: the user's eye; at sheet scale the pin is a few pixels) |
| 8 | Reload; console | the project persists (9 parts); no console errors | pass |

Zooms `/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797525959855-64.png` … `-66.png` (the sheet at its own scale). 8/8 PASS.

The look, 2026-12-18: the user, by eye on dev (Claude driving their Chrome), "looks right" (recorded in `docs/follow-ups.md`).
