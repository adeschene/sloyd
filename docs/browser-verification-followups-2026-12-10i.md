# Browser verification — follow-ups 2026-12-10i

Dev server `localhost:5199`, the user's Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome, 2026-12-10,
branch `followups-2026-12-10i` at `b5e91c4a`, CURRENT_VERSION 54. Three NEW projects, left in place:
`fu 445 check: four leaning legs` (four unlinked legs leaning 12°/8°, plus `Odd leg` with a foot chamfer),
`fu 599 check: cam and bolt (metric)` (the `camPart` side, 3/4" stock, metric) and `fu 762 check: haunched rail`
(20 × 4 × 3/4", a haunched tenon on each end, haunch inset 1/4", length 3/8"). Buttons clicked through the DOM, the Depth
field typed with the keyboard, results read from the app's own store module (the `?t=` URL the page loaded).

| # | Feature | What was done | Result |
|---|---|---|---|
| 1 | fu 445 (1) | Four legs selected, Level the ends | PASS: all four levelled on the floor (2 cuts each, 29-3/8"), Odd leg untouched, ONE undo entry, no alert |
| 2 | fu 445 (1) refusal | Undo; Front left + Odd leg, Level the ends | PASS: Undo restored all four; "Odd leg: Remove the angle cut on the foot first."; document and undo stack unchanged |
| 3 | fu 445 (1), one part | Odd leg alone, Level the ends | PASS: the bare sentence, "Remove the angle cut on the foot first." (as before) |
| 4 | fu 445 (1) stale note | Two levelled, one lengthened; both selected, then the other alone | PASS: the stale note shows for the pair; not for the still-level leg alone |
| 5 | fu 599 | Cam Depth typed `13.5` (metric) | PASS: "The bolt bore reaches the cam's floor — make the cam at least 13.6 mm deep."; stored depth still 14.5 mm, no undo entry |
| 6 | fu 599, the named depth | Cam Depth typed `13.6` | PASS: accepted, no alert; still one cam pair; the bench line reads `… × 13.6 mm deep …` |
| 7 | fu 762 | Tape tool, pointer swept over the max end's strip (synthetic pointer moves on the canvas) | PASS: all 8 strip corners of that tenon came back as `tapeHover` `corner` snaps, the 4 on the haunch's end among them |
| 8 | fu 762, by hand | A real mouse hover at a haunch-end corner | PASS: the green snap marker on the corner; `tapeHover` = strip corner 12 (19-3/8, 1/4, 3-1/4) |

No console errors. Found, pre-existing (fu 1019): in a metric project the hole Depth FIELD shows whole millimetres (14.5 mm
reads `15 mm`, 13.6 mm reads `14 mm`) while the bench line shows 0.1 mm.
