# Browser verification — Domino corners staggered (fu 932 M3)

Spec `docs/superpowers/specs/2026-12-02-sloyd-domino-corner-stagger-design.md`. The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `domino-corner-stagger` working tree), Claude driving claude-in-chrome. Setup (a new project, its
four legs, the selections) through the app's own store (the `?t=…` URL the page loaded); the Joint and Tenon picks and every Add apron
through the Apron panel's own select and button (DOM events). Project LEFT in place: `Domino corner table` (four unlinked 1-1/2" legs,
four 3/4" aprons, Domino 5 × 30, X-ray on, Front left selected).

Run 2026-12-02 on branch `domino-corner-stagger` (`d3df85bd`): **2 PASS; row 3 by eye owed to the user**. No console errors.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Front, back, left, right aprons, Joint `Loose tenon`, Tenon `Domino 5 × 30`, one at a time | Every Add succeeds (was: the left and right refused at every corner leg) | PASS: no alert on any Add; 4 undo entries; 8 recognised joints, all `dominoOf` 5x30 |
| 2 | The leg mortises | At each leg the front/back apron's Domino centred (y 26.5), the side apron's up 13/16" (y 27.3125), both full depth | PASS: every leg `[26.5, 27.3125]`, both marked 5x30 |
| 3 | By eye: the staggered Dominos at a corner leg in X-ray, screen | — | OWED to the user (`Domino corner table` open, X-ray on, Front left selected) |

Covered by unit tests rather than the browser (no panel difference): Loose tenon the joints on all four at once (8 of 8, the same
mortises as one at a time, `apronLoose.test.ts`); the no-room and linked-legs sentences (`looseTenons.stagger.test.ts`).
