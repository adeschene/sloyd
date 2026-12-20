# Browser verification — prices in the shop's currency (fu 270)

2026-12-20, dev server `localhost:5199` in the user's Chrome (claude-in-chrome), branch `currency-270` (`7275572a`). Project open:
"Cut list — fu 460 check: round tenons and joinery" (pine: buys 1×6 × 6′ and 2×4 × 8′). No project was changed. The shop settings
(`sloyd.shop.v1`, browser-level) were copied to `sessionStorage` before the check and put back after it, verified byte for byte, and
the copy removed: the profile's prices and currency are as they were (no prices, no currency key).

| # | Check | Result |
|---|---|---|
| 1 | Materials & prices opens with `Currency: US dollar (USD)` under the first note, and the note `Changing the currency relabels your prices; it does not convert them.` | PASS |
| 2 | Pine size 7 (3/4 × 5-1/2 × 72) priced 12 and size 21 (1-1/2 × 3-1/2 × 96) priced 8.5, Currency British pound (GBP), Save: Buying reads `Buy 1 × 1×6 × 6′, 1 × 2×4 × 8′ · £20.50` and `Estimated materials: £20.50` (the same numbers, relabelled) | PASS |
| 3 | Reload: the store holds `currency: "GBP"`; Buying still `£20.50`; the dialog reopens on British pound (GBP) | PASS |
| 4 | The price labels read `Price per bd ft (£)` and `Price per sheet (£)`; `Price per foot` and `Price per pack` unchanged | PASS |
| 5 | A malformed stored code (`"pounds"`, written into the store for the check): after a reload (the copy holds no prices, so Buying reads `no price`) the dialog shows US dollar (USD) and `Your saved currency could not be read; showing US dollars. Saving will replace it.` Then the original store was restored | PASS |
