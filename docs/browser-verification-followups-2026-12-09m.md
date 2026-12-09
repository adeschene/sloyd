# Browser verification — follow-ups branch `followups-2026-12-09m` (fu 436 + 448, the leg follow)

**Status: RUN 2026-12-09, 3/3 PASS; MERGED `6e4fe938`, DEPLOYED 2026-12-09.** Run on the dev server (`localhost:5199`, branch `followups-2026-12-09m`) in the
user's own Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome. No paid run. One new project, `fu 436 + 448 check:
levelled splayed stool, sockets to be bored (2026-12-09)` (the `stoolDocument` fixture: four levelled legs at rake 8°, splay 12°,
linked by role, a 14 × 1-1/2 × 14 seat), made with `storage.createProject(…, { activate: false })`, opened by `setActiveProject`
and a reload; LEFT in place, its sockets bored and tenoned.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (bore) | Seat → Bore leg sockets (1", Tenon the legs on); X-ray. | Four tilted sockets at 14.3°, each leg's fitted top tenon in its socket. | PASS. |
| 2 (follow) | Front right → Splay 12 → 15, Enter. | One edit: Front right and its linked twin Back left re-levelled (length 18-1/2 → 18-13/16", miters 16.8°), no Lean stale note; the Seat's Holes: still 4 rows, those two re-bored at 16.8°, the others 14.3°; no socket or tenon stale note; the tenon in its socket in X-ray. | PASS. |
| 3 (undo) | Undo once. | All four sockets at 14.3° again, no stale note, Redo enabled. | PASS. |

Covered by tests, not re-run here: a length edit, a move, Clear and a gesture do not follow; a skipped follow; a hand-typed tenon
left alone; the cycle without creep (`store.legFollow.test.ts`).
