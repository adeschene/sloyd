# Browser verification — drawbore pegs (fu 1057)

2026-12-13, branch `drawbore-pegs` at `26724e97`, dev server `localhost:5199` in the user's Chrome (MobaXterm tunnel), Claude
driving claude-in-chrome. A NEW project `fu 1057 check: drawbore pegs` (left in place, per the dev-profile rule), built in the page
from the planners (`linkedTableDocument(false)`, front and back aprons at the panel defaults, Front left set to oak) and loaded
with the app's own store (`replaceDocument`); values read from the page DOM and the page's modules.

| # | Check | Result |
|---|---|---|
| 1 | Three drawbored joints: Front left a single 1/4" pin, Front right a pair (1" apart), Back left stopped 1-5/16" deep; Back right unpinned | `drawbore` states: drawbored ×3, Back right `null`. PASS |
| 2 | The Pegs block after Wedges' place (no wedges here, so after the part rows 1–6), immediately before Buying | `7  1 × 2-1/2" × 5/16" × 5/16", Oak, plated to a 1/4" peg, point one end` · `8  2 × 2-1/2" × 5/16" × 5/16", Pine, …` · `9  1 × 2-5/16" × 5/16" × 5/16", Pine, …`; next section `Buying`. PASS |
| 3 | The mortised part's wood (oak leg, pine apron) | row 7 Oak. PASS |
| 4 | Buying: board-foot oak folds the peg; by-the-piece pine gets one planing note per row and a layout labelled with the row numbers | `Oak — 8/4 (1-1/2" parts) with the 5/16" pegs: buy 0.76 bd ft …`; `Pegs, row 8: resaw or plane 3/4" stock to 5/16", then rip the pegs square with the grain along their length` (once for 2 pieces), row 9 likewise; the 1×4 layout key `8. Pegs, row 8 — 2-1/2" × 5/16"` ×2, `9. Pegs, row 9 — 2-5/16" × 5/16"`. PASS |
| 5 | Weight unchanged by the pins | cut list `pounds` 6.658203125 unpinned and pinned; page `Weight: about 6.7 lb`. PASS |
| 6 | Console | no errors or exceptions (tracking began after load). PASS |

Screenshot (corroboration only, not durable): `/tmp/claude-chrome-screenshots-IF9S0q/screenshot-1797189155636-0.png`.

## fu 1068, the copy review (2026-12-13, branch `copy-1068` at `7754aa6f`)

The same project reopened on the dev server in the user's Chrome; its cut list read in the page.

| # | Check | Result |
|---|---|---|
| 7 | The Pegs rows read `drive through a 1/4" dowel plate, point one end` | rows 7–9: `1 × 2-1/2" × 5/16" × 5/16", Oak, drive through a 1/4" dowel plate, point one end`, and both Pine rows likewise. PASS |
| 8 | Buying's planing note, once per row | `Pegs, row 8: resaw or plane 3/4" stock to 5/16", then split or rip the pegs square, the grain running straight along their length`, row 9 likewise; the layout keys and the oak fold unchanged. PASS |
| 9 | Console | no errors or exceptions. PASS |
