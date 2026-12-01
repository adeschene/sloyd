# Browser verification — doubled rows of loose tenons (fu 902)

Spec `docs/superpowers/specs/2026-12-01-sloyd-doubled-loose-tenons-design.md` §8. The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `doubled-loose-tenons` working tree), Claude driving claude-in-chrome. Project `Doubled loose
tenons check` (New project, then `thickRail({ t: 1.5 })` and a `t: 0.75` copy put in through the app's own store module; parts selected
through the store, every action pressed in the panel unless noted); LEFT in place (the dev profile is the user's). No paid runs.

Run 2026-12-01 on branch `doubled-loose-tenons` (`21ac3acf`): **6/6 PASS**, plus one extra. Re-checked after the final review's fix
(`9a63f218`): Loose tenon again on the doubled joint (store call) keeps two rows, and the leg now stores a station's two mortises min side
first (`1-3/16"`, `1-13/16"`): PASS.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | 3" leg + 1 1/2" apron, Rows Auto, Loose tenon the joints | Two rows of 3/8" at 7/16" and 1 1/16" (apron), drawn as wood, note `in 2 rows`, one undo entry | PASS: apron `@0.4375`, `@1.0625`, leg `@1.1875`/`@1.8125`, all 3/8" × 2", 1-1/16" deep; note `Loose-tenoned 1 joint in 2 rows.`; `past` 1; two tenons seen side by side in X-ray |
| 2 | Undo, Rows 1, Loose tenon the joints | One centred 1/2" row | PASS: apron `0.5x2@0.75`, leg `@1.5`; note `Loose-tenoned 1 joint.` |
| 2b | (extra) That single-row joint, Rows Auto, Loose tenon again | Stays ONE row (kept rows) | PASS: `Loose-tenoned 1 joint again.`, one 1/2" row |
| 3 | 3" leg + 3/4" apron, Rows 2 | Skipped with the need | PASS: nothing written; `Nothing loose-tenoned. Skipped Thin apron – Thin left leg: the joint is too thin for 2 rows of 1/4" loose tenons (needs 7/8").` |
| 4 | The doubled joint, Rows Auto, Loose tenon again | Two rows again | PASS: new ids, same places; `Loose-tenoned 1 joint again in 2 rows.` |
| 5 | Tenon `Domino 8 × 40`, Loose tenon again | Both rows 8 mm Dominos; Hardware counts 2N | PASS: four mortises `8x40`, 8 mm; type `Dominos 8 × 40` added; `hardwareTotals`: `Domino joints` 2 (N = 1 per row) |
| 6 | Plans | The key names two rows | PASS: `Loose tenon, 2 rows of 1 mortise 3/8" × 2", 1-1/16" deep (2×)` |
