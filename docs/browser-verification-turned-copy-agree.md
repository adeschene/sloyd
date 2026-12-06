# Browser verification: a turned definition copy's mortises agree in any order (fu 958)

Spec `docs/superpowers/specs/2026-12-06-sloyd-turned-copy-agree-design.md`.
- Run in the user's own Chrome over the MobaXterm tunnel, dev server `localhost:5199` serving the `turned-copy-agree` working tree, Claude driving claude-in-chrome.
- Dev server only. The project made is LEFT in place.

**Status: 2 PASS (2026-12-06, branch head `9d738569`), through the store's own action.** The selection UI cannot reach this case; see the note below.

**Table.** Built in a NEW project, `fu 958 check turned copy` (`+ New project`, then `replaceDocument`), from the unit tests' fixture:
- legs: one Shape (`linkedTableDocument(true)`);
- side rails: 8" × 1", plain;
- front and back rails: ONE definition `Def rail`, 4" × 1", placed as `Rail 0` (turn 0) and `Rail 1` (turned 180), at the back rail's place.

**Driven** by the store action the panel's button calls, `looseTenonButts(ids, fields)`, with every world part's id, Tenon shop-made, Thickness 1/4".

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Rows 2 | 8 joints, none skipped; 8 recognised pairs of parts; the definition stores ONE list (2 ends × 2 rows); 0 faults. Production refuses ("…linked, but their joints would give them different mortises…"). | PASS: `Loose-tenoned 8 joints in 2 rows.`; 8 recognised; `Def rail` stores 4 mortises; 0 faults |
| 2 | Undo, then Rows 1 | 8 joints, none skipped; the definition stores 2; 0 faults. Production and master refuse. | PASS: `Loose-tenoned 8 joints.`; 8 recognised; 2 stored; 0 faults |

**Not reachable from the selection UI today (found while running this check).** Selection holds only the direct children of the open assembly (`selectionPatch`). From the root, a definition copy is selected as a whole item, and then Properties hides every joinery section: they render only when every selected item is a part (`allParts`). Opening a copy selects inside that one copy only.
- **Add apron** plans the new apron with two selected legs, all from one container.
- So no user action today gives the planner two copies of one definition together. fu 958's layouts, fu 952's and fu 959's are reached only by the planner called directly (the unit tests and the scans).
- The fix is a LATENT-bug fix: no user-visible change until a selection can span containers.
