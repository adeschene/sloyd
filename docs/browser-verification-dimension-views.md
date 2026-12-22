# Browser check: dimension views and straight dimensions (fu 615, 617, 820), 2026-12-22

The user's Chrome over the tunnel. Dev projects left in place: `Dimension views check (fu 615)`, `Dowelled miter note check (fu 820)`.

| # | Check | Result |
|---|---|---|
| 1 | Viewport: two straight dimensions point to point with their values; the list reads `Straight 45-5/8"`. | PASS |
| 2 | A clicked row shows the view select (`Front`), its line emphasised. X offers Front/Plan, Z Side/Plan, Y Front/Side; the two straight ones none. | PASS |
| 3 | Plans: X under the plan, Z right of the plan, Y right of the side view, views in line; the straight 45-5/8" along the front's diagonal. | PASS |
| 4 | The one across all three directions: `1 straight dimension not drawn: it slants out of all three views (48-5/16")`. | PASS |
| 5 | Tape on an oblique pair: the hint ends `Shift+D keeps the straight distance`; the real key keeps it. | PASS |
| 6 | A dowelled miter's bore: the note under its fields names Depth, First at and In from. A bore entering square through a cut: the note names Depth alone (1-1/2" stored, 1-3/16" deep on the line). | PASS |

A first script passed `posture: undefined` to a part and the viewport threw; the loader never yields that, and the project was redone.
