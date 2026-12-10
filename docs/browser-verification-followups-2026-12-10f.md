# Browser verification: follow-ups 2026-12-10f (fu 522, 557, 835, 786, 1004 (e), 614 + 613; 829 unit-tested only)

2026-12-10, on the dev server (`localhost:5199`, serving the branch's source from disk) in the user's own Chrome over the MobaXterm
tunnel, Claude driving via claude-in-chrome, branch `followups-2026-12-10f` (`f565f257`), schema 53. Four NEW projects, left in place (dev
rule); each set up through the app's own store (`replaceDocument`, fixtures imported from source), the checked actions real clicks and
typing, results read from the page and the store. The library's materials were NOT changed (Cherry already buys by the board foot).
**8/8 PASS.**

## "fu 522/835 check: stool + #10 frame, Hinge"

The square stool, a #10 biscuited frame with NO marked biscuit type, 4 × `Hinge` (no weight) on the Seat, a `Dowel 3/8"` type.

1. **Weight each.** Materials & prices: Hinge shows `Weight each`; the dowel type shows none (`Counted from the dowel joints`). `0` →
   `Weight each must be above 0 and at most 100 lb, or empty.`, Save disabled. `2` → Save: stored `weight: 0.125` (lb); reopened the
   field reads `2 oz`. PASS. (The first Save click after the blur missed: the refusal line vanished and the button moved up.)
2. **Glue-up allowances.** Both fields beside Saw kerf (1/8", 1"). Length typed `2`, blurred: stored `glueLength: 2`, field `2"`.
   Buying: `Seat … glue up from 2 strips, 1-1/2" × 7-1/8" × 16"` (14" + 2"); a 40" × 200" panel `… too wide, and too long to glue up
   (strips need 2" to trim)`. Reload: both kept (schema 53). PASS.
3. **Project and Plans lines.** Before the weight: `Weight: about 8.1 lb, not counting Hinge and #10 biscuits (no weight)`; with 2 oz:
   `about 8.6 lb, not counting #10 biscuits (no weight)` (+0.5 lb = 4 × 2 oz). Plans (with the panel): `about 203 lb, not counting
   #10 biscuits (no weight)`, and with the weight removed `… not counting Hinge and #10 biscuits (no weight)`. PASS.
4. **Selection weight.** Seat: `Weight about 5.3 lb`; with the Hinge weight removed `Weight about 4.8 lb, not counting Hinge (no
   weight)`. The frame's Left: `Weight about 0.2 lb` (no hardware, no biscuit name: joint lines are the project's). PASS.
5. **Unmarked biscuits.** The frame's #10 pairs with no marked type are named `#10 biscuits (no weight)` in rows 3's lines. PASS.

## "fu 786 check: loose-tenoned table, board-foot Buying"

6. The hand-loose table in Cherry (board foot): `Cherry — 3/4" with the 1/4" loose tenons: buy 0.57 bd ft (0.44 bd ft net × 1.3)`, no
   separate tenon line. PASS. (Sheet mode: unit-tested.)

## "fu 1004e check: square stool, Block where the front stretcher runs"

7. Front left + Front right, Add stretcher: `Stretcher runs into Block — move one of them, or undo and add the stretcher at a different
   height.` Front left + Back left, Add stretcher: no such note. PASS.

## "fu 614/613 check: cam carcass, one bore, then a stray"

8. Shelf + Left side, Fittings 1, Add joint (real clicks). Shelf moved up 1": `Left side's bores no longer line up with Shelf's cam
   locks.` and `Fit the joint again` offered. A second loose bore added on Left side: `Left side has more than one set of bores this
   joint could fit — remove the ones you don't want first.`, the stale line still shown (fu 613), the button disabled. PASS.

## Not checked in the browser

fu 829 (a tilted bore's printed station on a compound miter) is document text pinned by mutation-tested unit tests.
