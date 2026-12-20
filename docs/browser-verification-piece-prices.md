# Browser verification — per-project piece prices (fu 1136 (a))

Date: 2026-12-20. Run on the dev server (localhost:5199) in the user's Chrome, with Claude driving claude-in-chrome. The main
tree was on branch `piece-prices-1136` (schema 81). Results were read from the page's store and the DOM; prices were typed
into the Buying fields through the real UI.

The project is left in place: `fu 1136 check: piece prices`, a new project with two pine parts, a 48" × 3-1/2" Shelf and a
Side (5-1/2" wide at first, then 3-1/2"). Pine is bought by the piece, and this browser has no pine prices.

| # | Check | Result |
|---|---|---|
| 1 | Buying's Pine entry | PASS: one field, `This project's price per 1×6 × 8′ board ($)`, placeholder `No price`; no per-bd-ft field |
| 2 | Type 12.50 + Enter | PASS: stored `{ material: 'pine', size: { 0.75, 5.5, 96 }, price: 12.5 }`; the line reads `Buy 1 × 1×6 × 8′ · $12.50`, the note `Priced at this project's $12.50 per 1×6 × 8′ board (this browser: no price).`, and the total `$12.50` |
| 3 | Full reload | PASS: the project reopened at version 81 with the sized price kept |
| 4 | Narrow the Side to 3-1/2" | FOUND A GAP: the line still bought a 1×6, and the existing fu 273 note said `a 1×4 × 8′ would hold its parts (no price set)`, but there was no field to price the 1×4. Fixed in the same round: the sizes that note names get a field too (P5). After the fix the 1×4 field shows, placeholder `No price` |
| 5 | Type 8 into the 1×4 field | PASS: the purchase switches to `Buy 1 × 1×4 × 8′ · $8.00` with its note. The 1×6's stored price keeps its field (no longer bought), with no note |
| 6 | Empty the 1×6 field + Enter | PASS: its entry is removed and its field goes; the 1×4's stays |
| 7 | Print | By the stylesheet: the fields share `.cutlist-project-price`, which `@media print` hides (fu 265); not printed |

After a main-tree edit, Vite's hot reload reset the page's store, so the page was reloaded before every further step; storage
was unaffected. No paid runs.
