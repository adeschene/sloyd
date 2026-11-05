# Browser verification: dowelled miters (fu 680)

Spec `docs/superpowers/specs/2026-11-04-sloyd-dowelled-miters-design.md` §12. Branch `dowelled-miters` (off `2cad09f3`, commits
`bcef266e..f22b7009`), no schema change. Run in the USER's Chrome over the MobaXterm tunnel (`localhost:5199`, `npm run dev -- --port 5199`),
Claude driving claude-in-chrome, the user watching on real hardware (software GL hides shader behaviour, fu 26a). Test projects are LEFT in
place on dev (the user's ruling, 2026-10-17); never clear the dev profile.

**RUN 2026-11-05 — 13 PASS, 1 by eye owed to the user (item 13).** Test projects left in the dev profile: `Dowelled miters check — face frame`, `— 2-1/2" picture frame`, `— 3/4" box`.

| # | Item | Result |
|---|---|---|
| 1 | A 1 1/2" face frame (four mitered rails, 3/4" thick): Dowel the miters packs the row (even spacing's Auto depth is below the diameter), the dowel joint forms, the frame stands (design check clean) | PASS. `Dowelled miters check — face frame` (frameParts, 1 1/2" × 3/4"): note `Dowelled 4 corners, 2 dowels each, 1/4" × 2".`; packed row, 1" in each part (the cap); `dowelJoints` 4 joints × 2 pairs; the design check clean, the undowelled frame reports `Top is not connected to the floor…`. |
| 2 | A 2 1/2" picture frame: Dowel the miters stays EVEN (not packed), 2 dowels per corner, the joint forms | PASS. `Dowelled miters check — 2-1/2" picture frame`: even (not packed), 2 per corner, 9/16" each side (note `1/4" × 1-1/8"`); 4 joints × 2 pairs; exploded, the mouths spread evenly on each miter face. |
| 3 | A 3/4" mitered box (case miters): Dowel the miters, the row off the middle toward the other broad face, the joint forms, the box side stands | PASS. `Dowelled miters check — 3/4" box` (boxParts 0.75, 6" tall): 3 per corner, 7/16" each side (note `1/4" × 7/8"`); 4 joints × 3 pairs; design check clean; the Top section shows each bore square across the miter, off the middle, in the wood of both sides. |
| 4 | Bores drawn only in the wood: rims lie on the miter face, nothing drawn in the waste (viewport) | PASS. Closed frame: nothing shows outside the wood; exploded, round mouths on the miter faces only. |
| 5 | The same in X-ray | PASS. X-ray (Right selected): the faded Top shows its two bores square into the miter. By eye: the selected solid stile also shows its bore-bottom rims through its face (X-ray line drawing). |
| 6 | The same exploded | PASS. Exploded 60%: two clean mouths per miter face, packed toward the inside corner on the face frame, even on the picture frame; nothing in the waste. |
| 7 | The same in a section cut (the air run has no cap; the bores are subtracted) | PASS. Front section at 3/8": each corner shows its two bores crossing the miter line into both parts; no cap in air. |
| 8 | The Plans sheet: the dowel bores drawn from the miter face, no line in the waste | PASS. Plans: the front view draws the bores as hidden lines square across each miter; key `B Hole 1/4" dia × 1" deep from the end cut (16×)`; Section A–A shows them at every corner. |
| 9 | The part diagrams (side view starts the bore on the cut plane) | PASS. Cut-list part diagrams: the end views draw both mouths inside the stock outline. |
| 10 | The cut list's hole lines: depth printed `... deep from the end cut` | PASS. `Hole 1/4" dia × 1" deep from the end cut in the length min end, …` (face frame); `7/16" deep` (box). |
| 11 | The design check is clean on the standing dowelled frame (and the same frame undowelled still reports) | PASS. Dowelled face frame: no reports; undowelled: `Top is not connected to the floor…`. Box: no reports. |
| 12 | ONE undo entry: a single Undo removes every dowel of every corner; Redo restores them | PASS. Toolbar Undo returns the exact pre-dowel document JSON (past 0, 0 holes); Redo returns the exact post document (16 holes). |
| 13 | By eye (the user's): the packed row's look on the miter face, the Dowel the miters panel, its words | OWED to the user (by eye). |
| 14 | The bench line (cut list, part-diagram notes, the Holes section) for a planned dowel reads ON THE MITER FACE (the user's ruling 2026-11-05, "On the miter face"; DM-R9): `… deep from the end cut in the length min end, on the miter face 1-5/16" from the long point and 3/8" from the thickness min side, bored 45.0° off square …` on the 1 1/2" frame (every stile and rail alike: 1-5/16" and 1-13/16"; the 2 1/2" frame 7/8" and 2-5/8"; the 3/4" box 3/4" from the long point, 1" and 3" from the width min side). Check every distance is on the face and reads right by eye; the Plans key prints the size only (unchanged); wording awaits the copy review | PASS (wording to the copy review). Face frame: `on the miter face 1-5/16" from the long point and 3/8" from the thickness min side` and `1-13/16"`, every rail alike; box: `3/4" from the long point and 1"/3"/5" from the width min side`; every distance on the face. |
