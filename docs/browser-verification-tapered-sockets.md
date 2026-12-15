# Browser verification — tapered (reamed) sockets (fu 449)

Branch `tapered-sockets-449` (schema 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel, Claude
driving claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; overlays closed only by their own scoped close
button.

**Status: RUN 2026-12-15, 12/12 PASS** (after one fix found by row 9, below). Earlier the same day the tunnel was down (`curl
localhost:5199` → 200 on the VPS, an error page in Chrome); the user brought it back. Values were read from the page's OWN store
module (its `?t=` URL from `performance` entries: a bare `import('/src/store/store.ts')` makes a second, empty store). Camera
moves were sent as wheel and pointer events on the canvas (the extension's scroll does not reach it); small drawings were read
by an enlarged clone of the Plans SVG in a temporary overlay, removed after.

**Found and fixed during the check (row 9, commit `bd329162`):** Bore leg sockets fits the shoulder to a 1/64" size (spec §7),
but the bench line, the Plans key and the Round tenons field printed it at the document precision (1/16"): a 1-1/64" shoulder
read `1"`, the whole seat tolerance off. Claude's call: a TAPERED tenon's diameters (shoulder and tip) print at 1/64" at least,
as a pitch does (`tenonDiameterText`, `tenonText.ts`, the one home); a straight tenon and metric are unchanged. Rows 3, 9 and 12
were read again after it: `1-3/64" round tenon, 1-3/4" long, 12.8° taper (21/32" at the tip)`.

## Setup

A new project `fu 449 tapered sockets check (2026-12-15)`: the stool fixture (`stoolDocument()`: four raked, levelled legs under
a 14 × 14 × 1-1/2" seat) plus a plain flat `Block` (12 × 3 × 1-1/2" at x = 20, for rows 7, 8 and 10), made with `storage.createProject(…, { activate: false })` from the dev server's own modules and opened from the
Project menu (the user's active project is never replaced).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Seat: Holes > Bore leg sockets, `Taper` 6, Tenon the legs ticked, Bore | four rows reamed 6° at 1" from the underside (`from: 'min'`, `taper: 6`); each leg's top tenon `taper: 6`, shoulder a 1/64" size; no alert; `Socket diameter (at the underside)` |PASS: four rows `taper: 6`, `diameter: 1`, `from: 'min'`; each leg's tenon `taper: 6`, 1-1/64" (65/64); no alert; the label read `Socket diameter (at the underside)`; `checkDesign` `[]` |
| 2 | The 3D view, close on a socket from below and a tenon | the socket's mouth on the underside, narrowing upward; the tenon a cone from its shoulder, no facet lines |PASS: X-ray on Front right: the tenon a smooth cone narrowing to its mitered tip, no facet lines; from below with the leg hidden: the 1" mouth rim on the underside, the smaller far opening seen through it off-centre (the tilt) |
| 3 | Bench lines | a socket row `…, reamed 6° taper (<far size> at the far face)`; a leg's tenon `<D> round tenon, <L> long, 6° taper (<tip> at the tip) — …` |PASS: socket `… bored 14.3° off square on a 33.5° sightline from the length, reamed 6° taper (13/16" at the far face)`; tenon `1-1/64" round tenon, 1-3/4" long, 6° taper (… at the tip) — at the length max end, shoulder 16-5/16" from the other end` (after the fix; before it, `1"`) |
| 4 | Design check | clean: four joints, no overlap |PASS: `checkDesign` `[]` at 6° and 12.8°; `tenonJoints` four |
| 5 | Plans (front view) and the cut-list diagram (a leg's side view) | the tenon drawn as a trapezoid; the socket's walls converging; tagged lines |PASS: Plans front view (enlarged clone): the socket's hidden walls converge upward (~195 → ~155 units across the seat), the mouth ellipse dashed at the underside; the cut-list leg: end view two circles (shoulder, tip), side view narrowing from the shoulder |
| 6 | Bore again at 12.8° | rows re-bored in place (same ids), the tenons refitted; clean |PASS: the form started at 6.0° (the bored taper); at 12.8°: the same four row ids, `taper: 12.8`, shoulders 1-3/64"; no alert; clean |
| 7 | A plain part: Holes > Add > Hole, blind, Taper 6 | accepted; bench line `…, reamed 6° taper (<size> at the bottom)`; drawn as a cone |PASS: a 3/4" × 1" blind row on Block at 6°: `… reamed 6° taper (5/8" at the bottom)`; drawn |
| 8 | That row: Bottom → pointed | refused: `Only a plain hole can be tapered: no head, point or open edge, and not half of a cam pair.` |PASS: Bottom → Pointed refused with those exact words; `point` not written, `taper: 6` kept |
| 9 | The Plans key | the socket row's line with `reamed 6° taper (… at the far face)`; the leg's `Round tenon <D> dia × <L> long, 6° taper (<tip> at the tip)` |PASS (after the fix): at 6° B `Hole 1" dia × through, reamed 6° taper (13/16" at the far face) (4×)` and C `Round tenon 1" dia × 1-3/4" long, 6° taper (13/16" at the tip) (4×)`, the `1"` being the 1-1/64" shoulder (the fix above); read again after it, at 12.8°: `Hole 1" dia × through, reamed 12.8° taper (5/8" at the far face) (4×)`, `Hole 3/4" dia × 1" deep, reamed 6° taper (5/8" at the bottom)`, `Round tenon 1-3/64" dia × 1-3/4" long, 12.8° taper (21/32" at the tip) (4×)`, `Round tenon 1" dia × 3" long, 16° taper (5/32" at the tip)` |
| 10 | A flat, uncut part (no angle cut) with a hand-typed tapered tenon (Round tenons row: Taper 6) | the 3D view draws the cone (the bodies path on an unangled part); retyped 8°, the mesh follows at once (the UV memo keys on it) |PASS: Block (uncut) max-end tenon 1" × 3", Taper 6: label `Diameter at the shoulder`; drawn as a cone; retyped 16° (a bigger step, to see it): the mesh turned to the sharper cone at once (the UV memo, `tt:`) |
| 11 | A section cut through a reamed socket | the cap's hole narrows with the cone (not a cylinder) |PASS: front section at 5": the seat cap's void is 1.022" at the underside and 0.521" at the top; the same seat with the taper removed gives 1.022" and 0.927": the cap subtracts the cone (`sectionCaps`, read in-page; the on-screen cap too small to judge) |
| 12 | Reload | every taper back (version 70) |PASS: after a reload the project is version 70 in storage and in the store; seat 12.8° ×4, legs 12.8° at 67/64", Block hole 6° flat, Block tenon 16°; clean |

Test project LEFT in place on dev: `fu 449 tapered sockets check (2026-12-15)` (sockets at 12.8°, the Block's 6° blind row and 16° tenon).
