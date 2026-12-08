# Browser check — Refine reads a groove that runs out (fu 493)

Dev server (`localhost:5199`, branch `runout-groove`), the user's Chrome, 2026-12-08. Paid runs: 5 of the 10 allowed
(2 Add joinery, 3 Refine). Setup through the page's own store module; Add joinery, Dovetail the corners and Refine clicked
in the UI. Dev projects LEFT in place: `fu 493 check: joined then dovetailed drawer (2026-12-08)` (its content replaced by
check B's three parts by a script slip; its joined copy `… — joined` is the five-part run), `fu 493 check B: bottom joined
first (2026-12-08)`, `fu 493 check C: Dovetail then Refine at once (2026-12-08)` (check B's joined copy, renamed) and their
`— refined` copies.

| # | Step | Expect | Result |
|---|---|---|---|
| 1 | Add joinery on the whole drawer (paid 1) | the bottom joined into Front and Back | INFORMATIVE: the model also joined the corners (2 dados, 4 stopped dados), so that drawer cannot be dovetailed after; the check moved to joining the bottom into a three-part Front/Back/Bottom first (check B), paid 2: `2 joints: 2 dados` |
| 2 | Add the sides; select the four drawer parts; Dovetail the corners (As they are) | Front and Back lengthen to 13"; grooves run the full 13" | PASS: both 13" at x 0, each groove `stopMin 0, stopMax 0` along the 13" |
| 3 | Refine, "Keep everything exactly as it is." straight after the Dovetail (paid 3) | not refused; joints kept | FAIL then FIXED. Not refused (the fix works), but `Joints were not re-applied. Joinery would have changed Front…`: the planner writes a dovetail's fields in another ORDER than the loader, and the kept-part guard (`changedKept`) compared them as JSON strings. Reproduced in the page and in a unit test; fixed in `e278033f` (keys sorted before comparing). Paid 4 (the same project after a reload, migrated): `2 joints kept · 0 chosen · 0 dropped`, `No changes.` |
| 3b | After the fix, page reloaded: dovetails removed, Dovetail the corners in the UI, Refine at once (paid 5) | joints kept, grooves exact | PASS: `2 joints kept · 0 chosen · 0 dropped`, `No changes.`; the saved result's Front and Back keep 13" grooves and 2 dovetails each |
| 4 | Console | no errors | PASS: none |

To pull the model's reply in run 4 a page-side `fetch` wrapper kept the response body only (never the request or the key); it
was dropped by the reload before 3b.
