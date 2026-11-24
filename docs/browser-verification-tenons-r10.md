# Browser verification — tenons, mortises, legs, aprons, stretchers (code review R10, fu 881)

Dev server (`localhost:5199`, branch `tenons-r10` at `cd423c48`) in the user's Chrome over the tunnel, Claude driving, 2026-11-24.
No paid runs. `tmp/code-review-r8/r10-linked-twins.sloyd` (Post A and Post B linked as ONE Shape, Post B turned 180°: the stool
twins' link) imported through the app's Import; the project is left in the dev profile with the tenoned apron on it.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Select both posts, Apron: Dowels (defaults), Add apron | the apron is added (production refuses: `A's dowel holes would meet another hole`); its Apron section recognises it | **PASS**: parts `Post A, Post B, Apron`; `Between Post A and Post B, top at 28" · 2 dowels 3/8" × 1-1/2" at each end` |
| 2 | Undo; select both; Joint: Mortise and tenon, Add apron | the apron is added (production refuses: `A's mortise would meet another mortise`) | **PASS**: `Between Post A and Post B, top at 28" · tenons 1/4" × 2-1/4" × 1/2" at each end, centred` |

The other R10 fixes (S3's refusal, Fit the stretcher's refusal, the slot in a mitered tenon's waste, a faulted socket seating
nothing) are refusals or check results with no new UI; their tests pin them.
