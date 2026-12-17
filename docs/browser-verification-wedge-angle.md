# Browser verification — wedge kerf angle (fu 1099 (h))

Dev server `localhost:5199` (branch `wedge-angle-1099h`, `476354f6`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-17. Project `fu 1099h kerf angle check` (LEFT on dev): a duplicate of `fu 1099b wedged Windsor check`
(the original was left untouched). This is the splayed stool, with its seat grain running left–right in the top view. Front right and Back left
share storage and carry the wedged tenons. Loaded from schema 72, the tenon opened as before: spread `thickness`, `Wedge turned`
0.0°, the across-grain note, and the `Square to Seat's grain` button showing.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Front right: Tenon wedges → None, then → 1 | stored in the square form: `The width`, `Wedge turned` −34.3°; the note `Square to Seat's grain.`; no button | pass |
| 2 | Top view | the kerf on Front right and on its linked Back left runs square to the seat's grain (here, front to back) (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797504245699-44.png`) | pass |
| 3 | Type 0 in `Wedge turned` | the button `Square to Seat's grain` shows and the note goes; in the top view both kerfs visibly turn to the diagonal | pass |
| 4 | Click the button, then one Ctrl+Z | square again (−34.3°, the note); one undo restores 0.0°, the diagonal kerf and the button | pass |
| 5 | Type 10, then `Wedge spreads along` → The thickness | the turn is cleared: 0.0°, the across-grain note | pass |
| 8 | Type −20 (stored, the button shows), then clear the field and press Enter | a blank field means no turn: 0.0° | pass |
| 6 | Plans plan view, X-ray (top) and a horizontal section at 17" through the seat | each shows the kerfs on Back left and Front right square to the seat's grain, across the diagonal legs (`…-46.jpg` (the plan view, enlarged on the page by a temporary CSS scale, then reverted), `…-47.png` X-ray, `…-49.png` section) | pass |
| 7 | Cut list bench line | `…1 wedge kerf 1-5/16" deep, 1/16" kerf, spreading −34.3° from the width toward the thickness — make 1 wedge per tenon…` (spec §8: a sub-degree turn prints to 0.1°) | pass |

No console errors. 8/8 PASS. Final state left on dev: Front right is square (width, −34.3°). The look is the user's eye.
