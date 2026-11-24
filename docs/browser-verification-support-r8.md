# Browser verification — support is held without me (code review R8a, fu 879, decision D6)

Dev server (`localhost:5199`, `master` at merge `648732bf`) in the user's Chrome over the tunnel, Claude driving, 2026-11-24.
One paid run (≈ $0.02, 1 of 10). A first attempt was refused by the API with a stale key (`invalid x-api-key`, not billed); the user
replaced the key in Settings and the run was repeated.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Import `tmp/code-review-r8/r8-mutual-lap.sloyd` (a post on a base; Panel A and Panel B lapped face to face, each only end-butted to the post) through the app's Import, then open Add joinery | the dialog lists three sites: `Post → Base`, `Panel A → Post`, `Panel B → Post`, all `end into face` | **PASS** |
| 2 | Run Add joinery | saved as `R8 mutual lap — joined`; both panels reported once each under `Already in the original:`, each naming the other as the lapped part not held without it: `Panel A is not held: nothing is under it, and its X sides are covered 100% and 0% (by Post); each needs 50%. Panel B, on its broad face, is not held without it. Rest it on a part below, fit it between two parts that cover its sides, or fasten its broad face to another part.` (and the same for Panel B, naming Panel A) | **PASS** |

The model chose three mortise and tenon joints; the joined result reported no new problem (the tenons hold each panel toward the floor by
inv 39 (d)). Before D6 the two panels held each other up and the original passed silently.

The projects `R8 mutual lap` and `R8 mutual lap — joined` are left in the dev profile.

## R8b part 1 (N1-d and the cleat under a top, fu 879), 2026-11-24 — 3/3 PASS

Dev server, `master` at merge `9a73b670`, the user's Chrome over the tunnel, Claude driving. Each file imported through the app's
Import (fetched from the dev server, handed to the file input in-page), then one paid Add joinery: three runs, about $0.04 in all
(four for R8). Each file was first dry-run through `runJoinery` with a stub client (no API call) to confirm the dialog reaches its
check: the hung-post rail's end miters made joinery refuse, so the file's rail has square ends; the cleat file's legs stand
upright so there are sites.

| # | File (`tmp/code-review-r8/`) | Expected | Result |
|---|---|---|---|
| 1 | `r8b-dowelled-panels.sloyd`: Panel A and Panel B dowelled face to face (two 3/8" pairs), each only end-butted to the post | both panels under `Already in the original`, each naming the other (the lap clause; the joint is not named twice). Production passes this design silently | **PASS** |
| 2 | `r8b-hung-post.sloyd`: a rail dowelled into Post A, which hangs from a beam by its top end; the rail's edge against a floor stop | Rail's line ends `Post A, joined to it, is not held without it.`; Post A's names the rail | **PASS** (the model left Rail → Post A butt: its holes are in the way) |
| 3 | `r8b-cleat-strip.sloyd`: a table, a cleat under its top, a strip glued to the cleat's side | NO `Already in the original` line (production flags the strip). An absence check: the main evidence is the recorder diff (fu 879) | **PASS** |

The six projects (`…` and `… — joined`) are left in the dev profile.
