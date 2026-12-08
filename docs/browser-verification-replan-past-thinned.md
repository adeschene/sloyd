# Browser verification — re-plan a corner past a thinned part (fu 982 (a))

Spec: `docs/superpowers/specs/2026-12-08-sloyd-replan-past-thinned-design.md`. Branch `followups-2026-12-08c`, dev server on
`localhost:5199`, the user's Chrome over the tunnel, Claude driving. Test projects are LEFT in place (the dev profile is the user's).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A box-jointed drawer; Back thinned to 3/8" in Properties; Back, Side left and Side right selected; Box joint | the note `Moved Back 1/8" out to meet the ends of Side left and Side right.`; Back's outside face on the sides' ends; no misfit note on either side; no cut-list warning | owed |
| 2 | A dovetailed drawer; Side right thinned to 3/8"; Side right, Front and Back selected; Dovetail | `Moved Side right 1/8" out to meet the ends of Back and Front.`; no misfit notes | owed |
| 3 | Check 1's drawer before the re-plan; Back and Side left only; Box joint | `Side right's end runs past Back too: select Side right as well, so Back can move out to meet every end.`; nothing changed | owed |
| 4 | After check 1, one Undo | Back back where Properties left it, the old fingers and the misfit notes back | owed |
