# Placed dimensions with an end off the piece, on Plans (fu 624)

**Shipped:** merged in `54a9bdaa` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

A wall cabinet's height above the floor, or its distance from a wall, has an end where no part is. The Plans sheet left such a dimension out and
said so in a note. Amended ruling 4 of the placed-dimensions spec refused to widen the drawings' bounds, because every view would move.

- **D1. Paper, not bounds.** Each view keeps its own bounds; the layout is given a larger sheet area for a view with such a dimension, and the view is set in it
  (`paperFor`, `within`). Front and Plan grow together across, Front and Side together up, so the three stay in line. The chains, the overall
  dimensions, the tags and the cutting line stay by the piece.
- **D2. A sheet with no such dimension is byte for byte as before.** Checked by rendering 156 sheets (cabinets, three splayed stools) on this build and on `47a6fcb5`:
  only those that had left a dimension out differ. Most dimensions to a splayed leg's corner were among them: the corner before the cut to the floor lies just off the piece.
- **D3. Reach.** Up to twice the piece's largest size (`PLACED_REACH`). Farther off, the drawings would shrink to nothing: the dimension is left out, asks for no
  paper, and is named: `Side: 1 placed dimension not drawn — it reaches too far from the piece (Z 1/4")`.
- **D4. Rows clear their own ends only** (`pastEdges`): a width on the cabinet stays by the cabinet though a height beside it runs to the floor. Front's rows and
  its column meet at the lower right corner; the column goes past any end off the right, and the rows go below the height only where they would
  reach its column or its extension line would run through them.
- **Not here:** drawing the floor or the wall itself; a different reach; the assembly figures (they carry no placed dimensions).
- One bound is not held by a test: how far down a height's value may go when it has no room upward (`pack(fvAll, …)`'s `lo`). Upward there is always room for eleven
  characters, so it is not reached.
- Nothing is stored; no schema change.
