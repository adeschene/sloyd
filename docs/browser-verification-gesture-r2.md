# Browser verification — gesture ownership and focus (code review R2, fu 872)

2026-11-22, the user's Chrome over the MobaXterm tunnel to the dev server on `localhost:5199`, branch `gesture-r2`.
Claude driving claude-in-chrome. Test project `R2 gesture check 2` (left in place). The page's own store and renderer
were read through Vite's module URLs (the same instances the app uses); a WebGL `createProgram`/`deleteProgram` counter
was wrapped around the context.

| # | Check | Result |
|---|---|---|
| 1 | V1: a 24" board at x = 0, Length typed 30 and NOT committed, then the Z handle dragged (a real drag) | PASS: Length 30, x = 0 (it used to land at −3), z on the grid; exactly 2 undo entries; one undo reverts only the move |
| 2 | V1: Position X typed 5, not committed, then a handle dragged | PASS: x = 5 stuck, the drag applied |
| 3 | V5: off the grid at (5.01, 0.03, z), dragged along Z | PASS: x 5.01 and y 0.03 exact, z on the grid |
| 4 | V5: a still click on a handle (a counted press) | PASS: no write, no undo entry. Seen: the still click also DESELECTED the board (it falls through to the empty ground behind the handle; selection code, not this round's) — fu 872 (d) |
| 5 | V2: the project name typed (nothing stored per keystroke, `gesturing` false), then with the box still focused a handle dragged | PASS: the name commit plus one drag = 2 undo entries; `gesturing` false after |
| 6 | V4: a handle held (synthetic pointer events), M pressed, released | PASS: `gesturing` true and orbit off while held; M refused (tool stays Select); orbit back after release |
| 7 | V3: 10 select/deselect cycles, `renderer.info.memory` | PASS: geometries flat (36). A/B with the dispose commented out (hot reload): +17 geometries per cycle. Restored, flat again |
| 8 | V6: drag with Live sizes on, shader programs created/deleted | BEFORE the fix: 40 created + 40 deleted over a 40-step drag; 0 with Live sizes off. AFTER (`DimLine`): 0/0 over 40-, 30-, 30- and 30-step drags; 0 with two placed dimensions on the dragged part. Live sizes, placed dimensions, ticks and the dashed leg drawn as before (by eye in a zoom) |
| 9 | Regressions: Tape anchor on a corner, X locked, `5` typed (focus moves to the readout), Enter | PASS: guide placed exactly 5" along X |
| 10 | Regression: a click INTO the tape readout | PASS: it keeps focus and its typed text |
| 11 | Group path (two parts, one off the grid: (0, 0.03, 0.27) and (0, 3.5, 8)), the X handle dragged (a real drag) | PASS: both +8.25 on X by ONE delta; y 0.03 / z 0.27 exact (moveGroupTo used to round them to 0 and 1/4"); the gap unchanged; 1 undo entry |
| 12 | Group path: a still click on the group's handle (a counted press) | PASS: no write, no undo entry |
| 13 | Group path, an assembly (holding one part at (8.25, 0.03, 0.27)), the Z handle dragged | PASS: x and y exact; z moved, the group's min corner on the grid (7-7/16"); 1 undo entry |

Not reachable: V4's other route (a projection toggle mid-drag) has no keyboard shortcut; the dispose path's orbit
re-enable is exercised by an unmount mid-drag only.
