# Browser verification — curved recesses (fu 365, narrowed)

2026-12-21, branch `recesses-365` (main tree detached at `248b9550`, then `6996fb07` for row 9), dev server `localhost:5199` in
the user's Chrome (claude-in-chrome). Project `fu 365 check: recessed lid` (one part, 16" × 6" × 3/4"), LEFT in place on the dev
profile; it is saved at schema 82, so a schema-81 dev build refuses it.

| # | Check | Result |
|---|---|---|
| 1 | + Add curve offers `Recess` / `A 4" × 1" recess, 1/4" deep in the thickness max face, centred` after Handhold | PASS |
| 2 | The row: title `Recess`, the bench line `Recess 4" × 1", 1/4" deep in the thickness max face, centred 8" … : rout with a 1" straight bit between stops`, the Handhold fields plus `Cut` (Right through / Recess), `Face` (the two thickness faces), `Depth` | PASS |
| 3 | Iso: a round-ended recess in the top face, its walls and flat floor drawn, the part whole under it | PASS |
| 4 | Plans: the plan view draws it, the key `A Recess, 4" × 1", 1/4" deep`, the end views a hidden floor line part way down | PASS |
| 5 | Cut list: the bench line; the part diagram FIRST drew it in `Thickness face — min side`, hatched as a through opening: fixed (R13, `6996fb07`), it now draws in `Thickness face — max side` | FAIL → fixed, PASS |
| 6 | Face → min: the line reads `… deep in the thickness min face …` | PASS |
| 7 | Depth 3/4" refused `Goes through the thickness — reduce the Depth first.` (the line still 1/4"); Depth 3/8" stored | PASS |
| 8 | Cut → Right through: the row becomes a Handhold (its line `… bore each end with a 1" bit, saw between`); → Recess again: 1/4" in the max face, every other number kept | PASS |
| 9 | Section (Front, at 3"), Iso: the recess cut open, its floor and the wood under it | PASS |

No console errors. The look is owed to the user (fu 1153).
