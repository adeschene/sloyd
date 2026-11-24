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
