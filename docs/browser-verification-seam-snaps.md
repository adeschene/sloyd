# Browser verification — glue seams as snap points (fu 1075)

Dev server (`localhost:5199`) in the user's Chrome over the tunnel, Claude driving claude-in-chrome, 2026-12-16, branch
`seam-snaps-1075`. Spec `docs/superpowers/specs/2026-12-16-sloyd-seam-snaps-design.md`.

Project `fu 1075 seam snaps check` (new, made in the page through the storage seam, `createProject(doc, { activate: false })`;
left in place on dev):
- **Top**: 40 × 22 × 3/4, pine, a stored glue-up of 4 strips (seams at width 5-1/2, 11, 16-1/2), at the origin.
- **Side**: 20 × 11 × 3/4, pine, 2 strips (its one seam at the middle: no new point), at z = 30.

Top view (perspective), Tape tool.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Hover the Top's left end on the 5-1/2" seam | a marker on the seam's end | PASS. The marker sits on the seam's end; `tapeHover` read in the page: `edge-mid` at (0, 3/8, 5-1/2), owner `top` (the end face's seam middle; from above it covers the two end corners) |
| 2 | Anchor there, hover the Top's back-left corner | 5-1/2" | PASS. The readout: `5-1/2"` |
| 3 | Anchor on the 5-1/2" seam's middle on the top face, hover the 16-1/2" seam's middle | 11" (seam to seam) | PASS. The readout: `11"` (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797411207900-12.jpg`) |

The anchor was cleared and the tool set back to Select afterward. Held-point survival (a strip-count change drops a held seam
point; a section change keeps it) is covered by `store.seamSnaps.test.ts`, not repeated here.
