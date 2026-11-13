# Browser verification: face-frame biscuits (fu 848)

**Status: RUN 2026-11-10 — 12/12 PASS** (5 by eye: the shape seen; the size against a #0 PASSED by the user's eye 2026-11-13). Built on branch
`face-frame-biscuits` (schema 44). Run by Claude in the user's Chrome over the tunnel; dev projects `FFB check 1-3 face frame`,
`FFB check 4 face frame H9`, `FFB check 9 mitered frame FF`, LEFT in place (plus `Biscuit check — frame 2.5`, opened for check 12's
read only). Setup through the app's storage; each action clicked in its panel (the Size select set through its change event).

Run against the dev server (`npm run dev -- --port 5199`) in the user's own Chrome over the MobaXterm tunnel, driven through claude-in-chrome
with the user watching (spec §7). Test projects are LEFT in the dev profile (the user's 2026-10-17 ruling); never clear the profile. Undo and
redo are checked against the document's JSON before and after. Record PASS or FAIL per check, with what was seen; the by-eye items go to the user.

Setup: a face frame of 3/4" stock with three rails, 1 1/2", 2" and 2 1/2" wide, each butting a stile's edge. The page must read schema 44.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Biscuit the joints, Size Auto, Count Auto. | The 2 1/2" rail is biscuited (#0 or larger); the 1 1/2" and 2" rails are skipped, each skip reading `… needs 2-7/16" — pick FF or H9 in Size`. | PASS — `Biscuited 1 joint. Skipped Rail 1-1/2 – Left stile: the joint is 1-1/2" long, and a #0 biscuit needs 2-7/16" — pick FF or H9 in Size. Skipped Rail 2 – Left stile: the joint is 2" long, and a #0 biscuit needs 2-7/16" — pick FF or H9 in Size.` The 2 1/2" rail took a #0; a `#0 biscuits` type. Undo: JSON equal to the pre-state. |
| 2 | The Size select in Biscuit the joints and in Biscuit the miters. | Options read `Auto, FF, H9, #0, #10, #20`. | PASS — Biscuit the joints: `Auto, FF, H9, #0, #10, #20`; Biscuit the miters (check 9's frame): the same six. |
| 3 | Biscuit the joints, Size FF. | All three rails biscuited, one FF slot per joint end; the 1 1/2" rail fits (about 0.017" to spare). | PASS — `Biscuited 3 joints.`, one FF per joint end (the stile's three, one on each rail); the 1 1/2" rail's slot at station 1/16", chord 1.358". One undo entry. |
| 4 | Biscuit the joints, Size H9. | The 2" and 2 1/2" rails biscuited; the 1 1/2" rail skipped as too narrow, named for an H9. | PASS — `Biscuited 2 joints. Skipped Rail 1-1/2 – Left stile: the joint is 1-1/2" long, and an H9 biscuit needs 1-7/8".` (no tail: a typed size); an `H9 biscuits` type. |
| 5 | The slots by eye in X-ray (`R`), one biscuited part selected. | A visibly smaller lens than a #0's; the mouth rectangle and the arcs on the walls. | PASS (shape) — Front view, X-ray: the lens on Rail 2-1/2's end, an arc spanning about half the 2 1/2" width (a #0's chord is 2.14"). The size by eye is the user's. **Size: PASS by the user's eye 2026-11-13** ("FF looks right"): dev project `FF vs #0 lens compare` (a copy of `FFB check 1-3 face frame`, LEFT in place) — a #0 on Rail 2-1/2 and an FF on Rail 2, the stile selected, Orthographic Front, X-ray; the FF arc measured about 0.64 of the #0's on screen (chords 1.358" / 2.14" = 0.63). |
| 6 | The cut list. | Rows name `FF` (or `H9`) slots, not grouped with #0 rows. | PASS — `3 FF biscuit slots in the width max edge, centres 2-3/4", 13" and 25-1/4" from the length min side`; each rail `1 FF biscuit slot in the length min end, centre … from the width min side`. No `#`. |
| 7 | Hardware section and Buying. | A type `FF biscuits` (or `H9 biscuits`) made in the same step, counted by pairs, bought in packs of 100. | PASS — Hardware `FF biscuits 3 (Biscuit joints: 3)`; Buying `FF biscuits: 3, buy 1 pack of 100 · no price`; the type made in the same step (undo removes it, check 10). |
| 8 | The Plans sheet key. | A `Biscuit slot FF` row (no `#`), and the Hardware table row. | PASS — Plans key `A Biscuit slot FF (6×)`; the Plans Hardware table `FF biscuits 3 Biscuit joints: 3`. |
| 9 | Biscuit the miters on a mitered 1 1/2" frame, Size FF. | Plans; the note names FF; one undo entry. | PASS — `FFB check 9 mitered frame FF`: `Biscuited 4 corners, 1 biscuit each`, 8 FF miter slots, an `FF biscuits` type, one undo entry. The check's "the note names FF" was this doc's error: the miter note has never named a size (unchanged since before this round); a copy-review item. |
| 10 | Undo once, then redo, after check 3. | Undo: JSON equal to the pre-state, no `biscuitSlots` key and no FF type; redo restores both. One step each way. | PASS — undo: JSON equal to the pre-state, no `biscuitSlots` key on any part, no FF type; redo: JSON equal to the FF state. One step each way. |
| 11 | Reload the page with an FF-biscuited project. | The project loads at 44 with its FF slots and marked type intact (not dropped). | PASS — reload: `FFB check 1-3 face frame` at version 44, all six FF slots and `FF biscuits` (pack 100) intact. |
| 12 | A project saved before this round (schema 43, any #0 biscuits). | Loads and plans exactly as before. | PASS — `Biscuit check — frame 2.5` (stored at schema 42, 8 #20 miter slots, a `#20 biscuits` type): through the new loader, version 44, boards, Shapes and hardware types byte-identical to the stored ones; 4 biscuit joints counted. |
