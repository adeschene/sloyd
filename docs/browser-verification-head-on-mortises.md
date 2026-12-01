# Browser verification — head-on loose-tenon mortises (fu 907)

Spec `docs/superpowers/specs/2026-12-01-sloyd-head-on-mortises-design.md`. The user's own Chrome over the MobaXterm tunnel, dev server
`localhost:5199` (serving the `head-on-mortises` working tree), Claude driving claude-in-chrome. Project `Head-on mortises check` (New
project, then a 2" upright post and two 3/4" × 11 1/4" × 12" shelves butted to its two faces at one height, put in through the app's own
store module; the three selected through the store; the buttons pressed in the panel); LEFT in place (the dev profile is the user's).

Run 2026-12-01 on branch `head-on-mortises` (`ab6cfbec`): **2/2 PASS**.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Loose tenon the joints (Auto) | Both joints planned (no skip); the post's mortises 15/16" deep from each face (7/8" + 1/16"), the shelves' full 1 1/16" | PASS: `Loose-tenoned 2 joints.`; post 4 × `d0.9375` (two from each face), shelves `d1.0625`; one undo entry |
| 2 | Loose tenon again | The same depths | PASS: `Loose-tenoned 2 joints again.`, new ids, the same depths |
