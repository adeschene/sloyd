# Browser verification — selecting a placed dimension (fu 618, fu 1191)

2026-12-22, branch `select-dimension-618`, dev server `localhost:5199` in the user's Chrome (Claude driving through claude-in-chrome, real clicks).
Dev project `Select dimension check (fu 618)` (new, left in place): one board, a 24" dimension along its edge, a 14" one up from the origin, a guide point (moved to 30", 0, 4" for rows 10 and 11; the board is left at 23").

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Click on the 24" dimension's line | selected; thicker line, row marked, Properties' line | PASS |
| 2 | Click on the 14" line, away from its value | that one instead | PASS |
| 3 | Click on the board's face | the board; no dimension | PASS |
| 4 | Click on the floor | nothing selected | PASS |
| 5 | Double-click the 24" dimension | still selected | PASS |
| 6 | Delete, then Ctrl+Z | gone, then back | PASS |
| 7 | Reload (fu 1191) | both values show; before, the first was missing on every reload, with the old code too | PASS (two reloads) |
| 8 | Click near the side edge of the 14" value, off its line | selected | PASS |
| 9 | The pointer over a value | highlighted, a pointer cursor; both gone off it | PASS |
| 10 | Type a new length and, without Enter, click the guide point; again, click the 14" value | the length taken and the thing clicked selected | PASS (22", then 23") |
| 11 | Guides off, click where the guide point was | nothing selected; a dimension still can be | PASS |
| 12 | Plans over a selected dimension; the board selected | labels under the sheet; all three live sizes in place | PASS |
| 13 | Console | no errors | PASS |

By the user's eye: look and copy review 1193.
