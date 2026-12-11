# Browser verification — follow-ups 2026-12-11b (fu 783, 1023)

Dev server `localhost:5199` (restarted after the VPS reboot), the user's Chrome over the MobaXterm tunnel, Claude driving
claude-in-chrome, 2026-12-11, branch `followups-2026-12-11b` at `88522497`, CURRENT_VERSION 54 (no schema change). fu 783 has
nothing visible (snap points do not change), so only fu 1023 is checked. One NEW project, left in place: `fu 1023 check: mortise
floor on a curve`. Three 30 × 3 × 1-1/2 posts: Post A, a notch from below through the width, length 8–12, rising to thickness 1;
Post B, a notch through the thickness, length 5–9, across the width; Post C, Post A's twin with a mortise STORED whose floor lies
on the notch. Every mortise is from the top face, centred 10" along and 1" in, 2" × 1/4". Built from the app's own modules and
`replaceDocument` in a new project, named through the Project name field; rows 1–3 through the store's `addMortise` (the action
Properties' Add mortise calls), rows 4–5 in Properties.

| # | What was done | Result |
|---|---|---|
| 1 | Post A: add the mortise 1/2" deep (its floor exactly on the notch) | PASS: refused, `The mortise would run off its face or into another feature — move it or make it smaller.`; nothing stored |
| 2 | Post A: the same, 15/32" deep (1/32" clear) | PASS: added |
| 3 | Post B: add the mortise 1/2" deep (its near wall, length 9, on the notch's side) | PASS: added (open in plane, as a rect cut there) |
| 4 | Post C selected (the flush mortise stored, read on load) | PASS: Properties reads `… — check: The mortise would run off its face or into another feature …` and `Kept as stored until it is fixed.` |
| 5 | Post A in Properties: the mortise's Depth typed `1/2`, Enter | PASS: the refusal shown under the field; stored depth still 0.46875 |

Console: no errors (tracked from row 5).
