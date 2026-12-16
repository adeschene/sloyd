# Browser verification — a tapered tenon's cone shades as one surface (fu 1099 (g))

Branch `smooth-cones-1099g` (no schema change; 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome; modules read through the page's own URLs. No paid calls. Projects created with
`storage.createProject(…, { activate: false })`, then opened from the project menu; LEFT in place; the dev profile was not cleared.
Run 2026-12-16 on `a9db087e`.

## Setup

`fu 1099g smooth cones check (2)`: three 20 × 2 1/2 × 2 1/2 Oak legs, upright, 5" apart, each with a 1 1/2" round tenon 4" long:
**A** tapered 8° at the max end; **B** straight (the control); **C** tapered 12° at the max end and 6° at the min end.
(`fu 1099g smooth cones check`, the first try, stored `position` as an object and is refused on open, "board 1 has an
invalid position"; left in place, unused.)

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Iso view, the three tenons side by side | A's and C's cones shade as one smooth surface, like B's straight view-curve tenon; shoulder and tip rings still crisp | PASS by Claude; the user's eye PASSED 2026-12-16 ("Looks right; merge and deploy when green") |
| 2 | In the page: `bodyMesh` over every body of each part | every body of A and C carries normals (part-level) | PASS: A 2/2, C 3/3 (B 3/3, a shaped part as before) |
| 3 | The console | no errors | PASS |

Outcome: merged `84479441` and DEPLOYED 2026-12-16 (`index-DsU4rfN7.js`). Nothing owed.
