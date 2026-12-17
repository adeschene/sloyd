# Browser verification — a tapered rung tenon refitted into reamed sockets (fu 1099 (a))

Dev server `localhost:5199` (branch `reamed-stretchers-1099a`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-17. Project `fu 1099a reamed stretcher check` (LEFT on dev): two 1-1/2" square oak posts 12" apart;
a stretcher added between them at 10" (1" rung, 5/8" tenons) through the store's `addStretcher`.

| Check | Expected | Result |
|---|---|---|
| Add stretcher | two straight 5/8" sockets; no `taper` on either half | pass |
| Taper 6° typed into each of the rung's two Taper fields (the Round tenons panel, Enter) | stored on both tenons; the design check reports `overlap` with Post A and Post B; the Stretcher section says `No longer fits Post A and Post B — Fit the stretcher again.` | pass |
| Fit the stretcher again (the button) | each post's socket re-bored IN PLACE (ids kept), reamed 6°, mouth 5/8" (the shoulder on the flat face); the rung reads `Seated in Post A's socket.` / `Seated in Post B's socket.`; the design check is clean | pass |
| Post A's bench line | `Hole 5/8" dia × 3/4" deep … reamed 6° taper (9/16" at the bottom)` | pass |
| Section, Front | the rung's tenons narrow into the posts (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797474467719-38.png`) | pass |

5/5 PASS. The look is the user's eye.
