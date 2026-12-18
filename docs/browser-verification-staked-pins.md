# Browser verification — staked pins (fu 1106)

Dev server `localhost:5199` (branch `staked-pins-1106`), the user's Chrome over the tunnel, Claude driving claude-in-chrome,
2026-12-17. A NEW project `fu 1106 check: staked stool` (+ New project, LEFT on dev, Leg 1 at a 15° rake and re-pinned): three
SEPARATE 1-1/2" oak legs leaning 12° outward at 90°, 210° and 330° in plan, levelled, under a 16 × 16 × 1-1/2 oak seat (loaded
through the app's store, `replaceDocument`); sockets bored from the Seat's panel (Bore leg sockets, Tenon the legs ticked).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Each leg's Pin block, Pin → `1/4" (suggested)` | `Pinned.` on all three; no Draw field; `Pin runs` Stopped, `Bore depth` shown; `Bored from` options read `…, N" deep`, the shortest stop first | pass |
| 2 | What is stored | each tenon an oblique bore (Leg 1 tilt −12°; Legs 2, 3 turn ∓30.6°, tilt ±10.4°), each seat row its own stop (4-15/16", 5-1/2", 5-1/2") | pass |
| 3 | The seat's hole line | `…bored across for a 1/4" pin 1" in from the face, stopped 5-1/2" deep from the length min end` | pass |
| 4 | Top view, X-ray, seat selected | each pin enters a seat edge level and stops just past its socket | pass |
| 5 | Cut list | Pegs: 3 (2 × 6-1/2", 1 × 5-15/16", oak), each stopped bore + 1"; Leg 1's line `…bored at 12° off square for a 1/4" pin…`; the part diagram draws the tilted bore | pass |
| 6 | Plans | the seat's plan draws the three stopped pins from their edges | pass |
| 7 | Leg 1's Rake typed 15 | still seated; note `The pin's bores don't line up.` | pass |
| 8 | Re-pick Leg 1's pin | first run: REFUSED (`…a pin bored at an angle to the tenon takes no draw.`), the misalignment carried as a draw — FIXED (`roundPinView` shows no draw on a joint that takes none; test `staked.text.test.ts`, red then green); after the fix `Pinned.` | pass after fix |

The look of the bores in the viewport and on Plans: the user's eye.

The look, 2026-12-18: the user, by eye on dev (Claude driving their Chrome), "looks right" (recorded in `docs/follow-ups.md`).
