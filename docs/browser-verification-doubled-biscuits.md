# Browser verification: doubled biscuits (fu 833, 851, 861)

Dev server in the user's Chrome (`localhost:5199`, claude-in-chrome). Test projects are LEFT in place on dev; never clear the profile.
Branch `doubled-biscuits`, no schema change. **Status: RUN 2026-11-11 — 10/10 PASS (check 9 by the user's eye).** Projects `DB check A glue-up 1-3/4`, `DB check B mitered frame 1-1/2`, `DB check C glue-up 1` LEFT in the dev profile. Setup through the app's store; the actions clicked in the panels. No console errors.

| # | Check | Result |
|---|---|---|
| 1 | A 1 3/4" two-board glue-up, Biscuit the joints on Auto: two rows, by eye | PASS — `DB check A glue-up 1-3/4` (two 36" × 6" × 1 3/4" planks edge to edge), Biscuit the joints at Auto: `Biscuited 1 joint in 2 rows.`; 4 stations × 2 rows of #20 per plank, centres 9/16" and 1 3/16" across (9/16" from each face), equal stations on both planks; front X-ray view shows the pairs side by side; one undo entry. |
| 2 | A 1 1/2" thick mitered frame on Auto: two rows | PASS — `DB check B mitered frame 1-1/2` (12" frame, 3" × 1 1/2" stock), Biscuit the miters at Auto: `Biscuited 4 corners, 2 rows of 1 #20 biscuit each`; centres 1/2" from each face (a third of 1 1/2"); 8 recognised pairs; no slot faults; one undo entry; the iso X-ray view shows two lenses per corner. |
| 3 | Rows 1 and Rows 2 typed on a 1" glue-up | PASS — `DB check C glue-up 1` (1" stock): Rows Auto → one row centred 1/2" (`Biscuited 1 joint.`, not thick); Rows 2 with Biscuit again → centres 5/16" and 11/16" (c = 5/16"), `Biscuited 1 joint in 2 rows.`; Rows 1 with Biscuit again → one row centred 1/2"; changing Rows cleared the note. |
| 4 | The cut list's two lines per side | PASS — check A's cut list: per plank two lines, `4 #20 biscuit slots in the width max edge, centres 4-5/8", 13-9/16", 22-1/2" and 31-7/16" from the length min side, 9/16" from the thickness min side` and the same `… max side`. |
| 5 | The hardware count `2N` | PASS — check A's Hardware: `#20 biscuits 8 — Biscuit joints: 8` (4 stations × 2 rows). |
| 6 | Biscuit again on a resized doubled joint | PASS — check A's planks lengthened to 40", Biscuit again at Auto: two rows kept (9/16" from each face), re-counted to 5 stations on the 40" run; one undo entry. |
| 7 | Remove biscuits: the count beside it equals `Removed N` | PASS — check A with ONLY Plank 1 selected: the count reads `16 biscuit slots` (its 8 and its partner's 8); Remove biscuits: `Removed 16 biscuit slots.`; both planks bare; `#20 biscuits` kept. |
| 8 | Undo after each action restores one step | PASS — after Remove, undo: document JSON equal to the pre-Remove state, one step; undo again removed the biscuits (one step); redo restored them; every action in checks 1–6 added exactly one entry. |
| 9 | The Rows field's place in each panel, by eye (the user's call) | PASS — the user, by eye (2026-11-11): Size, Rows, Count in one row of three in both panels, "Rows placement is fine". |
| 10 | Drag a biscuited part with Properties open (one part selected, the Again / Remove row showing): no stutter (final review: the count is off the drag path) | PASS (machine) — check C, Board 1 alone selected (Again/Remove row showing, `6 biscuit slots`), dragged up by its Y arrow: frames median 16.7 ms, p95 16.8 ms, max 33.3 ms over 65 frames; drag undone. By eye under a real hand: the user. |
