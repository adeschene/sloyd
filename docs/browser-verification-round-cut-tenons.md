# Browser verification — round-edged cut tenons (fu 926)

Spec `docs/superpowers/specs/2026-12-02-sloyd-round-cut-tenons-design.md` (§9). The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `round-cut-tenons` working tree), Claude driving claude-in-chrome. Test projects are LEFT in place on
the dev profile. No paid runs.

**Status: PENDING.**

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A door frame (two stiles, a rail); the rail's Add tenon with `Tenon ends: Round`; Mortise to fit | The tenon's narrow edges round; the stile's mortise round-ended; the joint held (no support fault) | |
| 2 | The viewport, close on the tenon (the stile hidden) | No facet lines down the round edges; the shoulder and tip outlines drawn; the tenon flush in the mouth | |
| 3 | X-ray and a section square to the tenon | The tenon's stadium clipped in the stadium hole | |
| 4 | Plans: a side view and an end view of the rail | Two silhouette lines along the tenon; the stadium at the end; no facet lines | |
| 5 | Properties and the cut list | `Round-edged tenon …`; the mortise `Round-ended mortise …` | |
| 6 | Set the tenon back to Square | Mortise to fit's readout names the ends change (`MORTISE_FIT_ENDS_CHANGED`); the design check reports the rail unheld | |
| 7 | An apron (Add apron with Tenons) on a plumb table, round its tenons, Fit | The leg mortises re-cut round, seated; one undo entry | |
| 8 | Round with a haunch | The Haunch select disabled under Round (and Ends under a haunch), each with its title | |
| 9 | A stepped (haunched) stored mortise | Its `Mortise ends` disabled with its title | |
| 10 | A round tenon on a rail with a stopped edge profile | No facet lines on the tenon; the profile draws as before | |
| 11 | Export and re-import | `ends` kept on tenon and mortise; still seated | |
| 12 | By eye (the user): the round edges' look and grain in the viewport and on a printed sheet | Owed to the user | |
