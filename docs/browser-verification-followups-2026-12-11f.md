# Browser verification — fu 405, a browser library of hardware types (branch `followups-2026-12-11f`)

2026-12-11, at `7b6d9ca0`, dev server `localhost:5199` in the user's own Chrome (MobaXterm tunnel), Claude driving
claude-in-chrome. The library key `sloyd.hardware.v1` was absent at the start. Two new dev projects (left in place):
`fu 405 check A: library source` (one part, Door) and `fu 405 check B: picks from the library` (one part, Drawer
front). Store and `localStorage` read through the page's own store module (the `?t=` URL from the performance entries);
`localStorage` was only read, never written by hand.

| # | Check | Result |
|---|---|---|
| 1 | In A, Materials & prices: add Hinge ($3.50) and Pull (no price), Save. A holds both; `sloyd.hardware.v1` is `{ layout: 1, types: [Hinge, Pull] }` with the same ids | PASS |
| 2 | In B (no hardware types), the part's `+ Add hardware ▾` lists `Hinge` and `Pull`, each with `From your library`, before `New hardware type…` | PASS |
| 3 | Pick Hinge: B gains the type (library id kept) and the part `{ Hinge, 1 }` in ONE undo entry; Undo removes both; the library is untouched and the menu offers both again | PASS |
| 4 | Pick Hinge again; B's dialog shows Hinge under Hardware and Pull under `Your library` (with `Delete`). Price 3.5 → 4.25, Save: B and the library both 4.25 | PASS |
| 5 | Open A: its Hinge still 3.5, with `Differs from your library` and `Use library version`. Use it, Save: A's Hinge 4.25 in ONE undo entry; the library unchanged | PASS |
| 6 | In B, `Delete Pull from your library` → `Deleted on Save` / `Undo delete`; Save: the library holds only Hinge; B unchanged | PASS |
| 7 | Reload: the library still holds only Hinge (4.25). A keeps its own Pull, shown `Not in your library` with `Add to library`; Cancel writes nothing | PASS |
| 8 | No console errors over a fresh page load with project A open (the reader records only from its first call, so steps 1–7 themselves were not covered) | PASS |

8/8 PASS. Screenshots for the owner's eye: B's Add menu with the two library picks; A's dialog with `Differs from your
library`; B's dialog with a library row marked `Deleted on Save`.
