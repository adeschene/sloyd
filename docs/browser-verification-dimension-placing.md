# Browser verification: placing a dimension's line (fu 616)

2026-12-22, dev server, the user's Chrome (real GPU), Claude driving. Dev project `Dimension placing (616)` (left in place): a 24" × 30" case with
three shelves, their heights measured from one corner, a width and a straight dimension.

1. Front, perspective: the selected 20-3/4" dragged left by its value: the line stands 10-7/8" off, a dashed leg from each point; one undo entry, still selected. PASS
2. A press on a dimension that is NOT selected orbits, and moves none. PASS
3. Iso: the 22-1/2" pulled down and left comes straight out of the case front (9-1/16"), not down. PASS
4. The straight 23-5/8": within the click slop nothing starts; pulled up it moves square to itself; Escape mid-drag lets it go where it was, the
   pointer moving on writes nothing, the gesture is over, one undo entry takes it all back (synthetic pointer events). PASS
5. Orthographic Side: dragged 667 px and let go over the panel: the gesture ends, the selection holds, the camera orbits again. PASS
6. Plans: `Row 1` for the 20-3/4" (set through the store) puts it nearest the front view, the 4-3/4" and 12-3/4" outside it; Auto had it farthest. PASS
   On the final code, `Row 1` picked for the 12-3/4" in the select itself (its change event): it takes the nearest row, and the 20-3/4", which asks for the same one, the next. PASS
7. Reload: offsets and row come back. PASS
8. The selected row's controls sit on a line of their own (they had squeezed its text to three lines). PASS
9. `Put back` clicked: the line returns to its points, the button goes, the row stays; one Undo brings the offset back. PASS
10. Console: no errors. PASS

By tests only: a quarter and a half turn of the part, one end's part turned, the loader. Not checked: Save image's file (it reads the same
`placedDimsDrawn`; a check would download a file).
