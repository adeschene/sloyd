# Browser verification: wedges as cut-list pieces (fu 751)

2026-12-12. Dev server `localhost:5199` on branch `wedge-pieces` (`7240b794`), in the user's Chrome over the tunnel, Claude
driving through claude-in-chrome. State reads went through the page's own module instances; the edits were clicked in the panel.
No paid call. Screenshots came back blank (the Chrome window was not on screen), so every result below was read off the page's
DOM rather than seen.

Project: "Through tenons check 2 copy" (`id_mxkqr9u7_1`), a fresh duplicate of the through-tenons round's trestle (two posts, a
stretcher with a through tenon at each end; the min end wedged 2, kerf 1-5/16" deep, 1/16" kerf; tenon 5/16" thick). It is LEFT in
the dev profile, with both tenons now wedged 2.

| # | Check | Result |
|---|---|---|
| 1 | Cut list: a Wedges block after the part rows (this trestle has no splines, keys or loose tenons), before Buying, numbered in the series | PASS. `Wedges` / `4  2 × 1-13/16" × 5/16" × 3/16", Pine, cut to a wedge, trim flush` (1-5/16" + 1/2" = 1-13/16"; the tenon's 5/16"; 3 × 1/16" = 3/16"); its next sibling is Buying |
| 2 | Weight: the wedged trestle weighs exactly its unwedged twin | PASS. `weightOf` 3.398473668981482 lb both ways (difference 0); `weightByMaterial` pine the same; page reads `Weight: about 3.4 lb` |
| 3 | Buying (pine, by the piece): the wedges packed and noted once per row | PASS. `Wedges, row 4: resaw or plane 3/4" stock to 3/16", then cut the wedges with the grain along their length` once; the layout shows `4. Wedges, row 4 — 1-13/16" × 5/16"` per piece on a 1×2 |
| 4 | Wedges 2 on the max tenon too (the panel's Wedges select) | PASS. One row, `4 × 1-13/16" × 5/16" × 3/16"`; both tenon lines still end `— make 2 wedges per tenon`; Buying note still once, four pieces laid out; weight still exactly the unwedged twin's: `weightOf` 3.3984736689814814 vs 3.398473668981482 lb (float noise, 4e-16), `weightByMaterial` pine the same (the page's `about 3.4 lb` cannot show it) |
| 5 | Metric (`mm`) | PASS. `4 × 47 mm × 8 mm × 5 mm, Pine, …` (46.04 mm → 47, never short; 7.94 → 8; 4.76 → 5); note `… plane 3/4" (19 mm) stock to 5 mm …`; piece `47 × 8`. Set back to inches |
| 6 | Reload; no console errors | PASS. The copy reopened active with its Wedges block; no errors or exceptions |

Notes for the user:
- Pine is bought by the piece, so the four small wedges take a whole 1×2 × 6′ of their own (`Buy 1 × 1×2 × 6′, …`). That is how
  splines, keys and loose tenons already buy in by-the-piece mode; board-foot materials fold the wedges into an existing line instead.
