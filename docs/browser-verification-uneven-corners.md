# Browser verification — uneven corners (fu 485)

Date: 2026-11-01. Dev server (`vite --port 5199 --strictPort`, origin `http://localhost:5199`), serving branch `uneven` at
`faf9012b` (a long-running server on this repo; it serves the working tree). The run was in **the user's own Chrome** over the
MobaXterm tunnel (real GPU), Claude driving through claude-in-chrome. No paid call was made, and production was not touched.

**Where the test project is:** **"Uneven check"**, made with Project menu → `+ New project` and left in place on `:5199` per the
dev-profile rule. `localStorage` was not cleared. The project reads `version: 35`.

**How the document was built.** As the lipped-fronts check: the app's own modules imported in the page (URLs from
`performance.getEntriesByType('resource')`), then `replaceDocument` on the empty new project. Two drawers, all `On edge`:
- **A** (dovetails): Front 12 × 7 × 3/4 at z 0; Back 12 × 6 × 1/2; sides 16-1/2 × 6 × 1/2, Turn 90°, at x 0 and 12. The front
  stands 1" above its sides.
- **B** (box joints): the same plan with sides 5-1/4 tall and the front 6-1/4 (1" above).

Both joint runs went through the panel (selection set through the store; the Joint select, finger width and buttons clicked).

| # | Check | Result |
|---|---|---|
| 1 | A: Front + both sides, Joint `Half-blind`, Dovetail the corners: notes | PASS (verbatim below) |
| 2 | A: stored entries, sizes, positions; cut-list lines; bench drawings over the shared 6" | PASS |
| 3 | B: Front + both sides, finger width 3/4", Box joint the corners: notes | PASS |
| 4 | B: recognised sets (the front's `span` [0, 5-1/4]), lines; the side view shows the sides' fingers housed in the front's notches with the front's plain end grain above | PASS |
| 5 | Odd-count refusal (5-1/2" sides, 3/4"), computed document | PASS: `C Front and C Left side need an odd number of fingers, so C Front can hold C Left side's fingers at both edges; try 5/8" fingers.` |
| 6 | Metric (140 mm sides, 160 mm front, 18 mm stock, half-blind), computed document | PASS: `M Front runs 20 mm past M Left side above the joint; that wood is left plain.`, `6 mm lap` |
| 7 | Undo of B's run: one entry, the front back to 12" with no cuts, A's dovetails kept; Redo restores the document exactly | PASS |
| 8 | Plans: both drawers drawn; callouts `A Box joint, 7 fingers 3/4" wide (4×)`, `B Half-blind dovetails, 4 tails, 1:8, 1/4" lap (4×)` | PASS |
| 8b | Plans: the callout tags stop at the shared span (spec §3.6, §4.4) | **Deferred** by the user (2026-11-01) to a Plans refining session (fu 654)  **Run 2026-11-13** (the Plans session): dev project `Uneven Plans check` (a copy of this one, each drawer grouped as its own assembly, plus C: lipped `Ends only`, front 1" taller, and D: box joint, front 1/2" above 5-1/4" sides, 3/4" fingers; LEFT in place). C: PASS by the user's eye ("C is fine"). D: the Plans key prints the front as `Box joint, 8 fingers 3/4" wide (one odd finger 1/2")` and the sides as `Box joint, 7 fingers 3/4" wide` (two keys for one corner; the cut list's front line likewise reads 8 fingers, no span words) — the spec's accepted UC-R16 reading; the user RULED 2026-11-13 "make D follow the panel" (`Jointed 2 corners: 7 fingers, 3/4" wide` and the plain 1/2"): fu 869. |
| 9 | Half-blind tails seen in the viewport | PASS by the user's eye (2026-11-01, "Everything looks good in the viewport"); Claude's side view at this distance was too small to read |
| 10 | Console | PASS (no errors) |

**No defects found.** The user then checked the viewport by eye (PASS); the Plans tags are deferred to a Plans refining session (fu 654).

## Notes, verbatim

Run A:
- `Dovetailed 2 corners, half-blind: 4 tails, 1:8, 1/4" lap.`
- `Tails on A Left side, A Right side.`
- `A Front runs 1" past A Left side above the joint; that wood is left plain.` (and the Right side's)
- `A Front is now 1/2" longer.`, `A Left side is now 1/2" longer.`, `A Right side is now 1/2" longer.`

Run B:
- `Jointed 2 corners: 7 fingers, 3/4" wide.`
- `B Front runs 1" past B Left side above the joint; that wood is left plain.` (and the Right side's)
- `B Front is now 1/2" longer.`, `B Left side is now 3/4" longer.`, `B Right side is now 3/4" longer.`

## Readback

- A Front: 12-1/2 × 7 at (0, 0, 0); two pins entries `lap 1/4`, `plainMax 1` (its world top). Sides 17 long from z 1/4 (the lap
  plane), tails with no margin keys.
- A Front's line: `Half-blind dovetails — 4 tails, 1:8, pins 1/4" at the narrow end, 1/2" deep, at the length min end; this part
  has the pins, their narrow ends behind a 1/4" lap on its thickness max face; 1" plain at its width max edge.` The sides' tails
  are `1-3/16" wide at the end` — `(6 − 5·1/4) / 4`, the shared 6", not the front's 7".
- B Front's line: `Box joint — 7 fingers 3/4" wide, 1/2" deep, at the length min end, over the width from 0" to 5-1/4" (plain
  wood beyond); this part has a notch at the width max edge of the span.` The sides: `… this part has a finger at the width max
  edge.`
