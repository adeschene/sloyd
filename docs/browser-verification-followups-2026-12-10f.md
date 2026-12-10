# Browser verification: follow-ups 2026-12-10f (fu 522, 557, 835, 786, 1004 (e), 614 + 613; 829 unit-tested only)

PLANNED 2026-12-10, not yet run: the MobaXterm tunnel to `localhost:5199` was down (the dev server answered 200 on the VPS). To run
in the user's own Chrome, Claude driving via claude-in-chrome, branch `followups-2026-12-10f`, schema 53. NEW projects only (or a
duplicate of an existing one), left in place (dev rule). Each row: what to do, what PASS reads.

1. **Weight each (fu 522).** Materials dialog, a new hardware type `Hinge`: the `Weight each` field shows. Type `2` → blur reads
   `2 oz`; `0` → the refusal `Weight each must be above 0 and at most 100 lb, or empty.`, stored value kept (inv 5); focus and blur
   untouched → nothing written (no undo entry). A Domino-marked and a dowel-marked type show NO field.
2. **Glue-up allowances (fu 557).** Cut list Stock section: `Glue-up width allowance` and `Glue-up length allowance` beside Saw kerf,
   at 1/8" and 1". Type 2" in length → blur keeps it; Buying's `too long to glue up` note (a panel past the longest board) reads
   `strips need 2" to trim`. Reload → kept (saved at 53).
3. **Project and Plans lines (fu 522).** A part holding 4 × `Hinge` with no weight: the cut list's project line and the Plans sheet
   read `…, not counting Hinge (no weight)`. Give Hinge `2 oz`: both lines rise by 8 oz and lose the clause.
4. **Properties' selection weight (fu 522).** Select the hinged part: its weight includes the 8 oz; select another part: it does not.
5. **Unmarked biscuits (fu 835).** A biscuited frame (Biscuit the miters), then delete its marked biscuit type in the dialog (refused
   while used, so instead hand-place a slot pair of an unmarked size if the UI allows; else covered by `biscuitWeight.test.ts`): the
   project line names `#N biscuits (no weight)`.
6. **Folded Buying label (fu 786).** Board-foot Buying on a splined miter frame: the material's line reads
   `<material> — 3/4" with the 1/8" splines` and no separate spline line; sheet mode keeps a separate line.
7. **Stretcher overlap note (fu 1004 (e)).** A square stool with a Block across the stretcher's height: Add stretcher → the note
   `<rung> runs into Block — move one of them, or undo and add the stretcher at a different height.`; a clean add notes nothing.
8. **Cam joint fit (fu 614, 613).** Two parts with one loose cam bore: the CamJoint panel fits it. Add a second loose bore: the panel
   refuses with `<part> has more than one set of bores this joint could fit — remove the ones you don't want first.` and still marks
   the joint stale.

## Not checked in the browser

fu 829 (a tilted bore's printed station on a compound miter) is document text pinned by mutation-tested unit tests.
