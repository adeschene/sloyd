# Browser verification — per-project prices (fu 265)

Date: 2026-12-20. Dev server (localhost:5199) in the user's Chrome, Claude driving claude-in-chrome; the main tree on branch
`project-prices-265` (schema 79). The browser's own Materials & prices left untouched (it has no walnut or plywood price, and buys
pine by the piece). Project left in place: `fu 265 check: project prices` (a new project: a 36" × 8" × 3/4" walnut Top, a 30" × 12"
× 3/4" plywood Back, a pine board added for row 5).

| # | Check | Result |
|---|---|---|
| 1 | The fields, before any project price | PASS: each Buying entry shows `This project's price per sheet ($)` / `… per bd ft ($)`, empty, placeholder `No price` (the browser's) |
| 2 | Typed `14` + Enter in Walnut's field (real clicks and keys) | PASS: `prices` `[{walnut, 14}]`, one undo entry; the line `… buy 2.60 bd ft … · $36.40` (2.60 × 14), the note `Priced at this project's $14.00 per bd ft (this browser: no price).`, the total `$36.40 (1 material has no price)` |
| 3 | Typed `52.5` + Tab in Plywood's field | PASS: `$52.50` per sheet, its note, the total `$88.90` (no longer partial). Seen in a screenshot: the field sits under the entry's heading, inline like Saw kerf (the look is owed to the user's eye) |
| 4 | Refused text, clear, undo | PASS: `abc` marks the field invalid with `Price must be a number or empty.` and writes nothing; Escape reverts (and does not close the sheet); emptying Walnut's field removes its price; undo restores it |
| 5 | Pine, bought by the piece in this browser | PASS: the placeholder reads `Not used`; a typed `3` is stored, the piece prices stay the browser's, and the note says `This project's price per bd ft is not used: this browser buys Pine by the piece.` |
| 6 | Reload | PASS: the project reopens from storage at version 79 with both prices (read from its saved record) |

A note on method: the console's import of `store.ts` before any reload bound the app's own store (row 1's setup: the name and the
two parts, saved under the project's id); once, after a reload, the same import bound a SECOND store instance (an empty
`Untitled` document) rather than the app's; its edits were checked to have written nothing to storage (only this check's project
holds prices). Rows 2–5 were driven through the page itself. No paid runs.
