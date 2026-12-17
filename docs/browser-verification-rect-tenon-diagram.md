# Browser verification — rect tenons on the cut-list part diagram (fu 1104)

Dev server `localhost:5199` (branch `rect-tenon-diagram-1104`, head `3ad4b6d7`), the user's Chrome over the tunnel, Claude
driving claude-in-chrome, 2026-12-17. Project `Apron tenons posts copy` (LEFT on dev): a fresh duplicate of `Apron tenons
posts` (left untouched). Four posts and four 20" × 3" × 3/4" aprons, each with a 1/4" × 2-1/4" tenon 3/4" long at each end.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Cut list, any apron row | each tenon's end view (`Length face — min/max side`) draws its section ring; the side view (`Thickness face — min side`) its shoulder and two cheeks at each end (1 and 6 tenon polylines) | pass (12 diagrams with tenon lines) |
| 2 | Apron (1): Tenon wedges 2 and Tenon haunch "Toward the top edge" on the max-end tenon | its max end view draws 6 solid polylines: the ring (1/4" → 2-1/2" across the 3" outline), the haunch strip (2-1/2" → 3", inset 0) and four kerf walls centred at 1" and 1-3/4", 1/16" apart (thirds of the tenon); measured from the SVG (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797513402641-57.png`) | pass |
| 3 | Apron (1)'s thickness view | 14 solid polylines: 3 per tenon, the haunch's step (2), two slots (6); no width view exists, so nothing dashed (`…-58.png`) | pass |
| 4 | The posts (mortised, no tenon) | no tenon polyline (8 diagrams) | pass |
| 5 | After the final review's fix (`ff06843b`), Apron (1)'s thickness view again | the haunch-side cheek starts at the haunch's end, not the shoulder (measured: from 982.1, the haunch's end, where the shoulder is 973.2; still 14 polylines) (`/tmp/claude-chrome-screenshots-5GJ744/screenshot-1797513599584-59.png`) | pass |

No console errors. 5/5 PASS. Apron (1) carries the wedges and haunch on dev; the panel's joint note (a wedged tenon wants a
through mortise) is the existing check, not a fault. The look is the user's eye.
