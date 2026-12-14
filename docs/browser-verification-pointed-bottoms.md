# Browser verification — pointed bottoms (fu 334)

2026-12-14, dev server (`localhost:5199`, the user's Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome),
branch `pointed-bottoms-334` at `2892308a` (after the final review's fix pass). Project **"fu 334 check: pointed bottoms"**,
left in place on the dev profile.

Part: 24 × 5-1/2 × 1/2", one hole 1/4" × 3/8" at 12" / 2", one countersunk screw hole 3/16" × 5/16" at 12" / 2-3/4",
both pointed; a 1/4" edge dado at 6" (added only to open the part diagram's edge view).

| Check | Result |
|---|---|
| A new hole is through: the Bottom select is hidden | pass |
| Made blind (3/8"): Bottom shows `Flat`; options `Flat` / `Pointed (twist bit)` | pass |
| Pointed in 1/2" stock: no fault; line `Hole 1/4" dia × 3/8" deep, pointed (tip 1/2") in …` | pass |
| X-ray, Front: the bore's ghost ends in a point | pass |
| Top (perspective), looking down the hole: wall and a shaded cone to a centre tip, no flat floor | pass (shading: the user's eye) |
| Section front at 2" (through the axis): the bore cut away, ending in a triangle, wood left below the tip | pass |
| Section front at 2.14" (just past the radius): plain wood | pass |
| Part at 7/16", choosing Pointed: refused, `The point runs through the thickness — make the hole shallower, or keep it flat.`; select stays Flat, line unchanged | pass |
| Countersunk screw made blind 5/16" and pointed: `Hole 3/16" dia × 5/16" deep, pointed (tip 3/8"), 3/8" countersink at 82° …` | pass |
| Section through the countersunk hole: countersink cone, bore, point; no gap or step at either join | pass |
| Plans FRONT (24 px/in): each hole's two hidden generators to an apex 1.80 px (0.075") and 1.35 px (0.056") below its bore; the bottom rims kept; nothing at the apex looking down (TOP) | pass |
| Cut list part diagram, edge view (250 px/in vertically): two lines from the bottom corners to the apex 0.0751" and 0.0563" below; bottom line kept; the countersink's trapezoid above | pass |
| Reload: both rows come back pointed (schema 62 autosave round trip) | pass |
| Console after reload, X-ray toggles, panel edits: no errors or warnings | pass |
