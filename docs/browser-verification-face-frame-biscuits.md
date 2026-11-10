# Browser verification: face-frame biscuits (fu 848)

**Status: NOT RUN.** Built on branch `face-frame-biscuits` (schema 44), not merged, not deployed.

Run against the dev server (`npm run dev -- --port 5199`) in the user's own Chrome over the MobaXterm tunnel, driven through claude-in-chrome
with the user watching (spec §7). Test projects are LEFT in the dev profile (the user's 2026-10-17 ruling); never clear the profile. Undo and
redo are checked against the document's JSON before and after. Record PASS or FAIL per check, with what was seen; the by-eye items go to the user.

Setup: a face frame of 3/4" stock with three rails, 1 1/2", 2" and 2 1/2" wide, each butting a stile's edge. The page must read schema 44.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Biscuit the joints, Size Auto, Count Auto. | The 2 1/2" rail is biscuited (#0 or larger); the 1 1/2" and 2" rails are skipped, each skip reading `… needs 2-7/16" — pick FF or H9 in Size`. | |
| 2 | The Size select in Biscuit the joints and in Biscuit the miters. | Options read `Auto, FF, H9, #0, #10, #20`. | |
| 3 | Biscuit the joints, Size FF. | All three rails biscuited, one FF slot per joint end; the 1 1/2" rail fits (about 0.017" to spare). | |
| 4 | Biscuit the joints, Size H9. | The 2" and 2 1/2" rails biscuited; the 1 1/2" rail skipped as too narrow, named for an H9. | |
| 5 | The slots by eye in X-ray (`R`), one biscuited part selected. | A visibly smaller lens than a #0's; the mouth rectangle and the arcs on the walls. | |
| 6 | The cut list. | Rows name `FF` (or `H9`) slots, not grouped with #0 rows. | |
| 7 | Hardware section and Buying. | A type `FF biscuits` (or `H9 biscuits`) made in the same step, counted by pairs, bought in packs of 100. | |
| 8 | The Plans sheet key. | A `Biscuit slot FF` row (no `#`), and the Hardware table row. | |
| 9 | Biscuit the miters on a mitered 1 1/2" frame, Size FF. | Plans; the note names FF; one undo entry. | |
| 10 | Undo once, then redo, after check 3. | Undo: JSON equal to the pre-state, no `biscuitSlots` key and no FF type; redo restores both. One step each way. | |
| 11 | Reload the page with an FF-biscuited project. | The project loads at 44 with its FF slots and marked type intact (not dropped). | |
| 12 | A project saved before this round (schema 43, any #0 biscuits). | Loads and plans exactly as before. | |
