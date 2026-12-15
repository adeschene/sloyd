# Browser verification — a far-side counterbore on a through hole (fu 572)

Branch `exit-head-572` (schema 65), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel, Claude
driving claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; never clear the dev profile; overlays closed
only by their own scoped close button, never a page-wide "✕" match. Run 2026-12-15 on `402b4635`: ALL 8 PASS.

## Setup

`npm run dev -- --port 5199`; open the page; create a new project `fu 572 far side check` with one part 12 × 6 × 1 1/2 (a
1 1/2"-thick Top, so a 3/8" + 1/2" pair clears with 5/8" of bore between).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Properties > Holes > Add: the presets | `Bolt and nut` is listed (detail `5/16" bolt, 7/8" counterbores both sides`); adding it makes a through 11/32" row with a 7/8" × 3/8" counterbore and a far diameter 7/8" / far depth 1/2"; the `Counterbore the far side` box is ticked. The bench line reads `… 7/8" counterbore × 3/8" deep, far side 7/8" counterbore × 1/2" deep …` and no fault note | PASS. Listed with that detail; the row stored `diameter 0.34375` (11/32"), head 7/8 × 3/8, `exitHead` 7/8 × 1/2, box ticked, no fault note. The bench line prints the bore as `3/8"` (the sixteenth display precision rounds 11/32"; the stored value is exact) |
| 2 | The 3D view | the counterbore is on the top face; orbit to the underside: the same 7/8" counterbore there. No stray ring floats in air past either face | PASS. Top counterbore drawn; from below, a 7/8" ring around the bore. No stray ring |
| 3 | X-ray ghost | the hole's void is stepped at BOTH ends (wide, bore, wide); no disc lies across the bore where it meets either step (the far step is an annulus) | PASS (hole moved to 2" from the end so the gizmo does not cover it). Void wide / bore / wide; no disc across the bore |
| 4 | Plans > a side view through the hole | both head boxes drawn (top and bottom), the bore between them with its two walls; the far face (bottom) view shows a head ring (7/8") around the bore circle | PASS. Side views: both head boxes (3/8" top, 1/2" bottom), bore walls between. The far-face ring appears in the cut list's part diagram once that face has a view of its own (by design, `diagram.ts`: exit drawn "only when that view already exists"); a 1/4" blind hole was added on the min face to raise it, and the min-face view drew the 7/8" ring around the bore |
| 5 | A 3/4"-thick part: Add menu | `Bolt and nut` is ABSENT (the two heads would not fit). Add `Counterbored screw`: the row shows `Counterbore the far side`; ticking it stores a far depth of 3/16" (half what the entry leaves of the 3/4"), the far diameter equals the head's | PASS. Bolt and nut absent on the 3/4" Board (1); Counterbored screw + tick stored `exitHeadDepth 0.1875`, `exitHeadDiameter 0.375` (= head). Bench line `…, plugged, far side 3/8" counterbore × 3/16" deep …` |
| 6 | Refusals on the exit row (1 1/2" part, Bolt and nut) | Through off: `Remove the far-side counterbore before making the hole blind.`; Head None: `Remove the far-side counterbore before removing the head.`; Far diameter 5/16" (not wider than the bore): `The far counterbore must be wider than the hole.`; the row is unchanged after each | PASS. All three sentences shown, in that wording; Through stayed ticked, Head returned to Counterbore, the stored row unchanged after each |
| 7 | Resize the part to 3/4" thick with the 1 1/2" Bolt and nut row | the row is KEPT; the Holes panel and bench line say `the counterbores meet inside the thickness` (the heads meet, 3/8" + 1/2" > 3/4"); the 3D view draws no ring outside the stock | PASS. Row kept (`exitHeadDepth` 0.5); bench line `— check: the counterbores meet inside the thickness`, panel note `The counterbores meet inside the thickness at this size.`; front view: every ring within the stock (rings inside the stock in air: fu 1091, known) |
| 8 | Save and reload | the exit survives (`exitHead` and its two numbers in the autosave, version 65); undo and redo restore it | PASS. After reload: version 65, both rows' `exitHead` + numbers intact. Untick far side on Board (1) → undo restores (counterbore, 3/16") → redo removes → undo restores |

Test project `fu 572 far side check` left in place on dev. Owed: merge and deploy on the user's word.
