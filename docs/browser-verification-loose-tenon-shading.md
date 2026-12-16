# Browser verification — round loose tenons and Dominos shade as one surface (fu 1102)

Branch `smooth-loose-tenons` (no schema change; 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome; modules read through the page's own URLs (the store read and driven by
`javascript_tool`). No paid calls. Projects created with `storage.createProject(…, { activate: false })`, then opened from the
project menu; LEFT in place; the dev profile was not cleared. Run 2026-12-16 on `074540d8`.

## Setup

`fu 1102 loose tenon shading check (2)`: three pairs, each a 12 × 3 × 3 walnut upright **Leg** and an 8 × 4 × 1 3/4 oak on-edge
**Apron** butted into it, joined by Loose tenon the joints: **R** a 3/4 × 2 1/2 shop-made tenon, both mortises then written
`ends: 'round'`; **D** a Domino 14 × 100; **S** the same 3/4 × 2 1/2 tenon left square (the control). Viewed in Iso with X-ray on
and the joint's apron hidden; another part selected, so the leg is faded and its tenon half shows through; the camera framed
on the leg (`f`) and orbited to look along the mortise's long side, then zoomed. (The overview shot first taken, with every half
~40 px, could not tell facets from smooth; these close-ups replace it.) Parts shown again afterwards (`showAll`). (`fu 1102 loose tenon shading check`,
the first try, used the planner's default 1/4" tenon: too thin to judge by eye; left in place, unused.)

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Leg R's half, close up (X-ray) | the round ends shade as one surface into the flats, no facet bands; the cap flat | PASS by Claude on the close-up; PASSED by the user's eye 2026-12-16 |
| 2 | Leg D's half (Domino 14 × 100), close up (X-ray) | the same | PASS by Claude on the close-up; PASSED by the user's eye 2026-12-16 |
| 3 | Leg S's half (square control), close up | a plain box, crisp corners, as before (byte for byte by test: `halfGeometry.test.ts`) | PASS |
| 4 | The console, after a reload | no errors | PASS |

**Outcome:** the look passed by the user's eye (2026-12-16, "looks good; merge and deploy"); DEPLOYED with fu 1103, merge `fb59c694`, `index-M9fY3VWN.js`.
