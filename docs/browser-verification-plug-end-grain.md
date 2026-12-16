# Browser verification — a plug in an end-grain face shows long grain (fu 1100 (b))

2026-12-16, dev server `localhost:5199` (branch `plug-end-grain-1100b`, code commit `18aa53b1`), in the user's Chrome over the
MobaXterm tunnel, Claude driving through claude-in-chrome. A NEW project, `fu 1100b end-grain plug check` (left in place): a maple
rail 12 × 3 × 1-1/2", flat, with three plugged 1" counterbores (3/8" bores): two on the length max END (one in the part's own maple,
one with `plugMaterial: 'walnut'`) and one in maple on the top face. No row has a fault (read with `holeFaults` in the page).

| # | Check | Result |
|---|---|---|
| 1 | Side view (looking at the end): the maple plug on the end shows long-grain lines, not the end's rings; the walnut plug is its own wood | PASS (Claude): the maple plug shows a long-grain streak across it, against the rings of the end around it; walnut reads dark |
| 2 | Iso view: the top-face plug is still grain matched (only its rim line shows) | PASS (Claude) |
| 3 | The look, by the user's eye | PASS (the user: "Looks right; merge and deploy") |
