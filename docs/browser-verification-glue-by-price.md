# Browser verification — a glue-up's thickness chosen by price (fu 558, first half)

2026-12-14, branch `glue-price-558`, dev server `localhost:5199` in the user's Chrome, Claude driving claude-in-chrome. Read only:
nothing was written to the profile.

| # | Check | Result |
|---|---|---|
| 1 | Does the user's stored shop (`sloyd.shop.v1`) price any by-the-piece material at two thicknesses? | No. `pine` is the only by-the-piece material: 14 sizes at 3/4", 21 at 1-1/2", 1 at 3-1/2", none priced. Price can decide nothing on this profile, so Buying here is unchanged by construction (the unpriced guard, pinned by `purchase.glueByPrice.test.ts` "an unpriced size in either purchase keeps the default" and "no prices"). |
| 2 | A priced glue-up on the dev server | NOT RUN: it would need prices typed into the user's stored shop. Left for the user to decide (asked, not done). The behaviour is pure (`buildPurchase`, no UI change) and pinned by the unit tests and the identity fixture's re-captured hash. |
