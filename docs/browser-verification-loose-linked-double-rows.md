# Browser verification — Typed double rows on linked legs (fu 942 I2)

Spec `docs/superpowers/specs/2026-12-04-sloyd-loose-linked-double-rows-design.md`. The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `loose-linked-double-rows` working tree, `ff838f14`), Claude driving claude-in-chrome. The project
made with the app's own `+ New project` (empty before: 0 parts); its turn-0 linked legs (one Shape) and four plain 8" × 1-1/2" rails
(Add apron's apron, mortises dropped) set through the app's store (`replaceDocument`, the store module at the URL the app loaded it
from), the selection by `selectAll`; Thickness typed `1/4` + Enter, Rows `2` through the panel's own select (change event), Tenon
Shop-made, then the panel's `Loose tenon the joints` button. Project LEFT in place: `Loose linked double rows (fu 942 I2, turn 0)`.

Run 2026-12-04: **1 PASS; row 2 by eye owed to the user**. No console errors (tracked from after the page loaded).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Turn-0 linked legs, four thick rails, all selected, Shop-made, Thickness 1/4", Rows 2, Loose tenon the joints | 4 joints in 2 rows (was 2), the four side-rail joints skipped (as unlinked), every leg alike, fault-free, still one Shape | PASS: "Loose-tenoned 4 joints in 2 rows. Skipped Rail 2 – Front left … Rail 3 – Back right"; recognised Front left/Front right – Rail 0 and Back left/Back right – Rail 1, ×2 each; every leg `width/max` and `width/min` at insets 0.438 and 1.063, all 11/16" deep; 0 faults; 1 Shape |
| 2 | By eye: Front left in X-ray, its four mortises (two rows on each `width` face) | — | OWED to the user |

Noted for the user: every skip line names `the Rail 0 – Front left joint's mortise`, true only through the shared storage (fu 942
M6, record-only; unchanged by this round).
