# Browser verification — store against loader (code review R4, fu 874)

2026-11-22, the user's Chrome over the MobaXterm tunnel to the dev server on `localhost:5199`, branch `store-loader-r4`.
Claude driving claude-in-chrome. Test project `R4 store-loader check` (left in place). The page's store was read through
its Vite module URL (take the URL from `performance.getEntriesByType('resource')`, with its `?t=` query: the bare path, or
an import made before the app's own, gives a second, detached store that reads `Untitled`).

| # | Check | Result |
|---|---|---|
| 1 | L9: 400 nines typed into Length (a 24" board), Enter | PASS: the field says `Enter a measurement, e.g. 3/4 or 1-1/2`; Length stays 24"; no undo entry |
| 2 | L10: a dado at 6" (3/4" wide), Length typed 5 (the cut wholly past the end), saved | PASS: the cut kept as stored (6", 3/4"); the note reads `This cut no longer fits the board and removes nothing. It comes back if the board grows back to fit it.` |
| 3 | L10: page reloaded (the real load path) | PASS: the cut still at 6", 3/4" wide, 3/8" deep (the old loader deleted it); the note shown |
| 4 | fu 178's readers after the reload | PASS: the cut list prints the board `5" × 5-1/2"` with no dado line; the Plans sheet prints no dado; the 3D view shows a plain board |
| 5 | The kept cut's row: From the end typed 2 | PASS: accepted (offset 2"), the note gone, one undo entry. Undone |
| 6 | L10: Length typed 24 (grown back) | PASS: the dado back at 6" in the 3D view, the note gone, saved |
| 7 | S2: a second board linked to the first, a custom solid material (`R4 walnut`) assigned through the Shape, both selected, More → Unlink | PASS: no Shape left, both parts plain and walnut, the material kept once (both use it), saved |
| 8 | S2: page reloaded | PASS: no Shape, `R4 walnut` kept, both parts 24" with the dado at 6" |
