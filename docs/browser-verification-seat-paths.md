# Browser verification — seat paths that skipped the follow (fu 1120 (b))

Dev server `localhost:5199` (branch `seat-paths-1120b`, `edefacb9`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-18. The page was reloaded first (the earlier session had edited `store.ts` while it was open); the
project list and the open project were intact. Worked on a DUPLICATE (the project list's ⧉ on `fu 1113 check: pin follow`, the
three-legged staked stool, every leg pinned), renamed `fu 1120b check: seat paths` and LEFT on dev (its seat grouped alone as
Assembly 1 at Turn 90°, an added Board, the seat Aligned to X -7-3/4"). The original is untouched; nothing cleared. Controls were
used through the page (Group, the assembly's Turn select by form input, the Mirrored checkbox, Ctrl+Z, a typed Position X, a
shift-click selection, Align X Left); states were read from the page's own store with the app's recogniser (`roundPin`,
`isSocketOf`, `staleSocketOf`) and the panel text.

Before: Seat at X -8", Turn 0°; Leg 1 (row `…_l`, pin from width max), Leg 2 (`…_m`, length min), Leg 3 (`…_n`, length max), each
socketed and pinned.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | The seat grouped alone (Group), the assembly's Turn 0° → 90° | one undo entry; every leg socketed and `pinned` in ITS OWN row; sides as fu 1117's typed 90° turn (Leg 1 length min, Leg 2 width min, Leg 3 width max) | pass |
| 2 | The assembly's Mirrored ticked | one undo entry; every leg socketed and `pinned` in its own row (Leg 1's stored side now length max in the mirrored frame) | pass |
| 3 | Ctrl+Z | back to row 1 (Turn 90°, sides as row 1) | pass |
| 4 | A Board added at X -7-3/4", Board then Assembly 1 selected, Align X Left (to Board, selected first) | the seat at X -7-3/4"; one undo entry; every leg socketed and `pinned` | pass |
| 5 | Leg 1 selected after row 4 | its Round tenons notes: "Seated in Assembly 1 › Seat's socket." and "Pinned."; no stale-socket note | pass |
| 6 | After the final review's fixes (`store.ts` edited, the page reloaded): the project reopened as row 4 left it (seat at X -7-3/4", Turn 90°, every leg socketed and pinned); the assembly's Mirrored ticked again, then Ctrl+Z | one undo entry; every leg socketed and `pinned` (Leg 1 length max); Undo leaves the stack empty and the mirror off | pass |

Before this round (measured in the store on the four-legged stool, spec table): row 1's turn unseated every leg, row 2's mirror
left every joint `half`, row 4's Align unseated every leg.


Not reached here (unit-tested only, `store.seatPaths.test.ts`): a linked seat's own mirror (refused in both measured layouts after the final review: T4); distribute, pitch and space; a Move-tool
or gizmo move of the grouped seat (`moveGroupTo`), and none inside a gesture; the whole stool grouped and turned or mirrored (the
plain edit); a leg grouped alone and turned or mirrored (not followed).
