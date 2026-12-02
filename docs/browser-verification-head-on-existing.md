# Browser verification — head-on: an existing mortise and a Domino (fu 922 + 923)

Spec `docs/superpowers/specs/2026-12-02-sloyd-head-on-existing-domino-design.md`. The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `head-on-existing` working tree), Claude driving claude-in-chrome. Project `Head-on existing check`
(New project, a 2" upright post and two 3/4" shelves butted to its two faces at one height, put in through the app's own store module;
selections through the store; buttons pressed in the panel); LEFT in place. fu 923 (the Domino split) is unit-tested only.

Run 2026-12-02 on branch `head-on-existing` (`6ebb18eb`): **2/2 PASS**.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | All three selected, Loose tenon the joints | Both planned, the post's mortises 15/16" (fu 907) | PASS: `Loose-tenoned 2 joints.`; post 4 × `d0.9375` |
| 2 | Post + Left shelf only, Loose tenon again | `Loose-tenoned 1 joint again.`; Left 1" (min(1, floorGrid(0.969)) = 15/16 + 1/16), Right kept 15/16" | PASS: the note; post `min d1` × 2, `max d0.9375` × 2; one more undo entry |
