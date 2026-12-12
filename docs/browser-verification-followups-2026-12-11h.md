# Browser verification — fu 1030, hardware for a selection that includes an assembly (branch `followups-2026-12-11h`)

2026-12-12, at `324e0f9b`, dev server `localhost:5199` in the user's own Chrome (MobaXterm tunnel), Claude driving
claude-in-chrome. New dev project `fu 1030 check: hardware on a selection with assemblies` (left in place): a root part `Top`,
an assembly `Drawer` (definition holding `Front`, `Side`) placed twice (`Drawer`, `Drawer (1)`), hardware types Pull and Screw.
Selections made by clicking and Ctrl-clicking in Parts, except the post-reload re-selection (store `selectItem`, as a click
does); store reads through the page's own store module.

| # | Check | Result |
|---|---|---|
| 1 | Select Drawer, Ctrl-click Top: `2 items selected` with a Hardware section (`+ Add hardware ▾` only) | PASS |
| 2 | Add `Pull`: Top `{ hw-pull, 1 }` and the Drawer definition's own list `{ hw-pull, 1 }`; Front and Side untouched; ONE undo entry; the field shows 1 | PASS |
| 3 | Top's Pull set to 3: the field is blank with placeholder `mixed`, no caption (both have it); click in and Tab out untouched: document object identical, no undo entry; type 2, Enter: both 2, ONE undo entry | PASS |
| 4 | `Remove Pull from the selected items` (the button's accessible name): gone from Top and the Drawer; Undo restores both, selection kept | PASS |
| 5 | Select Drawer (1), Ctrl-click Drawer (two copies of one definition): Pull reads 2, no caption; `+ Add hardware ▾` shows `Pull` disabled `Already added` | PASS |
| 6 | Top (Screw 8) + Drawer: Screw row mixed, caption `on 1 of 2 items` (screenshot: beside Remove, as fu 407's `parts` caption) | PASS |
| 7 | Totals (`hardwareTotals`/`hardwareUseText`): Pull `Top: 2; Drawer: 2 × 2` — the assembly's own entry counted per placement | PASS |
| 8 | After a reload (autosave kept every entry), Top + Drawer (1), Add `Screw` (missing): Top keeps 8, the shared Drawer definition gains `{ hw-screw, 1 }`, Front/Side untouched, ONE undo entry, the caption goes | PASS |
| 9 | No console errors (tracking on from the reload through check 8) | PASS |

9/9 PASS.
