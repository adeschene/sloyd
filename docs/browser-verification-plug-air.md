# Browser verification — a plug is wood to guide hits and snaps (fu 1100 (e))

Branch `plug-air-1100e` (no schema change; 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome. No paid calls. Test project LEFT in place on dev; the dev profile was not cleared (the
project index was read, not written). Run 2026-12-16 on `6c1a1461`: ALL 5 PASS.

## Setup

A new project `fu 1100e plug air check`:
- **Plug block**: 3 × 3 × 1-1/2, Oak, flat at the origin. One `Counterbored screw` row (plugged by the preset): through 3/16", a
  3/8" × 3/8" counterbore from the top, centred (1-1/2", 1-1/2").
- **Faulted block**: the same at x = 5", its row at 2-15/16" so the counterbore breaks out of the end (drawn open by design).
- Guides along Y: G1 down the plug block's hole axis (x 1-1/2", z 1-1/2"); G2 down the faulted hole's axis (x 7.95"); G3 0.15"
  off G1's axis (inside the counterbore, outside the bore).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | The app's candidates (`lineFaceCandidates` on the page's document) | G1 meets the plug face (top, y 1-1/2) only, the bore's far mouth is air; G2 meets nothing | PASS. G1 `[1.5, 1.5, 1.5]` only; G2 none |
| 2 | Tape tool, hover on the plug face where G3 meets it | a `line-face` snap on the plug | PASS. `tapeHover` `line-face` at `[1.65, 1.5, 1.5]`, owner G3 on Plug block; the marker drawn on the flush plug |
| 3 | Click to anchor there, then untick Plugged (the row without `plug`) | the anchor dropped (inv 24); G3's hits now the bottom face only | PASS. `tapeAnchor` null; hits `[[1.65, 0, 1.5]]` |
| 4 | Hover the same spot unplugged | no face hit: the counterbore is open air | PASS. The counterbore draws open; the hover finds only G3's own `line` point (in air) |
| 5 | The faulted plugged row | no face hit at its (open) mouth | PASS (row 1: G2 meets nothing) |

Note: a guide down the exact axis meets the plug face at the hole's own mouth-centre snap, which was always offered, so G3 (off
the axis) is the case the user can see change. Undo restored the plug; the project is left with it plugged and three guides.
