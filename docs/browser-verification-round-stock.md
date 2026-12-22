# Browser verification — round stock (fu 477)

2026-12-22, branch `round-stock-477` (`a4c4fe4a`), dev server `localhost:5199` in the user's Chrome (Claude driving through
claude-in-chrome). Dev project `Round stock check (fu 477)` (new, left in place): the square-set splayed stool.

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Select two front legs, `Rung` to Round, Add stretcher; the back pair the same | two round rungs, no refusal, seated in their sockets | PASS |
| 2 | The rung's Profiles | one row, `Round, 1" diameter`, with `Square it again`; no `Turn it round` | PASS |
| 3 | The two rungs linked, Diameter to 7/8" on one | both 7/8", each on its own centre line (corners moved 1/16" each way), both still seated, one undo entry | PASS |
| 4 | A bored leg selected | `Turn it round` not offered (its socket is in the way) | PASS |
| 5 | Reload | both rungs still round at 7/8" | PASS |
| 6 | Cut list | one row of 2, one line `Turn it round, 7/8" diameter, end to end`; the end views draw the round, its waste and the tenon | PASS |
| 7 | Plans | round rungs in the exploded view, their outlines once; the key `Round, 7/8" diameter (2×)` | PASS |
| 8 | 3D view | smooth shading round the rung, no line along it | PASS |
| 9 | A new 12" × 1-1/2" × 1-1/2" board: `Turn it round`, `Square it again`, undo | round at 1-1/2", then no profiles, two undo entries, undo brings the round back | PASS |
| 10 | Console | no errors | PASS |
| 11 | After the re-fit fix: Diameter 7/8" to 1-1/4" on the linked rungs, `Square it again`, undo | the shoulders 0.030" and 0.021" clear of the legs' wood at each step, both rungs alike, no alert, one undo entry each | PASS |

11/11. By the user's eye: review 1176.
