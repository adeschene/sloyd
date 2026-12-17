# Browser verification — a twist bit's point angle (fu 1082)

Dev server `localhost:5199` (branch `bit-angle-1082`), the user's Chrome over the tunnel, Claude driving claude-in-chrome,
2026-12-17. Project `fu 1082 bit angle check` (created at schema 71 via `storage.createProject`, LEFT on dev): part Shelf,
24 × 6 × 3/4" maple, three 1" bores into the top face: A 1/2" deep at 118°, B 1/2" deep at 135°, C 1/4" deep at 90°.

| Check | Expected | Result |
|---|---|---|
| Loads at schema 71; each row keeps its angle (A none, B 135, C 90) | as stored | pass |
| Bench lines | A `pointed (tip 13/16")` with the runs-through check; B `pointed 135° (tip 3/4")`, no check; C `pointed 90° (tip 3/4")` with the check (tip = the far face) | pass |
| The Bottom select | five options, approved labels; values `pointed` / `pointed135` / `pointed90` | pass |
| B → 90° (tip 1") | refused, the runs-through alert, nothing stored | pass |
| A → 135° | stored `pointAngle: 135`, A's check clears, its line says `pointed 135° (tip 3/4")`; Undo restores 118° (no key) | pass |
| A (135°) → Brad point (spur tip 3/4") | refused (the spur runs through), A unchanged | pass |
| Section, Front view | three cones of visibly different angles: A's 118° breaking the underside, B's flatter 135° inside, C's sharp 90° to the face | pass (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797471300797-35.png`) |

7/7 PASS. The look is the user's eye.
