# Browser verification: fu 989 (the move-out refuses a hole only when it reaches another part)

2026-12-09, dev server (`localhost:5199`) in the user's own Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome,
branch `followups-2026-12-09` at `5c6e71b0`. The two projects were built from `boxJointedDrawer()` in the page (a 13 × 17 × 4"
box-jointed drawer, 1/2" walls) and stored with `createProject(…, { activate: false })`. Every step after that went through the UI:
the project menu, the Parts list, the Thickness field, shift-click selection, Finger width 1/2", "Box joint the corners".
Both projects are left in place on the dev profile.

| # | Project | Steps | Expected | Seen | Result |
|---|---|---|---|---|---|
| A | `fu 989 check A: Back with a hole on its outside face (2026-12-09)` | Back's Thickness 1/2" → 3/8"; select Back, Side left, Side right; Box joint the corners | Joins; the Back moves 1/8" out and carries its outside-face hole (a pull's bore reaches no other part) | "Jointed 2 corners: 8 fingers, 1/2" wide." / "Moved Back 1/8" out to meet the ends of Side left and Side right."; Back z 16.625–17, its hole row kept, its bore z 16.75–17 (mouth on the outside face) | PASS |
| B | `fu 989 check B: Back drilled in its bottom edge, on a Bottom (2026-12-09)` | The same steps; a flat 1/2" Bottom under the drawer touches the Back's bottom edge, where its hole opens | Refused, naming Bottom; nothing changes | "Back would move 1/8" out to meet the ends, which would pull its holes away from Bottom: move it yourself first." (red, under the button); Back still z 16.5–16.875, 3/8" thick | PASS |

Before fu 989, both A and B refused ("Back has holes…"): A is the case it was opened for.
