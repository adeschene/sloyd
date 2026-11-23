# Browser verification — geometry core: bounds and the error screen (code review R7, fu 878)

Dev server (`localhost:5199`, branch `geometry-r7`) in the user's Chrome over the tunnel, Claude driving; the page reloaded first so
it ran the branch's modules (taken through the URLs the app loaded). No paid call.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | `updateBoard` a part's length to 20,000 in on the open project | not applied (document unchanged), the banner: `That change wasn’t made: the project would have a size or position past 10,000 in (254 m), more than Sloyd can open.`; Dismiss clears it | **PASS** |
| 2 | Import a part with 40 rows of 500 holes (L4) through the app's Import | refused: `This project is too large for Sloyd to open: it has “Sieve” with more than 1,000 holes.`; the open project stays | **PASS** (no hang) |
| 3 | A scratch project made active, then a part with no position put in the store, so drawing throws | the error screen names the project, offers its stored file, every other project and a blank one; picking `R6b back rabbeted into its sides alone` opens it after a reload | **PASS** |

The scratch project `R7 rescue check (scratch)` is left in the dev profile (it may hold the broken part).
