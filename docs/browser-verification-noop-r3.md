# Browser verification — no-op identity through write-back (code review R3, fu 873)

2026-11-22, the user's Chrome over the MobaXterm tunnel to the dev server on `localhost:5199`, branch `noop-r3`.
Claude driving claude-in-chrome. Test project `R3 no-op check` (left in place): two Shape-linked boards sharing one
dado, `b` 10" along X. The page's own store was read through Vite's module URLs (after a reload the URL carries a
`?t=` query; the bare path imports a second, detached store, so take the URL from `performance.getEntriesByType`).
Every case first put one step on the redo stack; "no-op" means the document object, the undo count and the redo
count were all unchanged.

| # | Check | Old code (master's `treeEdit.ts` and `store.ts`, hot-swapped) | Fixed |
|---|---|---|---|
| 1 | S1: the gizmo's commit with an unchanged position on linked part `a` (`beginGesture`, `updateBoard`, `endGesture`) | WROTE: +1 undo, redo wiped | no-op |
| 2 | S1: same Length on `a` | WROTE: +1 undo, redo wiped | no-op |
| 3 | S1: same Material on both users | WROTE: +1 undo, redo wiped | no-op |
| 4 | S1: same Posture on `b` | — | no-op |
| 5 | S4: `updateCut` with the cut's own depth | WROTE: +1 undo, redo wiped | no-op |
| 6 | S6: Materials & prices assigning `a` its own material with an unused copy | WROTE: +1 undo, redo wiped | no-op |
| 7 | A real change still writes: a cut depth halved on `a` reaches `b`; Length 30 on `a` reaches `b`; one undo entry each | — | PASS |
| 8 | Real input: a still click on a gizmo handle; `24` typed into Length (already 24") and Enter | — | no write (both were already guarded before this round: R2's still press, `DimensionField`'s own skip) |

Not reached by real input: the commit of a drag whose moved axis rounds back to where it started (S1's live route
since R2). Two real drags landed on the grid (+1/4", +1/8"); the same commit is check 1, driven through the store.
Synthetic pointer events did not grab the handle this session (`gesturing` stayed false), so it was not forced.
