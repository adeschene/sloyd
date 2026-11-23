# Browser verification — Fit the apron in either direction (code review R5b, fu 876)

2026-11-23, the user's Chrome over the MobaXterm tunnel to the dev server on `localhost:5199`, branch `planners-r5b`.
Claude driving claude-in-chrome. Test projects `R5b check A turned stool` and `R5b check B two copies` (left in place; both
listed after a reload). Setup (the square-set stool, its aprons, the splay) through the page's own store, read through its Vite
module URL from `performance.getEntriesByType('resource')`; Group, Duplicate and Turn through the panels' own controls; each Fit
clicked on the panel's `Fit the apron again` button. No console errors.

| # | Check | Result |
|---|---|---|
| 1 | A: the stool with a dowelled apron (along X) and a tenoned apron (along Z), all selected, Group clicked, the assembly's Turn set to 180° in Properties | The real path stores the instance turned 180; the aprons read world turns 180 and 270, the reversed cases that refused before R5b |
| 2 | A: each untouched apron's Fit (the store action the button calls; the button is shown only for a stale apron, and was not shown) | PASS: both `null`, the same document, no undo entry (before R5b: `Assembly 1 › Apron would now run the other way — delete it and add a new one.`) |
| 3 | A: the legs leaned 10° and their ends levelled; the dowelled apron selected: `No longer fits …` and `Fit the apron again` shown; clicked | PASS: one undo entry, no refusal, the button gone (seated), the turn kept (180), length 9.7442" (the unturned stool's fit gives the same) |
| 4 | A: the tenoned apron (world turn 270), `Fit the apron again` clicked | PASS: one undo entry, no refusal, seated |
| 5 | B: the stool grouped, the assembly Duplicated, the duplicate moved and turned 180° in Properties; a dowelled apron added from the DUPLICATE; the legs splayed | The original copy's apron reads world turn 180 (the copy that always refused before R5b) |
| 6 | B: the ORIGINAL copy's apron selected, `Fit the apron again` clicked | PASS: one undo entry, no refusal; both copies' aprons 9.744243" long, the duplicate's shows no Fit button (seated) |
| 7 | B: page reloaded | PASS: both aprons kept (turns 180 and 0, 9.744243"); both projects in the list |
