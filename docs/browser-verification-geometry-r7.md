# Browser verification — geometry core: bounds and the error screen (code review R7, fu 878)

Dev server (`localhost:5199`, branch `geometry-r7`) in the user's Chrome over the tunnel, Claude driving; the page reloaded first so
it ran the branch's modules (taken through the URLs the app loaded). No paid call.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | `updateBoard` a part's length to 20,000 in on the open project | not applied (document unchanged), the banner: `That change wasn’t made: the project would have a size or position past 10,000 in (254 m), more than Sloyd can open.`; Dismiss clears it | **PASS** |
| 2 | Import a part with 40 rows of 500 holes (L4) through the app's Import | refused: `This project is too large for Sloyd to open: it has “Sieve” with more than 1,000 holes.`; the open project stays | **PASS** (no hang) |
| 3 | A scratch project made active, then a part with no position put in the store, so drawing throws | the error screen names the project, offers its stored file, every other project and a blank one; picking `R6b back rabbeted into its sides alone` opens it after a reload | **PASS** |

The scratch project `R7 rescue check (scratch)` is left in the dev profile (it may hold the broken part).

## R7b (fu 878 G-a), 2026-11-23 — 1/1 PASS

A scratch project `R7b neck check (scratch)`, made through the storage seam and opened by reload: two 30 × 3 × 3/4 parts under an arch
with a 1/4" roundover all round (1/16" fillet), necks 0.4" and 0.75". Selected in turn, Properties reads for the 0.4" neck
`… — check: it is too tight for the curve` and `Too tight for the curve at this size.` (the profile builds nothing; the part's wood is
the arch's alone), and nothing for the 0.75" neck. **PASS.** The scratch project is left in the dev profile.
