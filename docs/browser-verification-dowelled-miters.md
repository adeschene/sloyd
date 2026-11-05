# Browser verification: dowelled miters (fu 680)

Spec `docs/superpowers/specs/2026-11-04-sloyd-dowelled-miters-design.md` §12. Branch `dowelled-miters` (off `2cad09f3`, commits
`bcef266e..f22b7009`), no schema change. Run in the USER's Chrome over the MobaXterm tunnel (`localhost:5199`, `npm run dev -- --port 5199`),
Claude driving claude-in-chrome, the user watching on real hardware (software GL hides shader behaviour, fu 26a). Test projects are LEFT in
place on dev (the user's ruling, 2026-10-17); never clear the dev profile.

Every item is PENDING until the controller runs the check with the user.

| # | Item | Result |
|---|---|---|
| 1 | A 1 1/2" face frame (four mitered rails, 3/4" thick): Dowel the miters packs the row (even spacing's Auto depth is below the diameter), the dowel joint forms, the frame stands (design check clean) | PENDING |
| 2 | A 2 1/2" picture frame: Dowel the miters stays EVEN (not packed), 2 dowels per corner, the joint forms | PENDING |
| 3 | A 3/4" mitered box (case miters): Dowel the miters, the row off the middle toward the other broad face, the joint forms, the box side stands | PENDING |
| 4 | Bores drawn only in the wood: rims lie on the miter face, nothing drawn in the waste (viewport) | PENDING |
| 5 | The same in X-ray | PENDING |
| 6 | The same exploded | PENDING |
| 7 | The same in a section cut (the air run has no cap; the bores are subtracted) | PENDING |
| 8 | The Plans sheet: the dowel bores drawn from the miter face, no line in the waste | PENDING |
| 9 | The part diagrams (side view starts the bore on the cut plane) | PENDING |
| 10 | The cut list's hole lines: depth printed `... deep from the end cut` | PENDING |
| 11 | The design check is clean on the standing dowelled frame (and the same frame undowelled still reports) | PENDING |
| 12 | ONE undo entry: a single Undo removes every dowel of every corner; Redo restores them | PENDING |
| 13 | By eye (the user's): the packed row's look on the miter face, the Dowel the miters panel, its words | PENDING |
| 14 | The bench line (cut list, part-diagram notes, the Holes section) for a planned dowel reads ON THE MITER FACE (the user's ruling 2026-11-05, "On the miter face"; DM-R9): `… deep from the end cut in the length min end, on the miter face 1-5/16" from the long point and 3/8" from the thickness min side, bored 45.0° off square …` on the 1 1/2" frame (every stile and rail alike: 1-5/16" and 1-13/16"; the 2 1/2" frame 7/8" and 2-5/8"; the 3/4" box 3/4" from the long point, 1" and 3" from the width min side). Check every distance is on the face and reads right by eye; the Plans key prints the size only (unchanged); wording awaits the copy review | PENDING |
