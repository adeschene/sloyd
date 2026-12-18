# Browser verification — a wedged round tenon's kerf on the part diagram (fu 1099 (i))

Dev server `localhost:5199` (branch `diagram-kerf-1099i`, after the final review's fix `321db7b4`), the user's Chrome over the
tunnel, Claude driving claude-in-chrome, 2026-12-17. Project `fu 1099i diagram kerf check` (LEFT on dev): a duplicate of
`fu 1099h kerf angle check` (left untouched). Front right and Back left are linked and wedged: a 1-1/64" tenon, 6° taper,
1-3/4" long, with a 1-5/16" kerf. The leg's top (tenon) end is mitered 14.3° across the width.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Cut list, row `Front right, Back left`, end view (`Length face — max side`) | two solid chords across the tenon at the stored turn (−34.3°), reaching between the tip circle and the shoulder circle; measured in the page: 55.7° from horizontal = 90° − 34.3° (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797506164210-52.png`) | pass |
| 2 | The same row's side view (`Thickness face — min side`) | a dashed kerf outline from its bottom to the mitered tip; measured in the page: the bottom 0.4375" (1-3/4" − 1-5/16") past the tenon's own shoulder line (`…-53.png`) | pass |
| 3 | The unwedged row `Front left, Back right` | no kerf polyline in any view | pass |
| 4 | Type 0 in Front right's `Wedge turned` and reopen the cut list | the chords turn to 90° (straight across the section); the side view shows the edge-on slot (`…-55.png`, `…-56.png`) | pass |

No console errors. 4/4 PASS. Final state on dev: Front right's turn is 0. The look (stroke, dash) is the user's eye.

The look, 2026-12-18: the user, by eye on dev (Claude driving their Chrome), "looks right" (recorded in `docs/follow-ups.md`).
