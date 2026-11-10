# Browser verification: face slots through an end move, and Dowel the miters (fu 857, 858)

**Status: NOT RUN.** Built on branch `face-slot-rebase` (no schema change; SCHEMA stays 43). Owed before the merge.

**How it runs** (as `docs/browser-verification-butt-biscuits.md`):
- **Where:** the dev server (`npm run dev -- --port 5199`) in the user's own Chrome over the MobaXterm tunnel, driven through
  claude-in-chrome, with the user watching.
- **Setup and state reads** go through the app's own module instances; the actions themselves are clicked in the panels. No paid call.
- **Test projects** are LEFT in the dev profile (the user's 2026-10-17 ruling); each check works on a new project or a duplicate
  (never a project an earlier check may have left broken). Never clear the profile.
- **Undo and redo** are checked against the document's JSON before and after the action.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | **Fu 857's case.** A carcase as butt biscuits check 1 (3/4" sides 11 1/4" × 30" under a top and over a bottom), Biscuit the joints on Auto, then Dovetail the corners Left–Bottom (the side's BOTTOM end, which its slots are set out from). | Dovetailed, no refusal. Every slot in Left and Bottom stays where it was (by eye, and each world mouth equal to before in the store). Undo: the JSON equals the pre-dovetail state, one step. | |
| 2 | **Browser check 14's case.** The same carcase (a duplicate of check 1's pre-dovetail state): Dovetail Left–Top. | Dovetailed (before fu 857: refused, `Top has biscuit slots set out from its length min end…`). Top's slots keep their world places. | |
| 3 | **A slot ON the jointed end.** A part with a face slot in its end (an end ↔ broad-face joint's end slot), then Dovetail that end. | Refused, `… has biscuit slots in its length <side> end, where the dovetails go — remove them first.`, nothing written. | |
| 4 | **Fu 858.** A 45° frame of 2 1/2" × 3/4" members; a #0 face slot on Top's back face, its chord along the length, 1 1/2" from the end and 1 1/8" across (store setup); Dowel the miters on Auto. | Refused, `The dowel bores would cut into Top's biscuit slot in the thickness min face — move or remove the slot first.`, nothing written, no undo entry. The slot moved 3" further along: dowelled, the slot kept. | |
| 5 | **Display after check 1.** Select Left. | The slot lines redraw on the dovetailed side in their old places (no line left at the old end, nothing floating). | |
