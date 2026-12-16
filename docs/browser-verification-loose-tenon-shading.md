# Browser verification — round loose tenons and Dominos shade as one surface (fu 1102)

Branch `smooth-loose-tenons` (no schema change; 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome; modules read through the page's own URLs (the store read and driven by
`javascript_tool`). No paid calls. Projects created with `storage.createProject(…, { activate: false })`, then opened from the
project menu; LEFT in place; the dev profile was not cleared. Run 2026-12-16 on `074540d8`.

## Setup

`fu 1102 loose tenon shading check (2)`: three pairs, each a 12 × 3 × 3 walnut upright **Leg** and an 8 × 4 × 1 3/4 oak on-edge
**Apron** butted into it, joined by Loose tenon the joints: **R** a 3/4 × 2 1/2 shop-made tenon, both mortises then written
`ends: 'round'`; **D** a Domino 14 × 100; **S** the same 3/4 × 2 1/2 tenon left square (the control). Viewed in Iso with X-ray on
and Leg S selected, so the R and D pairs are faded and their tenon halves show through. (`fu 1102 loose tenon shading check`,
the first try, used the planner's default 1/4" tenon: too thin to judge by eye; left in place, unused.)

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | R's halves (X-ray) | the round edges shade as one surface into the flats; the caps flat | PASS by Claude; the user's eye owed |
| 2 | D's halves (X-ray) | the same, a Domino's stadium | PASS by Claude; the user's eye owed |
| 3 | S's halves | unchanged (a square half: the plain hull, byte for byte, pinned in `halfGeometry.test.ts`) | PASS |
| 4 | The console, after a reload | no errors | PASS |
