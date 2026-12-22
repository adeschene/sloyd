# Browser verification — saved view moves and keys (fu 542)

2026-12-22, branch `saved-view-moves-542`, dev server `localhost:5199` in the user's Chrome (Claude driving through claude-in-chrome).
Dev project `View moves check (fu 542)` (new, left in place): one board, four views (Front and Iso in perspective, Top and Side in orthographic).
The camera was read from the live scene each frame.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Shift+2 from View 1 | the camera climbs and swings round in about 350 ms, then holds the saved position | PASS (37 frames in 600 ms) |
| 2 | Shift+1, a real key press | View 1 | PASS |
| 3 | A press on the canvas 120 ms into a move | it stays where it was; the next key goes on from there | PASS |
| 4 | Save view 100 ms into a move | the new view equals the one gone to | PASS |
| 5 | Front 100 ms into a move | Front at once, and it holds | PASS |
| 6 | Shift+3, orthographic | jumps, right projection and size | PASS |
| 7 | Side view zoomed in and saved (orthographic), reached by a jump and by a move | in-between zooms (41 to 56); the end pose the same to the last bit | PASS |
| 8 | The wheel 100 ms into a move | it stops there | PASS |
| 9 | Reduced motion (`matchMedia` stubbed) | there within two frames | PASS |
| 10 | Plans, `Saved views` | four right pictures, Shift+1 ignored meanwhile, the camera back where it was | PASS |
| 11 | Console | nothing from the app (one error came from the check's own made-up pointer) | PASS |

By the user's eye: look and copy review 1188.
