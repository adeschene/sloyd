# Browser verification — round rect tenons and round-ended mortises shade as one surface (fu 1101)

Branch `smooth-round-tenons` (no schema change; 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome; modules read through the page's own URLs. No paid calls. Projects created with
`storage.createProject(…, { activate: false })`, then opened from the project menu; LEFT in place; the dev profile was not cleared.
Run 2026-12-16 on `4ac7213e`.

## Setup

`fu 1101 round tenon shading check (2)`: two 12 × 3 × 1 1/2 Oak rails, each with a 1 1/2 × 3/4 tenon 1 1/2" long at the max
end: **A** `ends: 'round'`, **B** square (the control); a 12 × 2 1/2 × 2 1/2 **Leg** with two 2 × 3/4 × 1" mortises on its top
face: round-ended (left) and square (right). (`fu 1101 round tenon shading check`, the first try, placed the leg in the air with
its mortises facing down; left in place, unused.)

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Iso view, A's tenon | its round ends shade as one surface into the flats; shoulder and tip edges crisp | PASS by Claude; the user's eye PASSED 2026-12-16 |
| 2 | Iso view, the leg's round mortise | its walls shade as one surface; the floor flat; the square mortise unchanged | PASS by Claude; the user's eye PASSED 2026-12-16 |
| 3 | B and the square mortise | unchanged (flat walls, as before) | PASS |
| 4 | The console | no errors | PASS |

The user: "Looks right; merge and deploy when green". Outcome: merged `85a1eac6` and DEPLOYED 2026-12-16 (`index-BfVHOjzb.js`). Nothing owed.
