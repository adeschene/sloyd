# Browser verification — fu 1074, the stored glue-up's wording

2026-12-14, branch `glue-copy-1074`, dev server `localhost:5199` in the user's Chrome (MobaXterm tunnel), Claude driving
claude-in-chrome. A NEW test project, `fu 1074 check: glue-up wording`, left in place (Top 40" × 22" × 8", 4 strips stored);
the user's stored shop untouched (default pine list, no prices).

| # | Check | Result |
|---|---|---|
| 1 | Top 40" × 22" × 2", `Glue up from strips`, type 0 + Enter | PASS: `Enter a whole number of strips from 2 to 24` (was CountField's `Must be at least 1`). |
| 2 | Type 501 + Enter | PASS: the same sentence (was `Must be at most 500`). |
| 3 | Store 4; Cut list → Buying | PASS: `Top (2" × 22" × 40") fits no pine stock — its 4 glue-up strips are 5-5/8" × 41"` (a listed thickness is thick enough; no size holds a strip, so the strip size is the cause). |
| 4 | Thickness 8"; Buying | PASS: `Top (8" × 22" × 40") fits no pine stock — too thick`. |
| 5 | Console | PASS: no errors. |
