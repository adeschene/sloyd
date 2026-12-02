# Browser verification — Domino corners on linked legs, the face rule (fu 936)

Spec `docs/superpowers/specs/2026-12-02-sloyd-domino-linked-faces-design.md`. The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `domino-linked-faces` working tree), Claude driving claude-in-chrome. Setup (a new project, the
quarter-turned linked legs of `quarterTurnedLinkedTableDocument`, the selections) through the app's own store; the Joint and Tenon
picks and every Add apron through the Apron panel's own select and button (DOM events). Project LEFT in place: `Domino linked table
(quarter-turned)` (four legs linked as one Shape, turned 0/90/270/180, four 3/4" aprons, Domino 5 × 30, X-ray on, Front left selected).

Run 2026-12-02 on branch `domino-linked-faces` (`06674dc5`): **2 PASS; row 3 by eye owed to the user**. No console errors.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Left, front, right, back aprons (not world order), Joint `Loose tenon`, Tenon `Domino 5 × 30`, one at a time | Every Add succeeds (was: the FIRST apron refused, its two ends on adjacent faces of the shared leg) | PASS: no alert on any Add; 4 undo entries; 8 recognised joints, all 5x30 |
| 2 | The leg mortises | Every leg alike: its width-side Domino centred (y 26.5), its thickness-side Domino up 13/16" (y 27.3125) | PASS: every leg `thickness y27.3125`, `width y26.5`, both 5x30 |
| 3 | By eye: the centred and offset Dominos at a corner in X-ray, screen | — | OWED to the user (`Domino linked table (quarter-turned)` open) |

All 24 add orders on both linked arrangements (turn 0 and quarter-turned) are pinned in `apronLoose.test.ts` (one result each).
