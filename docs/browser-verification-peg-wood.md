# Browser verification — a picked peg wood (fu 1067)

2026-12-13, branch `peg-wood-1067` at `2b81c295`, dev server `localhost:5199` in the user's Chrome (MobaXterm tunnel), Claude
driving claude-in-chrome. A NEW project `fu 1067 check: peg wood` (a Duplicate of `fu 1057 check: drawbore pegs`, renamed; left in
place, per the dev-profile rule): Front left an oak leg with one pin, Front right a pine leg with a pinned PAIR, Back left a
stopped pin. Every change made through the page's own controls (the Drawbore pin block's selects, the part's Material select);
values read from the page DOM and the page's modules.

| # | Check | Result |
|---|---|---|
| 1 | The Apron's Tenons section shows a `Peg wood` select in each pinned joint's Drawbore pin block, reading `Same as the mortised part` | two selects, both `''`. PASS |
| 2 | Its options are `Same as the mortised part` then the SOLID materials only (the catalog also holds Plywood and MDF) | `Same as the mortised part`, Pine, Oak, Maple, Walnut, Cherry; catalog ids also `plywood`, `mdf`, not offered. PASS |
| 3 | Picking Walnut on the Front right joint stores it on that mortise only, one undo entry, no alert | mortises `Front left: -`, `Front right: walnut`, `Back left: -`; `past` 1 → 2. PASS |
| 4 | The Pegs rows: the pair's two pegs become a Walnut row, the others unchanged; numbering after the part rows (1–6) | `7 1 × … Oak`, `8 1 × 2-5/16" … Pine`, `9 2 × 2-1/2" × 5/16" × 5/16", Walnut, drive through a 1/4" dowel plate, point one end`. PASS |
| 5 | Buying buys the walnut pegs as walnut | Cut list view: `Walnut 4/4 — 5/16" pegs: buy 0.01 bd ft (0.01 bd ft at 4/4 × 1.3) · no price`. PASS |
| 6 | Weight unchanged by the pick (non-goal, fu 1071) | cut list `pounds` 6.658203125 (as fu 1057's check); page `Weight: about 6.7 lb`. PASS |
| 7 | Another pin control keeps the pick: `Pins` Two → One on the same joint | the change landed (`pinSpacing` gone) and `Front right: walnut`, the select still Walnut, no alert. PASS |
| 8 | A reload keeps the pick (schema 60 autosave and load) | after navigating again: `version` 60, `Front right: walnut`. PASS |
| 9 | A sheet-good mortised part with a picked solid wood makes solid pegs | Front right's Material set to Plywood: row 9 still `Walnut`. PASS |
| 10 | `Same as the mortised part` removes the key | no pinned mortise has a `pegMaterial` key; row 9 now `Plywood` (the unpicked sheet default, fu 1072). PASS |
| 11 | Console | no errors or exceptions (tracking began after the reload). PASS |
