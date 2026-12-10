# Browser verification — follow-ups 2026-12-10h

Dev server `localhost:5199`, the user's Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome, 2026-12-10,
branch `followups-2026-12-10h` at `f4002d38` (+ the row 8 fix), CURRENT_VERSION 54. Two NEW projects, left in place:
`fu 792/793/818 check: splined walnut box` (`boxParts(3/4)`, stopped walnut splines) and `fu 818 check: dowelled box`
(`boxParts(3/4)`, Dowel the miters on Auto). Selects set and buttons clicked through the DOM (React change events);
results read from the app's own store module (the `?t=` URL the page loaded).

| # | Feature | What was done | Result |
|---|---|---|---|
| 1 | fu 792/793 As now shown | All four splined parts selected | PASS: Slots `As now / Stopped / Through`, Spline material `As now / Same as the part / …`, both on `As now`; Key material has no `As now` (no keys) |
| 2 | fu 793 Through converts | Slots Through, Spline again | PASS: all 8 slots through, walnut kept (Material As now), no `station` key stored, ONE undo entry |
| 3 | fu 792 Same as the part | Slots As now, Material Same as the part, Spline again | PASS: kind kept (through), every slot's `material` key gone |
| 4 | Final review I1 | Remove splines, then Undo | PASS: after Remove the selects read Stopped / Same as the part; after Undo both read `As now` again |
| 5 | fu 818 Dowel again | All four dowelled parts, blank fields, Dowel again | PASS: new row ids, identical diameter/depth/station on every part, ONE undo entry, "Dowelled 4 corners, 2 dowels each, 1/4" × 7/8"." |
| 6 | fu 1016 (e) no corner | Front + Back (no shared corner), Dowel again | PASS: "Nothing to dowel again: no mitered corner among these parts."; nothing written |
| 7 | Final review I2, one part | Front alone selected | PASS: the Dowel row shows (Dowel again, Remove dowels, "8 dowel holes"); Remove took Front's 4 and the 4 partner halves (Back 4, sides 2 each), ONE undo entry, "Removed 8 dowel holes."; Undo restored 4/4/4/4 |
| 8 | Found here: Again's note | Spline again converting stopped ↔ through | FIXED and re-checked: the note read "1 spline each" after a conversion to through; Again now shows `splinedThroughNote` when Slots is Through ("Splined 4 corners with through splines"), the stopped note otherwise; pinned in `SplineMiters.test.tsx` |

No console errors. The apron sentence (`DOWEL_AGAIN_APRON`) is unit-tested only (`aprons.test.ts`).
