# Browser verification — re-boring a stale-turned seat keeps each pin with its leg (fu 1120 (a))

Dev server `localhost:5199` (branch `stale-turn-pins-1120`, `44018c4a`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-18. Worked on a duplicate of the three-legged staked stool `fu 1117 check: seat turns` (every leg
pinned, Seat at Turn 90°), renamed `fu 1120 check: stale turn pins` (LEFT on dev: Seat in Assembly 1 at Turn 270°, nine rows,
every leg pinned on the newest three); the original untouched. The stale turn made through today's UI: the Seat alone grouped
(Group, a real click), the assembly's Turn set through the page's own select (form input); Bore leg sockets clicked in the
Seat's Holes section (Socket diameter 1", Taper 0, Tenon the legs ticked, as before); Undo by Ctrl+Z. States read from the
page's store with the app's own recogniser (`roundPin`, `isSocketOf`) and the panel text. Full suite on `462bed73`: 812 files, 21520 passed + 3 todo.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Seat alone → Group; the assembly's Turn 0° → 90° | the stale-socket note on the Seat; every leg unseated | pass: one note per leg ("Leg N's tenon no longer fits its socket — Bore leg sockets again."), all three unseated |
| 2 | Bore leg sockets again | one undo entry; every leg `pinned` (the Pin block reads Pinned), each leg's Tenons-block pin unchanged, each pin entering from the face that faced the same world way before row 1; three new rows, the three old pinned rows left in the Seat (non-goal, proposed fu 1121) | pass: one undo entry; all three `pinned` on new rows (`…7o_4`–`_6`), each tenon's pin keys byte-identical, each side as before (Leg 1 [z,+], Leg 2 [x,−], Leg 3 [x,+]); depths 5-1/16", 5" (was 5-1/2": this side's own stop, D5), 6"; old rows kept |
| 3 | Undo once | the stale state of row 1 (the note back, every leg unseated) | pass: the document equal to row 1's stale state (three rows, all unseated) |
| 4 | The assembly's Turn 90° → 180°, Bore leg sockets again | as row 2 | pass: as row 2 (new rows `…do_7`–`_9`, sides and tenons as before); Leg 1's Pin block reads `Pinned.` |
| 5 | After the final review's scope fix (`462bed73`) and a reload: the assembly's Turn 180° → 270°, Bore leg sockets again | as row 2 | pass: one undo entry; all three `pinned` on new rows (`…jq_1`–`_3`), tenons byte-identical, sides as before; the page's `boreLegSockets` confirmed to pass `seatId` |

Before this round (measured in the store, spec table): the same route left all three joints `half` (three new bare rows beside
the old pinned ones), and on the four-legged stool put the pins on the wrong legs.

Not reachable here (unit-tested only, `store.staleTurnPins.test.ts`): a save from before fu 1117 (a raw turn); the four-legged
stool's cases (T1, T2); Q1 (b), the stale half turn with one unlinked leg pinned; a far-face pin kept through a seat edit; a
lone `half` left alone.
