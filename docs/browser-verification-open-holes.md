# Browser verification — holes open at an edge (fu 331)

Branch `open-holes-331` (schema 69), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel, Claude
driving claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; overlays closed only by their own scoped close
button. Run 2026-12-15 on `6d605a04` + records: ALL 7 PASS.

## Setup

A new project `fu 331 open holes check`; `+ Add board` (24 × 5-1/2 × 3/4, Pine); Holes > Add > `Hole`; Diameter 1 1/2, Depth
3/8, Side `Width max side` (In from 2-3/4, centred).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | The row closed, In from typed 1/4 | refused: `Puts hole 1 past the width max side — move it in, or reduce the count or the spacing first.`; stored inset unchanged (2.75) | PASS |
| 2 | Tick `Open at the edge`, then In from 1/4 | accepted, no alert; the autosave holds `open: true`, inset 0.25, version 69; the bench line ends `…, 1/4" in from the width max side, open at the width max side` | PASS |
| 3 | The 3D view | a notch in the front edge: the rim's arc stops at the edge, no edge line across the mouth, the opening on the side face down to its floor | PASS |
| 4 | Cut list diagram (thickness max view) | the outline broken across the chord; the arc inside the part; the centre cross on the part; the note as the bench line | PASS |
| 5 | Plans | the plan view's outline broken across the notch, the arc meeting the edge; the front view shows the opening; the exploded view shows the notch; key line `Hole 1-1/2" dia × 3/8" deep, open at the edge` | PASS |
| 6 | Untick `Open at the edge` with the hole crossing | accepted, no alert; inset stays 0.25, no `open` key; the bench line gains `— check: hole 1 runs past the width max side`; drawn as any faulted hole (full rings) | PASS |
| 7 | Undo, then reload | `open: true` back, inset 0.25, version 69; the notch drawn again | PASS |

Corner snaps (exact circle crossings) are covered by `openHole.drawn.test.ts`; not driven by hand.

Test project `fu 331 open holes check` left in place on dev. Owed: merge and deploy on the user's word.
