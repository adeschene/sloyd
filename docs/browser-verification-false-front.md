# Browser verification: Add false front (fu 641)

2026-12-12. Dev server `localhost:5199` on branch `false-front`, in the user's Chrome over the tunnel, Claude driving.

Projects used:
- "fu 979 check: dovetailed drawer (2026-12-09) copy", a duplicate. Its drawer is pulled apart.
- "fu 515 check: 10in dovetailed drawer (2026-12-09) copy", a duplicate. An assembled 13 × 10 × 17-1/2" drawer, metric display, through dovetails, with no bottom panel.

Both copies are left in place; the false front was undone.

| # | Check | Result |
|---|---|---|
| 1 | On the pulled-apart drawer, the Front touches nothing, so no section shows | PASS |
| 2 | On the assembled drawer, select the Front: a collapsed "False front" section appears; opening it shows 13 mm, 13 mm, 19 mm (1/2", 1/2", 3/4" in a metric project) and "Screw it on (4 screws)" ticked | **FAIL first.** No section showed for any part. The section was mounted in `GroupProperties` (several parts selected), and the panel tests had rendered it directly. Fixed with TDD: a Properties-level test went RED→GREEN, then the check PASSED |
| 3 | Add false front: "False front" joins the parts list and is selected, on the Front's outside face | PASS |
| 4 | Buying lists the false front at `356 × 279` (14" × 11": the box's 13" × 10" plus 1/2" all round) and `Screw: 4, buy 1 pack of 100` | PASS |
| 5 | One Undo: back to four parts, Undo greyed out (one entry), and no Screw in Buying | PASS |
| 6 | Overlap at the sides `-5`: the field says `Must be at least 0 mm` and Add false front is off | PASS |
| 7 | No console errors | PASS |
| 8 | After the final review's fixes (C1, I2), re-run on the same copy: the section still shows on the Front, Back and both sides; Add on the Front still gives `356 × 279` and 4 screws; the new false front shows NO section; one Undo leaves four parts | PASS |
| 9 | fu 1052e (the floor), on the same copy, whose drawer sits on the floor. A first "refuse" build gave `The false front would reach below the floor…`, which is what reversed the call. After the change to trimming: no alert, `356 × 267` (14" × 10-1/2": the bottom overlap stops at the floor, the top keeps its 1/2"), 4 screws, and one Undo leaves four parts with Undo disabled | PASS |
| 10 | fu 1051 labels `Side overlap`, `Top/bottom overlap`, `Thickness`: each one line (15 px), all three fields at the same top | PASS |

Notes for the review and the user:
- Before the review fix, the new false front itself showed the collapsed section. It no longer does (row 8).
- At the panel's width, the label "Overlap at top and bottom" wraps to two lines, which pushes its field below its neighbours'. This is cosmetic and goes to the copy review.
- Not checked in the browser:
  - a refusal for a part in the way;
  - a Shape-user front;
  - an assembly placed off the origin.
  The unit and store tests cover these.
