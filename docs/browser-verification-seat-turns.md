# Browser verification — a seat's turn or move carries its legs (fu 1117, narrowed)

Dev server `localhost:5199` (branch `seat-turns-1117`, `a00cf25b`; row 5 on `709c3351`, then `a66704c1`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-18. Worked on a duplicate of `fu 1113 check: pin follow`, renamed `fu 1117 check: seat turns` (LEFT on
dev; its Seat now at X -7-1/2", Turn 90°, every leg pinned). The original is untouched. The Turn select was set through the page's
own select (form input), the Position X field typed (real clicks and keys), Undo by Ctrl+Z; states were read from the page's store
with the app's own recogniser (`roundPin`, `isSocketOf`, `staleSocketOf`) and the panel text.

Before: the three-legged staked stool, Seat 16" × 16" × 1-1/2" at Turn 0°, X -8"; Leg 1 (row `…_l`, pin from the width max side,
stopped 5-1/16"), Leg 2 (`…_m`, length min, 5-1/2"), Leg 3 (`…_n`, length max, 5-1/2"), each socketed and pinned.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Seat Turn 0° → 90° | one undo entry; no stale-socket note; every leg socketed and `pinned`, each in ITS OWN row (`_l`, `_m`, `_n`); each pin's side the face now facing the same world way (Leg 1 width max → length min, Leg 2 length min → width min, Leg 3 length max → width max), depths kept | pass |
| 2 | Undo | the stool exactly as before (Turn 0°, every side and depth as stored) | pass |
| 3 | Seat Position X -8" → -7-1/2" | one undo entry; no note; all pinned with no button; Leg 3's stop deepened to its side's stop (5-1/2" → 6"), its seat edge having moved away | pass |
| 4 | Seat Turn 0° → 270° (after row 3) | every leg in its own row and `pinned`; sides Leg 1 length max, Leg 2 width max, Leg 3 width min | pass |
| 5 | After the final review's fixes (`709c3351`) and a reload: Seat Turn 270° → 90° (a half turn) | every leg `pinned`, each side flipped to the face now facing the same world way (Leg 1 length min, Leg 2 width min, Leg 3 width max), depths kept | **FAIL, then pass after the fix** |

Row 5's first run (on `709c3351`): Leg 1 pinned, Legs 2 and 3 `misaligned`, their sides unchanged. Cause (read in the page through
`roundPinView`/`roundPinPlan`): Legs 2 and 3 are one pin closure (linked legs), and `followSocketPins` remapped one joint's row at a
time, so the closure's other row still had its old side and every try was refused `its linked joints would need the pin in two
places`. Fixed in `a66704c1`: every re-bored pin row of a turned part is remapped before any re-pin; a unit test takes fu 1118's
three-legged stool through two turns. After a reload, row 5 re-run from the same state: pass.

Before this round, row 1's edit followed by Bore leg sockets again put the pins on the wrong legs (measured in the store on the
four-legged stool: all four joints `half`; spec table).

Not reachable here (unit-tested only, `store.seatTurns.test.ts`): a seat moved by the Move tool or the gizmo's `moveGroupTo`
outside a gesture (and not inside one); the whole stool moved together; two turns in a row on the three-legged stool; a leg moved or turned (not followed); a
seat moved off its legs; a followed re-bore that faults (dropped, its row kept).
