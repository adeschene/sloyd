# Browser verification — loose tenon callouts and drawn-as-wood (fu 904 + 909)

Spec `docs/superpowers/specs/2026-12-01-sloyd-loose-tenon-callouts-design.md`. The user's own Chrome over the MobaXterm tunnel,
dev server `localhost:5199`, Claude driving claude-in-chrome. Test projects are LEFT in place (dev profile is the user's).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A door frame (two stiles, two rails), Loose tenon the joints at Auto; open Plans | The key reads `Loose tenon, 1 mortise <W> × <T>, <depth> deep` (one entry with a count), no `Mortise …` line | |
| 2 | X-ray on | Each tenon half shows inside its mortise, coloured as part A's wood (part A = the earlier part in the document's order) | |
| 3 | Explode | Each part carries its own half out of the joint | |
| 4 | Section cut through a joint | The mortise reads as a void (C12 ruling: no cap fill) | |
| 5 | Two materials (walnut rail, oak stile) | Both halves in part A's wood | |
| 6 | Remove one mortise of a pair | The partner's key line returns to `Mortise …`; that pair's halves vanish | |
| 7 | A tenoned-apron table (Add apron, Tenons), drag a leg | No halves drawn, no visible lag | |

By eye (owed to the user): the halves' look.
