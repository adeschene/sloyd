# Browser verification — the staked pin words (fu 1115)

Dev server `localhost:5199` (branch `staked-copy-1115`), the user's Chrome over the tunnel, Claude driving claude-in-chrome,
2026-12-17. The fu 1106 project `fu 1106 check: staked stool` (LEFT on dev; Leg 1 now at a 13° rake, re-pinned, its seat row
stopped 5-1/4" deep).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A3: Leg 1, Bore depth typed 5-1/4" | the selected Bored from option reads `Width face — max side, 5-1/4" deep`; the others keep their defaults (`8-13/16"`, `12-13/16"`) | pass |
| 2 | E1: Bore depth typed 3" | refused, nothing written: `Can't pin Seat: The stopped pin ends too soon to grip — bore it deeper, past the tenon by at least its own diameter.` | pass |
| 3 | C1: Leg 1's Rake typed 13 | `The pin's bores don't line up — choose the pin again to re-bore them.`; choosing the pin again → `Pinned.` | pass |
| 4 | B2: Cut list | `…round tenon, 1-3/4" long, bored 13° off square for a 1/4" pin 3/4" from the shoulder…` (and `10.4°` on Legs 2, 3) | pass |

D1 and E2 are reachable only at the steepest rake or a bore within 1/16" of the far face; their words are pinned by unit tests.
Seen in passing (not changed): the E1 refusal names the SEAT (the part whose bore would fault), and the seat's hole line prints its
tilt as `13.0°` where the tenon line prints `13°` (two angle formatters, both older than this round).
