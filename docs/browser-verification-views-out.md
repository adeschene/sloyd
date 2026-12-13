# Browser verification: saved views on the Plans sheet and in Save image (fu 541)

Date 2026-12-12. Dev server `localhost:5199` (branch `views-out-541`, uncommitted tree served by Vite), the user's Chrome over the
tunnel, Claude driving claude-in-chrome. A new project `fu 541 check: saved views out` (left in place): three parts, three views saved
through the footer's Save view with real cameras: `Iso` (perspective), `Front, ortho` (orthographic), `Sectioned, exploded, Right hidden`
(section front at 6", explode 0.5, Right hidden). Store and storage read through the app's own module instances; the seam's
`exportImage` was replaced IN THE PAGE by a recorder, so nothing was downloaded to the user's machine.

Before each run: Top camera, perspective, no section, explode 0, nothing hidden, Bottom selected.

| # | Check | Expected | Seen | Result |
|---|---|---|---|---|
| 1 | `Save images` shown | from two views | present with three views | PASS |
| 2 | Click Save images | three PNGs in list order, `<project> — <view>`; shell inert during the run | `… — Iso` (6.6 MB), `… — Front, ortho` (0.44 MB), `… — Sectioned, exploded, Right hidden` (6.5 MB); inert seen, cleared after | PASS |
| 3 | The pictures, by eye | each its view | iso perspective; orthographic front; exploded with Right gone and the bottom cut back by the section (screenshot) | PASS |
| 4 | After the run | every view-state field, `past`, `future` and the document the SAME objects; camera back; focus on the button | all `===`; viewport screenshot identical to before (Top, perspective, Bottom selected); focus on `Save images` | PASS |
| 5 | Plans, `Saved views` box | off and enabled; checked: `Taking the pictures…`, then three captioned figures after `Exploded view`; closing the sheet leaves everything as before | as expected (4280 × 2324 each); after close every field `===`, shell not inert | PASS |

Console: no errors. Measured on the way: this window was throttled to about one animation frame a second (`document.visibilityState`
visible), so a run of three views took about ten seconds; `settled()` counts frames rather than time, so it completed.

**Re-run after the one-writer rework (commit `ebdaf995`, the advisor's review: capture and restore now go through `setSection`,
`applyHidden`'s no-history mode and the selection pair).** Left selected and the Tape tool on beforehand; Save images again: the
same three PNGs (same sizes); explode, section, both hidden sets, both selections, X-ray and the tool (`tape`, though the exploded
view switched it to Select) equal to before; `past`, `future` and the document the same objects; shell no longer inert. PASS.
