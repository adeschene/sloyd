# Browser verification — round-edged cut tenons (fu 926)

Spec `docs/superpowers/specs/2026-12-02-sloyd-round-cut-tenons-design.md` (§9). The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `round-cut-tenons` working tree), Claude driving claude-in-chrome. Test projects are LEFT in place on
the dev profile. No paid runs.

Run 2026-12-02 on branch `round-cut-tenons` (`8c8662c2`): **11 PASS (6 with a correction); row 12 owed to the user (by eye)**. No console
errors. Projects, LEFT in place: `Round cut tenon door` (two stiles and a rail made through `storage.createProject`, then the tenon and
its mortise added in the panel; three saved views for the camera), `Round cut tenon door (re-imported)`, `Round tenon profile and step`
(a stopped-roundover rail with a round tenon, a leg with a stepped mortise; one saved view), `Round tenon apron table` (a plumb table's
legs and a tenoned apron by the app's own apron planner, `addTenonApron`). Found for the copy review (fu 928): Mortise to fit's readout
for a round tenon says `Cuts a 1/4" × 2-1/2", 1-1/16" deep mortise in Right stile` without naming the round ends.

**Status: 11 PASS, 12 owed to the user.** The copy review (fu 928) later reworded strings these rows quote: the tenon's `Tenon ends` is now `Tenon edges`, the
ends-twin readout names the parts (`Rail's mortise in Right stile has square ends but its tenon is round-edged — …`), the two titles, and
Mortise to fit's readout now says `round-ended mortise`. Re-checked 2026-12-02 after the reword: the label reads `Tenon edges` on
both forms; the max-end tenon set Square reads `Rail's mortise in Right stile has round ends but its tenon is square-edged — set the
mortise's Ends to match, or remove it, then Mortise to fit.` (set back to Round after); a round tenon added at the rail's free min end
reads `Cuts a 1/4" × 2-1/2", 1-1/16" deep round-ended mortise in Left stile` (left unfitted on the test project): PASS.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | A door frame (two stiles, a rail); the rail's Add tenon with `Tenon ends: Round`; Mortise to fit | The tenon's narrow edges round; the stile's mortise round-ended; the joint held (no support fault) |  PASS: the rail's Add tenon at the max end with `Tenon ends: Round` → `Round-edged tenon 1/4" × 2-1/2", 1" long`; Mortise to fit → the Right stile's mortise `ends: 'round'`, 1/4 × 2 1/2 × 1 1/16 deep; seated; the design check reports nothing |
| 2 | The viewport, close on the tenon (the stile hidden) | No facet lines down the round edges; the shoulder and tip outlines drawn; the tenon flush in the mouth |  PASS: the stile hidden, close view: the tenon's narrow edges round, no facet lines along them, the tip outline drawn; a shading band along the arc where the facets change grain face (by eye, row 12) |
| 3 | X-ray and a section square to the tenon | The tenon's stadium clipped in the stadium hole |  PASS: X-ray (rail selected) shows the round tenon inside the faded stile; a section at x = 17 1/2" shows the stile's cap with a stadium outline and the tenon cut inside it |
| 4 | Plans: a side view and an end view of the rail | Two silhouette lines along the tenon; the stadium at the end; no facet lines |  PASS (CSS-enlarged copies of the sheet's SVGs): the exploded view draws the tenon with round ends at the shoulder and tip and SOLID outline lines along it (the final review's lift fix); the front elevation shows the joint inside the stile as a closed dashed outline (hidden wood) |
| 5 | Properties and the cut list | `Round-edged tenon …`; the mortise `Round-ended mortise …` |  PASS: Plans key `A Round-edged tenon 1/4" × 2-1/2", 1" long — length includes it`, `B Round-ended mortise 1/4" × 2-1/2" × 1-1/16" deep …`; the cut list's machining lines the same |
| 6 | Set the tenon back to Square | Mortise to fit's readout names the ends change (`MORTISE_FIT_ENDS_CHANGED`); the design check reports the rail unheld |  PASS with a correction: Square → the readout `This tenon's mortise is already cut with other ends: change the mortise's Ends to match, or remove it and fit again.`, Mortise to fit disabled; the design check reports `Rail passes 0.25in into Right stile along Z.` (an OVERLAP, not "unheld": with no joint recognised the tenon's wood is an overlap — the expectation was wrong, the report still flags it). Back to Round: clean |
| 7 | An apron (Add apron with Tenons) on a plumb table, round its tenons, Fit | The leg mortises re-cut round, seated; one undo entry |  PASS: `Round tenon apron table`, both apron tenons set Round in the panel (the Apron section then notes `No longer fits Front left leg and Front right leg — Fit the…`); `Fit the apron again` → each tenon held by one leg mortise, both `round`; one undo entry; no issues |
| 8 | Round with a haunch | The Haunch select disabled under Round (and Ends under a haunch), each with its title |  PASS: Add tenon with Round: `Tenon haunch` disabled, title `A round tenon can't have a haunch: make its ends square first.`; a haunch set on a leg's Add tenon draft: `Tenon ends` disabled, title `A haunched tenon can't be round: remove the haunch first.` (nothing added) |
| 9 | A stepped (haunched) stored mortise | Its `Mortise ends` disabled with its title |  PASS: the leg's stepped stored mortise: `Mortise ends` disabled, title `A stepped or tilted mortise can't have round ends.`; Add mortise's stays enabled |
| 10 | A round tenon on a rail with a stopped edge profile | No facet lines on the tenon; the profile draws as before |  PASS: a rail with a stopped roundover (to length 6) and a round tenon: the tenon builds (no faults), round edges with no facet lines; the roundover stops cleanly |
| 11 | Export and re-import | `ends` kept on tenon and mortise; still seated |  PASS (no download: exportProject's `JSON.stringify` and importProject's `parseProjectFile` run in the page): version 49, the tenon and the mortise both `round`, still seated; saved as `Round cut tenon door (re-imported)` |
| 12 | By eye (the user): the round edges' look and grain in the viewport and on a printed sheet | Owed to the user |  OWED to the user |
