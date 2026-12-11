# Browser verification — a Bow or Rounded corner between the shoulders (fu 417)

Date: 2026-12-11. Branch `bow-between-shoulders` at `a40162ba`, dev server `localhost:5199` in the user's own Chrome over
the MobaXterm tunnel (Claude driving via claude-in-chrome, the user watching). Every check ran in a NEW project made through
the project menu (+ New project); the test projects are LEFT in the dev profile (named `fu 417 check: …`).

**Method.** Each project is an on-edge 18" × 3-1/2" × 3/4" rail with a default Bow (rise 1/2") on its width-min edge,
between two upright 1-3/4" legs. Joinery was applied in the page with the real recipe (`findSites` + `applyJoints`,
mortise-tenon with a 1" tenon or a 1/4" dado), not the paid dialog, so the joint kind is fixed; the result was loaded with
the store's `replaceDocument`. Every edit after that went through the real UI (the Rise field, Remove, + Add curve, the
units toggle, Undo). Values were read from the store (the `?t=` store URL the app loaded) and from the page text; the
viewport and Plans sheet were looked at in screenshots.

| # | Check | Result |
|---|---|---|
| 1 | Tenon at one end (min): the Curves row, bench line and Plans key | PASS. The row reads **Bow** with Kind/Through/Side/Rise; the bench line is `Bow the width min side 1/2" between the shoulders (radius 81-1/4")`; the note is `Runs between the shoulders.`; the Plans key is `A Bow 1/2" over 18" (radius 81-1/4")`. |
| 2 | Tenons at both ends | PASS. On the 20" rail the Bow runs from 1" to 19" and reads `between the shoulders`. |
| 3 | A Rise edit at the far end stays off the tenon | PASS. Far-end tenon only (rail 19"): typing 3/4 in Rise gave an arc ending at 18" (the shoulder), not 19"; one undo entry. Before the branch this row said "Spans 18" of this 19"" and the edit refit across the tenon. |
| 4 | A Bow added after joinery (saved across the tenons) | PASS. A whole-edge Bow on the both-ends rail (as the old preset wrote it, loaded as a saved document) reads `Bow the width min side 1/2" across the shoulders (radius 100-1/4")` with the note `Runs past the shoulders — change the Rise to refit it between them.`; a Rise edit to 5/8 moved it onto the run (1" to 19"), `between the shoulders`. The Bow preset on the same rail is described as `The width min side bowed between the shoulders` and lands on the run (1" to 19"). |
| 5 | A dadoed rail reads literally; a Rise edit keeps its place | PASS. Dado 1/4" at the min end: `Bow the width min side 1/2" from 1/4" to 18-1/4" from the length min end (radius 81-1/4")`, note `Starts 1/4" from the length min end — not on a shoulder; edits keep its place.`; Rise 3/8 kept start 1/4" and the end at 18-1/4". |
| 6 | A Rounded corner beside a tenon | PASS. The Rounded corner preset on the both-ends rail sits at the shoulder (start 1") and reads `Round the corner of the width min side at the length min shoulder to a 7/8" radius` (the copy-reviewed wording); the viewport shows the round at the shoulder beside Leg A. |
| 7 | Undo after re-committing the same Rise makes no entry | PASS. Re-typing 3/4 and Enter left the undo stack at 1; one Undo returned the original rise 1/2" (arc to 18"). |
| 8 | A metric project | PASS. Both-ends rail, units switched to mm: `Bow the width min side 13 mm between the shoulders (radius 2064 mm)`; typing 16 (bare mm) in Rise kept the run (1" to 19") and reads `16 mm … (radius 1641 mm)`; the Plans key is `A Bow 16 mm over 457 mm (radius 1641 mm)`. |

No console errors or exceptions during the session.
