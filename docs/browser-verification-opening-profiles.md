# Browser verification — profiles round an opening (fu 1150 (b), narrowed)

2026-12-21, branch `opening-profiles` (main tree), dev server `localhost:5199` in the user's Chrome (claude-in-chrome). Project
`fu 1150 (b) check: rounded cut-out` (one part, 24" × 5-1/2" × 3/4", a 4" × 1-13/16" cut-out with 1/4" corners, the Cut-out preset),
LEFT in place on the dev profile.

| # | Check | Result |
|---|---|---|
| 1 | + Add profile lists, after the six kinds, `Round the cut-out` / `Roundover 1/4" radius, Top` | PASS |
| 2 | Adding it at `d8a5178f` CRASHED the viewport (`sweptEdges.ts` `infoOf` read `path.cover`, empty round an opening): the error screen, the add lost with the autosave. Fixed (the path's own chords), pinned by a new edge-lines test (red without the fix). After the fix: added cleanly | FAIL → fixed, PASS |
| 3 | The row: title `Roundover`, the line `Roundover 1/4" round the cut-out on the thickness face (max side)`; Face, Run (`End to end`, `Stopped`, `All round`, `Round the cut-out` selected), Profile, Radius, Fillet; no Side | PASS |
| 4 | Iso: the mouth rounded over all round, smooth (no facet lines), the wall square below it | PASS |
| 5 | The Cut-out row's ✕ refused: `The roundover runs round this opening — remove the roundover first.`, the curve kept | PASS |
| 6 | Cut list: both bench lines; the part diagram (`Thickness face — max side`) draws the opening hatched and the roundover's inner line 1/4" outside it | PASS |
| 7 | Plans: the key `B Roundover 1/4", round the cut-out` beside `A Cut-out, 4" × 1-13/16"` | PASS |

No console errors after the fix. The look and the words are owed to the user.
