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

Second pass (after the advisor's review; the dev server at `4ea3c731`, which adds the Duplicate fix below):

| # | Check | Result |
|---|---|---|
| 8 | Reload: the profile survives the autosave round-trip through the loader's new branch | PASS |
| 9 | Face → Bottom: the line reads `… on the thickness face (min side)`, the top mouth square again; Undo gives back Top / `(max side)`, Redo Bottom | PASS |
| 10 | Section (Front, 2-3/4", through the mouth) and X-ray: both render, no console errors. The bottom round is not readable from the default angle: not judged by eye | PASS (renders) |
| 11 | Duplicate: the copy's row reads `Round the cut-out`, no fault. (Before `4ea3c731` the copy's run kept the SOURCE's curve id while its curve took a fresh one: faulted `no-opening`, then dropped on load. Found by reading `copyBoard`, pinned by `store.openingProfiles.test.ts`, red without the fix) | PASS |
| 12 | A handhold on the copy (Centre 5"): + Add profile lists both `Round the cut-out` and `Round the handhold`; added, `Roundover 1/4" round the handhold on the thickness face (max side)`; the mouth rounded smoothly round both end arcs (the copy moved to Z 8" to see it) | PASS |
| 13 | Reload: the copy keeps both runs, no console errors | PASS |

Not checked: the viewport Explode slider (the two parts are not joined). No console errors after the fix. The look and the words are owed
to the user.
