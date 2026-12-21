# Browser verification — square corners on cut-outs and pockets (fu 1154 (a), (d))

2026-12-21, branch `square-corners-1154a` (`4c9fa916` and its reader fix-up, then the drawing fix below, `8f8426f7`; full suite green at `447df172`), dev server
`localhost:5199` in the user's Chrome (Claude driving through claude-in-chrome; values read from the page's own store and the
DOM). Dev project `fu 1154 (a) check: square corners` (new, LEFT in place): one 16" × 6" × 3/4" panel with a square cut-out
(centre 4") and a square pocket (centre 12", 1/4" deep).

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | + Add curve ▸ Cut-out; Ends ▸ Square corners | Ends offers Round / Rounded corners / Square corners; stored as four lines; no Corner radius field; note `Square corners. The centre is …`; bench line `Cut-out 4" × 2", square corners, centred 8" … : bore inside the waste, saw to the lines, pare the corners square` | PASS |
| 2 | Ends ▸ Rounded corners, then ▸ Square corners again (fu 1154 (d)) | the preset's 1/4" comes back (remembered), not re-derived; square again | PASS |
| 3 | + Add curve ▸ Pocket; Ends ▸ Square corners | stored as four lines with `recess` { max, 1/4" }; `Pocket 4" × 2", 1/4" deep in the thickness max face, square corners, …: rout with a straight bit, then chop the corners square`; no Floor radius field | PASS |
| 4 | Centre 4" and 12" (the two presets had landed on each other) | both move | PASS |
| 5 | Look | a square opening right through, a square-cornered pocket with a flat floor | PASS (the user's eye owed) |
| 6 | + Add profile with only square openings | no `Round the …` item | PASS |
| 7 | Pocket ▸ Rounded corners, Floor radius 1/8", then ▸ Square corners | refused: `A round floor needs rounded corners — set the Floor radius to 0 first.`; still rounded | PASS |
| 8 | Plans | **FAILED first**: the keys read `Not shown in these views: Cut-out, 4" × 2", square corners; Pocket, …` (the same part with rounded corners tagged A and B). Fixed (below); then `A Cut-out, 4" × 2", square corners`, `B Pocket, 4" × 2", 1/4" deep, square corners`, both tags on the top view | PASS after the fix |
| 9 | Reload | the project and its curves come back; no console errors | PASS |

8/9 PASS first time; 9/9 after the fix. Console: no errors.

**The fix (step 8).** Plans places a key's letter on the drawn segments its feature owns, and `curveDrawEdges` gave a curve's tag
only to edges on an ARC's chord: a square opening has none, so nothing of it was owned and the key fell to "not shown". A
square cut-out's four sides are now chords too (tagged, no fine path; every other curve's lines unchanged). Pinned in
`squareCorners.test.ts` ("drawings"): eight tagged edges for a cut-out, the mouth and the floor for a pocket, none for a plain
four-line loop.
