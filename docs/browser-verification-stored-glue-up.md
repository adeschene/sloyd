# Browser verification — a stored glue-up on the part (fu 556)

2026-12-14, branch `stored-glue-up-556` (`c4ec8b32`), dev server `localhost:5199` in the user's Chrome (MobaXterm tunnel), Claude
driving claude-in-chrome. A NEW test project, `fu 556 check: stored glue-up`, left in place (it ends with Top on end grain and a
stored 2); the user's stored shop untouched (default pine list, no prices).

| # | Check | Result |
|---|---|---|
| 1 | New pine part `Top` 40" × 22" × 3/4": Properties shows `Glue-up` with `Glue up from strips`; click it | PASS: `Strips` 2, `2 strips, each 3/4" × 11-1/8" × 41"`, `Remove glue-up`. |
| 2 | Type 25 + Enter, then 4 + Enter | PASS: 25 refused with `Enter a whole number of strips from 2 to 24` (the stored 2 kept); 4 stored: `4 strips, each 3/4" × 5-5/8" × 41"`. |
| 3 | Cut list | PASS: setup line `Glue up from 4 strips, each 3/4" × 5-5/8" × 41"`; row and group `4.80 bd ft` (691.875 in³, hand value). |
| 4 | Buying | PASS: `Top (3/4" × 22" × 40"): glue up from 4 strips, 3/4" × 5-5/8" × 41" — as set on the part`; `Buy 2 × 1×8 × 8′ · no price`, two strips per board. |
| 5 | Labels… | PASS: `5 labels on 1 sheet`: `Top 40" × 22" × 3/4"`, then `Top strip 1..4 of 4`, each `41" × 5-5/8" × 3/4"`. |
| 6 | Reload | PASS: the stored project reads `version: 61`, Top `glueUp: { strips: 4 }`; Properties shows 4 after reload. |
| 7 | `Remove glue-up`, then Cut list | PASS: no setup line; `4.58 bd ft` (660 in³); Buying back to the derived `glue up from 2 strips, 3/4" × 11-1/8" × 41" — no pine stock is 22" wide`; Properties offers `Glue up from strips` again. |
| 8 | Store 2, then Grain runs → Through thickness | PASS: `End grain is not glued up from strips: this setting is ignored.` with `Remove glue-up` only, no field. |
| 9 | Console | PASS: no errors. |
