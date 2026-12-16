# Browser verification — an open notch's box stops at the part in D4.3 (fu 1098)

2026-12-16, dev server `localhost:5199` (branch `notch-reach-1098`, code commit `b41d1a7f`), in the user's Chrome over the MobaXterm
tunnel, Claude driving through claude-in-chrome. Each row ran in its own NEW project (left in place, per the dev rule). The document
was built in the page from `boxJointedDrawer()` (Back thinned to 3/8", so its corners are out of date) plus a 1" half-hole notch on
Back's outside face opening at its bottom edge (`open: true`, inset 0) and a 13 × 17 × 1/2" Bottom under the walls. Back, Side left
and Side right were selected through the store; **Box joint the corners** was clicked in the panel. Results were read from the store
and the panel's message.

| # | Project | Bottom | Expected | Result |
|---|---|---|---|---|
| 1 | `fu 1098 notch reach check` | 1/10" below Back's bottom edge (more than `TOUCH`, less than the notch's 1/2" radius) | plans; Back moves 1/8" out with its notch | PASS: "Moved Back 1/8" out to meet the ends of Side left and Side right."; Back z 16.5 → 16.625; the notch row unchanged |
| 2 | `fu 1098 notch reach check (flush Bottom)` | flush under Back | refuses, as a closed hole at that edge does | PASS: "Back would move 1/8" out to meet the ends, which would pull its holes away from Bottom: move it yourself first."; Back stays at z 16.5 |

Before the fix row 1 refused with row 2's sentence (reproduced in a scratch test at gaps 1/10" and 1/4"; it planned only from 0.6").
