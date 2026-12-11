# Browser verification — fu 407, hardware for a multi-selection (branch `followups-2026-12-11e`)

2026-12-11, at `cc21b108`, dev server `localhost:5199` in the user's own Chrome (MobaXterm tunnel), Claude driving
claude-in-chrome. New dev project `fu 407 check: hardware on a selection` (left in place): four parts `Leg 1..4`
(28" × 1-1/2" × 1-1/2"), hardware types Glide and Pull, Leg 1 with 2 Pulls. Store reads through the page's own
store module (the `?t=` URL from the performance entries).

| # | Check | Result |
|---|---|---|
| 1 | Select Leg 1..4 (Ctrl-click in Parts): `4 parts selected`, a Hardware section with a `Pull` row, field blank with placeholder `mixed`, note `on 1 of 4 parts` | PASS |
| 2 | Focus the mixed field and Tab out untouched: document object identical, no undo entry | PASS |
| 3 | Type 3, Enter: every leg `{ hw-pull, 3 }`, ONE undo entry; the field shows 3 and the `on … parts` note is gone | PASS |
| 4 | `+ Add hardware ▾`: Glide enabled, `Pull` disabled with `Already added`, `New hardware type…` present | PASS |
| 5 | Pick Glide: every leg gains `{ hw-glide, 1 }`, ONE undo entry; a Glide row appears (types in project order) | PASS |
| 6 | `Remove Pull from the selected parts`: Pull gone from all four, ONE undo entry; Undo restores it on all four, selection kept | PASS |
| 7 | No console errors | PASS |

7/7 PASS.
