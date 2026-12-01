# Browser verification — loose tenon callouts and drawn-as-wood (fu 904 + 909)

Spec `docs/superpowers/specs/2026-12-01-sloyd-loose-tenon-callouts-design.md`. The user's own Chrome over the MobaXterm tunnel,
dev server `localhost:5199`, Claude driving claude-in-chrome. Test projects are LEFT in place (dev profile is the user's).

Run 2026-12-01 on branch `loose-tenon-callouts` (HEAD after `952c5f01`): **7 PASS** (6's viewport half partly seen). Projects, made with the
app's own planners (`looseTenonPlan` on `plainDoorFrame`, `tenonStoolDocument`) through `storage.createProject` and opened from the
Project menu: `LT callouts door` (all pine), `LT callouts two woods` (walnut stiles, pine rails; one rail mortise later removed),
`LT callouts tenoned stool`.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A door frame (two stiles, two rails), Loose tenon the joints at Auto; open Plans | The key reads `Loose tenon, 1 mortise <W> × <T>, <depth> deep` (one entry with a count), no `Mortise …` line |PASS: the key reads `A Loose tenon, 1 mortise 2" × 1/4", 1-1/16" deep (8×)`, no `Mortise …` line |
| 2 | X-ray on | Each tenon half shows inside its mortise, coloured as part A's wood (part A = the earlier part in the document's order) |PASS, with a correction to the expectation: X-ray keeps the SELECTED part opaque, so its half (buried in it) is not seen; the halves read in explode (3) |
| 3 | Explode | Each part carries its own half out of the joint |PASS, expectation corrected: each half FILLS its own part's mortise flush with the joint face (it does not stick out). All pine: the filled mouth is indistinguishable from the end grain (the mortise simply disappears); two woods: a walnut slot in the pine rail's end |
| 4 | Section cut through a joint | The mortise reads as a void (C12 ruling: no cap fill) |PASS: the front section at mid-thickness shows the rail's mortise pockets as voids, no walnut fill |
| 5 | Two materials (walnut rail, oak stile) | Both halves in part A's wood |PASS: walnut stiles are part A (lower world index); the pine rails' mortises show walnut |
| 6 | Remove one mortise of a pair | The partner's key line returns to `Mortise …`; that pair's halves vanish |PASS (key): `(6×)` joint lines plus `B Mortise 1/4" × 2" × 1-1/16" deep in the width face (max side), …` for the Left stile's orphan; the rail's other end still shows its walnut half; the orphan stile mortise's empty look not seen (edge-on views only; unit-tested: a broken pair draws no halves) |
| 7 | A tenoned-apron table (Add apron, Tenons), drag a leg | No halves drawn, no visible lag |PASS: no halves (candidates true, 0 joints); in this browser the memo's work per moved-leg frame 0.1 min / 0.4 median / 1.0 max ms over 30 runs; no console errors |

By eye (owed to the user): the halves' look, in particular that a ONE-wood joint's filled mortise reads as no mortise at all in explode.
