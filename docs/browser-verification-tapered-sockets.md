# Browser verification — tapered (reamed) sockets (fu 449)

Branch `tapered-sockets-449` (schema 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel, Claude
driving claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; overlays closed only by their own scoped close
button.

**Status: NOT RUN.** 2026-12-15: the dev server answered on the VPS (`curl localhost:5199` → 200), but the user's Chrome got an error page for `http://localhost:5199/`, so the tunnel looked down.

## Setup

A new project `fu 449 tapered sockets check`: the stool fixture (`stoolDocument()`: four raked, levelled legs under a 14 × 14 ×
1-1/2" seat), made with `storage.createProject(…, { activate: false })` from the dev server's own modules and opened from the
Project menu (the user's active project is never replaced).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Seat: Holes > Bore leg sockets, `Taper` 6, Tenon the legs ticked, Bore | four rows reamed 6° at 1" from the underside (`from: 'min'`, `taper: 6`); each leg's top tenon `taper: 6`, shoulder a 1/64" size; no alert; `Socket diameter (at the underside)` | |
| 2 | The 3D view, close on a socket from below and a tenon | the socket's mouth on the underside, narrowing upward; the tenon a cone from its shoulder, no facet lines | |
| 3 | Bench lines | a socket row `…, reamed 6° taper (<far size> at the far face)`; a leg's tenon `<D> round tenon, <L> long, 6° taper (<tip> at the tip) — …` | |
| 4 | Design check | clean: four joints, no overlap | |
| 5 | Plans (front view) and the cut-list diagram (a leg's side view) | the tenon drawn as a trapezoid; the socket's walls converging; tagged lines | |
| 6 | Bore again at 12.8° | rows re-bored in place (same ids), the tenons refitted; clean | |
| 7 | A plain part: Holes > Add > Hole, blind, Taper 6 | accepted; bench line `…, reamed 6° taper (<size> at the bottom)`; drawn as a cone | |
| 8 | That row: Bottom → pointed | refused: `Only a plain hole can be tapered: no head, point or open edge, and not half of a cam pair.` | |
| 9 | The Plans key | the socket row's line with `reamed 6° taper (… at the far face)`; the leg's `Round tenon <D> dia × <L> long, 6° taper (<tip> at the tip)` | |
| 10 | A flat, uncut part (no angle cut) with a hand-typed tapered tenon (Round tenons row: Taper 6) | the 3D view draws the cone (the bodies path on an unangled part); retyped 8°, the mesh follows at once (the UV memo keys on it) | |
| 11 | A section cut through a reamed socket | the cap's hole narrows with the cone (not a cylinder) | |
| 12 | Reload | every taper back (version 70) | |
