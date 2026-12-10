# Browser verification — follow-ups 2026-12-10g

Dev server `localhost:5199`, the user's Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome, 2026-12-10,
branch `followups-2026-12-10g` at `1a168639`, CURRENT_VERSION 54. Two NEW projects, left in place:
`fu 772/771/806 check: mitred box + keyed frame` and `fu 605/609/600 check: cam carcass, joined then moved`.

| # | Feature | What was done | Result |
|---|---|---|---|
| 1 | fu 772 Across | Box Front + Side right (`boxParts(3/4)`), Across from inside `3/16`, Spline the miters | PASS: Front `inset` 0.1875 from min, Side right 0.748 from the far side (the same inside face); `splineJoints` pairs it |
| 2 | fu 772 frame refusal | Frame Left + Top, Across `1/4`, Spline the miters | PASS: "The miter between Left and Top is a frame miter, with no inside face to measure Across from — leave Across on Auto."; nothing written |
| 3 | fu 771 Spline again | Blank fields, Spline again | PASS: new slot ids, Across 3/16 kept, one undo entry, "Splined 1 corner, 1 spline each" |
| 4 | R3 Remove splines | Remove splines | PASS: "Removed 2 spline slots.", no `miterSlots` key left; undo restores both |
| 5 | fu 806 Key again | Key the miters, then Key again | PASS: new ids, same at/kerf/depth, one undo entry |
| 6 | R3 Remove keys | Remove keys | PASS: "Removed 2 key kerfs.", no `miterKeys` key left |
| 7 | fu 605 cam support | `carcass()` minus Right side; check before; Shelf + Left side, Add joint; check after | PASS: before "Shelf is not held"; after, no hang (the tip report is expected with one side) |
| 8 | fu 600 auto-create, count | the same Add joint | PASS: a marked `Cam fittings` type (pack 100, no price) created in the same edit; cut list `Cam fittings 2 Cam locks: 2`; Buying `buy 1 pack of 100 · no price`; weight `not counting Cam fittings (no weight)` |
| 9 | fu 605/609 stale | Shelf moved up 1" | PASS: "Shelf is not held" returns; Left side shows "Shelf's cam locks no longer line up with this part's bores — select both and fit the joint again."; the count stays 2 (drilled, joined or not, R1) |
| 11 | fu 600 preset | New project `fu 600 check: Cam lock preset on a shelf, no types`: Add hole → Cam lock, left end | PASS: marked `Cam fittings` added in the same edit, no link written, one undo removes rows and type. Hinge cup default was `New Hinge type` before, `Don't link` after (fu 1015 (d)) |
| 10 | fu 665 Hinge link | Hinge cup takes: New Hinge type; Add hole → Hinge cup | PASS: row, link `{count: 1, row}` and a new `Hinge` type in ONE edit (one undo removes all three) |

Observed, recorded as fu 1015: the Hinge cup takes picker (like the row Takes picker before it) offers the marked `Cam fittings` type.
