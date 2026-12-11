# Browser verification — cam floor window (fu 599)

Dev server `localhost:5199`, the user's Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome, 2026-12-11,
branch `cam-floor-window` at `6885a2a6`, CURRENT_VERSION 54. Three NEW projects, each a copy of
`fu 599 check: cam and bolt (metric)` (the `camPart` side, metric, cam reset to 14.5 mm, bolt at mid-thickness), left in place:
`fu 599 window check: 3/4" (metric)`, `fu 599 window check: 19 mm, touching (metric)` (thickness 19 mm, bolt inset 9.5 mm) and
`fu 599 window check: deep and refused (metric)`. The Depth field typed with the keyboard; results read from the app's
own store module and the page.

| # | Feature | What was done | Result |
|---|---|---|---|
| 1 | Dipping pair (Häfele) | 3/4" project, cam Depth typed `13.5` | PASS: accepted, no alert, stored 13.5 mm, one undo entry; both rows still `Cam-and-bolt ×2: 15 mm dia × 13.5 mm deep …` |
| 2 | Touching pair | 19 mm project, cam Depth typed `13.5` | PASS: accepted, no alert, still one cam pair (`Cam-and-bolt ×2: … 13.5 mm deep`) |
| 3 | Groove in the viewport, Section through both bores | Section Front at 37 mm | PASS (by the user's eye) |
| 4 | X-ray: one void with the groove | X-ray on | PASS (by the user's eye) |
| 5 | Edges: slot lines and the broken floor rim | Looking down into the cam, Section off | PASS (by the user's eye) |
| 6 | Plans sheet and part diagram | Deep project (10.5 mm): Plans; Cut list | PASS: Plans front view: the bolt's lower line runs past the cam's floor to the bolt's end, with its end line below the floor; end view: the bolt circle crosses the floor. Cut list, the cam's face view: the bolt band runs into the cam circle and ends at the bolt's bottom. Found: fu 1021 (pre-existing): the hole keys and notes printed the depth `11 mm` for 10.5 mm; FIXED on the branch (0.1 mm) |
| 7 | Deep dip | Cam Depth typed `10.5` | PASS: accepted, stored 10.5 mm, still paired |
| 8 | Past the centre line refused | Cam Depth typed `9.5` | PASS: "The bolt bore reaches the cam's floor — make the cam at least 9.6 mm deep."; stored depth still 10.5 mm, no new undo entry; still paired |
| — | Console | whole session | PASS: no errors or exceptions |
