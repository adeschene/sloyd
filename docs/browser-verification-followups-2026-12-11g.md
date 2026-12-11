# Browser verification — fu 1032 remembered joint-hardware prices, fu 1033 Materials & prices saves onto what is stored now (branch `followups-2026-12-11g`)

2026-12-11, at `49842fea` (plus the spacing fix in check 9), dev server `localhost:5199` in the user's own Chrome
(MobaXterm tunnel), Claude driving claude-in-chrome. `sloyd.jointHardware.v1` was absent at the start;
`sloyd.hardware.v1` held Hinge ($4.25). Dev projects used (left in place): a new duplicate of `Domino check door`, renamed
`fu 1032 check: remembered Domino price` (four parts, eight Domino mortises, type `Dominos 5 × 30`, unpriced), and the
existing `fu 405 check A: library source` (Hinge, Pull). Store and `localStorage` read through the page's own store module
(the `?t=` URL); `localStorage` was only read, never written by hand. No paid runs.

| # | Check | Result |
|---|---|---|
| 1 | Tab 1, the Domino project, Materials & prices: the unpriced marked row shows `Not in your library` / `Add to library` | PASS |
| 2 | Price it $38.50, Save: the project's type is 38.5; `sloyd.jointHardware.v1` is `{ layout: 1, types: [Dominos 5 × 30, 100, 38.5, domino 5x30] }`; the store's `rememberedHardware` matches; `sloyd.hardware.v1` unchanged | PASS |
| 3 | Remove the loose tenons (the type is pruned with them), then Loose tenon them again with Domino 5×30: a NEW type (new id) arrives priced 38.5, pack 100, in ONE undo entry | PASS |
| 4 | Undo removes the type and all eight mortises together; Redo restores both | PASS |
| 5 | Tab 2 (another project, opened after check 2): `Your library` lists the remembered row as text `Dominos 5 × 30` (pack 100, price 38.5), `Counted from the Domino joints`, `Delete` | PASS |
| 6 | Tab 1 opens Materials & prices and leaves it open. Tab 2 prices Pull 0.75, `Add to library`, Save: the library is Hinge 4.25 + Pull 0.75. Tab 1 (its dialog opened before that Save, so its rows do not list Pull) sets the library Hinge to 4.50, Save: the library is Hinge **4.50 + Pull 0.75** (tab 2's Pull survives); the joint store unchanged | PASS |
| 7 | Tab 1 sets the Domino price to 41: the row shows `Differs from your library` / `Use library version`; Save writes 41 to the joint store, and tab 2's store `rememberedHardware` reads 41 with no reload (the `storage` event) | PASS |
| 8 | Tab 2 reopens the dialog: its Hinge 4.25 shows `Differs from your library` (library 4.50); the remembered Domino row reads 41; Cancel | PASS |
| 9 | Spacing: the remembered row's name ran into `Pack size` (`Dominos 5 × 30Pack size`) and an inline note into the next button. Fixed in `styles.css` (`.band-type > span.band-name, .band-type > .material-note { margin-right: 12px }`, the labels' gap), reloaded by HMR, re-checked by eye | FIXED, PASS |
| 10 | No console errors in either tab (each tab's reader records only from its first call: tab 1 from just after load, so checks 1–8 are covered there; tab 2 only from the end) | PASS |

10/10 PASS (one fixed on the way). Screenshots for the owner's eye: tab 1's Domino row `Not in your library`; tab 2's
`Your library` remembered row before and after the spacing fix, with Hinge `Differs from your library`.
