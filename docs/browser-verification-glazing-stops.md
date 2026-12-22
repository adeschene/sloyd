# Browser check: stops that hold a panel in its rabbet (fu 1232 (a))

2026-12-22, the user's Chrome on the dev server (`localhost:5199`, real GPU), driven by script where noted. Dev project `Glazing stops (1232 a)` (left in place): an oak door, two stiles and two rails.

1. `Panel held in: Rabbets` shows `Stops` under `Panel material`, reading Mitered. PASS
2. `Frame the panel`: `Framed 1 panel: 4 tenons 1-1/2" long, rabbets 3/8" deep, 4 stops.`; `Panel`, `Stop`, `Stop (1)` to `Stop (3)` in the Parts list. PASS
3. Exploded: four mitered strips between the pane and the frame. PASS
4. Undone, then framed from the other face (by the store): in the Front view the four selected stops show their miters, flush inside with the opening, 12-3/4" × 19-3/4" × 3/8" overall. Unselected they do not stand out from a frame of the same wood, as no unselected part has an outline. PASS
5. Cut list: `Oak — 3/8"`, each stop its own row, `Miter 45.0°` at both ends, `Short point 19"`. PASS
6. `Square` (by the store): the rails' stops full length, the stiles' between them. PASS
7. Section from the side: the pane in the rail's rabbet, the rail and stop filling the rest. No console errors. PASS
8. Framed again with the defaults and left so. Plans: the stops numbered in the exploded view, dashed behind the frame in the elevation, their miters keyed. PASS

Timed in a test, the full suite running beside it: a door of 15 panes takes 1.1 to 2.1 s without stops and 1.2 to 1.6 s with 60, no overlap.

By tests only: muntins, thick legs, a thinner part, turned, lying flat, metric, in an assembly, the refusal, picking `None` in the form.
