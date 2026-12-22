# Browser verification — selecting a placed dimension (fu 618, fu 1191)

2026-12-22, branch `select-dimension-618`, dev server `localhost:5199` in the user's Chrome (Claude driving through claude-in-chrome, real clicks).
Dev project `Select dimension check (fu 618)` (new, left in place): one board, a 24" dimension along its edge, a 14" one up from the origin, a guide point.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Click on the 24" dimension | selected; thicker line, row marked, Properties' line | PASS |
| 2 | Click on the 14" line, away from its value | that one instead | PASS |
| 3 | Click on the board's face | the board; no dimension | PASS |
| 4 | Click on the floor | nothing selected | PASS |
| 5 | Double-click the 24" dimension | still selected | PASS |
| 6 | Delete, then Ctrl+Z | gone, then back | PASS |
| 7 | Reload (fu 1191) | both values show; before, the first was missing on every reload, with the old code too | PASS (two reloads) |

By the user's eye: look and copy review 1193.
