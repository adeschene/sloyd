# Browser verification — Loose tenon the joints over linked legs (fu 938)

Spec `docs/superpowers/specs/2026-12-02-sloyd-loose-linked-legs-design.md`. The user's own Chrome over the MobaXterm tunnel, dev server
`localhost:5199` (serving the `loose-linked-legs` working tree), Claude driving claude-in-chrome. Each project made with the app's own
`+ New project`; its legs and four plain rails (Add apron's apron, mortises dropped) set through the app's store (`replaceDocument`), the
selection by `selectAll`; the Tenon pick and Loose tenon the joints through the panel's own select and button (DOM events). Projects
LEFT in place: `Loose linked table (fu 938, quarter-turned)` and `Loose linked table (fu 938, turn 0, shop-made)`.

Run 2026-12-02 on branch `loose-linked-legs` (`20df1805`): **2 PASS; row 3 by eye owed to the user**. No console errors (tracked from
after the page loaded).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Quarter-turned linked legs (one Shape), four rails, all selected, Tenon `Domino 5 × 30`, Loose tenon the joints | 8 joints (was: refused, "linked … different mortises — unlink them first"); every leg its width-face Domino centred (y 26.5), its thickness-face one up 13/16" (y 27.3125) | PASS: "Loose-tenoned 8 joints."; 8 recognised, all 5x30; every leg `width y26.5`, `thickness y27.3125` |
| 2 | Turn-0 linked legs, four rails, all selected, Shop-made | 8 joints (was: refused); every leg the union of four faces, fault-free | PASS: "Loose-tenoned 8 joints."; every leg `width/max, thickness/min, width/min, thickness/max`, all 9/16"; 0 faults |
| 3 | By eye: the union's mortises in X-ray (the two empty outside-face mortises on each turn-0 leg) | — | OWED to the user |

Pinned by unit tests rather than the browser: the 180-turned and mixed-mirrored arrangements, selection order, two and three rails,
Again's unchanged refusal (`looseTenons.linked.test.ts`).
