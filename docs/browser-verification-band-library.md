# Browser verification — band library (fu 399)

2026-12-12, dev server (`localhost:5199`, branch `band-library` at `0daf3143`+docs), the user's own Chrome over the tunnel, Claude
driving claude-in-chrome. Some steps were clicked through the UI; state was read from `localStorage` and from the store (imported by
its exact `?t=` URL). Test projects `fu 399 check A/B/C: band library` are LEFT in place (dev rule), as are the browser-wide test
entries `Check tape` (band library) and `Check sapele` (material library).

| # | Check | Result |
|---|---|---|
| 1 | Project A: a new material `Check sapele` and a new tape `Check tape` ($0.25/ft), Save → `sloyd.bandTypes.v1` holds `Check tape` only (the built-in never written); the wood is in `sloyd.materials.v1` | PASS |
| 2 | A: a solid `Check sapele edging` on `Check sapele` (after the part used the wood, so it is a project solid), Save → the library holds it with wood `m-s-…` | PASS |
| 3 | New project B (no custom woods): `+ Add banding ▾` lists `Check tape: …` and `Check sapele edging: …` with `From your library`; picking `Check sapele edging: all edges` adds the type, the WOOD and four bands in ONE undo entry (past 2→3); one undo removes all three; redo restores | PASS |
| 4 | B: Check tape adopted from `Band ▾`; the per-side selects list only project types; typing $0.30 shows `Differs from your library` live; Save writes the library at 0.3. Back in A: the tape row reads `Differs from your library` + `Use library version` | PASS |
| 5 | A: `Use library version` → the draft reads 0.3, notes clear, Save → A's tape is 0.3 | PASS |
| 6 | (final review I1) the library edging's wood set to an id neither A nor the material library holds, page reloaded (the library survives a reload): A's edging row reads `Differs from your library — its wood is not in this project`, no button | PASS |
| 7 | New project C: the menu offers `Check tape` but NOT the edging whose wood is in neither the project nor the material library | PASS |
| 8 | C: the dialog's `Your library` rows (the edging's wood note `Its wood is not in your material library, so other projects cannot use this edging.`); the edging's library ✕ → `Deleted on Save · Undo delete`; Save → the library holds `Check tape` only; A and B keep their copies | PASS |

No console errors. Seen on the way (not a fault): a library row's wood that exists nowhere shows its raw id in the select (only a
hand-made library entry can do that); the band section's library delete is a ✕ like its other rows, where the hardware section's
reads `Delete` (left as is; the band rows' own style).
