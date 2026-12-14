# Browser verification — gluing in place of planing, by price (fu 558, second half)

2026-12-14, branch `glue-in-place-558`. Not yet run.

The behaviour is pure (`buildPurchase`; no UI beyond one new note) and pinned by `purchase.glueInPlace.test.ts`. The user's stored
shop prices nothing by the piece (fu 558 first half's check, row 1), so on that profile price decides nothing and Buying is
unchanged by construction.

A priced check, offered to the user, would need prices typed into the dev profile's shop (their choice; nothing is changed
without it). The one case to try, in a NEW test project on the dev server:

| # | Check | Expected |
|---|---|---|
| 1 | Lumber & prices, pine by the piece: price a 3/4" × 7-1/4" × 96" size at $20 and a 1" × 11-1/4" × 96" size at $30 (no other 3/4" size wider than 7-1/4"). Add a part 3/4" × 10" × 36". Open Buying. | The note `Shelf (3/4" × 10" × 36"): glue up from 2 strips, 3/4" × 5-1/8" × 37" — cheaper than planing 1" stock`; one 3/4" × 7-1/4" board bought; total $20. |
| 2 | Raise the 3/4" size to $35. | The note `Shelf: plane 1" stock to 3/4"`; one 1" board; total $30. |
| 3 | Clear either price (back at $20 / $30). | The planing note and the 1" board again: an unpriced size on either side keeps the board. |
